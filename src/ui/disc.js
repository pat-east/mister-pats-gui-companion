// The disc drive: what is in it, start it, and back it up to a USB drive.
import { button, bytes, call, confirm, el, facts, icon, sheet, skeletonPanels, spinner, toast } from './dom.js';
import { progress } from './jobs.js';
import { state } from './state.js';
import { view, loadPage, pageHead } from './views.js';

const panel = (title, ...children) => el('section', { className: 'panel' }, el('h2', {}, title), ...children);

export const showDisc = () => loadPage({
  title: 'Disc drive',
  text: 'Asking the drive.',
  skeleton: skeletonPanels(1),
  load: () => call('disc'),
  render: renderDisc,
});

const CONSOLES = { playStation: 'Sony PlayStation', saturn: 'Sega Saturn' };
const BLOCKERS = { coreMissing: 'The core for this console is not installed on the MiSTer.', packageMissing: 'A package this console needs is not installed on the MiSTer.' };
// Pages without a readable disc say why, and what to do next.
const NOTICES = {
  noDrive: ['No disc drive', 'Connect an optical drive to the MiSTer.'],
  noDisc: ['No disc', 'Insert a PlayStation or Saturn disc.'],
  checking: ['Reading the disc', 'This takes a moment. Check again shortly.'],
  unsupported: ['Disc not supported', 'PlayStation and Saturn discs can be started.'],
  unreadable: ['Disc cannot be read', 'Clean the disc and insert it again.'],
};

const art = (link) => `art://disc/?${new URLSearchParams({ u: link })}`;
const SEARCH_TRIES = 10;

// What the MiSTer has stored for the disc. It looks nothing up for us, so the state says what to wait for.
// An older GUI sends none of this, and the page stays as it was.
function showStored(disc, picture, about) {
  const title = disc.title || 'Unknown disc';
  const cover = disc.artworks?.boxart;
  const image = cover ? el('img', { alt: `Cover of ${title}`, src: art(cover), onerror: () => picture.replaceChildren(icon('disc')) }) : null;
  picture.replaceChildren(image ?? icon('disc'));

  const shots = (disc.artworks?.screenshots ?? []).map((link, index) => {
    const shot = el('img', { alt: `Screenshot ${index + 1}`, src: art(link), onerror: () => shot.parentElement.remove() });
    return el('button', { type: 'button', className: 'shot', onclick: () => sheet(title, el('img', { className: 'large', alt: '', src: art(link) })) }, shot);
  });
  const overview = disc.overview ? el('p', { className: 'overview' }, disc.overview) : null;
  const readMore = overview && button('Read more …',
    () => sheet(title, el('p', { className: 'full-text' }, disc.overview)), { className: 'read-more', hidden: true });
  const note = {
    searching: spinner('The MiSTer is looking the disc up.'),
    notLookedUp: el('p', { className: 'muted' }, 'For cover and description, open the Disc tab on the MiSTer once, then check again.'),
    missing: el('p', { className: 'muted' }, 'No cover or description was found for this disc.'),
  }[disc.artworkState];

  about.replaceChildren(...[
    facts([['Year', disc.year], ['Players', disc.players], ['Co-op', disc.coop], ['Age rating', disc.rating]]),
    note, overview, readMore, shots.length ? el('div', { className: 'shots' }, shots) : null,
  ].filter(Boolean));
  if (overview) readMore.hidden = overview.scrollHeight <= overview.clientHeight;
}

// Asks again while the MiSTer searches, a limited number of times, and only redraws what was stored.
function watchStored(disc, picture, about, tries = SEARCH_TRIES) {
  if (disc.artworkState !== 'searching' || !tries) return;
  setTimeout(async () => {
    if (!about.isConnected) return;
    let fresh;
    try {
      fresh = await call('disc');
    } catch {
      return; // "Check again" is there
    }
    if (!about.isConnected) return;
    if (fresh.media !== 'readable' || fresh.identifier !== disc.identifier) return state.show('disc');
    if (fresh.artworkState !== 'searching') showStored(fresh, picture, about);
    watchStored(fresh, picture, about, tries - 1);
  }, 3000);
}

