// The running game: a view over the whole window, which shrinks to a card in the bottom left corner.
// What runs comes from /status; the facts about a game in the library are added when they arrive.
import { achievementRow, act, button, call, confirm, el, failed, icon, sheet, spinner, toast } from './dom.js';
import { chip, choosePlaylist, starButton } from './game.js';
import { otherGame } from './ra-match.js';
import { closeRemote } from './remote.js';
import { state } from './state.js';
import { systemIcon } from './system-icons.js';
import { cover } from './views.js';

const panel = document.querySelector('#playing');
const shell = document.querySelector('#shell');
const bar = document.querySelector('#now-playing');
const footer = bar.parentElement;

const SEARCH_TRIES = 10; // the MiSTer asks RetroAchievements in the background

let now = null; // {key, core, detail, problem, loading}
let small = false;

export const fullView = () => (panel.hidden ? null : panel);

const title = () => now.detail?.title || now.core.game || now.core.name;
const systemName = () => now.detail?.system?.name ?? now.detail?.systemName ?? now.core.system ?? now.core.name;
const inLibrary = () => Boolean(now.core.system && now.core.gameId);
// Only the large view takes the full cover; the card in the corner is small.
const picture = (size) => (inLibrary()
  ? cover({ ...now.detail, systemId: now.core.system, gameId: now.core.gameId, favorite: false }, size)
  : el('span', { className: 'cover' }, icon('controller')));
const systemPicture = () => {
  const source = systemIcon(systemName());
  return source ? el('img', { className: 'system-picture', alt: '', src: source }) : null;
};
const line = (...parts) => parts.filter(Boolean).join(' · ');
const players = (count) => count && `${count} ${String(count) === '1' ? 'player' : 'players'}`;

export async function closeGame() {
  if (!state.control) return toast('Needs "Allow control" on the MiSTer.');
  const what = now ? `${title()} ends` : 'A running game ends';
  if (!(await confirm('Really close the game?', `${what} without saving, and your MiSTer returns to its menu.`, 'Close game'))) return;
  await call('returnToMenu');
  toast('Back to the MiSTer menu.');
  setTimeout(state.afterClose, 2000);
}

const closeProps = () => (state.control ? {} : { disabled: true, title: 'Needs "Allow control" on the MiSTer' });

export function minimize() {
  small = true;
  draw();
  bar.querySelector('.expand')?.focus();
}

function expand() {
  small = false;
  draw();
  panel.querySelector('.minimize')?.focus();
}

// ---- The card in the corner --------------------------------------------

function card() {
  const { detail, core } = now;
  return el('div', { className: 'mini' },
    el('button', { type: 'button', className: 'mini-art', title: 'Show large', ariaLabel: 'Show large', onclick: expand }, picture('small')),
    el('div', { className: 'mini-facts' },
      el('strong', { title: title() }, title()),
      el('span', {}, systemPicture(), line(systemName(), detail?.year)),
      el('span', { className: 'muted' }, line(detail?.genre, players(detail?.players), detail?.developer) || `Core ${core.name}`)),
    el('div', { className: 'mini-actions' },
      el('button', { type: 'button', className: 'expand', title: 'Show large', ariaLabel: 'Show large', onclick: expand }, icon('chevron-up')),
      button('Close game', closeGame, closeProps())));
}

// ---- The large view ----------------------------------------------------

function fullScreen() {
  const { detail, core, problem, loading } = now;
  const head = el('div', { className: 'playing-head' },
    systemPicture(),
    el('div', {}, el('strong', {}, systemName()), el('span', { className: 'muted' }, 'Now playing')),
    el('div', { className: 'playing-buttons' },
      el('button', { type: 'button', className: 'minimize', title: 'Minimize', ariaLabel: 'Minimize', onclick: minimize }, icon('chevron-down')),
      button(icon('x-lg'), closeGame, { title: 'Close game', ariaLabel: 'Close game', ...closeProps() })));

  const rating = Number.parseFloat(detail?.rating);
  const chips = [
    chip('person-fill', detail?.players, 'Players'),
    chip('star-fill', Number.isNaN(rating) ? '' : `${rating.toFixed(1)}${detail.ratingVotes ? ` (${detail.ratingVotes} votes)` : ''}`, 'Rating', 'warm'),
    chip('tag', detail?.genre, 'Genre'),
    chip('calendar3', detail?.year, 'Year'),
  ].filter(Boolean);

  const about = [
    ['Developer', detail?.developer],
    ['Publisher', detail?.publisher ?? detail?.manufacturer],
    ['Category', detail?.category],
    ['Versions', detail?.versions?.length > 1 ? detail.versions.length : null],
    ['Core', core.name],
  ].filter(([, value]) => value);

  const overview = detail?.overview ? description(detail.overview) : null;

  const shots = Array.from({ length: detail?.screenshotCount ?? 0 }, (_, index) => {
    const source = `art://shot/?${new URLSearchParams({ s: core.system, g: core.gameId, n: index, size: 'detail' })}`;
    const image = el('img', { alt: `Screenshot ${index + 1}`, src: source, onerror: () => image.parentElement.remove() });
    return el('button', { type: 'button', className: 'shot', onclick: () => sheet(title(), el('img', { className: 'large', alt: '', src: source })) }, image);
  });

  const actions = detail && el('div', { className: 'actions' },
    starButton(detail),
    button([icon('bookmark-plus'), ' Add to playlist'], () => choosePlaylist(detail), { disabled: !state.control }));

  return [head, el('div', { className: 'playing-body' },
    el('div', { className: 'playing-art' }, picture('detail'),
      el('dl', { className: 'facts' }, about.flatMap(([label, value]) => [el('dt', {}, label), el('dd', {}, String(value))])),
      actions),
    el('div', { className: 'playing-facts' },
      el('h1', {}, title()),
      chips.length ? el('div', { className: 'pills' }, chips) : null,
      state.control ? null : el('p', { className: 'muted' }, 'Read only. To close games, switch on "Allow control" on the MiSTer.'),
      loading ? spinner('Loading details.') : null,
      problem ? failed(problem, load) : null,
      inLibrary() ? null : el('p', { className: 'muted' }, 'Your MiSTer has no library entry for what is running, so there are no further details.'),
      overview,
      shots.length ? el('div', { className: 'playing-shots' }, shots) : null),
    now.achievements)];
}

