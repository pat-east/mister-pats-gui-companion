// The Profile tab, as in the GUI: it sits apart at the far left, is named after the signed-in user and only shows
// while RetroAchievements is on. The MiSTer asks RetroAchievements itself and keeps the answer for ten minutes.
import { achievementRow, call, el, failed, icon, raPicture, skeletonPanels, spinner } from './dom.js';
import { libraryGame, words } from './ra-match.js';
import { state } from './state.js';
import { view, pageHead } from './views.js';

const lead = document.querySelector('#profile-tab');

function paintTab(account) {
  const shown = !account || (account.signedIn && account.enabled);
  lead.hidden = !shown;
  lead.replaceChildren(raPicture(account?.pictureUrl, 'person-circle', 'avatar'), el('span', {}, account?.user || 'Profile'));
  lead.setAttribute('aria-label', 'Profile');
}

// Right after connecting: is there a profile to show? While a game runs the MiSTer cannot say, so the tab stays.
export async function checkProfile() {
  try {
    paintTab((await call('profile')).account);
  } catch (error) {
    if (error.status === 404) lead.hidden = true; // an older GUI without this route
    else if (!error.dropped) paintTab();
  }
}

const LATEST = 'latest';
let selected = LATEST; // stays when the page is drawn again with newer data
let full = new Map(); // full achievement lists asked for during this visit

const keyOf = (game) => `${game.title}|${game.console}`;

