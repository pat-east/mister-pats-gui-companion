// Games that look like one, or like several in one (openapi.yaml, tag Curation). The MiSTer reads this from file names,
// so nothing is carried out without the preview, one suggestion at a time.
import { explain, merge, split } from './curation.js';
import { button, call, el, failed, icon, sheet, spinner, toast } from './dom.js';
import { state } from './state.js';
import { cover } from './views.js';

const PAGE = 50;

const KINDS = [['merge', 'Merge'], ['split', 'Split']];
// Why the MiSTer lists it.
const REASONS = {
  same_title: 'The same title twice',
  spelling: 'Spaces or punctuation differ',
  article: '"The" stands elsewhere',
  numerals: 'Roman and Arabic numbers',
  publishers: 'The files name different publishers. Often this is only a re-release or another port of the same game.',
  hack: 'A hack or homebrew is listed with the game.',
};

const counted = (count, dismissed) => `${count} ${dismissed ? 'dismissed ' : ''}${count === 1 ? 'suggestion' : 'suggestions'}`;
const fileList = (files) => el('ul', { className: 'muted path' }, files.map((file) => el('li', {}, file.fileName)));
// A uid is "<systemId>.<gameId>".
const picture = (game, systemId) => cover({ systemId, gameId: game.uid.slice(systemId.length + 1) });

