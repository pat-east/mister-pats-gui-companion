// The tabs that browse the library: Home, Favorites, Systems, Arcade and All games.
import { button, call, el, failed, icon, skeletonGrid, skeletonTiles, spinner, toast } from './dom.js';
import { state } from './state.js';
import { PAGE, view, gameList, gameTile, gamesOfList, loadPage, pageHead, pagedGrid, searchPage, systemTile } from './views.js';
import { openInstall } from './tools.js';
import { FILTERS, watchFilters } from './filters.js';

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
  const section = el('section', { className: 'reloads' }, el('div', { className: 'row-head' }, el('h2', {}, title), count), body);
  section.reload = load;
  return section;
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
  let typed = ''; // stays when the chips switch the system
  const select = (selected) => {
    const chips = el('div', { className: 'chips', hidden: arcade.length < 2 }, arcade.map((system) =>
      el('button', { type: 'button', ariaPressed: String(system === selected), onclick: () => select(system) }, system.name)));
    gameList({ title: 'Arcade', placeholder: `Search ${selected.name}`, top: chips, typed, onType: (text) => { typed = text; }, ...systemList(selected) });
  };
  select(arcade[0]);
}

// ---- All games, with the GUI's filters ---------------------------------

const chosen = {}; // kept while the app runs, so coming back shows the same list
let sort = '';
let typed = ''; // the search of All games
let filtersOpen = false;

export function showGames() {
  const filtered = () => Object.fromEntries(Object.entries(chosen).filter(([, value]) => value));
  const canSort = state.features.sortGames; // an older GUI would ignore the choice
  const query = (extra) => ({ ...filtered(), sort: (canSort && sort) || undefined, ...extra });

  // The system comes first. Its choices are the MiSTer's systems, not values from the game facts.
  const fields = [['system', 'System'], ...FILTERS];
  const selects = fields.map(([field, label]) => {
    const select = el('select', { ariaLabel: label });
    select.addEventListener('change', () => { chosen[field] = select.value; showGames(); });
    return select;
  });
  const status = el('span', { className: 'filter-status muted', role: 'status' });
  const [systemSelect, ...factSelects] = selects;
  const everySystem = () => el('option', { value: '' }, 'All systems');
  systemSelect.replaceChildren(everySystem(), ...(chosen.system ? [el('option', { value: chosen.system }, chosen.system)] : []));
  systemSelect.value = chosen.system ?? '';
  const readSystems = async () => {
    try {
      const { items } = await call('systems');
      systemSelect.replaceChildren(everySystem(), ...items.filter((system) => !system.hidden)
        .map((system) => el('option', { value: system.id }, `${system.name} (${system.gameCount ?? 0})`)));
      systemSelect.value = chosen.system ?? '';
    } catch (error) {
      if (!error.dropped) toast(`The systems could not be read. ${error.message}`);
    }
  };

  // A filter without values yet says so and cannot be opened.
  const paintFilters = ({ values, missing, total, error }) => {
    FILTERS.forEach(([field], index) => {
      const select = factSelects[index];
      const items = values[field];
      const waiting = !items && !error;
      const options = [['', waiting ? 'Loading…' : 'No filter'],
        // The counts are those of the whole library, so they would mislead within one system.
        ...(items ?? []).map(({ value, games }) => [value, chosen.system ? value : `${value} (${games})`])];
      if (chosen[field] && !options.some(([value]) => value === chosen[field])) options.push([chosen[field], chosen[field]]);
      const same = select.options.length === options.length && options.every(([value, text], i) => select.options[i].value === value && select.options[i].text === text);
      if (!same) select.replaceChildren(...options.map(([value, text]) => el('option', { value }, text)));
      select.value = chosen[field] ?? '';
      select.disabled = waiting;
    });
    if (error && missing) status.replaceChildren(`Filters could not be loaded: ${error} `, button('Try again', () => watchFilters(paintFilters)));
    else if (missing) status.replaceChildren(el('span', { className: 'spinner' }), ` Loading filters, ${total - missing} of ${total} ready`);
    else status.replaceChildren();
  };

  const order = el('select', { ariaLabel: 'Sort by', hidden: !canSort }, [['', 'By name'], ['year', 'By year'], ['rating', 'By rating']].map(([value, label]) => el('option', { value }, label)));
  order.value = sort;
  order.addEventListener('change', () => { sort = order.value; showGames(); });

  const random = button([icon('shuffle'), ' Random game'], async () => {
    toast('Choosing a game.'); // can take several seconds
    state.openGame(await call('randomGame', filtered()));
  });
  const clear = el('button', {
    type: 'button',
    hidden: !Object.keys(filtered()).length,
    onclick: () => { for (const key of Object.keys(chosen)) delete chosen[key]; showGames(); },
  }, 'Clear filters');

  // Seven filters take room: they unfold on demand, the button says how many are set.
  const active = Object.keys(filtered()).length;
  const panel = el('div', { id: 'filters', className: 'toolbar filters', hidden: !filtersOpen },
    fields.map(([field, label], index) => {
      // A set filter shows a cross where the arrow was; it takes the filter away.
      const reset = chosen[field] ? el('button', {
        type: 'button',
        className: 'reset',
        ariaLabel: `Reset ${label} filter`,
        title: `Reset ${label} filter`,
        onclick: () => {
          delete chosen[field];
          showGames();
          view.querySelector(`#filters select[aria-label="${label}"]`)?.focus();
        },
      }, icon('x-lg')) : null;
      selects[index].classList.toggle('set', Boolean(reset));
      return el('div', { className: 'filter' }, el('span', { className: 'muted' }, label), el('div', { className: 'control' }, selects[index], reset));
    }));
  const toggle = el('button', { type: 'button', className: 'filters-toggle', onclick: () => showFilters(panel.hidden) });
  const showFilters = (open) => {
    filtersOpen = open;
    panel.hidden = !open;
    toggle.ariaExpanded = String(open);
    toggle.replaceChildren(icon('funnel'), active ? ` Filters (${active}) ` : ' Filters ', icon(open ? 'chevron-up' : 'chevron-down'));
  };
  showFilters(filtersOpen);

  gameList({
    title: 'All games',
    beside: toggle,
    typed,
    onType: (text) => { typed = text; },
    top: el('div', {}, panel, el('div', { className: 'toolbar' }, order, clear, random, status)),
    list: (offset) => call('games', query({ offset, limit: PAGE })),
    find: (q, offset) => call('games', query({ q, offset, limit: PAGE })),
  });
  readSystems(); // after the list, which is asked for first
  watchFilters(paintFilters);
}
