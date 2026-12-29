// The on-screen gamepad: a floating button above the footer, and the pad that opens there. Each click is one short
// press, sent through the API; nothing can be held.
import { call, el, icon, toast } from './dom.js';
import { padKeys, usablePads } from './pad-map.js';
import { state } from './state.js';

const MAX_WAITING = 4; // presses the MiSTer has not taken yet; more clicks are not piled up

const toggle = document.querySelector('#remote-toggle');
const panel = document.querySelector('#remote');

let pads = [];
let chosen = '';
let settings = {};
let waiting = 0;
let opening = 0;

export const remoteFocused = () => (!panel.hidden && panel.contains(document.activeElement) ? panel : null);

export function closeRemote() {
  if (panel.hidden) return;
  const hadFocus = panel.contains(document.activeElement);
  panel.hidden = true;
  toggle.ariaExpanded = 'false';
  toggle.replaceChildren(icon('dpad-fill'));
  if (hadFocus) toggle.focus();
}

// Only where the MiSTer's GUI takes key presses.
export function offerRemote(offered) {
  closeRemote();
  toggle.hidden = !offered;
}

async function send([controllerId, body]) {
  if (waiting >= MAX_WAITING) return;
  waiting++;
  try {
    await call('press', controllerId, body);
  } catch (error) {
    if (!error.dropped) toast(error.message);
  } finally {
    waiting--;
  }
}

function draw() {
  const pad = pads.find((item) => item.id === chosen);
  const keys = padKeys({ style: settings.faceButtonLabels, confirmButton: settings.confirmButton, pad });
  const at = panel.contains(document.activeElement) ? document.activeElement.dataset.place : null;
  const key = (place, content = keys[place].label) => el('button', {
    type: 'button',
    className: `pad-${place}`,
    'data-place': place,
    title: keys[place].label,
    ariaLabel: keys[place].label,
    disabled: !state.control || !keys[place].press,
    onclick: () => send(keys[place].press),
  }, content);

  const target = pads.length > 1
    ? el('select', { ariaLabel: 'Controller', onchange: (event) => { chosen = event.target.value; draw(); } },
      pads.map((item) => el('option', { value: item.id, selected: item.id === chosen }, item.name)))
    : el('span', { className: 'muted', title: pad?.name ?? '' }, pad?.name ?? 'Keyboard');

  panel.replaceChildren(
    el('div', { className: 'remote-head' }, target),
    state.control ? '' : el('p', { className: 'muted' }, 'Read only. Switch on "Allow control" on the MiSTer.'),
    el('div', { className: 'pad-shoulders' }, el('div', {}, key('l2'), key('l1')), el('div', {}, key('r1'), key('r2'))),
    el('div', { className: 'pad-main' },
      el('div', { className: 'pad-cross' }, key('up', icon('caret-up-fill')), key('left_', icon('caret-left-fill')), key('right_', icon('caret-right-fill')), key('down', icon('caret-down-fill'))),
      el('div', { className: 'pad-cross pad-face' }, key('top'), key('left'), key('right'), key('bottom'))),
    el('div', { className: 'pad-middle' }, key('select'), key('menu'), key('start')));
  if (at) panel.querySelector(`[data-place="${at}"]`)?.focus();
}

// Asked at each opening: pads come and go, and the settings can be changed on the MiSTer too.
async function refresh() {
  const mine = ++opening;
  const [controllers, gui] = await Promise.all([
    call('controllers').catch((error) => { toast(error.message); return {}; }),
    call('guiSettings').catch(() => ({})), // an older GUI: Xbox labels
  ]);
  if (mine !== opening || panel.hidden) return;
  pads = usablePads(controllers.items);
  if (!pads.some((item) => item.id === chosen)) chosen = pads[0]?.id ?? '';
  settings = gui;
  draw();
}

toggle.addEventListener('click', () => {
  if (!panel.hidden) return closeRemote();
  panel.hidden = false;
  toggle.ariaExpanded = 'true';
  toggle.replaceChildren(icon('x-lg'));
  panel.replaceChildren(el('span', { className: 'spinner' }));
  refresh();
});

document.addEventListener('gui-settings-changed', () => panel.hidden || refresh());
