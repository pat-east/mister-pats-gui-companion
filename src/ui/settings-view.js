// The Settings tab: the GUI's three columns, filled with what the API tells. The menu is there at once; the values
// come in one after the other, as the MiSTer answers.
import { settingsActions } from './actions.js';
import { act, call, el, facts, failed, icon } from './dom.js';
import { settingsMenu } from './settings.js';
import { state } from './state.js';
import { view, pageHead, libraryChanged } from './views.js';

// The slow ones (library, missing covers: seconds each) come last, so they do not hold up the others.
const CALLS = {
  info: ['info'], settings: ['guiSettings'], gui: ['gui'], mister: ['mister'], systems: ['systems'], playlists: ['playlists'],
  controllers: ['controllers'], credentials: ['credentials'], bios: ['bios', { status: 'problem', required: true }],
  ini: ['misterSettings'], update: ['guiUpdate'], folders: ['gameFolders'], library: ['library'], missing: ['missingBoxart', { limit: 1 }],
  lost: ['curation', { limit: 1 }],
};
// Answers only a newer GUI has: an older one is not asked at all.
const NEEDS_FEATURE = { folders: 'gameFolders', lost: 'lostGames' };
// Rows that change a GUI setting need the values the MiSTer has now.
const NEEDS_SETTINGS = ['autoUpdate', 'startTab', 'clockFormat', 'timeZone', 'screensaverDelay', 'screensaverStyle', 'attractSource', 'attractTime'];

// F11 switches it behind the page's back; the open tab draws its row again.
let repaint = () => {};
document.addEventListener('full-screen', () => repaint());

export function showSettings() {
  const data = {};
  let loading = true;
  let current; // the open category's name
  const categories = el('div', { className: 'pane' }, el('h3', {}, 'Categories'));
  const rows = el('div', { className: 'pane' });
  const help = el('div', { className: 'pane help' });
  const box = el('div', { className: 'settings' }, categories, rows, help);

  const empty = (entry) => entry.value === undefined && !entry.action && !entry.details;
  // Nothing from the API, nothing to offer: the row is left out. While loading, most rows keep their place.
  const listed = (entry) => (!entry.needs || state.features[entry.needs]) && (!empty(entry) || (loading && !entry.optional));
  // The category's rows without those, and without headings that have none left under them.
  const visible = (all) => {
    const kept = all.filter((entry) => entry.heading || listed(entry));
    return kept.filter((entry, at) => !entry.heading || (kept[at + 1] && !kept[at + 1].heading));
  };

  const describe = (entry) => help.replaceChildren(el('h3', {}, 'What this does'), el('h2', {}, entry.label), el('p', {}, entry.help),
    empty(entry) ? el('p', { className: 'muted' }, 'Loading…') : '',
    entry.details?.length ? facts(entry.details) : '');

  const run = (entry) => act(async () => {
    if (NEEDS_SETTINGS.includes(entry.action) && !data.settings) {
      throw new Error(loading ? 'Still loading the settings.' : 'The MiSTer did not give its current settings. Try again in a moment.');
    }
    await settingsActions(data, { reload, applied, signOut: () => state.signOut() })[entry.action]();
  });

  // After a change the MiSTer answers with all settings, so nothing else has to be read again.
  const applied = (settings) => {
    data.settings = settings;
    if (box.isConnected) paint();
  };

  const item = (entry) => el('button', {
    type: 'button',
    className: 'setting',
    onfocus: () => describe(entry),
    onclick: entry.action ? run(entry) : () => describe(entry),
  }, el('span', {}, entry.label), el('span', { className: 'value' },
    entry.value ?? (empty(entry) ? '…' : icon('chevron-right'))));

  // Draws the open category again, leaving focus and scrolling where they are.
  function paint() {
    data.fullScreen = state.fullScreen;
    const menu = settingsMenu(data, state.host);
    // A category the MiSTer has nothing for (an older GUI) is not offered.
    const offered = menu.filter((entry) => visible(entry.rows).length);
    const category = offered.find((entry) => entry.name === current) ?? offered[0];
    current = category.name;
    for (const node of categories.querySelectorAll('button')) {
      node.hidden = !offered.some((entry) => entry.name === node.textContent);
      node.toggleAttribute('aria-current', node.textContent === current);
    }
    const focused = [...rows.querySelectorAll('button')].indexOf(document.activeElement);
    const described = help.querySelector('h2')?.textContent;
    const top = rows.scrollTop;
    const shown = visible(category.rows);
    rows.replaceChildren(el('h3', {}, category.name),
      // The GUI answers for its settings only while the menu is on screen.
      !loading && data.settingsError ? el('p', { className: 'muted note' }, `Some rows are missing: ${data.settingsError}`) : '',
      ...shown.map((entry) => (entry.heading ? el('h4', {}, entry.heading) : item(entry))));
    rows.scrollTop = top;
    if (focused >= 0) rows.querySelectorAll('button')[focused]?.focus({ preventScroll: true });
    const entries = shown.filter((entry) => !entry.heading);
    describe(entries.find((entry) => entry.label === described) ?? entries[0]);
  }

  const select = (name) => {
    if (name === current) return;
    current = name;
    help.replaceChildren();
    paint();
    rows.scrollTop = 0;
  };

  async function read() {
    loading = true;
    let answered = 0;
    let firstError;
    // One answer that fails (credentials need Allow control) leaves only its own values out.
    const asked = Object.entries(CALLS).filter(([key]) => !NEEDS_FEATURE[key] || state.features[NEEDS_FEATURE[key]]);
    await Promise.all(asked.map(async ([key, args]) => {
      try {
        data[key] = await call(...args);
        if (key === 'settings') delete data.settingsError;
        answered++;
      } catch (error) {
        delete data[key];
        if (key === 'settings') data.settingsError = error.message;
        firstError ??= error;
      }
      if (key === 'info' && data.info) {
        state.control = Boolean(data.info.control);
        state.manage = Boolean(data.info.manageGames);
      }
      if (box.isConnected) paint();
    }));
    // Counting the lost games listed files again that are back: the other values are read once more.
    if (data.lost?.recovered > 0) {
      libraryChanged();
      if (box.isConnected) return read();
    }
    loading = false;
    if (!box.isConnected) return;
    if (!answered && !firstError.dropped) view.replaceChildren(pageHead('Settings').head, failed(firstError.message, showSettings));
    else paint();
  }

  // Everything again after a change; what is shown stays until the new answer is there.
  async function reload() {
    data.cacheBytes = await window.mister.cacheSize();
    if (box.isConnected) await read();
  }

  repaint = () => box.isConnected && paint();
  categories.append(...settingsMenu(data, state.host).map(({ name }) =>
    el('button', { type: 'button', className: 'setting category', onfocus: () => select(name), onclick: () => select(name) }, name)));
  view.replaceChildren(pageHead('Settings').head, box);
  reload();
}
