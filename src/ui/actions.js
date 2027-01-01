// What the rows of the Settings tab do. `reload` reads the settings again after a change.
import { button, call, confirm, el, form, sheet, spinner, toast, unwrap } from './dom.js';
import { openGameFolders } from './folders.js';
import { GUI_SETTINGS, LIBRARY_WIDE } from './gui-settings.js';
import { openJob, poll, progress } from './jobs.js';
import { openLostGames } from './lost-games.js';
import { openMisterSettings } from './mister-settings.js';
import { state } from './state.js';
import { openSuggestions } from './suggestions.js';
import { openBios, openControllers, openHelp, openInstall, openMissingBoxart, openStatistics } from './tools.js';
import { libraryChanged } from './views.js';

const choose = async (title, key, label, current, options, reload, note) => {
  const values = await form(title, [{ id: key, label, value: current, options }], 'Save', note);
  if (!values) return;
  const value = typeof current === 'number' ? Number(values[key]) : typeof current === 'boolean' ? values[key] === 'true' : values[key];
  await call('changeGuiSettings', { [key]: value });
  reload();
};

async function openCredentials(providerId, reload) {
  const provider = (await call('credentials')).items.find((item) => item.id === providerId);
  const window_ = sheet(provider.name);
  const status = el('p', { className: 'muted' }, provider.configured ? 'Saved on the MiSTer.' : 'Not set up yet.');
  const inputs = provider.fields.map((field) => [field, el('input', {
    type: field.secret ? 'password' : 'text',
    value: field.value ?? '',
    placeholder: field.secret && field.set ? 'Saved. Leave empty to keep it.' : '',
    autocomplete: 'off',
    spellcheck: false,
  })]);
  const off = !state.control;
  const save = button('Save', async () => {
    const fields = Object.fromEntries(inputs.map(([field, input]) => [field.id, input.value]).filter(([, value]) => value !== ''));
    if (!Object.keys(fields).length) return;
    await call('saveCredentials', providerId, fields);
    status.textContent = 'Saved.';
    reload();
  }, { className: 'primary', disabled: off });
  const test = button('Test the login', async () => {
    await call('startCredentialCheck', providerId);
    poll(window_.dialog, async () => {
      const check = await call('credentialCheck', providerId).catch((error) => ({ phase: 'failed', detail: error.message }));
      status.textContent = { checking: 'Testing…', valid: 'The login works.', invalid: 'The login was refused.', failed: 'It could not be tested.' }[check.phase] ?? check.phase;
      if (check.detail) status.textContent += ` ${check.detail}`;
      return check.phase === 'checking';
    });
  }, { disabled: off });
  const remove = button('Sign out', async () => {
    if (!(await confirm('Remove these credentials?', `The ${provider.name} login is deleted on the MiSTer.`, 'Remove'))) return;
    await call('deleteCredentials', providerId);
    window_.close();
    reload();
  }, { className: 'danger', disabled: off });
  window_.body.append(el('div', { className: 'form' }, inputs.map(([field, input]) => el('label', {}, field.label, input))), status,
    el('div', { className: 'actions end' }, provider.configured ? remove : '', test, save));
}

