// Playlists: the built-in ones and the user's own, which can be made, changed and filled here.
import { button, call, confirm, el, failed, form, icon, sheet, skeletonGrid, spinner, toast } from './dom.js';
import { state } from './state.js';
import { PAGE, view, gameList, gamesOfList, listTile, loadPage, onHoldX, pageHead, sameGame } from './views.js';

const needsControl = () => (state.control ? {} : { disabled: true, title: 'Needs "Allow control" on the MiSTer' });

// The search rule of the GUI and the API: every word typed starts a word of the title or the system's name.
function matches(game, q) {
  const split = (text) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const words = split(`${game.title} ${game.systemName ?? ''}`);
  return split(q).every((typed) => words.some((word) => word.startsWith(typed)));
}

async function allGames(playlistId) {
  const items = [];
  let total = 1;
  while (items.length < total) {
    const page = await gamesOfList(playlistId, { offset: items.length, limit: 200 });
    if (!page.items.length) break;
    items.push(...page.items);
    total = page.total;
  }
  return items;
}

// The API has no search inside a playlist, so the app reads the whole list once and looks through it.
function findInPlaylist(playlistId) {
  let all;
  const find = async (q, offset) => {
    all ??= allGames(playlistId).catch((error) => { all = undefined; throw error; });
    const found = (await all).filter((game) => matches(game, q));
    return { items: found.slice(offset, offset + PAGE), total: found.length };
  };
  find.forget = (gone) => { all = all?.then((games) => games.filter((game) => !sameGame(game, gone))); };
  find.reset = () => { all = undefined; };
  return find;
}

function showPlaylist(list) {
  const own = !list.builtIn;
  const find = list.id === 'favorites' ? (q, offset) => call('games', { favorite: true, q, offset, limit: PAGE }) : findInPlaylist(list.id);
  const takeOut = async (game) => {
    await call('setInPlaylist', list.id, game.systemId, game.gameId, false);
    find.forget(game);
    for (const grid of view.querySelectorAll('.game-list')) grid.drop(game);
    toast(`${game.title} is out of ${list.name}.`);
  };
  takeOut.listName = list.name; // for the game dialog's menu
  onHoldX(own ? takeOut : null);
  view.resetSearch = find.reset;
  gameList({
    title: list.name,
    placeholder: `Search ${list.name}`,
    back: list.id === state.tab ? null : () => state.show(state.tab),
    top: own ? el('div', { className: 'toolbar' },
      button([icon('pencil'), ' Rename or change icon'], () => editPlaylist(list), needsControl()),
      button([icon('list-check'), ' Add games from titles'], () => addFromTitles(list), needsControl()),
      button([icon('trash'), ' Delete playlist'], async () => {
        if (!(await confirm(`Delete "${list.name}"?`, 'The list is deleted on the MiSTer. The games stay.', 'Delete'))) return;
        await call('deletePlaylist', list.id);
        state.show('playlists');
      }, { className: 'danger', ...needsControl() })) : null,
    list: (offset, limit = PAGE) => gamesOfList(list.id, { offset, limit }),
    favorites: list.id === 'favorites',
    find,
  });
}

export const showFavorites = () => showPlaylist({ id: 'favorites', name: 'Favorites', builtIn: true });

async function iconField(value) {
  const { items } = await call('icons');
  // 'images' is the GUI's default for a new list.
  return { id: 'icon', label: 'Icon', value: value ?? 'images', icons: items.filter((item) => item.playlist !== false).map((item) => item.name) };
}

async function editPlaylist(list) {
  const values = await form('Change playlist', [{ id: 'name', label: 'Name', value: list.name, type: 'text' }, await iconField(list.icon)]);
  if (!values?.name.trim()) return;
  const changed = await call('updatePlaylist', list.id, { name: values.name.trim(), icon: values.icon });
  showPlaylist({ ...list, ...changed, name: values.name.trim(), icon: values.icon });
}

export async function createPlaylist(games) {
  const values = await form('New playlist', [{ id: 'name', label: 'Name', type: 'text' }, await iconField()], 'Create');
  if (!values?.name.trim()) return null;
  return call('createPlaylist', values.name.trim(), values.icon, games);
}

// Type or paste titles, see what the library has for each, and put the chosen games into a list.
// Without `list` a new playlist is made.
function addFromTitles(list) {
  const input = el('textarea', { rows: 8, placeholder: 'One title per line, at most 50', spellcheck: false });
  const results = el('div');
  const window_ = sheet(list ? `Add games to ${list.name}` : 'New playlist from titles', el('p', { className: 'muted' }, 'The MiSTer looks up every title in your library.'), input);
  const search = button([icon('search'), ' Find these games'], async () => {
    const titles = input.value.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 50);
    if (!titles.length) return;
    results.replaceChildren(spinner('Looking up titles.'));
    let items;
    try {
      ({ items } = await call('resolve', titles));
    } catch (error) {
      results.replaceChildren(failed(error.message, () => search.click()));
      return;
    }
    const picks = items.map((item) => {
      if (!item.matches.length) return { node: el('div', { className: 'pick' }, el('span', {}, item.title), el('span', { className: 'muted' }, 'Not in your library')) };
      const select = el('select', { ariaLabel: item.title }, el('option', { value: '' }, 'Leave out'),
        item.matches.map((game, index) => el('option', { value: String(index) }, `${game.title} (${game.systemName})`)));
      select.value = '0';
      return {
        node: el('div', { className: 'pick' }, el('span', {}, item.title), select),
        game: () => (select.value === '' ? null : item.matches[Number(select.value)]),
      };
    });
    const save = button(list ? 'Add to this playlist' : 'Create playlist', async () => {
      const games = picks.map((pick) => pick.game?.()).filter(Boolean).map(({ systemId, gameId }) => ({ systemId, gameId }));
      if (!games.length) return toast('No games chosen.');
      if (list) await call('addToPlaylist', list.id, games);
      else if (!(await createPlaylist(games))) return;
      window_.close();
      if (list) showPlaylist(list);
      else state.show('playlists');
    }, { className: 'primary' });
    results.replaceChildren(...picks.map((pick) => pick.node), el('div', { className: 'actions end' }, save));
  });
  window_.body.append(el('div', { className: 'actions' }, search), results);
}

export const showPlaylists = () => loadPage({
  title: 'Playlists',
  text: 'Loading playlists.',
  skeleton: skeletonGrid(6),
  load: () => call('playlists'),
  render: ({ items }) => {
    onHoldX(null);
    view.replaceChildren(pageHead('Playlists').head,
      el('div', { className: 'toolbar' },
        button([icon('plus-lg'), ' New playlist'], async () => { if (await createPlaylist()) state.show('playlists'); }, needsControl()),
        button([icon('list-check'), ' New from a list of titles'], () => addFromTitles(), needsControl())),
      el('div', { className: 'grid' }, items.map((list) => listTile(list, () => showPlaylist(list)))));
  },
});
