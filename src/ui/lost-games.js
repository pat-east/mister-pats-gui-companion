// Games whose file was moved or removed: the list, one game with the files it could be, the repair, and forgetting one.
// The GUI keeps their favorites, playlist entries and chosen version (openapi.yaml, tag Curation).
import { button, call, confirm, el, failed, icon, sheet, spinner, toast } from './dom.js';
import { state } from './state.js';
import { libraryChanged } from './views.js';

// In the order they are shown: what one click fixes comes first.
const GROUPS = [
  ['proposal', 'Suggested file'],
  ['ambiguous', 'Several possible files'],
  ['missing', 'Missing'],
  ['offline', 'Drive not connected'],
];
const PAGE = 200; // the most the API gives at once
const PAGES = 5; // per group, so a whole library gone missing stays bounded

const REFUSED = {
  target_in_use: 'That file already has favorites, playlist entries or a chosen version of its own. Pick another file.',
  no_such_file: 'The MiSTer no longer lists that file. Build the game list, then try again.',
  other_system: 'That file belongs to another system. Pick another file.',
  forbidden_read_only: 'Switch on "Allow control" on the MiSTer, then try again.',
  kiosk_locked: 'The MiSTer is in Kiosk mode. Leave it, then try again.',
  database_off: 'The GUI works from its text files at the moment. Try again later.',
};

const games = (count) => `${count} ${count === 1 ? 'game' : 'games'}`;
const paths = (entry) => el('span', { className: 'muted path' }, `${entry.system} · ${entry.path}`);
const mark = (entry) => (entry.userData
  ? el('span', { className: 'kept', title: 'In a list or with a chosen version' }, icon('star-fill'), ' Lists or version') : null);

async function readGroup(wanted) {
  const items = [];
  let answer;
  let recovered = 0; // files that were back, listed again by these very calls
  for (let page = 0; page < PAGES; page++) {
    answer = await call('curation', { state: wanted, offset: page * PAGE, limit: PAGE });
    recovered += answer.recovered ?? 0;
    items.push(...answer.items);
    if (!answer.items.length || items.length >= answer.total) break;
  }
  return { state: wanted, items, total: answer.total, fingerprints: answer.fingerprints, recovered };
}

// What goes with a forgotten file, from the dry run.
function loss(entry, plan) {
  const count = plan.listEntriesRemoved ?? 0;
  return [
    `File: ${entry.path}`,
    !plan.gameRemoved ? 'Only this file is taken out of the library. The game stays with its other files.'
      : plan.userData ? 'The game is removed from the library, with its favorite, list entries and your choices for it.'
        : 'The game is removed from the library.',
    count ? `${count} ${count === 1 ? 'list entry is' : 'list entries are'} removed.` : '',
    'No file on the MiSTer is deleted. This cannot be undone.',
  ].filter(Boolean).join('\n');
}

