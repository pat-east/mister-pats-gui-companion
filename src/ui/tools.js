// What the GUI keeps in Settings: installing files, BIOS, box art, controllers, help. Each opens as a dialog.
import { act, button, bytes, call, confirm, el, facts, failed, icon, sheet, spinner, toast, unwrap } from './dom.js';
import { openJob, progress } from './jobs.js';
import { state } from './state.js';
import { pagedGrid, PAGE } from './views.js';

// Loads into a sheet, with a spinner before and a retry after a failure.
function loadInto(body, text, load, render) {
  const run = async () => {
    body.replaceChildren(spinner(text));
    try {
      render(await load());
    } catch (error) {
      body.replaceChildren(failed(error.message, run));
    }
  };
  run();
  return run;
}

// ---- Installing files --------------------------------------------------

let onProgress = () => {};
window.mister.onUploadProgress((value) => onProgress(value));

// Sends the chosen file and shows how far it is. Closing the dialog leaves the transfer running.
export async function install(target) {
  const bar = el('div', {}, spinner('Preparing.'));
  const stop = button('Stop', () => window.mister.stopInstall());
  const window_ = sheet('Sending to the MiSTer', bar, el('div', { className: 'actions end' }, stop));
  onProgress = ({ name, sent, total }) => bar.replaceChildren(el('p', {}, name), progress(Math.round(sent / 1e6), Math.round(total / 1e6)), el('p', { className: 'muted' }, `${bytes(sent)} of ${bytes(total)}`));
  try {
    const result = unwrap(await window.mister.install(target));
    stop.hidden = true;
    bar.replaceChildren(el('p', {}, result.phase === 'cancelled' ? 'Stopped. Nothing was installed.' : 'Installed.'));
    toast(result.phase === 'cancelled' ? 'Upload stopped.' : 'The file is on the MiSTer.');
    return result.phase !== 'cancelled';
  } catch (error) {
    stop.hidden = true;
    bar.replaceChildren(el('p', { className: 'error' }, error.message));
    return false;
  } finally {
    if (!window_.dialog.isConnected) onProgress = () => {};
  }
}

export function openInstall(systemId) {
  const window_ = sheet('Add a game');
  const running = el('div');
  loadInto(window_.body, 'Asking the MiSTer for its drives.', () => Promise.all([call('systems'), call('storage'), call('uploads')]), ([systems, storage, uploads]) => {
    const system = el('select', {}, systems.items.filter((item) => !item.arcade).map((item) => el('option', { value: item.id }, item.name)));
    if (systemId) system.value = systemId;
    const drive = el('select', {}, storage.items.filter((item) => item.writable).map((item) => el('option', { value: item.id }, `${item.name} (${bytes(item.freeBytes)} free)`)));
    const folder = el('input', { placeholder: 'Only for disc games: one folder per game', maxLength: 120, spellcheck: false });
    const send = button([icon('upload'), ' Choose a file and install'], async () => {
      const file = unwrap(await window.mister.chooseFile());
      if (file.cancelled) return;
      const name = system.selectedOptions[0].textContent;
      if (!(await confirm('Install this file?', `${file.name} (${bytes(file.sizeBytes)}) goes to ${name} on ${drive.selectedOptions[0].textContent}.`, 'Install'))) return;
      await install({ systemId: system.value, storageId: drive.value, folder: folder.value.trim() || undefined });
    }, { className: 'primary', disabled: !state.manage });
    running.replaceChildren(...uploads.items.map((item) => el('div', { className: 'pick' },
      el('span', {}, `${item.name}: ${item.phase}, ${bytes(item.offset)} of ${bytes(item.sizeBytes)}`),
      button('Discard', async () => { await call('cancelUpload', item.id); window_.close(); toast('Discarded.'); }, { disabled: !state.manage }))));
    window_.body.replaceChildren(el('div', { className: 'form' },
      el('label', {}, 'System', system), el('label', {}, 'Drive', drive), el('label', {}, 'Folder', folder)),
      state.manage ? '' : el('p', { className: 'muted' }, 'To install games, switch on "Allow managing games" on the MiSTer.'),
      el('div', { className: 'actions end' }, send),
      uploads.items.length ? el('h2', {}, 'Unfinished uploads') : '', running);
  });
}

// ---- BIOS --------------------------------------------------------------

const BIOS = { ok: 'Present', missing: 'Missing', unknownVersion: 'Other version', wrongSize: 'Wrong size', unreadable: 'Unreadable' };