// The description gets the room that is left: cut to whole lines with an ellipsis, and "Read more" when something is missing.
function description(text) {
  const words_ = el('p', {}, text);
  const more = button('Read more …', () => sheet(title(), el('p', { className: 'full-text' }, text)), { className: 'read-more', hidden: true });
  const box = el('div', { className: 'overview' }, words_, more);
  new ResizeObserver(() => {
    if (!box.clientHeight) return;
    const line = Number.parseFloat(getComputedStyle(words_).lineHeight);
    const fit = (height) => { words_.style.webkitLineClamp = String(Math.max(2, Math.floor(height / line))); };
    more.hidden = true;
    fit(box.clientHeight);
    if (words_.scrollHeight <= words_.clientHeight) return;
    more.hidden = false;
    fit(box.clientHeight - more.offsetHeight - 8);
  }).observe(box);
  return box;
}

// Achievements are asked once per game; the column goes away where the MiSTer offers none.
function achievements(game) {
  const body = el('div', { className: 'scroll', tabIndex: 0 });
  const column = el('div', { className: 'playing-achievements' }, el('h2', {}, 'Achievements'), body);
  const load = async (tries) => {
    if (tries === SEARCH_TRIES) body.replaceChildren(spinner('Asking RetroAchievements.'));
    let answer;
    try {
      answer = await call('achievements', game.core.system, game.core.gameId);
    } catch (error) {
      // gui_not_showing: nothing saved for this game, and the menu that could ask is not running.
      if (error.code === 'gui_not_showing') body.replaceChildren(el('p', { className: 'muted' }, 'No list is saved for this game yet. Starting it from this app saves it first.'));
      else body.replaceChildren(failed(error.message, () => load(SEARCH_TRIES)));
      return;
    }
    if (now !== game) return;
    if (answer.phase === 'searching' && tries > 0) return void setTimeout(() => now === game && load(tries - 1), 2000);
    if (answer.phase === 'unsupported') return column.remove();
    if (answer.phase === 'notFound') return body.replaceChildren(el('p', { className: 'muted' }, 'RetroAchievements does not know this game.'));
    if (answer.phase !== 'ready') return body.replaceChildren(failed('RetroAchievements could not be asked.', () => load(SEARCH_TRIES)));
    if (otherGame(answer, game.core.game)) return body.replaceChildren(el('p', { className: 'muted' }, 'Your MiSTer has no list for this game while it runs.'));
    body.replaceChildren(
      el('p', {}, `${answer.earned ?? 0} of ${answer.total ?? 0} earned, ${answer.pointsEarned ?? 0} of ${answer.pointsTotal ?? 0} points`),
      el('progress', { className: 'earned-progress', max: answer.total || 1, value: answer.earned ?? 0 }),
      ...(answer.items ?? []).map(achievementRow));
  };
  load(SEARCH_TRIES);
  return column;
}

// ---- What runs ---------------------------------------------------------

async function load() {
  const game = now;
  Object.assign(game, { loading: true, problem: '' });
  draw();
  try {
    game.detail = await call('game', game.core.system, game.core.gameId);
  } catch (error) {
    // Dropped by a tab change: the next status asks again.
    if (error.dropped) game.unasked = true;
    else game.problem = error.message;
  }
  game.loading = false;
  if (now === game) draw();
}

// Redraws both forms and shows the one in use. Only called when something changed, so the focus stays put.
function draw() {
  const large = Boolean(now) && !small;
  const hadFocus = panel.contains(document.activeElement);
  const at = hadFocus ? document.activeElement.ariaLabel : null;
  if (large) closeRemote(); // the large view is for looking at
  panel.hidden = !large;
  shell.inert = large;
  panel.replaceChildren(...(large ? fullScreen() : []));
  footer.classList.toggle('has-mini', Boolean(now) && small);
  bar.replaceChildren(...(now && small ? [card()] : []));
  if (hadFocus && large) (panel.querySelector(`button[aria-label="${at}"]`) ?? panel.querySelector('.minimize')).focus();
}

// Takes what /status says.
export function showPlaying(core) {
  if (!core.name || core.name === 'MENU') return forgetPlaying();
  const key = JSON.stringify([core.name, core.system, core.gameId, core.game]);
  if (now?.key === key) {
    if (now.unasked) {
      now.unasked = false;
      load();
    } else if (!small) panel.hidden = false;
    else if (!bar.querySelector('.mini')) draw(); // the bar showed an error meanwhile
    return;
  }
  now = { key, core };
  // A core without a game (started in the MiSTer's own menu) does not take over the window.
  small = !core.game;
  if (inLibrary()) {
    now.achievements = achievements(now);
    load();
  } else draw();
  if (!small && !document.querySelector('dialog[open]')) panel.querySelector('.minimize')?.focus();
}

export function forgetPlaying() {
  if (!now) return bar.replaceChildren();
  now = null;
  draw();
}
