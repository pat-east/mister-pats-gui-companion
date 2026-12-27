// The disc drive: what is in it, start it, and back it up to a USB drive.
import { button, bytes, call, confirm, el, facts, skeletonPanels, spinner, toast } from './dom.js';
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

function renderDisc(disc) {
  const media = { noDrive: 'No drive', noDisc: 'No disc', checking: 'Checking', readable: 'Ready', unsupported: 'Not supported', unreadable: 'Unreadable' };
  const start = el('button', {
    type: 'button',
    className: 'primary',
    disabled: !state.control || !disc.canStart,
    onclick: () => call('startDisc').then(() => toast('Starting the disc')).catch((error) => toast(error.message)),
  }, 'Start disc');
  const backup = panel('Back up the disc', spinner('Asking the MiSTer.'));
  view.replaceChildren(pageHead('Disc drive').head, el('div', { className: 'panels' }, panel(disc.title || media[disc.media],
    facts([['State', media[disc.media]], ['Drive', disc.model], ['Console', disc.console === 'unknown' ? '' : disc.console], ['ID', disc.identifier], ['Region', disc.region]]),
    el('div', { className: 'actions' }, start,
      el('button', { type: 'button', onclick: () => state.show('disc') }, 'Refresh'))), backup));
  watchBackup(backup);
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
