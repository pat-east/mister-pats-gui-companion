// The GUI's keyboard layout (A, B, X, Y, Select, Start and the shoulder buttons as keys), and moving with the arrows.
import { act, call, toast } from './dom.js';
import { closeGame, fullView, minimize } from './playing.js';
import { closeRemote, remoteFocused } from './remote.js';
import { state } from './state.js';
import { favoriteChanged, view } from './views.js';

const HOLD_MS = 600;
const topDialog = () => [...document.querySelectorAll('dialog[open]')].at(-1);

// In Settings the arrows move as in the GUI: up and down inside a column, left and right between categories and rows.
function moveInSettings(key) {
  const [categories, rows] = view.querySelectorAll('.settings .pane');
  if (!rows) return;
  const column = rows.contains(document.activeElement) ? rows : categories;
  if (key === 'ArrowRight') return rows.querySelector('button')?.focus();
  if (key === 'ArrowLeft') return categories.querySelector('[aria-current]')?.focus();
  const buttons = [...column.querySelectorAll('button:not([hidden])')];
  const current = buttons.indexOf(document.activeElement);
  if (current < 0) return categories.querySelector('[aria-current]')?.focus();
  buttons[current + (key === 'ArrowDown' ? 1 : -1)]?.focus();
}

// Up and down walk the games; right goes to the achievements, where up and down scroll.
function moveInProfile(key) {
  const [list, detail] = view.querySelectorAll('.profile .pane');
  if (!list) return;
  const current = list.querySelector('[aria-current]');
  if (key === 'ArrowRight') { detail.tabIndex = -1; return detail.focus(); }
  if (key === 'ArrowLeft') return current?.focus();
  const step = key === 'ArrowDown' ? 1 : -1;
  if (document.activeElement === detail) return detail.scrollBy(0, step * 80);
  if (!list.contains(document.activeElement)) return current?.focus();
  (step > 0 ? document.activeElement.nextElementSibling : document.activeElement.previousElementSibling)?.focus();
}

// Everywhere else the nearest control in that direction: tiles and buttons of a page, or of the open dialog or menu.
function moveBetween(root, key) {
  const nodes = [...root.querySelectorAll('button, select, input, textarea, summary, .scroll')].filter((node) => !node.disabled && node.checkVisibility());
  if (!nodes.length) return;
  if (!nodes.includes(document.activeElement)) return (nodes.find((node) => node.matches('.tile')) ?? nodes[0]).focus();
  const from = document.activeElement.getBoundingClientRect();
  const sideways = key === 'ArrowLeft' || key === 'ArrowRight';
  const sign = key === 'ArrowDown' || key === 'ArrowRight' ? 1 : -1;
  let best = null;
  let bestScore = Infinity;
  for (const node of nodes) {
    const to = node.getBoundingClientRect();
    const along = sign * (sideways ? to.left + to.width / 2 - from.left - from.width / 2 : to.top + to.height / 2 - from.top - from.height / 2);
    const across = Math.abs(sideways ? to.top + to.height / 2 - from.top - from.height / 2 : to.left + to.width / 2 - from.left - from.width / 2);
    if (along <= 4 || (sideways && across > from.height)) continue;
    const score = along * (sideways ? 1 : 10) + across;
    if (score < bestScore) [best, bestScore] = [node, score];
  }
  // At the end of a row, left and right go on to the next one.
  if (!best && sideways) best = nodes[nodes.indexOf(document.activeElement) + sign];
  best?.focus();
}

function move(key) {
  const menu = document.querySelector('.menu:popover-open');
  const root = menu ?? topDialog() ?? fullView() ?? remoteFocused();
  // A long text scrolls with up and down; left and right leave it.
  const focused = document.activeElement;
  if (focused?.matches('.scroll') && (key === 'ArrowUp' || key === 'ArrowDown') && focused.scrollHeight > focused.clientHeight) {
    return focused.scrollBy(0, key === 'ArrowDown' ? 80 : -80);
  }
  if (root) return moveBetween(root, key);
  if (state.tab === 'settings') return moveInSettings(key);
  if (state.tab === 'profile') return moveInProfile(key);
  moveBetween(view, key);
}

