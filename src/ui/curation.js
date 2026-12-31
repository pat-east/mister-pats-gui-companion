// Corrections of one game in the library (openapi.yaml, tag Curation): its title, the version a plain start takes, adding another game to it, taking
// files out into a new one, saying which game of ScreenScraper.fr it is and fetching its data, and undoing any of the corrections. No file
// on the MiSTer is renamed or moved.
import { button, call, confirm, el, failed, form, icon, sheet, spinner, toast } from './dom.js';
import { state } from './state.js';
import { libraryChanged } from './views.js';

const REFUSED = {
  forbidden_read_only: 'Switch on "Allow control" on the MiSTer (Settings → System → API), then try again.',
  kiosk_locked: 'The MiSTer is in Kiosk mode. Leave it, then try again.',
  not_found: 'This game is not there any more, perhaps it was added to another one.',
  no_such_file: 'One of the files is not part of this game any more.',
  database_off: 'The MiSTer has no library database at the moment. Try again later.',
  stale: 'The game was changed in the meantime. Look at it again, then repeat your change.',
  same_entry: 'A game cannot be added to itself.',
  other_system: 'Both games must be of the same system.',
  nothing_left: 'At least one file has to stay.',
  changed_since: 'A later change of this game is still in force. Undo that one first.',
  already_undone: 'This change was undone already.',
};
// Undoing a choice of version is also refused when one was made on the MiSTer since.
const CHOSEN_SINCE = 'Nothing was changed. Another version was chosen since. Choose the one you want in the list of versions.';
const PREFERENCE_WARNINGS = {
  msu_first: 'This version does not start by itself while an MSU-1 version is there.',
  file_missing: 'The file is not there at the moment. The choice applies when it is back.',
};
// An error with an HTTP status is a refusal; without one nobody knows whether a write arrived.
export const explain = (error) => (error.status
  ? `Nothing was changed. ${REFUSED[error.code] ?? error.message}`
  : `${error.message} The window shows whether the change was made.`);

