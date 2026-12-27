// Work the MiSTer does on its own: started here, watched by asking again until it ends.
import { button, call, el, sheet, spinner } from './dom.js';
import { state } from './state.js';

// Calls `tick` every two seconds for as long as the dialog is open and `tick` answers true.
export function poll(dialog, tick) {
  let timer;
  const run = async () => {
    clearTimeout(timer);
    if (!dialog.isConnected) return;
    if ((await tick()) && dialog.isConnected) timer = setTimeout(run, 2000);
  };
  dialog.addEventListener('close', () => clearTimeout(timer));
  run();
  return run;
}

export const progress = (done, total) => el('div', { className: 'progress' },
  el('progress', total ? { max: total, value: done } : {}), total ? el('span', { className: 'muted' }, `${done} of ${total}`) : null);

export function openJob(name, title, text) {
  const status = el('div', {}, spinner('Asking the MiSTer.'));
  const start = el('span');
  const window_ = sheet(title, el('p', {}, text), status, start);
  let again;
  const phases = { idle: 'Not running.', done: 'Finished.', cancelled: 'Stopped.', failed: 'It did not work.' };
  const go = button('Start', async () => { await call('startJob', name); again(); }, { className: 'primary', disabled: !state.control });
  const stop = button('Stop', async () => { await call('cancelJob', name); again(); }, { disabled: !state.control });
  start.append(el('div', { className: 'actions end' }, stop, go));
  again = poll(window_.dialog, async () => {
    try {
      const job = await call('job', name);
      const running = job.phase === 'running';
      go.hidden = running;
      stop.hidden = !running;
      status.replaceChildren(running ? spinner('Working.') : el('p', {}, phases[job.phase] ?? job.phase),
        running ? progress(job.done, job.total) : '', el('p', { className: 'muted' }, job.detail ?? ''));
      return running;
    } catch (error) {
      stop.hidden = true;
      status.replaceChildren(el('p', { className: 'error' }, error.message));
      return false;
    }
  });
}