export function openBios() {
  const window_ = sheet('BIOS files');
  let onlyProblems = true;
  const reload = loadInto(window_.body, 'Checking the BIOS files.', () => call('bios'), render);

  function render({ items }) {
    const shown = items.filter((entry) => !onlyProblems || entry.status !== 'ok');
    const toggle = el('button', { type: 'button', ariaPressed: String(!onlyProblems), onclick: () => { onlyProblems = !onlyProblems; render({ items }); } }, onlyProblems ? 'Show all' : 'Show problems only');
    const check = button('Check again', async () => {
      await call('startBiosCheck');
      window_.body.replaceChildren(spinner('The MiSTer checks the files.'));
      let job = await call('biosCheck');
      while (job.phase === 'running' && window_.dialog.isConnected) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        job = await call('biosCheck');
      }
      reload();
    }, { disabled: !state.control });
    window_.body.replaceChildren(el('div', { className: 'actions' }, toggle, check),
      ...(shown.length ? shown.map((entry) => el('button', { type: 'button', className: 'entry split', onclick: () => openEntry(entry.id) },
        el('span', {}, `${entry.systemId}: ${entry.name}${entry.required ? '' : ' (optional)'}`),
        el('span', { className: entry.status === 'ok' ? 'muted' : 'warn' }, BIOS[entry.status] ?? entry.status)))
        : [el('p', { className: 'muted' }, 'Nothing is missing.')]));
  }

  function openEntry(id) {
    const detail = sheet('BIOS file');
    loadInto(detail.body, 'Reading the entry.', () => call('biosEntry', id), (entry) => {
      const upload = button([icon('upload'), ' Choose the file and install'], async () => {
        const file = unwrap(await window.mister.chooseFile());
        if (file.cancelled) return;
        const replace = entry.status !== 'missing';
        if (!(await confirm('Install this file?', `${file.name} is stored as ${entry.name} in ${entry.folder}.${replace ? ' The file that is there is replaced.' : ''}`, 'Install'))) return;
        const acceptUnknown = drive.dataset.unknown === 'true';
        if (await install({ kind: 'bios', biosId: entry.id, storageId: drive.value || undefined, replace, acceptUnknown })) { detail.close(); reload(); }
      }, { className: 'primary', disabled: !state.manage });
      const drive = el('select', { ariaLabel: 'Drive' }, (entry.slots ?? []).map((slot) => el('option', { value: slot }, slot)));
      drive.hidden = !(entry.slots?.length > 1);
      const unknown = el('input', { type: 'checkbox', onchange: (event) => { drive.dataset.unknown = String(event.target.checked); } });
      detail.body.replaceChildren(
        facts([['File', entry.name], ['Folder', entry.folder], ['State', BIOS[entry.status]], ['Known version', entry.matched], ['About', entry.description], ['How', entry.hint],
          ['Known versions', (entry.versions ?? []).map((version) => version.label).join(', ')]]),
        el('label', { className: 'check' }, unknown, ' Also accept a version the MiSTer does not know'),
        el('div', { className: 'actions end' }, drive,
          entry.status === 'missing' ? '' : button([icon('trash'), ' Delete'], async () => {
            if (!(await confirm('Delete this BIOS file?', `${entry.name} is deleted from ${entry.folder}.`, 'Delete'))) return;
            await call('deleteBios', entry.id);
            detail.close();
            reload();
          }, { className: 'danger', disabled: !state.manage }),
          upload),
        state.manage ? '' : el('p', { className: 'muted' }, 'To change BIOS files, switch on "Allow managing games" on the MiSTer.'));
    });
  }
}

// ---- Box art and statistics -------------------------------------------------

export function openMissingBoxart() {
  const window_ = sheet('Missing box art',
    el('p', {}, 'Games without a cover. Open one to set a picture of your own.'),
    el('div', { className: 'actions' }, button('Try to download them again', () => openJob('artwork', 'Prepare box art', 'Downloads the covers that are missing.'), { disabled: !state.control })));
  window_.body.append(pagedGrid((offset) => call('missingBoxart', { offset, limit: PAGE })));
}