const quoted = (title) => `"${title}"`;
const when = (seconds) => new Date(seconds * 1000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

const SCREENSCRAPER = 'https://www.screenscraper.fr/';
const WRONG_ADDRESS = 'Nothing was changed. This is not the address of a game on screenscraper.fr (it needs "plateforme" and "gameid").';
// What the history says about a reference, from "platformId:gameId"; empty means none.
const named = (value) => {
  const [platform, game] = (value ?? '').split(':');
  return game ? `game ${game} (platform ${platform})` : 'none';
};
// Nothing is fetched when a reference is saved, which looks broken unless it is said.
const AFTER_SAVING = [
  ['clock', 'Information and video arrive when you next look at the game on the MiSTer. Until then the old texts show.'],
  ['image', 'A cover that is there stays. Choose another on the MiSTer, or use Set cover.'],
  ['gear', 'ScreenScraper has to be switched on and set up on the MiSTer.'],
];

// ---- Fetching a game's data ----------------------------------------------

const REFRESH_REFUSED = {
  source_not_set_up: 'Switch ScreenScraper on and enter your login on the MiSTer.',
  busy: 'Another fetch or library job is running. Try again later.',
  gui_not_showing: 'A game is running on your MiSTer. This works while it shows its menu.',
  gui_busy: 'Your MiSTer did not answer in time. Try again.',
};
const KINDS = { info: 'Information', video: 'Video', cover: 'Cover', screenshots: 'Screenshots' };
// What became of one kind of data: icon, words and whether it is a problem.
const RESULTS = {
  found: ['check-circle', 'fetched'],
  kept: ['dash-circle', 'kept as it was'],
  no_match: ['question-circle', 'not found', 'warn'],
  refused: ['exclamation-triangle', 'ScreenScraper refused the login', 'warn'],
  allowance_used_up: ['exclamation-triangle', "today's ScreenScraper allowance is used up", 'warn'],
  unavailable: ['exclamation-triangle', 'ScreenScraper could not be reached', 'warn'],
};
const POLL_MS = 2000;

// Fetches under way, by entry. Each is followed to its end even with the window closed, so that the new pictures are
// asked for then.
const fetches = new Map();

function follow(entry, now) {
  const job = { now, watch: () => {}, finished: null };
  fetches.set(entry.entryId, job);
  (async () => {
    try {
      while (job.now.phase === 'running') {
        await new Promise((done) => setTimeout(done, POLL_MS));
        job.now = await call('gameRefresh', entry.entryId);
        job.watch();
      }
      await window.mister.forgetGame(entry.uid);
      state.artRevision++; // the same address now shows another picture
    } catch (error) {
      job.now = { phase: 'unknown', detail: error.message, results: [] };
    }
    fetches.delete(entry.entryId);
    job.finished?.(job.now);
  })();
  return job;
}

const tag = (text, kind = '', picture) => el('span', { className: `tag ${kind}` }, picture ? icon(picture) : null, text);

// One version: its name large, what sets it apart as tags. `mark` says what a change does to it.
function version(file, mark, lead, action) {
  return el(lead ? 'label' : 'div', { className: 'version' }, lead,
    el('div', { className: 'version-about' },
      el('strong', { title: file.fileName }, file.fileName.replace(/\.[^.]+$/, '')),
      el('div', { className: 'tags' },
        file.preferred ? tag('Starts by default', 'blue', 'play-fill') : null,
        mark ? tag(mark, 'blue') : null,
        file.region ? tag(file.region.toUpperCase()) : null,
        file.release ? tag(file.release) : null,
        file.revision ? tag(`Rev ${file.revision}`) : null,
        file.state === 'ok' ? null : tag(file.state === 'offline' ? 'Drive not connected' : 'File missing', 'orange'),
        file.folder ? el('span', { className: 'folder-name', title: 'Folder' }, icon('folder'), ` ${file.folder}`) : null)),
    action);
}

// One game as it will be: its title and versions.
const outcome = (entry, label, mark = () => '') => el('section', {},
  el('div', { className: 'section-head' }, el('h2', {}, entry.title), label ? tag(label, 'blue') : null),
  entry.files.map((file) => version(file, mark(file))));

// What a dry run says, before anything happens. Resolves to the value of the pressed button, or null.
function preview(title, content, choices) {
  return new Promise((resolve) => {
    const window_ = sheet(title);
    let answer = null;
    window_.body.append(...content.filter(Boolean), el('div', { className: 'actions end' },
      el('button', { type: 'button', onclick: () => window_.close() }, 'Cancel'),
      choices.map(([value, label, kind]) => el('button', { type: 'button', className: kind ?? '', onclick: () => { answer = value; window_.close(); } }, label))));
    window_.dialog.addEventListener('close', () => resolve(answer));
  });
}

// ---- Merge and split: shown first, then carried out ----------------------

// Dry run first; "Swap" turns the direction around. `write(request, said)` makes the change, with `said(answer)`
// naming it. Resolves to true once the change was asked for.
export async function merge(baseId, addId, write, { refused } = {}) {
  let base;
  let add;
  let plan;
  try {
    [base, add] = [await call('curationGame', baseId), await call('curationGame', addId)];
    plan = await call('mergeGames', base.entryId, { add: add.entryId, rev: base.rev, addRev: add.rev, dryRun: true });
  } catch (error) {
    toast(explain(error));
    refused?.();
    return false;
  }
  const added = new Set(add.files.map((file) => file.fileId));
  const choice = await preview('Merge into one game?', [
    plan.dropped?.name ? el('p', { className: 'warn' }, `The title ${quoted(plan.dropped.name)} is dropped.`) : null,
    plan.dropped?.preferredFileName ? el('p', { className: 'warn' }, `No longer preferred: ${plan.dropped.preferredFileName}`) : null,
    outcome(plan.entry, 'Title stays', (file) => (added.has(file.fileId) ? 'Added' : '')),
  ], [['swap', [icon('arrow-left-right'), ' Swap']], ['add', 'Add the game', 'primary']]);
  if (choice === 'swap') return merge(addId, baseId, write, { refused });
  if (choice !== 'add') return false;
  await write(() => call('mergeGames', base.entryId, { add: add.entryId, rev: base.rev, addRev: add.rev }),
    () => `Added ${quoted(add.title)}`);
  return true;
}

// Asks for the title of the new game, then shows both games. `entry` needs entryId and the rev the user saw.
// `refused` is told when the dry run is turned down, so the caller can read again.
export async function split(entry, fileIds, write, { suggestedName, refused } = {}) {
  const values = await form('Split into a new game', [{ id: 'name', label: 'Title of the new game', value: suggestedName, type: 'text', maxLength: 120 }],
    'Continue', 'Discs of one game and disks of a set belong together.');
  const name = values?.name.trim();
  if (!name) return;
  const body = { fileIds, name, rev: entry.rev };
  let plan;
  try {
    plan = await call('splitGame', entry.entryId, { ...body, dryRun: true });
  } catch (error) {
    toast(explain(error));
    return refused?.();
  }
  const choice = await preview('Split into two games?', [
    plan.warnings?.includes('split_folder') ? el('p', { className: 'warn' }, icon('exclamation-triangle'), ' Both games share a folder. Do these files belong together?') : null,
    plan.newEntry.title === plan.entry.title ? el('p', { className: 'warn' }, 'Both games will have the same title.') : null,
    outcome(plan.entry),
    outcome(plan.newEntry, 'New'),
    el('p', { className: 'muted' }, 'The new game starts without screenshots and description.'),
  ], [['split', 'Split', 'primary']]);
  if (choice !== 'split') return;
  await write(() => call('splitGame', entry.entryId, body), (answer) => `Split off ${quoted(answer.newEntry.title)}`);
}

// `done(entry)` is told when the window closes after a change, with the game it showed last.
export function openCuration(game, done) {
  const window_ = sheet('Title and versions');
  const heading = window_.dialog.querySelector('h1'); // the game's title, once read
  const generation = state.generation;
  let entryId = game.entryId;
  let shown; // the game as last read
  let changed = false;
  let last = null; // the change just made, to undo it at once
  let note = '';
  let picking = null; // the ticked files while splitting
  let reading = 0;
  let job = null; // a fetch under way
  let fetched = null; // how the last one ended

  window_.dialog.addEventListener('close', () => {
    // Not when the window closed because the page was left.
    if (changed && generation === state.generation) done(shown);
  });

  async function load() {
    const mine = ++reading;
    window_.body.replaceChildren(spinner('Reading the game.'));
    try {
      const entry = await call('curationGame', entryId);
      // The history is extra: without it the rest still works.
      const edits = await call('curationEdits', { entryId: entry.entryId, limit: 20 }).catch(() => null);
      if (mine !== reading) return;
      // The id of a game that was added to another answers with that one.
      if (entry.entryId !== entryId) note = `This game was added to ${quoted(entry.title)}.`;
      entryId = entry.entryId;
      shown = entry;
      picking = null;
      // A fetch may be running, started from here or elsewhere.
      if (state.features.gameRefresh && !job) {
        const running = fetches.get(entryId) ?? await call('gameRefresh', entryId)
          .then((now) => (now?.phase === 'running' ? follow(entry, now) : null)).catch(() => null);
        if (mine !== reading) return;
        if (running) watch(running);
      }
      render(entry, edits);
    } catch (error) {
      if (mine !== reading || error.dropped) return;
      window_.body.replaceChildren(failed(`The game could not be read. Nothing was changed. ${REFUSED[error.code] ?? error.message}`, load));
    }
  }

  // Makes one change, keeps what to undo, and reads the game again whatever happened. `told(answer)` adds lines about
  // the change; `refusal(error)` may show a refusal itself and then returns nothing.
  async function write(request, said, { told, offer, preference, refusal = explain } = {}) {
    note = '';
    last = null;
    fetched = null;
    let made = false;
    try {
      const answer = await request();
      made = true;
      changed = true;
      entryId = answer.entry.entryId;
      shown = answer.entry;
      last = { text: said(answer), batchId: answer.batchId, more: told?.(answer), offer, preference };
    } catch (error) {
      if (!error.status) changed = true;
      const message = refusal(error);
      if (message) toast(message);
    }
    load();
    return made;
  }

  const undo = (batchId, preference) => write(() => call('undoCuration', batchId), () => 'Change undone', {
    refusal: (error) => (preference && error.code === 'changed_since' ? CHOSEN_SINCE : explain(error)),
  }).then((made) => {
    if (made) last = null; // there is no undo of an undo
  });

  // ---- Fetching --------------------------------------------------------

  let drawFetch = () => {};

  function watch(running) {
    job = running;
    job.watch = () => drawFetch();
    job.finished = (now) => {
      job = null;
      fetched = now;
      if (window_.dialog.isConnected) {
        changed = true;
        last = null;
        load();
      } else {
        libraryChanged();
        toast(now.phase === 'done' ? `New data for ${quoted(shown.title)} fetched.` : `Not everything for ${quoted(shown.title)} could be fetched.`);
      }
    };
  }

  async function fetchNow(entry, replaceCover) {
    fetched = null;
    try {
      const now = await call('refreshGame', entry.entryId, { replaceCover });
      watch(follow(entry, now?.phase ? now : { phase: 'running', results: [] }));
    } catch (error) {
      // Without a status nobody knows whether it started: reading again shows it.
      if (!error.status) return load();
      toast(`Nothing was fetched. ${REFRESH_REFUSED[error.code] ?? REFUSED[error.code] ?? error.message}`);
      if (error.code === 'not_found') return load();
    }
    drawFetch();
  }

  async function checkAgain(entry) {
    const now = await call('gameRefresh', entry.entryId);
    fetched = null;
    watch(follow(entry, now));
    drawFetch();
  }

  // The button, or how the fetch is going. `replace` is the start value of "Replace the cover".
  function fetchBox(entry, off, replace) {
    const box = el('div', { className: 'fetch' });
    drawFetch = () => {
      const now = job?.now ?? fetched;
      const results = (now?.results ?? []).map(({ data, result }) => {
        const [picture, words, kind] = RESULTS[result] ?? ['info-circle', result];
        return el('p', { className: kind ?? 'muted' }, icon(picture), ` ${KINDS[data] ?? data}: ${words}`);
      });
      const cover = el('input', { type: 'checkbox', checked: replace, ...off });
      box.replaceChildren(...[
        now?.phase === 'failed' ? el('p', { className: 'error', role: 'alert' }, `The fetch failed. ${now.detail ?? ''}`) : null,
        now?.phase === 'unknown' ? el('p', { className: 'error', role: 'alert' }, `How the fetch went could not be read. (${now.detail})`) : null,
        ...results,
        now?.results?.some((item) => item.data === 'info' && item.result === 'no_match') ? button('Choose the game', () => nameGame(entry), off) : null,
        job ? spinner('Fetching. A video can take minutes.')
          : now?.phase === 'unknown' ? button('Check again', () => checkAgain(entry))
            : el('div', { className: 'fetch-start' },
              button([icon('cloud-download'), ' Fetch now'], () => fetchNow(entry, cover.checked), off),
              el('label', {}, cover, ' Replace the cover, also one you chose. This cannot be undone.')),
      ].filter(Boolean));
    };
    drawFetch();
    return box;
  }

  // ---- Title -----------------------------------------------------------

  const retitle = (entry, name) => write(() => call('retitleGame', entry.entryId, { name, rev: entry.rev }),
    () => 'Title changed');

  async function changeTitle(entry) {
    const values = await form('Change title', [{ id: 'name', label: 'Title', value: entry.title, type: 'text', maxLength: 120 }], 'Change title',
      'Only the title in the lists changes. The file keeps its name.');
    const name = values?.name.trim();
    if (name && name !== entry.title) await retitle(entry, name);
  }

  // ---- Preferred version -----------------------------------------------

  // `file` null takes the choice back. One change per call, so never together with the title.
  const prefer = (entry, file) => write(() => call('preferVersion', entry.entryId, { preferredFile: file?.fileId ?? null, rev: entry.rev }),
    () => (file ? 'Preferred version saved' : 'No preferred version any more'), {
      preference: true,
      told: (answer) => (answer.warnings ?? []).filter((code) => PREFERENCE_WARNINGS[code])
        .map((code) => el('p', { className: 'warn' }, icon('exclamation-triangle'), ` ${PREFERENCE_WARNINGS[code]}`)),
    });

  const preference = (entry, file, off) => (file.preferred
    ? button('No preference', () => prefer(entry, null), off)
    : button('Start by default', () => prefer(entry, file), off));

  // ---- ScreenScraper.fr ------------------------------------------------

  // There is no search over the API, so the address of the game's page is what the user brings.
  async function nameGame(entry, typed = '', wrong = '') {
    const values = await form('Which game is this?',
      [{ id: 'url', label: "Address of the game's page", value: typed, type: 'text', maxLength: 300 }], 'Save', [
        wrong ? el('span', { className: 'warn', role: 'alert' }, wrong, el('br')) : null,
        'Open the game on screenscraper.fr and copy the address. ',
        el('button', { type: 'button', className: 'link', onclick: () => window.mister.openLink(SCREENSCRAPER) },
          'Open screenscraper.fr ', icon('box-arrow-up-right')),
      ]);
    const url = values?.url.trim();
    if (!url) return;
    let refused = false;
    await write(() => call('setGameReference', entry.entryId, { url, rev: entry.rev }), () => 'ScreenScraper game saved', {
      told: (answer) => [
        answer.warnings?.includes('platform_mismatch')
          ? el('p', { className: 'warn' }, icon('exclamation-triangle'), ` This game is listed for another platform than ${entry.systemName} on ScreenScraper.`) : null,
        ...(state.features.gameRefresh
          ? [el('p', { className: 'muted' }, icon('clock'), ' Nothing is fetched yet. Fetch now, or it arrives when you next look at the game on the MiSTer.')]
          : AFTER_SAVING.map(([picture, text]) => el('p', { className: 'muted' }, icon(picture), ` ${text}`))),
      ],
      offer: state.features.gameRefresh,
      refusal: (error) => {
        if (error.code !== 'invalid_request') return explain(error);
        refused = true;
      },
    });
    if (refused) await nameGame(entry, url, WRONG_ADDRESS);
  }

  const unname = (entry) => write(() => call('removeGameReference', entry.entryId, { rev: entry.rev }),
    () => 'ScreenScraper game removed', {
      told: () => el('p', { className: 'muted' }, icon('clock'), ' The MiSTer looks the game up by its title again, when you next look at it there.'),
    });

  function reference(entry, off, fetcher) {
    const ref = entry.refs?.find((item) => item.source === 'screenscraper');
    return el('section', {},
      el('div', { className: 'section-head' }, el('h2', {}, 'ScreenScraper game'),
        ref ? button('Change', () => nameGame(entry, ref.url), off) : null,
        ref ? button('Remove', () => unname(entry), off) : null),
      ref
        ? el('button', { type: 'button', className: 'link', title: ref.url, onclick: () => window.mister.openLink(ref.url) },
          `Game ${ref.gameId}, platform ${ref.platformId} `, icon('box-arrow-up-right'))
        : [el('p', { className: 'muted' }, 'Wrong or missing information, video or cover? Say which game this is.'),
          el('button', { type: 'button', ...off, onclick: () => nameGame(entry) }, icon('link-45deg'), ' Choose the game')],
      fetcher);
  }

  // ---- Adding another game ---------------------------------------------

  function chooseGame(entry) {
    const chooser = sheet(`Add another game to ${quoted(entry.title)}`);
    chooser.dialog.classList.add('wide');
    const results = el('div');
    let asked = 0;
    let delay;

    async function search() {
      const q = input.value.trim();
      const mine = ++asked;
      if (!q) return results.replaceChildren();
      results.replaceChildren(spinner('Searching.'));
      try {
        const page = await call('games', { system: entry.systemId, q, limit: 30 });
        if (mine !== asked) return;
        const others = page.items.filter((item) => item.entryId && item.entryId !== entry.entryId);
        results.replaceChildren(...(others.length
          ? others.map((item) => el('div', { className: 'lost' },
            el('div', { className: 'lost-about' }, el('span', {}, item.title),
              el('span', { className: 'muted' }, [item.year, item.versionCount > 1 ? `${item.versionCount} versions` : ''].filter(Boolean).join(' · '))),
            button('Choose', async () => { if (await merge(entry.entryId, item.entryId, write)) chooser.close(); })))
          : [el('p', { className: 'muted' }, `No other ${entry.systemName} game found.`)]),
        page.total > page.items.length ? el('p', { className: 'muted' }, 'More games match. Type more of the title.') : '');
      } catch (error) {
        if (mine === asked && !error.dropped) results.replaceChildren(failed(`The games could not be read. (${error.message})`, search));
      }
    }

    const input = el('input', {
      type: 'search', placeholder: `Search ${entry.systemName}`, ariaLabel: `Search ${entry.systemName}`, maxLength: 100, spellcheck: false,
      oninput: () => { clearTimeout(delay); delay = setTimeout(search, 300); },
    });
    chooser.dialog.addEventListener('close', () => clearTimeout(delay));
    chooser.body.append(el('div', { className: 'form' }, input), results);
    input.focus();
  }

  // ---- The window ------------------------------------------------------

  const described = (edit) => {
    if (edit.kind === 'rename') return `Title changed from ${edit.before ? quoted(edit.before) : 'the original'} to ${edit.after ? quoted(edit.after) : 'the original'}`;
    if (edit.kind === 'preferred') return `Preferred version changed from ${edit.before || 'no preference'} to ${edit.after || 'no preference'}`;
    if (edit.kind === 'reference') return `ScreenScraper game changed from ${named(edit.before)} to ${named(edit.after)}`;
    if (edit.kind === 'merge') return edit.entryId === entryId ? 'Another game was added' : 'This game was added to another';
    return edit.entryId === entryId ? 'Files were split off' : 'Split off from another game';
  };

  function render(entry, edits) {
    const off = state.control ? {} : { disabled: true };
    const again = () => render(entry, edits);
    heading.textContent = entry.title;

    const splitButton = button([icon('scissors'), ' Split off'], () => split(entry, [...picking], write, { refused: load }), { className: 'primary', disabled: true });
    const tick = (file) => (picking ? el('input', {
      type: 'checkbox', ariaLabel: file.fileName,
      onchange: (event) => {
        if (event.target.checked) picking.add(file.fileId);
        else picking.delete(file.fileId);
        splitButton.disabled = !picking.size || picking.size === entry.files.length; // one file has to stay
      },
    }) : null);

    // Only where there is something to choose between, and a MiSTer that takes the choice.
    const choice = state.features.preferredVersion && entry.files.length > 1 && !picking;

    const versions = el('section', {},
      el('div', { className: 'section-head' },
        el('h2', {}, picking ? 'Which ones are another game?' : entry.files.length === 1 ? '1 version' : `${entry.files.length} versions`),
        entry.files.length > 1 && !picking
          ? button([icon('scissors'), ' Split'], () => { picking = new Set(); again(); window_.body.querySelector('input')?.focus(); }, off) : null),
      choice && !entry.files.some((file) => file.preferred)
        ? el('p', { className: 'muted' }, 'No preference: the MiSTer starts the version played last, or asks.') : null,
      entry.files.map((file) => version(file, '', tick(file), choice ? preference(entry, file, off) : null)),
      picking
        ? el('div', { className: 'actions end' }, button('Cancel', () => { picking = null; again(); }), splitButton)
        : el('button', { type: 'button', className: 'add-version', ...off, onclick: () => chooseGame(entry) }, icon('plus-lg'), ' Add another game'));

    window_.body.replaceChildren(...[
      el('div', { className: 'game-line' }, tag(entry.systemName),
        button([icon('pencil'), ' Change title'], () => changeTitle(entry), off),
        entry.name ? button('Use the original title', () => retitle(entry, null), off) : null),
      note ? el('p', { className: 'warn' }, note) : null,
      state.control ? null : el('p', { className: 'warn' }, 'Read only. Switch on "Allow control" on the MiSTer.'),
      last ? el('div', { className: 'done', role: 'status' }, icon('check-circle-fill'), el('span', {}, last.text),
        last.batchId ? button([icon('arrow-counterclockwise'), ' Undo'], () => undo(last.batchId, last.preference), off) : null) : null,
      last?.more ? el('div', {}, last.more) : null,
      // Right after a game was named, the fetch is offered here, with the cover to be replaced.
      last?.offer ? fetchBox(entry, off, true) : null,
      versions,
      state.features.gameReference && !picking ? reference(entry, off, state.features.gameRefresh && !last?.offer ? fetchBox(entry, off, false) : null) : null,
      edits?.items.length && !picking ? el('details', {}, el('summary', { className: 'muted' }, `History (${edits.items.length})`),
        edits.items.map((edit) => el('div', { className: 'lost' },
          el('div', { className: 'lost-about' }, el('span', {}, described(edit)), el('span', { className: 'muted' }, when(edit.at))),
          edit.undone ? el('span', { className: 'muted' }, 'Undone') : button('Undo', async () => {
            if (await confirm('Undo this change?', `${described(edit)}, ${when(edit.at)}.`, 'Undo', 'primary')) await undo(edit.batchId, edit.kind === 'preferred');
          }, off)))) : null,
    ].filter(Boolean));
  }

  load();
}