// `changed` is told after a repair, after forgetting and when files are back.
export function openLostGames(changed) {
  const window_ = sheet('Lost games');
  window_.dialog.classList.add('wide');
  let onlyKept = false;
  let reading = 0;

  async function load() {
    const mine = ++reading;
    window_.body.replaceChildren(spinner('Looking for lost games.'));
    try {
      const groups = [];
      for (const [wanted] of GROUPS) groups.push(await readGroup(wanted));
      const back = groups.reduce((sum, group) => sum + group.recovered, 0);
      if (back) {
        toast(`${back} ${back === 1 ? 'file is' : 'files are'} back and listed again.`);
        libraryChanged();
        changed?.();
      }
      if (mine === reading) render(groups);
    } catch (error) {
      if (mine !== reading || error.dropped) return;
      const message = error.code === 'database_off'
        ? 'The GUI works from its text files at the moment, so it keeps no list of lost games. Nothing was changed.'
        : `The list could not be read. Nothing was changed. (${error.message})`;
      window_.body.replaceChildren(failed(message, load));
    }
  }

  // Says first whether it would work, asks, then does it. `done` closes what was opened for the choice.
  async function assign(entry, path, done = () => {}) {
    const body = { fileId: entry.fileId, path };
    let sent = false;
    try {
      await call('locate', entry.entryId, { ...body, dryRun: true });
      if (!(await confirm(`Use this file for ${entry.title}?`, `Old: ${entry.path}\nNew: ${path}`, 'Use this file', 'primary'))) return;
      sent = true;
      await call('locate', entry.entryId, body);
      toast(`${entry.title} has its file again.`);
    } catch (error) {
      if (error.code === 'not_lost' || error.status === 404 && error.code !== 'no_such_file') toast('This game was already repaired or is gone. The list is read again.');
      else if (error.status) return toast(`Nothing was changed. ${REFUSED[error.code] ?? error.message}`);
      else if (!sent) return toast(`Nothing was changed. ${error.message}`);
      else toast(`${error.message} The list shows whether the change was made.`);
    }
    done();
    changed?.();
    load();
  }

  // The dry run says what would go; that is what gets confirmed.
  async function forget(entry) {
    let sent = false;
    try {
      const plan = await call('forgetLost', entry.entryId, { fileId: entry.fileId, dryRun: true });
      if (!(await confirm(`Forget ${entry.title}?`, loss(entry, plan), 'Forget'))) return;
      sent = true;
      await call('forgetLost', entry.entryId, { fileId: entry.fileId });
      toast(`${entry.title}: the lost file is forgotten.`);
    } catch (error) {
      if (error.code === 'not_lost') toast('Nothing was changed. The file is on the card again. The list is read again.');
      else if (error.status === 404) toast('This game is not there any more. The list is read again.');
      else if (error.status) return toast(`Nothing was changed. ${REFUSED[error.code] ?? error.message}`);
      else if (!sent) return toast(`Nothing was changed. ${error.message}`);
      else toast(`${error.message} The list shows whether the change was made.`);
    }
    libraryChanged();
    changed?.();
    load();
  }

  const useButton = (entry, path, done, label = 'Use this file') =>
    button(label, () => assign(entry, path, done), { disabled: !state.control });

  const readOnly = () => (state.control ? '' : el('p', { className: 'muted' }, 'To make changes here, switch on "Allow control" on the MiSTer.'));

  function row(entry) {
    const about = [el('span', { className: 'lost-title' }, el('strong', {}, entry.title), mark(entry)), paths(entry)];
    // An older GUI cannot forget.
    const gone = state.features.forgetLost ? button('Forget', () => forget(entry), { disabled: !state.control }) : null;
    // Nothing to choose while the drive is away.
    if (entry.state === 'offline') return el('div', { className: 'lost' }, el('div', { className: 'lost-about' }, about), gone);
    const suggested = entry.state === 'proposal' && entry.candidates.length === 1 ? entry.candidates[0] : null;
    return el('div', { className: 'lost' },
      el('button', { type: 'button', className: 'lost-about', onclick: () => openEntry(entry) }, about,
        suggested ? el('span', { className: 'path' }, icon('arrow-return-right'), ` ${suggested.path}`) : null),
      suggested ? useButton(entry, suggested.path) : null,
      gone);
  }

  function render(groups) {
    const all = groups.flatMap((group) => group.items);
    const { taken, files } = groups[0].fingerprints;
    const notice = taken < files
      ? el('p', { className: 'warn' }, icon('fingerprint'),
        ` Moved files may not be recognized yet: ${taken} of ${files} ${files === 1 ? 'file has' : 'files have'} a fingerprint.`) : '';
    if (!groups.some((group) => group.total)) {
      window_.body.replaceChildren(notice, el('p', { className: 'muted' }, 'No lost games. Every game in your lists has its file.'));
      return;
    }
    const kept = all.filter((entry) => entry.userData).length;
    const filter = el('button', {
      type: 'button', ariaPressed: String(onlyKept), disabled: !onlyKept && kept === all.length,
      onclick: () => { onlyKept = !onlyKept; render(groups); window_.body.querySelector('[aria-pressed]').focus(); },
    }, 'Only games in lists or with a chosen version');
    const shown = groups.map((group) => {
      const items = group.items.filter((entry) => !onlyKept || entry.userData);
      if (!items.length) return null;
      const title = GROUPS.find(([id]) => id === group.state)[1];
      return el('section', {}, el('h2', {}, `${title} (${games(items.length)})`),
        group.state === 'offline' ? el('p', { className: 'muted' }, 'Plug the drive in, then build the game list.') : null,
        items.map(row),
        group.total > group.items.length ? el('p', { className: 'muted' }, `The first ${group.items.length} of ${group.total} are listed.`) : null);
    }).filter(Boolean);
    window_.body.replaceChildren(notice, el('div', { className: 'chips' }, filter), readOnly(),
      ...(shown.length ? shown : [el('p', { className: 'muted' }, 'None of them is in a list or has a chosen version.')]));
  }

  function openEntry(entry) {
    const detail = sheet(entry.title);
    detail.dialog.classList.add('wide');
    const results = el('div');
    let asked = 0;
    let delay;

    const option = (path, note, taken) => el('div', { className: 'lost' },
      el('div', { className: 'lost-about' }, el('span', { className: 'path' }, path), note ? el('span', { className: 'muted' }, note) : null),
      taken ? el('span', { className: 'muted' }, 'In use') : useButton(entry, path, detail.close));

    async function search() {
      const mine = ++asked;
      results.replaceChildren(spinner('Searching the files.'));
      try {
        const { items } = await call('curationTargets', entry.entryId, { q: input.value.trim(), limit: 50 });
        if (mine !== asked) return;
        results.replaceChildren(...(items.length
          ? items.map((item) => option(item.path, item.userData ? `${item.title}: has lists or a chosen version of its own` : item.title, item.userData))
          : [el('p', { className: 'muted' }, input.value.trim() ? 'No file has this in its path.' : `The MiSTer lists no other ${entry.system} file.`)]),
        items.length === 50 ? el('p', { className: 'muted' }, 'The first 50 are listed. Search to narrow them down.') : '');
      } catch (error) {
        if (mine === asked && !error.dropped) results.replaceChildren(failed(`The files could not be read. (${error.message})`, search));
      }
    }

    const input = el('input', {
      type: 'search', placeholder: 'Search by part of the path', ariaLabel: 'Search files', maxLength: 100, spellcheck: false,
      oninput: () => { clearTimeout(delay); delay = setTimeout(search, 300); },
    });
    detail.dialog.addEventListener('close', () => clearTimeout(delay));
    detail.body.append(
      el('p', { className: 'muted path' }, `Was: ${entry.path}`), mark(entry) ?? '', readOnly(),
      entry.candidates.length ? el('h2', {}, entry.candidates.length === 1 ? 'Suggested file' : 'Possible files') : '',
      ...entry.candidates.map((candidate) => option(candidate.path, candidate.reason)),
      el('h2', {}, `Other ${entry.system} files, newest first`), el('div', { className: 'form' }, input), results);
    search();
  }

  load();
}