// `changed` is told after a merge, split or dismissal.
export function openSuggestions(changed) {
  const window_ = sheet('Merge and split suggestions');
  window_.dialog.classList.add('wide');
  const filter = { kind: 'merge', system: '', dismissed: false, offset: 0 };
  let last = null; // the change just made, to undo it at once
  let reading = 0;

  const results = el('div');
  const done = el('div');

  // A new filter starts at its first page.
  function show(changes) {
    Object.assign(filter, { offset: 0 }, changes);
    for (const node of kinds) node.ariaPressed = String(node.value === filter.kind);
    dismissed.ariaPressed = String(filter.dismissed);
    results.replaceChildren(spinner('Looking for suggestions.'));
    load();
  }

  const kinds = KINDS.map(([value, label]) => el('button', { type: 'button', value, onclick: () => show({ kind: value }) }, label));
  const system = el('select', { ariaLabel: 'System', onchange: () => show({ system: system.value }) }, el('option', { value: '' }, 'All systems'));
  const dismissed = el('button', { type: 'button', onclick: () => show({ dismissed: !filter.dismissed }) }, 'Dismissed');

  // The list is computed anew on each call, and ids change with every merge and split: it is never edited here.
  async function load() {
    const mine = ++reading;
    results.inert = true; // what is shown until the answer is there may be out of date
    try {
      const page = await call('curationSuggestions', {
        kind: filter.kind, system: filter.system, dismissed: filter.dismissed || undefined, offset: filter.offset, limit: PAGE,
      });
      if (mine !== reading) return;
      // The last one of the last page is gone: show the page before.
      if (!page.items.length && filter.offset && page.total) {
        filter.offset = Math.floor((page.total - 1) / PAGE) * PAGE;
        return load();
      }
      render(page);
    } catch (error) {
      if (mine !== reading || error.dropped) return;
      const message = error.code === 'database_off'
        ? 'The MiSTer has no library database at the moment. Nothing was changed.'
        : `The suggestions could not be read. Nothing was changed. (${error.message})`;
      results.replaceChildren(failed(message, () => show({ offset: filter.offset })));
    }
    results.inert = false;
  }

  // ---- Changes ---------------------------------------------------------

  // Makes one change, keeps what to undo, and reads the list again whatever happened.
  async function write(request, said) {
    last = null;
    let made = false;
    try {
      const answer = await request();
      made = true;
      if (said) last = { text: said(answer), batchId: answer.batchId };
    } catch (error) {
      toast(explain(error));
    }
    state.artRevision++; // the same address may now show another game's cover
    changed?.();
    showDone();
    load();
    return made;
  }

  function showDone() {
    if (!last) return done.replaceChildren();
    const { text, batchId } = last; // `write` forgets `last` before it sends
    const undo = () => write(() => call('undoCuration', batchId)).then((made) => {
      if (made) toast('Change undone');
    });
    done.replaceChildren(el('div', { className: 'done', role: 'status' }, icon('check-circle-fill'), el('span', {}, text),
      batchId ? button([icon('arrow-counterclockwise'), ' Undo'], undo, { disabled: !state.control }) : null));
  }

  async function dismiss(suggestion, away) {
    try {
      await call('dismissSuggestion', suggestion.id, away);
      toast(away ? 'Dismissed. "Dismissed" brings it back.' : 'Brought back.');
    } catch (error) {
      if (error.status === 404) toast('This suggestion is gone. The list is read again.');
      else if (error.status) return toast(explain(error));
      else toast(`${error.message} The list shows whether the change was made.`);
    }
    changed?.();
    load();
  }

  // ---- The list --------------------------------------------------------

  const off = () => ({ disabled: !state.control });
  const dismissButton = (suggestion, label) => (filter.dismissed
    ? button('Bring back', () => dismiss(suggestion, false), off())
    : button(label, () => dismiss(suggestion, true), off()));

  const card = (suggestion, ...content) => el('article', { className: 'suggestion' },
    el('div', { className: 'game-line' }, el('span', { className: 'tag' }, suggestion.systemName),
      el('span', { className: 'muted' }, REASONS[suggestion.reason] ?? '')),
    suggestion.warnings?.includes('both_msu')
      ? el('p', { className: 'warn' }, icon('exclamation-triangle'), ' Both have an MSU-1 version. The two packs may have different music.') : null,
    content);

  const gameSide = (game, systemId) => el('div', { className: 'suggested-game' }, picture(game, systemId),
    el('div', {}, el('strong', {}, game.title), fileList(game.files)));

  const mergeCard = (suggestion) => {
    const [base, add] = suggestion.games;
    return card(suggestion,
      el('div', { className: 'suggested-pair' }, gameSide(base, suggestion.systemId), gameSide(add, suggestion.systemId)),
      el('div', { className: 'actions end' }, dismissButton(suggestion, 'Keep apart'),
        filter.dismissed ? null : button('Merge…', () => merge(base.entryId, add.entryId, write, { refused: load }), { className: 'primary', ...off() })));
  };

  const splitCard = (suggestion) => {
    const [game] = suggestion.games;
    return card(suggestion,
      gameSide({ ...game, files: [] }, suggestion.systemId),
      suggestion.groups.map((group) => el('div', { className: 'lost' },
        el('div', { className: 'lost-about' }, el('span', {}, group.label || 'No publisher named'),
          fileList(game.files.filter((file) => group.fileIds.includes(file.fileId)))),
        group.label && !filter.dismissed
          ? button([icon('scissors'), ' Split off…'],
            () => split(game, group.fileIds, write, { suggestedName: group.suggestedName, refused: load }), off()) : null)),
      el('div', { className: 'actions end' }, dismissButton(suggestion, 'Leave as is')));
  };

  function render(page) {
    const turn = (label, offset, disabled) => el('button', { type: 'button', disabled, onclick: () => { show({ offset }); } }, label);
    const to = filter.offset + page.items.length;
    results.replaceChildren(...[
      el('div', { className: 'section-head' }, el('h2', {}, counted(page.total, filter.dismissed))),
      state.control || !page.total ? null : el('p', { className: 'warn' }, 'Read only. Switch on "Allow control" on the MiSTer.'),
      page.total ? null : el('p', { className: 'muted' }, filter.dismissed ? 'Nothing was dismissed here.' : `Nothing to ${filter.kind} here.`),
      ...page.items.map((suggestion) => (suggestion.kind === 'merge' ? mergeCard(suggestion) : splitCard(suggestion))),
      page.total > PAGE ? el('div', { className: 'actions end pager' },
        el('span', { className: 'muted' }, `${filter.offset + 1}–${to} of ${page.total}`),
        turn('Previous', Math.max(0, filter.offset - PAGE), !filter.offset),
        turn('Next', filter.offset + PAGE, to >= page.total)) : null,
    ].filter(Boolean));
  }

  window_.body.append(el('div', { className: 'chips' }, kinds, system, dismissed), done, results);
  // The filter is extra: without the list of systems everything is shown.
  call('systems').then((systems) => system.append(...systems.items.filter((item) => !item.arcade && !item.hidden)
    .map((item) => el('option', { value: item.id }, item.name)))).catch(() => {});
  show({});
}