export function openUpdate(reload) {
  const status = el('div', {}, spinner('Asking the MiSTer.'));
  const actions = el('div', { className: 'actions end' });
  const window_ = sheet('Updates', status, actions);
  const off = !state.control;
  let again;
  const run = (name) => async () => { await call(name); again(); };
  const check = button('Check for updates now', run('checkGuiUpdate'), { disabled: off });
  const install = button('Install', async () => {
    if (!(await confirm('Install the update?', 'The GUI on the MiSTer downloads and installs the newer version.', 'Install'))) return;
    await run('installGuiUpdate')();
  }, { className: 'primary', disabled: off });
  const cancel = button('Cancel download', run('cancelGuiUpdate'), { disabled: off });
  actions.append(check, cancel, install);
  cancel.hidden = install.hidden = true; // until the MiSTer says there is something to do
  // Installing is the MiSTer's to allow: say how, so nobody is left without a way to update.
  const way = state.control ? null : el('p', { className: 'muted' }, 'To check and install from here, switch on "Allow control" on the MiSTer. Or update on the MiSTer itself under Settings, Updates.');
  const words = { idle: 'Not checked yet.', checking: 'Checking…', upToDate: 'This is the newest version.', available: 'A newer version is available.', blocked: 'The update cannot be installed.', downloading: 'Downloading…', verifying: 'Checking the download…', installing: 'Installing…', ready: 'Installed. Restart the MiSTer at the device to use it.', failed: 'It did not work.' };
  again = poll(window_.dialog, async () => {
    try {
      const update = await call('guiUpdate');
      const busy = ['checking', 'downloading', 'verifying', 'installing'].includes(update.phase);
      install.hidden = !update.canInstall || busy;
      cancel.hidden = update.phase !== 'downloading';
      check.hidden = busy;
      status.replaceChildren(el('p', {}, words[update.phase] ?? update.phase),
        el('p', { className: 'muted' }, `Running ${update.currentVersion}${update.latestVersion ? `, newest ${update.latestVersion}` : ''}`),
        update.phase === 'downloading' ? progress(update.downloadedBytes, update.totalBytes) : '',
        update.detail ? el('p', { className: 'muted' }, update.detail) : '',
        update.releaseNotes ? el('pre', { className: 'help-text' }, update.releaseNotes) : '',
        way ?? '');
      if (!busy) reload();
      return busy;
    } catch (error) {
      cancel.hidden = install.hidden = true;
      status.replaceChildren(el('p', { className: 'error' }, error.message),
        el('p', { className: 'muted' }, 'You can always update on the MiSTer itself under Settings, Updates.'),
        button('Try again', () => again()));
      return false;
    }
  });
}

// Which consoles the GUI shows: a tick each. Every change sends the whole list of hidden ones.
function openConsoles(data, applied) {
  const hidden = new Set(data.settings.hiddenSystems);
  const boxes = (data.systems?.items ?? []).filter((system) => !system.arcade).map((system) => {
    const box = el('input', { type: 'checkbox', checked: !hidden.has(system.id), disabled: !state.control });
    box.addEventListener('change', async () => {
      const before = [...hidden];
      if (box.checked) hidden.delete(system.id);
      else hidden.add(system.id);
      try {
        applied(await call('changeGuiSettings', { hiddenSystems: [...hidden] }));
      } catch (error) {
        hidden.clear();
        before.forEach((id) => hidden.add(id));
        box.checked = !hidden.has(system.id);
        toast(error.message);
      }
    });
    return el('label', { className: 'check' }, box, system.name);
  });
  sheet('Manage Consoles', el('p', { className: 'muted' }, 'Ticked consoles appear on the MiSTer.'), ...boxes);
}