// The whole list of a game, when the library has the game and the MiSTer can ask for it; otherwise null.
async function achievementsOf(entry, wanted) {
  const { items } = await call('games', { q: words(entry.title).join(' '), limit: 50 });
  const game = libraryGame(entry, items);
  if (!game) return null;
  for (let tries = 0; tries < 10 && wanted(); tries++) {
    const answer = await call('achievements', game.systemId, game.gameId);
    if (answer.phase === 'ready') return answer;
    if (answer.phase !== 'searching') return null;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  return null;
}

function showLatest(box, profile) {
  const latest = profile.recentAchievements ?? [];
  box.replaceChildren(el('h2', {}, 'Latest achievements'),
    ...(latest.length ? latest.map((item) => achievementRow({ ...item, earned: true, description: [item.game, item.description].filter(Boolean).join(': ') }))
      : [el('p', { className: 'muted' }, 'No achievements yet.')]));
}

async function showGame(box, profile, entry) {
  const key = keyOf(entry);
  const wanted = () => box.isConnected && selected === key;
  const head = [el('h2', {}, entry.title),
    el('p', { className: 'muted' }, [entry.console, entry.lastPlayedOn && `last played ${entry.lastPlayedOn}`, entry.total ? `${entry.earned} of ${entry.total} earned` : 'no achievements'].filter(Boolean).join(', '))];
  if (!entry.total) return box.replaceChildren(...head);
  // What the profile itself knows about this game shows at once.
  const earned = (profile.recentAchievements ?? []).filter((item) => item.game === entry.title).map((item) => achievementRow({ ...item, earned: true }));
  box.replaceChildren(...head, spinner('Looking for the full list.'), ...earned);
  let answer;
  try {
    if (!full.has(key)) await new Promise((resolve) => setTimeout(resolve, 300)); // arrowing past a game asks for nothing
    if (!wanted()) return;
    answer = full.has(key) ? full.get(key) : await achievementsOf(entry, wanted);
  } catch (error) {
    if (wanted() && !error.dropped) box.replaceChildren(...head, failed(error.message, () => showGame(box, profile, entry)), ...earned);
    return;
  }
  if (!wanted()) return;
  full.set(key, answer);
  if (answer) box.replaceChildren(...head, ...(answer.items ?? []).map(achievementRow));
  else {
    box.replaceChildren(...head,
      el('p', { className: 'muted' }, `The API does not give the full list of this game. ${earned.length ? 'These are the ones you earned lately:' : 'See it on the MiSTer.'}`),
      ...earned);
  }
}

// As in the GUI: "Latest achievements" and the games on the left, what belongs to the chosen one on the right.
function render(profile) {
  const { account } = profile;
  paintTab(account);
  const games = profile.recentGames ?? [];
  if (selected !== LATEST && !games.some((entry) => keyOf(entry) === selected)) selected = LATEST;

  const detail = el('section', { className: 'pane profile-detail' });
  const list = el('div', { className: 'pane profile-list' });
  const item = (key, picture, name, sub, progress, show) => {
    const choose = () => {
      if (selected === key && detail.childElementCount) return;
      selected = key;
      for (const node of list.children) node.toggleAttribute('aria-current', node === button);
      detail.scrollTop = 0;
      show();
    };
    const button = el('button', { type: 'button', className: 'setting profile-game', onfocus: choose, onclick: choose },
      picture, el('span', { className: 'record-text' }, el('span', { className: 'record-name' }, name), el('span', { className: 'muted' }, sub)), progress);
    return { key, button, show };
  };
  const entries = [
    item(LATEST, el('span', { className: 'ra-picture' }, icon('trophy')), 'Latest achievements', '', null, () => showLatest(detail, profile)),
    ...games.map((entry) => item(keyOf(entry), raPicture(entry.imageUrl, 'controller'), entry.title,
      entry.total ? `${entry.earned} of ${entry.total}` : 'No achievements',
      entry.total ? el('progress', { max: entry.total, value: entry.earned }) : null, () => showGame(detail, profile, entry))),
  ];
  list.append(...entries.map((entry) => entry.button));

  const notes = {
    needsKey: 'The lists and points need the Web API key. Enter it under Settings, RetroAchievements.',
    loading: 'The MiSTer is loading newer data.',
    failed: profile.message || 'RetroAchievements could not be asked.',
  };
  const head = pageHead(account.user || 'Profile').head;
  if (account.pictureUrl) head.querySelector('.page-title').prepend(raPicture(account.pictureUrl, 'person-circle', 'large'));
  view.replaceChildren(el('div', { className: 'profile' }, head,
    el('p', { className: 'muted profile-numbers' }, [`${profile.points ?? 0} points (hardcore)`, `${profile.softcorePoints ?? 0} softcore points`,
      profile.rank && `rank ${profile.rank}`, account.hardcore ? 'Hardcore mode' : 'Softcore mode', profile.fetchedAt && `as of ${profile.fetchedAt}`].filter(Boolean).join(' · ')),
    profile.phase === 'loading' ? spinner(notes.loading) : el('p', { className: 'muted', hidden: !notes[profile.phase] }, notes[profile.phase] ?? ''),
    el('div', { className: 'profile-columns' }, list, detail)));
  const current = entries.find((entry) => entry.key === selected);
  current.button.setAttribute('aria-current', 'true');
  current.show();
}

export async function showProfile() {
  const generation = state.generation;
  selected = LATEST;
  full = new Map();
  const here = () => generation === state.generation;
  view.replaceChildren(pageHead('Profile').head, spinner('Loading your profile.'), skeletonPanels(2));
  let answered = false;
  // While the MiSTer loads newer data it returns the older answer; ask again, but not for ever.
  for (let tries = 0; tries < 15; tries++) {
    try {
      const profile = await call('profile');
      if (!here()) return;
      const places = [...view.querySelectorAll('.profile .pane')].map((pane) => pane.scrollTop);
      const focused = view.querySelector('.profile-list')?.contains(document.activeElement);
      render(profile);
      view.querySelectorAll('.profile .pane').forEach((pane, index) => { pane.scrollTop = places[index] ?? 0; });
      if (focused) view.querySelector('.profile-list [aria-current]').focus({ preventScroll: true });
      answered = true;
      if (profile.phase !== 'loading') return;
    } catch (error) {
      if (!here() || error.dropped) return;
      if (!answered) view.replaceChildren(pageHead('Profile').head, failed(error.message, state.refresh));
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
    if (!here()) return;
  }
}
