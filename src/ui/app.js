// The page: a start form, then the GUI's tabs, each filled from the API. All text from the MiSTer goes in as text, never as HTML.
import { showArcade, showGames, showHome, showSystems } from './browse.js';
import { showDisc } from './disc.js';
import { call, closeDialogs, el, icon, toast } from './dom.js';
import { openGame } from './game.js';
import { installKeys } from './keys.js';
import { forgetPlaying, showPlaying } from './playing.js';
import { showFavorites, showPlaylists } from './playlists.js';
import { checkProfile, showProfile } from './profile.js';
import { offerRemote } from './remote.js';
import { showSettings } from './settings-view.js';
import { state } from './state.js';
import { refreshVersion, versionSlot } from './update-hint.js';
import { onHoldX, view } from './views.js';

const $ = (selector) => document.querySelector(selector);
const dialog = $('#detail');

// The order of the GUI's top bar.
const TABS = [
  ['profile', 'Profile', 'person-circle', showProfile], // drawn apart, far left
  ['disc', 'Disc drive', 'disc', showDisc],
  ['home', 'Home', 'house', showHome],
  ['favorites', 'Favorites', 'star', showFavorites],
  ['playlists', 'Playlists', 'bookmarks', showPlaylists],
  ['systems', 'Systems', 'controller', showSystems],
  ['arcade', 'Arcade', 'joystick', showArcade],
  ['games', 'All games', 'grid-3x3-gap', showGames],
  ['settings', 'Settings', 'gear', showSettings],
];

async function show(tab) {
  closeDialogs();
  state.tab = tab;
  state.generation++; // a slower answer of the tab left behind must not overwrite this one
  for (const button of $('#tabs').children) button.toggleAttribute('aria-current', button.dataset.tab === tab);
  $('#profile-tab').toggleAttribute('aria-current', tab === 'profile');
  view.replaceChildren();
  onHoldX(null); // a list of one's own changes it
  view.resetSearch = null;
  view.scrollTop = 0;
  await window.mister.drop(); // requests of the tab left behind that have not started yet
  await TABS.find(([id]) => id === tab)[3]();
}

$('#profile-tab').addEventListener('click', () => show('profile'));
$('#tabs').append(...TABS.slice(1).map(([id, label, name]) =>
  el('button', { type: 'button', title: label, ariaLabel: label, 'data-tab': id, onclick: () => show(id) }, icon(name))));

// ---- Status bar --------------------------------------------------------

let asking = false;
async function refreshStatus() {
  if ($('#shell').hidden || asking) return; // a slow MiSTer is not asked twice at once
  asking = true;
  try {
    const status = await call('status');
    if (!$('#shell').hidden) showPlaying(status.core);
  } catch (error) {
    $('#now-playing').replaceChildren(icon('exclamation-triangle'), error.message);
  } finally {
    asking = false;
  }
}
// Back in front: no waiting for the next round.
document.addEventListener('visibilitychange', () => document.hidden || refreshStatus());

async function showDevice() {
  // The version and with it the update come first: they must not depend on anything else answering.
  const version = versionSlot();
  $('#device').replaceChildren(version);
  refreshVersion();
  const mister = await call('mister');
  version.before(...(mister.storage ?? []).map((disk) => el('span', {}, `${disk.name} `,
    el('meter', { min: 0, max: 1, value: disk.totalBytes ? 1 - disk.freeBytes / disk.totalBytes : 0 }))));
}

function clock() {
  const now = new Date();
  $('#time').textContent = now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  $('#date').textContent = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}
clock();

// GNOME draws scroll bars that stay; the lists scroll without them (style.css).
document.documentElement.classList.toggle('linux', navigator.userAgent.includes('Linux'));

const fullScreen = (on) => {
  state.fullScreen = on;
  document.dispatchEvent(new Event('full-screen'));
};
window.mister.onFullScreen(fullScreen);
window.mister.isFullScreen().then(fullScreen);

setInterval(clock, 10000);
// The GUI looks for releases itself after its start; this only reads what it found.
setInterval(() => document.hidden || $('#shell').hidden || refreshVersion(), 10 * 60 * 1000);

// ---- Start -------------------------------------------------------------

function showLogin(message = '') {
  state.generation++;
  clearInterval(state.timer);
  window.mister.disconnect();
  closeDialogs();
  forgetPlaying();
  offerRemote(false);
  view.replaceChildren();
  $('#shell').hidden = true;
  $('#login').hidden = false;
  showForm(message);
}

// The start form, in place of "Connecting…".
function showForm(message = '') {
  $('#splash').hidden = true;
  $('#login-form').hidden = false;
  $(message || $('#address').value ? '#token' : '#address').focus();
  $('#login-error').textContent = message;
}

// Connects and opens the app. Returns what to tell the person when that did not work.
async function connect(connection) {
  const result = await window.mister.connect(connection);
  if (!result.ok) return result.status === 401 ? 'Wrong token. It changes every time the API is switched on.' : result.message;
  state.control = Boolean(result.data.info.control);
  state.manage = Boolean(result.data.info.manageGames);
  state.host = result.data.host;
  state.version = result.data.info.version;
  state.features = result.data.features;
  offerRemote(state.features.remote);
  if (result.data.warning) toast(result.data.warning);
  $('#login').hidden = true;
  $('#shell').hidden = false;
  $('#profile-tab').hidden = true;
  show('home').then(checkProfile); // after show(), which drops what was waiting
  refreshStatus();
  state.timer = setInterval(() => document.hidden || refreshStatus(), 3000);
  showDevice().catch(() => {});
  return '';
}

$('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = event.submitter ?? $('#login-form button');
  button.disabled = true;
  button.replaceChildren(el('span', { className: 'spinner' }), ' Connecting…');
  $('#login-error').textContent = '';
  const message = await connect({ address: $('#address').value, token: $('#token').value, remember: $('#remember').checked });
  button.disabled = false;
  button.textContent = 'Connect';
  $('#login-error').textContent = message;
});

installKeys(() => TABS.map(([id]) => id).filter((id) => id !== 'profile' || !$('#profile-tab').hidden));

Object.assign(state, {
  openGame,
  show,
  refresh: () => show(state.tab),
  signOut: showLogin,
  // Also when the same game is started again: it gets the large view.
  afterLaunch: () => setTimeout(() => { forgetPlaying(); refreshStatus(); }, 2000),
  afterClose: refreshStatus,
});

// A click on the darkened page around the game dialog closes it. The press has to start there too, so selecting text
// and letting go outside does not.
const outside = (event) => {
  const box = dialog.getBoundingClientRect();
  return event.target === dialog && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom);
};
let pressedOutside = false;
dialog.addEventListener('mousedown', (event) => { pressedOutside = outside(event) && !dialog.querySelector(':popover-open'); });
dialog.addEventListener('click', (event) => { if (pressedOutside && outside(event)) dialog.close(); });

// With a remembered MiSTer the app goes straight in; the form shows only when that does not work.
window.mister.loadConnection().then(async ({ address, token }) => {
  $('#address').value = address;
  $('#token').value = token;
  if (!address || !token) return showForm();
  $('#splash-text').textContent = `Connecting to ${address}…`;
  const message = await connect({ address, token, remember: true });
  if (message) showForm(message);
});