// One list of counts: name, bar, number, in the same columns in every card.
function ranking(title, counts, name = (value) => value) {
  if (!counts?.length) return '';
  const most = Math.max(...counts.map((entry) => entry.count));
  return el('section', { className: 'ranking' }, el('h2', {}, title), ...counts.map((entry) => {
    const bar = el('span', { className: 'bar' });
    bar.style.width = `${(100 * entry.count) / most}%`;
    const label = name(entry.value);
    return el('div', { className: 'rank', title: `${label}: ${entry.count}` },
      el('span', { className: 'rank-name' }, label), el('span', { className: 'track' }, bar), el('span', { className: 'rank-count' }, String(entry.count)));
  }));
}

const figure = (label, number) => el('div', { className: 'figure' }, el('span', {}, label), el('strong', {}, (number ?? 0).toLocaleString('en')));

// Years and player numbers read in their own order, not by how often they occur.
const inOrder = (counts) => [...(counts ?? [])].sort((a, b) => a.value.localeCompare(b.value, 'en', { numeric: true }));

export function openStatistics() {
  const window_ = sheet('Statistics');
  window_.dialog.classList.add('wide');
  loadInto(window_.body, 'Looking at your favorites and recently played games.', () => call('taste'), (taste) => {
    window_.body.replaceChildren(
      el('p', { className: 'muted' }, 'What your favorites and recently played games have in common.'),
      el('div', { className: 'figures' },
        figure('Favorites', taste.basedOn?.favorites), figure('Recently played', taste.basedOn?.recent), figure('With game info', taste.coverage?.withFacts)),
      el('div', { className: 'rankings' },
        ranking('Systems', taste.systems), ranking('Genres', taste.genres),
        ranking('Decades', inOrder(taste.decades)), ranking('Players', inOrder(taste.players), (value) => `${value} ${value === '1' ? 'player' : 'players'}`),
        ranking('Developers', taste.developers)),
      el('p', { className: 'muted' }, 'Genres, decades, players and developers count only games with game info.'));
  });
}

// ---- Controller --------------------------------------------------------

export function openControllers() {
  const window_ = sheet('Controllers');
  loadInto(window_.body, 'Asking for the controllers.', () => Promise.all([call('controllers'), call('keyboard')]), ([{ items }, keyboard]) => {
    const press = (id, body) => act(() => call('press', id, body));
    const key = (id, field, name, label = name) => el('button', { type: 'button', disabled: !state.control, onclick: press(id, { [field]: [name] }) }, label);
    const pads = items.filter((item) => item.kind === 'gamepad');
    const anyKey = el('select', { ariaLabel: 'Key' }, (keyboard.keys ?? []).map((name) => el('option', { value: name }, name)));
    window_.body.replaceChildren(
      el('p', { className: 'muted' }, 'Buttons pressed here reach whatever runs on the MiSTer: the GUI, the menu or a game.'),
      el('h2', {}, 'Keyboard'),
      el('div', { className: 'keys' },
        [['up', '↑'], ['down', '↓'], ['left', '←'], ['right', '→'], ['enter', 'Enter'], ['esc', 'Esc'], ['space', 'Space'], ['f12', 'F12 (menu)']].map(([name, label]) => key('keyboard', 'keys', name, label)),
        (keyboard.aliases ?? []).map((alias) => key('keyboard', 'keys', alias.name, alias.name))),
      el('div', { className: 'actions' }, anyKey, button('Press this key', () => call('press', 'keyboard', { keys: [anyKey.value] }), { disabled: !state.control })),
      ...pads.flatMap((pad) => [el('h2', {}, pad.name), el('div', { className: 'keys' }, (pad.buttons ?? []).map((name) => key(pad.id, 'buttons', name)))]),
      pads.length ? '' : el('p', { className: 'muted' }, 'No gamepad is connected.'));
  });
}

// ---- Help --------------------------------------------------------------

export function openHelp() {
  const window_ = sheet('Help');
  loadInto(window_.body, 'Loading the help topics.', () => call('helpTopics'), ({ items }) => {
    window_.body.replaceChildren(...items.map((topic) => el('button', {
      type: 'button',
      className: 'entry',
      onclick: () => {
        const page = sheet(topic.title);
        loadInto(page.body, 'Loading the page.', async () => unwrap(await window.mister.helpText(topic.id)), (text) => {
          page.body.replaceChildren(el('pre', { className: 'help-text' }, text),
            topic.url ? el('div', { className: 'actions end' }, button('Open on GitHub', () => window.mister.openLink(topic.url))) : '');
        });
      },
    }, el('strong', {}, topic.title), el('div', { className: 'muted' }, topic.summary ?? ''))));
  });
}
