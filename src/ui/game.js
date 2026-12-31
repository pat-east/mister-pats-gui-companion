// The game dialog: details, screenshots, achievements and everything that can be done with one game.
import { achievementRow, act, bone, button, call, confirm, el, failed, form, icon, sheet, spinner, toast, unwrap } from './dom.js';
import { openCuration } from './curation.js';
import { createPlaylist } from './playlists.js';
import { otherGame } from './ra-match.js';
import { state } from './state.js';
import { cover, favoriteChanged, libraryChanged, sameGame, view } from './views.js';

const dialog = document.querySelector('#detail');

const art = (kind, params) => `art://${kind}/?${new URLSearchParams(params)}`;

const closeButton = () => el('button', { type: 'button', className: 'close', title: 'Close', ariaLabel: 'Close', onclick: () => dialog.close() }, icon('x-lg'));

export const chip = (picture, text, label, kind = '') =>
  (text ? el('span', { className: `pill ${kind}`, title: label, ariaLabel: `${label}: ${text}` }, icon(picture), String(text)) : null);

// The less frequent actions, behind "…". A popover closes itself on Esc and on a click elsewhere.
function moreMenu(entries) {
  const menu = el('div', { className: 'menu', popover: 'auto' }, entries.map(([picture, label, action, props = {}]) =>
    el('button', { type: 'button', ...props, onclick: act(async () => { menu.hidePopover(); await action(); }) }, icon(picture), label)));
  const toggle = el('button', {
    type: 'button',
    title: 'More',
    ariaLabel: 'More',
    onclick: () => {
      menu.togglePopover();
      if (!menu.matches(':popover-open')) return;
      // Under the button, or above it where there is no room.
      const at = toggle.getBoundingClientRect();
      const below = at.bottom + 6;
      menu.style.left = `${Math.min(at.left, window.innerWidth - menu.offsetWidth - 8)}px`;
      menu.style.top = `${below + menu.offsetHeight < window.innerHeight ? below : at.top - menu.offsetHeight - 6}px`;
      menu.querySelector('button:enabled')?.focus();
    },
  }, icon('three-dots'));
  return [toggle, menu];
}

export async function openGame(game) {
  const waitingFor = el('div', { className: 'detail' }, cover({ ...game, favorite: false }, 'detail'),
    el('div', {}, el('h1', {}, game.title), spinner('Loading details.'), bone('line'), bone('line'), bone('line short')));
  dialog.replaceChildren(closeButton(), waitingFor);
  if (!dialog.open) dialog.showModal();
  let detail;
  try {
    detail = await call('game', game.systemId, game.gameId);
  } catch (error) {
    if (waitingFor.isConnected && dialog.open) waitingFor.lastChild.replaceChildren(el('h1', {}, game.title), failed(error.message, () => openGame(game)));
    return;
  }
  if (!waitingFor.isConnected || !dialog.open) return; // closed meanwhile
  render(detail);
}

const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const LOOKUP_WAIT_MS = 5000; // the longest a start waits for the achievement list

// The MiSTer can look the list up and save it only while it shows its menu, not once a game runs. So it is asked as
// soon as the game is looked at, and is there when the game plays. Without a list nothing happens.
async function saveAchievements({ systemId, gameId }, wanted) {
  for (let tries = 0; tries < 10 && wanted(); tries++) {
    if ((await call('achievements', systemId, gameId)).phase !== 'searching') return;
    await pause(2000);
  }
}

export function starButton(detail) {
  const { systemId, gameId } = detail;
  const star = el('button', { type: 'button', disabled: !state.control });
  const paint = () => {
    star.title = detail.favorite ? 'Remove favorite' : 'Add to favorites';
    star.ariaLabel = star.title;
    star.replaceChildren(icon(detail.favorite ? 'star-fill' : 'star'));
  };
  paint();
  star.addEventListener('click', act(async () => {
    const favorite = !detail.favorite;
    await call('setInPlaylist', 'favorites', systemId, gameId, favorite);
    detail.favorite = favorite;
    paint();
    await favoriteChanged(detail, favorite);
  }));
  return star;
}

