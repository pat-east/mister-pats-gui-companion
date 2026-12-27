// Tiles, grids and page heads: what the tabs are built from.
import { call, el, failed, icon, skeletonTiles, spinner } from './dom.js';
import { state } from './state.js';
import { systemIcon } from './system-icons.js';

export const view = document.querySelector('#view');
export const PAGE = 60;

export function cover(game, size = 'home') {
  const box = el('span', { className: 'cover' }, icon('controller'));
  const img = el('img', {
    alt: '',
    loading: 'lazy',
    src: `art://game/?${new URLSearchParams({ s: game.systemId, g: game.gameId, size, r: state.artRevision })}`,
    onload: () => box.classList.remove('loading'),
    onerror: () => { box.classList.remove('loading'); img.remove(); }, // no cover on the card: the icon stays
  });
  box.classList.add('loading');
  box.append(img);
  if (game.favorite) box.append(el('span', { className: 'fav' }, icon('star-fill')));
  return box;
}

export const tile = (picture, name, sub, onclick) =>
  el('button', { className: 'tile', type: 'button', onclick },
    picture, el('span', { className: 'name', title: name }, name), el('span', { className: 'sub' }, sub ?? ''));

export const gameTile = (game) => {
  const picture = cover(game);
  const node = tile(picture, game.title, game.systemName ?? game.year, () => state.openGame(game));
  // For the keys that act on the focused game.
  node.game = game;
  node.markFavorite = (on) => {
    picture.querySelector('.fav')?.remove();
    if (on) picture.append(el('span', { className: 'fav' }, icon('star-fill')));
  };
  return node;
};
export const systemTile = (system, sub, onclick) => {
  const source = systemIcon(system.name);
  const picture = source ? el('img', { alt: '', src: source }) : icon('controller');
  return tile(el('span', { className: 'cover' }, picture), system.name, sub, onclick);
};
// A user's list has the icon chosen in the GUI, drawn by the MiSTer.
export const listTile = (list, onclick) => {
  const picture = list.builtIn || !list.icon
    ? icon({ favorites: 'star', recent: 'clock-history' }[list.id] ?? 'bookmarks')
    : el('img', { className: 'glyph', alt: '', src: `art://icon/?${new URLSearchParams({ n: list.icon })}` });
  return tile(el('span', { className: 'cover' }, picture), list.name, `${list.count} games`, onclick);
};

// Title and placeholders at once, the content when it is there. A slower answer of a page left behind is ignored.
export async function loadPage({ title, text, skeleton, load, render }) {
  const generation = state.generation;
  view.replaceChildren(pageHead(title).head, spinner(text), skeleton);
  try {
    const result = await load();
    if (generation === state.generation) render(result);
  } catch (error) {
    if (generation === state.generation) view.replaceChildren(pageHead(title).head, failed(error.message, state.refresh));
  }
}

// Favorites through the search: the playlist route needs about 10 s for 200 favorites, this one under 1 s.
export async function gamesOfList(playlistId, query) {
  if (playlistId === 'favorites') return call('games', { favorite: true, ...query });
  return (await call('playlist', playlistId, query)).games;
}

// A grid that loads the next page when its end comes into view. `load(offset)` returns a GamePage.
export function pagedGrid(load, onTotal) {
  const grid = el('div', { className: 'grid' });
  const status = el('div');
  const more = el('button', { className: 'more', type: 'button', hidden: true }, 'Load more');
  const wrap = el('div', {}, status, grid, more);
  let offset = 0;
  let busy = false;
  const next = async () => {
    if (busy) return;
    busy = true;
    more.hidden = true;
    const placeholders = skeletonTiles(offset ? 6 : 18);
    status.replaceChildren(...(offset ? [] : [spinner('Loading games.')]));
    grid.append(...placeholders);
    try {
      const page = await load(offset);
      status.replaceChildren();
      for (const node of placeholders) node.remove();
      offset += page.items.length;
      grid.append(...page.items.map(gameTile));
      onTotal?.(page);
      more.hidden = offset >= page.total || page.items.length === 0;
      if (page.total === 0) grid.replaceChildren(el('p', { className: 'muted' }, 'No games here.'));
    } catch (error) {
      for (const node of placeholders) node.remove();
      if (!error.dropped) status.replaceChildren(failed(error.message, next));
    } finally {
      busy = false;
    }
  };
  more.addEventListener('click', next);
  new IntersectionObserver(([entry]) => entry.isIntersecting && !more.hidden && offset > 0 && next(), { rootMargin: '400px' }).observe(more);
  next();
  return wrap;
}

export function pageHead(title, search, back) {
  const count = el('span', { className: 'count' });
  const name = el('div', { className: 'page-title' },
    back ? el('button', { type: 'button', onclick: back }, icon('chevron-left'), ' Back') : null, el('h1', {}, title));
  return { head: el('div', { className: 'page-head' }, name, search, count), count };
}

// Title, a search field, and either the list itself (`content`) or what the search found.
// `find(q, offset)` returns a GamePage.
export function searchPage({ title, content, find, placeholder = 'Search all games', back, top }) {
  const results = el('div');
  let delay;
  let total = ''; // the list's own number, shown again when the search is cleared
  let found = '';
  let query = '';
  const paint = () => { count.textContent = query ? found : total; };
  const input = el('input', {
    type: 'search',
    id: 'search',
    placeholder,
    maxLength: 100,
    oninput: () => {
      clearTimeout(delay);
      delay = setTimeout(() => {
        const q = input.value.trim();
        query = q;
        found = '';
        content.hidden = q !== '';
        paint();
        results.replaceChildren(...(q ? [pagedGrid((offset) => find(q, offset), (page) => {
          if (q !== query) return;
          found = `${page.total}${page.more ? '+' : ''} found`;
          paint();
        })] : []));
      }, 300);
    },
  });
  const { head, count } = pageHead(title, input, back);
  view.replaceChildren(head, ...(top ? [top] : []), results, content);
  return (text) => { total = text; paint(); };
}

// A page that lists games, with a search inside that list.
export function gameList({ list, ...page }) {
  const content = el('div');
  const setTotal = searchPage({ ...page, content });
  content.append(pagedGrid(list, (result) => setTotal(`${result.total}${result.more ? '+' : ''} ${result.total === 1 ? 'game' : 'games'}`)));
}