// `data` is what the Settings tab has read. `applied` takes the settings the MiSTer answers a change with.
export function settingsActions(data, { reload, applied, signOut }) {
  const { settings, systems, playlists } = data;
  const onOff = [['true', 'On'], ['false', 'Off']];
  const gui = (title, key, options, note) => () => choose(title, key, title, settings[key], options, reload, note);
  const attractSources = [['all', 'All games'], ['favorites', 'Favorites'], ['recent', 'Recently played'],
    ...(playlists?.items ?? []).filter((list) => !list.builtIn).map((list) => [`playlist:${list.id}`, list.name]),
    ...(systems?.items ?? []).filter((system) => !system.hidden).map((system) => [`system:${system.id}`, system.name])];

  // A switch flips at once, as in the GUI; more than two values are asked for.
  const change = (key) => async () => {
    const [title, , choices, note] = GUI_SETTINGS[key];
    const current = settings[key];
    let value = !current;
    if (typeof current !== 'boolean') {
      const values = await form(title, [{ id: key, label: title, value: current, options: choices }], 'Save', note);
      if (!values) return;
      value = choices.find(([choice]) => String(choice) === values[key])[0];
      if (value === current) return;
    }
    applied(await call('changeGuiSettings', { [key]: value }));
    if (!LIBRARY_WIDE.includes(key)) return;
    // System names and covers are others now.
    state.artRevision++;
    libraryChanged();
    reload();
  };

  return {
    ...Object.fromEntries(Object.keys(GUI_SETTINGS).map((key) => [`set:${key}`, change(key)])),
    consoles: () => openConsoles(data, applied),
    logout: async () => {
      if (!(await confirm('Log out?', 'The access token is removed from this computer. To come back, enter the token shown on the MiSTer.', 'Log out', 'primary'))) return;
      await window.mister.forgetToken();
      document.querySelector('#token').value = '';
      signOut();
    },
    fullScreen: () => window.mister.toggleFullScreen(),
    clearCache: async () => {
      await window.mister.clearCache();
      state.artRevision++;
      toast('Picture cache cleared.');
      reload();
    },
    scan: () => openJob('scan', 'Build game list', 'Searches the connected drives for games. Run this after adding or removing games.'),
    artwork: () => openJob('artwork', 'Prepare box art', 'Downloads missing covers and makes copies sized for each view.'),
    gameinfo: () => openJob('gameinfo', 'Game info', 'Downloads developer, publisher, genre, year, players and rating for your games.'),
    install: () => openInstall(),
    folders: () => openGameFolders(reload),
    missing: openMissingBoxart,
    lost: () => openLostGames(reload),
    suggestions: () => openSuggestions(reload),
    statistics: openStatistics,
    playlists: () => state.show('playlists'),
    thegamesdb: () => openCredentials('thegamesdb', reload),
    screenscraper: () => openCredentials('screenscraper', reload),
    retroachievements: () => openCredentials('retroachievements', reload),
    controllers: openControllers,
    autoUpdate: gui('Check for updates automatically', 'checkForUpdatesAutomatically', onOff),
    update: () => openUpdate(reload),
    bios: openBios,
    misterSettings: openMisterSettings,
    menu: async () => { await call('returnToMenu'); toast('Back to the MiSTer menu.'); },
    startTab: gui('Start tab', 'startTab', [['home', 'Home'], ['favorites', 'Favorites'], ['playlists', 'Playlists'], ['systems', 'Consoles'], ['games', 'Games'], ['arcade', 'Arcade']]),
    clockFormat: gui('Time format', 'use24HourClock', [['true', '24-hour'], ['false', '12-hour AM/PM']]),
    timeZone: async () => {
      const values = await form('Time zone', [{ id: 'timeZone', label: 'Region/City', value: settings.timeZone, type: 'text' }], 'Save', 'For example Europe/Berlin. Leave empty to follow the MiSTer.');
      if (!values) return;
      await call('changeGuiSettings', { timeZone: values.timeZone.trim() });
      reload();
    },
    screensaverDelay: gui('Screensaver', 'screensaverDelay', [[0, 'Disabled'], [30, '30 seconds'], [300, '5 minutes'], [600, '10 minutes'], [1200, '20 minutes'], [1800, '30 minutes'], [3600, '60 minutes']]),
    screensaverStyle: gui('Screensaver style', 'screensaverStyle', [['dimmed', 'Dimmed'], ['boxart', 'Boxart slideshow'], ['boxart-collage', 'Boxart collage'], ['attract', 'Attract mode']]),
    attractSource: gui('Attract source', 'attractSource', attractSources),
    attractTime: gui('Attract game time', 'attractGameMinutes', [3, 5, 10, 20].map((minutes) => [minutes, `${minutes} minutes`])),
    saveBackup: async () => {
      const values = await form('Save settings to this computer', [{ id: 'keys', label: 'Account keys and passwords', value: 'false', options: [['false', 'Leave out'], ['true', 'Include']] }], 'Save…');
      if (!values) return;
      const saved = unwrap(await window.mister.saveBackup(values.keys === 'true'));
      if (!saved.cancelled) toast(`Saved ${saved.name}.`);
    },
    restoreBackup: async () => {
      const done = unwrap(await window.mister.restoreBackup());
      if (done?.cancelled) return;
      toast(done?.restartRequired ? 'Settings restored. Restart the MiSTer at the device to apply all of them.' : 'Settings restored.');
      reload();
    },
    usbBackup: async () => { await call('backupToUsb'); toast('Saved to the USB drive.'); },
    help: openHelp,
  };
}
