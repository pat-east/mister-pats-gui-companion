// What each key of the on-screen gamepad is called and what it sends. Keys are places on a pad, not letters:
// what is pressed at the bottom here has to arrive as "bottom" on the MiSTer.

const LABELS = {
  xbox: { bottom: 'A', right: 'B', left: 'X', top: 'Y', l1: 'LB', l2: 'LT', r1: 'RB', r2: 'RT' },
  playstation: { bottom: '✕', right: '○', left: '□', top: '△', l1: 'L1', l2: 'L2', r1: 'R1', r2: 'R2' },
  nintendo: { bottom: 'B', right: 'A', left: 'Y', top: 'X', l1: 'L', l2: 'ZL', r1: 'R', r2: 'ZR' },
};
const NAMES = { up: 'Up', down: 'Down', left_: 'Left', right_: 'Right', select: 'Select', start: 'Start', menu: 'Menu' };

// The API's button names are fixed kernel codes, named as an Xbox pad reports them.
const XBOX = { bottom: 'a', right: 'b', left: 'x', top: 'y', l1: 'l1', l2: 'l2', r1: 'r1', r2: 'r2', select: 'select', start: 'start', up: 'up', down: 'down', left_: 'left', right_: 'right' };
// A Sony pad numbers its left and top button the other way round.
const SONY = { ...XBOX, left: 'y', top: 'x' };
const SONY_VENDOR = 0x054c;
// Some pads in Xbox mode number their ten buttons without gaps (8BitDo over Bluetooth), so the names sit on other buttons.
// The GUI reads the raw codes as below; their triggers are no buttons.
const GAPLESS = { ...XBOX, left: '0x132', top: '0x133', l1: '0x134', r1: '0x135', l2: null, r2: null, select: '0x136', start: '0x137' };

const gapless = (buttons) => ['a', 'b', 'x', 'y', 'l1', 'r1', 'l2', 'r2'].every((name) => buttons.includes(name))
  && !['select', 'start', 'guide', 'l3', 'r3'].some((name) => buttons.includes(name));

// Without a gamepad: the keys the GUI reads as its buttons. Enter is Start there, Space confirms.
const KEYS = { bottom: 'space', right: 'esc', left: 'x', top: 'y', l1: 'ctrl+left', r1: 'ctrl+right', start: 'enter', up: 'up', down: 'down', left_: 'left', right_: 'right' };

// Pads whose buttons the API can name. Others are left to the keyboard.
export const usablePads = (controllers = []) => controllers.filter((item) => item.kind === 'gamepad' && item.buttons?.includes('a'));

// {bottom: {label, press: [controllerId, body] | null}, …}; `press` is null for what cannot be sent.
export function padKeys({ style, confirmButton, pad } = {}) {
  const labels = { ...NAMES, ...(LABELS[style] ?? LABELS.xbox) };
  let names = KEYS;
  if (pad) names = gapless(pad.buttons) ? GAPLESS : pad.vendorId === SONY_VENDOR ? SONY : XBOX;
  // For a real pad the GUI swaps confirm and back itself; keys are not swapped, so that is done here.
  else if (confirmButton === 'right') names = { ...KEYS, bottom: KEYS.right, right: KEYS.bottom };
  const keys = {};
  for (const place of Object.keys(XBOX)) {
    const name = names[place];
    const known = pad ? name && (name.startsWith('0x') || pad.buttons.includes(name)) : name;
    keys[place] = { label: labels[place], press: known ? [pad ? pad.id : 'keyboard', pad ? { buttons: [name] } : { keys: [name] }] : null };
  }
  // The MiSTer's menu has no button of its own on every pad; F12 opens it everywhere.
  keys.menu = { label: labels.menu, press: ['keyboard', { keys: ['f12'] }] };
  return keys;
}