// B: closes what is open, else one page back, else Home.
function back() {
  const menu = document.querySelector('.menu:popover-open');
  if (menu) return menu.hidePopover();
  const dialog = topDialog();
  if (dialog) return dialog.close();
  if (fullView()) return minimize();
  if (remoteFocused()) return closeRemote();
  const button = view.querySelector('.page-title button');
  if (button) return button.click();
  if (state.tab !== 'home') state.show('home');
}

// X held on a game: favorite, or in a list of your own: take it out.
const holdX = act(async (tile) => {
  const game = tile?.game;
  if (!game) return;
  if (!state.control) return toast('Needs "Allow control" on the MiSTer.');
  if (view.removeFromList) return view.removeFromList(game, tile);
  const favorite = !game.favorite;
  await call('setInPlaylist', 'favorites', game.systemId, game.gameId, favorite);
  await favoriteChanged(game, favorite);
  toast(favorite ? `${game.title} is a favorite now.` : `${game.title} is no favorite any more.`);
});

const leaveToMenu = act(closeGame);

// `tabs()` lists the tabs that are shown, in the order of the top bar.
export function installKeys(tabs) {
  let hold;
  let holding = false; // X is down and not yet held long enough
  let shiftAlone = false;

  const toTab = (step) => {
    const shown = tabs();
    state.show(shown[(shown.indexOf(state.tab) + step + shown.length) % shown.length]);
  };
  const search = () => document.querySelector('#search')?.focus();

  function select() {
    if (document.activeElement?.game) return state.openGame(document.activeElement.game);
    if (state.tab === 'disc') view.querySelector('.panel select, .panel button')?.focus();
  }

  document.addEventListener('keydown', (event) => {
    if (document.querySelector('#shell').hidden) return;
    shiftAlone = event.key === 'Shift' && !event.repeat;
    if (event.metaKey || event.altKey) return;
    if (event.ctrlKey) {
      if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !topDialog() && !fullView()) {
        event.preventDefault();
        toTab(event.key === 'ArrowLeft' ? -1 : 1);
      }
      return;
    }
    // While typing, keys are letters. Arrows and Esc leave a field.
    if (event.target.matches('textarea, input:not([type="checkbox"])')) {
      if (event.key === 'Escape' && !topDialog()) event.target.blur();
      else if (event.key === 'ArrowDown' && event.target.matches('input')) { event.preventDefault(); if (!topDialog()) event.target.blur(); move('ArrowDown'); }
      return;
    }
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;

    if (key.startsWith('Arrow')) { event.preventDefault(); move(key); }
    else if (key === 'a') {
      event.preventDefault();
      if (event.repeat) return;
      if (document.activeElement?.matches('select')) document.activeElement.showPicker();
      else document.activeElement?.click();
    }
    else if (key === 'b') back();
    else if (key === 'Escape') {
      // Dialogs and menus close themselves on Esc.
      if (!topDialog() && !document.querySelector('.menu:popover-open')) back();
    } else if (topDialog()) return;
    else if (key === 'Enter' && event.shiftKey) { event.preventDefault(); leaveToMenu(); }
    else if (fullView()) return; // the rest belongs to the page behind it
    else if (key === 'x') {
      if (event.repeat) return;
      const target = document.activeElement;
      holding = true;
      clearTimeout(hold);
      hold = setTimeout(() => { holding = false; holdX(target); }, HOLD_MS);
    } else if (key === 'y' || key === 'z') {
      if (state.tab === 'profile') state.show('profile'); // refresh
    } else if (key === 's') { event.preventDefault(); search(); }
    else {
      const number = /^F?([1-9])$/i.exec(event.key)?.[1];
      const tab = number && tabs()[number - 1];
      if (tab) { event.preventDefault(); state.show(tab); }
    }
  });

  document.addEventListener('keyup', (event) => {
    // A short press of X counts when the key comes up again.
    if (event.key.toLowerCase() === 'x' && holding) {
      clearTimeout(hold);
      holding = false;
      if (state.tab === 'disc') state.show('disc'); // check the disc again
      else if (state.tab === 'games') { // the filters
        const toggle = view.querySelector('.filters-toggle');
        if (toggle?.ariaExpanded === 'false') toggle.click();
        view.querySelector('.filters select:enabled')?.focus();
      }
    }
    if (event.key === 'Shift' && shiftAlone && !topDialog() && !fullView() && !document.querySelector('#shell').hidden) select();
    shiftAlone = false;
  });
}