// Laid out like the GUI's Disc tab: the artwork on the left, title, facts and the one action on the right.
function renderDisc(disc) {
  const again = el('button', { type: 'button', title: 'Check again', ariaLabel: 'Check again', onclick: () => state.show('disc') }, icon('arrow-clockwise'));
  const head = pageHead('Disc').head;
  const actions = el('div', { className: 'head-actions' }, again);
  head.querySelector('.count').replaceWith(actions); // top right
  if (disc.media !== 'readable') {
    const [title, hint] = NOTICES[disc.media] ?? [disc.media, ''];
    view.replaceChildren(head,
      el('div', { className: 'disc-notice' }, icon('disc'), el('h2', {}, title), el('p', { className: 'muted' }, hint)));
    return;
  }
  const start = el('button', {
    type: 'button',
    className: 'primary',
    disabled: !state.control || !disc.canStart,
    onclick: () => call('startDisc').then(() => toast('Starting the disc')).catch((error) => toast(error.message)),
  }, icon('play-fill'), ' Start game');
  actions.prepend(start);
  const backup = panel('Back up the disc', spinner('Asking the MiSTer.'));
  const picture = el('div', { className: 'disc-art' });
  const about = el('div', { className: 'disc-about' });
  view.replaceChildren(head,
    el('div', { className: 'disc-page' },
      picture,
      el('div', { className: 'disc-facts' },
        el('h2', {}, disc.title || 'Unknown disc'),
        facts([['System', CONSOLES[disc.console]], ['Region', disc.region], ['Disc ID', disc.identifier], ['Drive', disc.model]]),
        BLOCKERS[disc.blocker] ? el('p', { className: 'warn' }, BLOCKERS[disc.blocker]) : null,
        about)),
    backup);
  showStored(disc, picture, about); // once on screen, so the cut-off description can be measured
  watchStored(disc, picture, about);
  watchBackup(backup);
  if (!start.disabled) start.focus();
}

const FAILURES = { exists: 'This disc is already backed up.', noSpace: 'The drive is full.', unreadable: 'The disc could not be read.', write: 'Writing failed.', drive: 'The drive stopped answering.' };

// Asks again while a backup runs and the panel is on screen.
async function watchBackup(box) {
  let backup;
  try {
    backup = await call('discBackup');
  } catch (error) {
    box.replaceChildren(el('h2', {}, 'Back up the disc'), el('p', { className: 'muted' }, error.message));
    return;
  }
  if (!box.isConnected) return;
  const running = backup.phase === 'running' || backup.phase === 'finishing';
  const target = el('select', { ariaLabel: 'Drive' }, (backup.targets ?? []).map((item) => el('option', { value: item.id }, `${item.name}${item.freeBytes === undefined ? '' : ` (${bytes(item.freeBytes)} free)`}`)));
  const again = () => watchBackup(box);
  const words = { idle: 'Not running.', running: 'Reading the disc…', finishing: 'Finishing…', done: 'The backup is done.', cancelled: 'Stopped.', failed: FAILURES[backup.failure] ?? 'The backup failed.' };
  box.replaceChildren(el('h2', {}, 'Back up the disc'),
    el('p', {}, words[backup.phase] ?? backup.phase),
    facts([['Name', backup.name], ['Already saved', backup.alreadyBackedUp ? 'Yes' : ''], ['Detail', backup.detail],
      ['Time left', running && backup.progress?.secondsLeft >= 0 ? `${Math.ceil(backup.progress.secondsLeft / 60)} min` : '']]),
    running ? progress(Math.round((backup.progress?.doneBytes ?? 0) / 1e6), Math.round((backup.progress?.totalBytes ?? 0) / 1e6)) : '',
    el('div', { className: 'actions' }, running
      ? button('Stop the backup', async () => {
        if (!(await confirm('Stop the backup?', 'What was read so far is thrown away.', 'Stop'))) return;
        await call('cancelDiscBackup');
        again();
      }, { disabled: !state.control })
      : [target, button('Start backup', async () => { await call('startDiscBackup', target.value); again(); }, { disabled: !state.control || !backup.available })]),
    !running && !backup.targets?.length ? el('p', { className: 'muted' }, 'Connect a USB drive to the MiSTer.') : '');
  if (running) setTimeout(() => box.isConnected && again(), 2000);
}