function render(detail) {
  const { systemId, gameId } = detail;
  const versions = el('select', { ariaLabel: 'Version' },
    el('option', { value: '' }, 'Last played version'),
    (detail.versions ?? []).map((version) => el('option', { value: version.id }, version.label || version.id)));
  versions.hidden = !(detail.versions?.length > 1);
  // With a preferred version, a plain start takes that one, and a version picked by name replaces it.
  if (state.features.preferredVersion) {
    versions.firstChild.textContent = 'Preferred or last played';
    versions.title = 'A version you start from this list becomes the preferred one';
  }

  let lookup;
  const play = button([icon('play-fill'), ' Play'], async () => {
    await Promise.race([lookup, pause(LOOKUP_WAIT_MS)]);
    try {
      await call('launch', systemId, gameId, versions.value || undefined);
    } catch (error) {
      if (error.code === 'needs_version') {
        versions.firstChild.textContent = 'Choose a version';
        versions.focus();
      }
      throw error;
    }
    dialog.close();
    toast(`Starting ${detail.title}`);
    state.afterLaunch();
  }, { className: 'primary', disabled: !state.control });

  const star = starButton(detail);

  const manage = state.manage ? {} : { disabled: true, title: 'Needs "Allow managing games" on the MiSTer' };
  // In a list of one's own the mouse needs its way out too, not only holding X.
  const takeOut = view.removeFromList;
  const listed = takeOut && [...view.querySelectorAll('.game-list .tile')].some((node) => node.game && sameGame(node.game, detail));
  const more = moreMenu([
    ['bookmark-plus', 'Add to playlist', () => choosePlaylist(detail), { disabled: !state.control }],
    ...(listed ? [['bookmark-dash', `Remove from ${takeOut.listName}`, async () => {
      dialog.close(); // first, so the focus is back on the tile and moves on from there
      await takeOut(detail);
    }, { disabled: !state.control }]] : []),
    ['trophy', 'Achievements', () => showAchievements(detail)],
    ['image', 'Set cover', async () => {
      toast('Choose a picture. Sending it can take a moment.');
      const done = unwrap(await window.mister.setBoxart(detail.uid));
      if (done.cancelled) return;
      state.artRevision++; // the same address now shows another picture
      toast('Cover saved.');
      openGame(detail);
    }, { disabled: !state.control }],
    // Only with a database behind the game; an older GUI has neither the routes nor the id.
    ...(state.features.curation && detail.entryId ? [['pencil-square', state.features.gameReference ? 'Title, versions and game info' : 'Title and versions', () => openCuration(detail, curated)]] : []),
    ['pencil', 'Rename file', () => rename(detail, versions.value), manage],
    ['trash', 'Delete', () => remove(detail, versions.value), { className: 'danger', ...manage }],
  ]);

  const shots = Array.from({ length: detail.screenshotCount ?? 0 }, (_, index) => {
    const source = art('shot', { s: systemId, g: gameId, n: index, size: 'detail' });
    const picture = el('img', { alt: `Screenshot ${index + 1}`, src: source, onerror: () => picture.parentElement.remove() });
    return el('button', {
      type: 'button',
      className: 'shot',
      onclick: () => sheet(detail.title, el('img', { className: 'large', alt: '', src: source })),
    }, picture);
  });

  // Laid out like the GUI's Game options: a line under the title, pills, the description below the picture and the
  // makers small above the buttons.
  const rating = Number.parseFloat(detail.rating);
  const chips = [chip('person-fill', detail.players, 'Players'), chip('star-fill', Number.isNaN(rating) ? '' : rating.toFixed(1), 'Rating', 'warm')].filter(Boolean);
  const makers = [detail.developer && `Developer ${detail.developer}`, (detail.publisher ?? detail.manufacturer) && `Publisher ${detail.publisher ?? detail.manufacturer}`].filter(Boolean).join(' · ');

  // The description is cut off with an ellipsis; "Read more" appears only when something is missing.
  const overview = detail.overview ? el('p', { className: 'overview' }, detail.overview) : null;
  const readMore = overview && button('Read more …',
    () => sheet(detail.title, el('p', { className: 'full-text' }, detail.overview)), { className: 'read-more', hidden: true });

  dialog.replaceChildren(closeButton(), el('div', { className: 'detail' },
    el('div', { className: 'detail-picture' },
      cover({ ...detail, favorite: false }, 'detail'),
      overview, readMore),
    el('div', { className: 'detail-facts' },
      el('h1', {}, detail.title),
      el('div', { className: 'subline' }, el('span', {}, detail.system?.name ?? detail.systemName ?? ''),
        el('span', { className: 'muted' }, [detail.genre, detail.year].filter(Boolean).map((part) => ` · ${part}`).join(''))),
      chips.length ? el('div', { className: 'pills' }, chips) : null,
      state.control ? null : el('p', { className: 'muted' }, 'Read only. To start games, switch on "Allow control" on the MiSTer.'),
      makers ? el('p', { className: 'makers' }, makers) : null,
      el('div', { className: 'actions' }, play, versions, star, more),
      shots.length ? el('div', { className: 'shots' }, shots) : null)));
  if (overview) readMore.hidden = overview.scrollHeight <= overview.clientHeight;
  if (!play.disabled) {
    play.focus();
    lookup = saveAchievements(detail, () => play.isConnected && dialog.open).catch(() => {});
  }
}

