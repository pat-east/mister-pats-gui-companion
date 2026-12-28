// The tabs that browse the library: Home, Favorites, Systems, Arcade and All games.
import { button, call, el, failed, icon, skeletonGrid, skeletonTiles, spinner, toast } from './dom.js';
import { state } from './state.js';
import { PAGE, view, gameList, gameTile, gamesOfList, loadPage, pageHead, pagedGrid, searchPage, systemTile } from './views.js';
import { openInstall } from './tools.js';

const findEverywhere = (q, offset) => call('games', { q, offset, limit: PAGE });

function row(title, playlistId) {
  const count = el('span', { className: 'muted' });
  const body = el('div');
  const load = async () => {
    body.replaceChildren(spinner(`Loading ${title.toLowerCase()}.`), el('div', { className: 'strip' }, skeletonTiles(8)));
    try {
      const page = await gamesOfList(playlistId, { limit: 200 });
      count.textContent = String(page.total);
      body.replaceChildren(page.items.length
        ? el('div', { className: 'strip' }, page.items.map(gameTile))
        : el('p', { className: 'muted' }, 'Nothing here yet.'));
    } catch (error) {
      if (!error.dropped) body.replaceChildren(failed(error.message, load));
    }
  };
  load();
  return el('section', {}, el('div', { className: 'row-head' }, el('h2', {}, title), count), body);
}

// All favorites, growing downwards: the next ones load when the end comes into view.
function favorites() {
  const count = el('span', { className: 'muted' });
  return el('section', {}, el('div', { className: 'row-head' }, el('h2', {}, 'Favorites'), count),
    pagedGrid((offset, limit = PAGE) => gamesOfList('favorites', { offset, limit }),
      (page) => { count.textContent = String(page.total); }, { favorites: true }));
}

export function showHome() {
  const content = el('div');
  searchPage({ title: 'Home', content, find: findEverywhere });
  content.append(row('Recently played', 'recent'), favorites()); // one row sideways, then the grid
}

const systemList = (system) => ({
  list: (offset) => call('systemGames', system.id, { offset, limit: PAGE }),
  find: (q, offset) => call('games', { system: system.id, q, offset, limit: PAGE }),
});

const addGame = (system) => el('div', { className: 'toolbar' },
  button([icon('upload'), ' Add a game'], () => openInstall(system.id), { disabled: !state.manage, title: state.manage ? '' : 'Needs "Allow managing games" on the MiSTer' }));

function showSystemGames(system, back) {
  gameList({ title: system.name, placeholder: `Search ${system.name}`, back, top: addGame(system), ...systemList(system) });
}

export const showSystems = () => loadPage({
  title: 'Systems',
  text: 'Loading systems.',
  skeleton: skeletonGrid(),
  load: () => call('systems'),
  render: ({ items }) => {
    const visible = items.filter((system) => !system.hidden && !system.arcade);
    view.replaceChildren(pageHead('Systems').head, el('div', { className: 'grid' }, visible.map((system) =>
      systemTile(system, `${system.gameCount ?? 0} ${system.gameCount === 1 ? 'game' : 'games'}${system.hasCore === false ? ', no core' : ''}`,
        () => showSystemGames(system, () => state.show('systems'))))));
  },
});

export const showArcade = () => loadPage({
  title: 'Arcade',
  text: 'Loading arcade.',
  skeleton: skeletonGrid(),
  load: () => call('systems'),
  render: renderArcade,
});

function renderArcade({ items }) {
  const arcade = items.filter((system) => system.arcade && !system.hidden);
  if (!arcade.length) {
    view.replaceChildren(pageHead('Arcade').head, el('p', { className: 'muted' }, 'No arcade games on this MiSTer.'));
    return;
  }
  const select = (selected) => {
    const chips = el('div', { className: 'chips', hidden: arcade.length < 2 }, arcade.map((system) =>
      el('button', { type: 'button', ariaPressed: String(system === selected), onclick: () => select(system) }, system.name)));
    gameList({ title: 'Arcade', placeholder: `Search ${selected.name}`, top: chips, ...systemList(selected) });
  };
  select(arcade[0]);
}

// ---- All games, with the GUI's filters ---------------------------------

const FILTERS = [['genre', 'Genre'], ['players', 'Players'], ['decade', 'Decade'], ['developer', 'Developer'], ['publisher', 'Publisher'], ['rating', 'Rating']];
const chosen = {}; // kept while the app runs, so coming back shows the same list
let sort = '';

export function showGames() {
  const filtered = () => Object.fromEntries(Object.entries(chosen).filter(([, value]) => value));
  const query = (extra) => ({ ...filtered(), sort: sort || undefined, ...extra });

  const selects = FILTERS.map(([field, label]) => {
    const select = el('select', { ariaLabel: label }, el('option', { value: '' }, label));
    if (chosen[field]) select.append(el('option', { value: chosen[field] }, chosen[field]));
    select.value = chosen[field] ?? '';
    // The values are read the first time the list is opened.
    let loaded = false;
    const fill = async () => {
      if (loaded) return;
      loaded = true;
      try {
        const { items } = await call('filterValues', field);
        const current = select.value;
        select.replaceChildren(el('option', { value: '' }, label), ...items.map(({ value, games }) => el('option', { value }, `${value} (${games})`)));
        select.value = current;
      } catch (error) {
        loaded = false;
        toast(error.message);
      }
    };
    select.addEventListener('focus', fill);
    select.addEventListener('mousedown', fill);
    select.addEventListener('change', () => { chosen[field] = select.value; showGames(); });
    return select;
  });

  const order = el('select', { ariaLabel: 'Sort by' }, [['', 'By name'], ['year', 'By year'], ['rating', 'By rating']].map(([value, label]) => el('option', { value }, label)));
  order.value = sort;
  order.addEventListener('change', () => { sort = order.value; showGames(); });

  const random = button([icon('shuffle'), ' Random game'], async () => state.openGame(await call('randomGame', filtered())));
  const clear = el('button', {
    type: 'button',
    hidden: !Object.keys(filtered()).length,
    onclick: () => { for (const key of Object.keys(chosen)) delete chosen[key]; showGames(); },
  }, 'Clear filters');

  gameList({
    title: 'All games',
    top: el('div', { className: 'toolbar' }, selects, order, clear, random),
    list: (offset) => call('games', query({ offset, limit: PAGE })),
    find: (q, offset) => call('games', query({ q, offset, limit: PAGE })),
  });
}