export async function choosePlaylist(detail) {
  const { items } = await call('playlists');
  const window_ = sheet('Add to playlist');
  const add = (label, action) => button(label, async () => { await action(); window_.close(); toast('Added to the playlist.'); }, { className: 'entry' });
  window_.body.append(
    ...items.filter((list) => !list.builtIn).map((list) =>
      add(`${list.name} (${list.count})`, () => call('setInPlaylist', list.id, detail.systemId, detail.gameId, true))),
    button([icon('plus-lg'), ' New playlist with this game'], async () => {
      if (await createPlaylist([{ systemId: detail.systemId, gameId: detail.gameId }])) { window_.close(); toast('Playlist created.'); }
    }, { className: 'entry' }));
}

async function showAchievements(detail) {
  const window_ = sheet(`Achievements: ${detail.title}`);
  const load = async () => {
    window_.body.replaceChildren(spinner('Asking RetroAchievements.'));
    let answer;
    try {
      answer = await call('achievements', detail.systemId, detail.gameId);
    } catch (error) {
      window_.body.replaceChildren(failed(error.message, load));
      return;
    }
    // The MiSTer asks RetroAchievements in the background.
    if (answer.phase === 'searching') return void setTimeout(() => window_.dialog.isConnected && load(), 2000);
    const words = { unsupported: 'Your MiSTer offers no achievement list for this game.', notFound: 'RetroAchievements does not know this game.', failed: 'RetroAchievements could not be asked.' };
    if (otherGame(answer, detail.title)) return window_.body.replaceChildren(el('p', { className: 'muted' }, 'Your MiSTer has no list for this game while another one runs.'));
    if (answer.phase !== 'ready') return window_.body.replaceChildren(el('p', { className: 'muted' }, words[answer.phase] ?? answer.phase));
    window_.body.replaceChildren(
      el('p', {}, `${answer.earned ?? 0} of ${answer.total ?? 0} earned, ${answer.pointsEarned ?? 0} of ${answer.pointsTotal ?? 0} points`),
      ...(answer.items ?? []).map(achievementRow));
  };
  load();
}

// After a correction: covers and lists are read again, and the dialog shows the game as it is now.
function curated({ systemId, gameId, title }) {
  state.artRevision++;
  libraryChanged();
  openGame({ systemId, gameId, title });
}

const versionName = (detail, versionId) => detail.versions?.find((version) => version.id === versionId)?.label;

async function rename(detail, versionId) {
  // With several versions the MiSTer wants to know which file is meant.
  const several = detail.versions?.length > 1;
  const which = { id: 'version', label: 'Version', value: versionId || detail.versions?.[0]?.id, options: (detail.versions ?? []).map((version) => [version.id, version.label || version.id]) };
  const values = await form('Rename file', [...(several ? [which] : []), { id: 'name', label: 'New name', value: detail.title, type: 'text' }], 'Rename',
    'This renames the file on the MiSTer.');
  if (!values?.name.trim() || values.name.trim() === detail.title) return;
  await call('renameGame', detail.systemId, detail.gameId, values.name.trim(), values.version);
  dialog.close(); // the game has a new id now
  toast('Renamed.');
  state.refresh();
}

async function remove(detail, versionId) {
  const what = versionId ? `the version "${versionName(detail, versionId) ?? versionId}" of ${detail.title}` : `${detail.title}${detail.versions?.length > 1 ? ` with all ${detail.versions.length} versions` : ''}`;
  if (!(await confirm('Delete from the MiSTer?', `This deletes ${what} from the MiSTer's storage. It cannot be undone.`, 'Delete for good'))) return;
  await call('deleteGame', detail.systemId, detail.gameId, versionId || undefined);
  dialog.close();
  toast('Deleted.');
  state.refresh();
}
