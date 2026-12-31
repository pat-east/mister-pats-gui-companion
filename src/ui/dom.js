// What every part of the page uses: building elements, calling the MiSTer, dialogs and loading placeholders.
// All text from the MiSTer goes in as text, never as HTML.
import { state } from './state.js';

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.flat(2).filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}
export const icon = (name) => el('i', { className: `bi bi-${name}` });

// A picture from RetroAchievements; without one (or without internet) the icon stays.
export function raPicture(address, fallback, className = '') {
  const box = el('span', { className: `ra-picture ${className}` }, icon(fallback));
  if (!address) return box;
  const img = el('img', {
    alt: '',
    loading: 'lazy',
    src: `art://ra/?${new URLSearchParams({ u: address, r: state.artRevision })}`,
    onload: () => box.querySelector('i')?.remove(),
    onerror: () => img.remove(),
  });
  box.append(img);
  return box;
}

const openDialogs = () => [...document.querySelectorAll('dialog[open]')];

let toastTimer;
// Kept here: a dialog that redraws itself takes the node out of the page with it.
const node = document.querySelector('#toast');
export function toast(message) {
  // An open dialog covers the page, so the message has to sit inside the topmost one.
  (openDialogs().at(-1) ?? document.body).append(node);
  node.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.textContent = ''; }, 5000);
}

// An answer of the main process: its data, or an error with a message for people.
export function unwrap(result) {
  if (result.ok) return result.data;
  const error = Object.assign(new Error(result.message), result);
  // Stop at once: five wrong tokens in a minute lock this computer out.
  if (result.status === 401) state.signOut('The token is no longer valid. It changes every time the API is switched on.');
  throw error;
}
export async function call(name, ...args) {
  const data = unwrap(await window.mister.call(name, ...args));
  if (name === 'changeGuiSettings') document.dispatchEvent(new Event('gui-settings-changed'));
  return data;
}

// For buttons: runs the action, shows what went wrong, and keeps the button still meanwhile.
export const act = (action) => async (event) => {
  const button = event?.currentTarget?.matches?.('button') ? event.currentTarget : null;
  if (button) button.disabled = true;
  try {
    await action(event);
  } catch (error) {
    if (!error.dropped) toast(error.message);
  } finally {
    if (button) button.disabled = false;
  }
};

export const button = (label, action, props = {}) => el('button', { type: 'button', onclick: act(action), ...props }, label);

export const achievementRow = (item) => el('div', { className: `achievement${item.earned ? ' earned' : ''}` },
  raPicture(item.imageUrl, item.earned ? 'trophy-fill' : 'trophy'),
  el('div', {}, el('strong', {}, item.title), el('div', { className: 'muted' }, item.description ?? '')),
  el('span', { className: 'muted' }, `${item.points ?? 0} points${item.earnedOn ? `, ${item.earnedOn}` : ''}${item.hardcore ? ', hardcore' : ''}`));

// ---- Dialogs -----------------------------------------------------------

// A click on the darkened page around a dialog closes it. The press has to start there too.
function closeOnOutside(dialog) {
  const outside = (event) => {
    const box = dialog.getBoundingClientRect();
    return event.target === dialog && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom);
  };
  let pressed = false;
  dialog.addEventListener('mousedown', (event) => { pressed = outside(event); });
  dialog.addEventListener('click', (event) => { if (pressed && outside(event)) dialog.close(); });
}

// Opens a dialog on top of whatever is open. It is removed when it closes.
export function sheet(title, ...children) {
  const body = el('div', { className: 'sheet-body' }, ...children);
  const dialog = el('dialog', { className: 'sheet' });
  if (title) dialog.append(el('div', { className: 'sheet-head' }, el('h1', {}, title), el('button', { type: 'button', ariaLabel: 'Close', onclick: () => dialog.close() }, icon('x-lg'))));
  dialog.append(body);
  dialog.addEventListener('close', () => {
    if (dialog.contains(node)) document.body.append(node);
    dialog.remove();
  });
  closeOnOutside(dialog);
  document.body.append(dialog);
  dialog.showModal();
  return { dialog, body, close: () => dialog.close() };
}
export const closeDialogs = () => openDialogs().reverse().forEach((dialog) => dialog.close());

// The game dialog stays in the page, so the message has to be moved out when it closes.
document.querySelector('#detail').addEventListener('close', () => document.body.append(node));

// Resolves to true only when the person presses the named button.
export function confirm(title, text, yes, kind = 'danger') {
  return new Promise((resolve) => {
    const window_ = sheet(title, el('p', { className: 'confirm-text' }, text));
    let answer = false;
    window_.body.append(el('div', { className: 'actions end' },
      el('button', { type: 'button', onclick: () => window_.close() }, 'Cancel'),
      el('button', { type: 'button', className: kind, onclick: () => { answer = true; window_.close(); } }, yes)));
    window_.dialog.addEventListener('close', () => resolve(answer));
  });
}

// A grid of icons to pick one from, so it is seen what is chosen. It has a `value` like any other field.
function iconPicker(names, value) {
  const spoken = (name) => name.replaceAll('-', ' ');
  const chosen = el('span', { className: 'muted' });
  const grid = el('div', { className: 'icon-grid', role: 'group', ariaLabel: 'Icon' });
  const box = el('div', { className: 'icon-picker' }, grid);
  const choose = (name) => {
    box.value = name;
    chosen.textContent = spoken(name);
    for (const node of grid.children) node.ariaPressed = String(node.dataset.icon === name);
  };
  grid.append(...names.map((name) => el('button', { type: 'button', title: spoken(name), ariaLabel: spoken(name), 'data-icon': name, onclick: () => choose(name) }, icon(name))));
  choose(names.includes(value) ? value : names[0]);
  box.caption = chosen;
  // Once on screen: the GUI's own icons are not in the font, so their picture comes from the MiSTer. Then show the chosen one.
  box.shown = () => {
    for (const node of grid.children) {
      if (getComputedStyle(node.firstChild, '::before').content !== 'none') continue;
      node.replaceChildren(el('img', { alt: '', src: `art://icon/?${new URLSearchParams({ n: node.dataset.icon })}` }));
    }
    const pressed = grid.querySelector('[aria-pressed="true"]');
    grid.scrollTop = pressed.offsetTop - grid.offsetTop - grid.clientHeight / 2 + pressed.offsetHeight / 2;
  };
  return box;
}

// A small form. `fields`: {id, label, value, type, options: [[value, label]], icons: [name]}. Resolves to the values, or null.
export function form(title, fields, submit = 'Save', note) {
  return new Promise((resolve) => {
    const inputs = fields.map((field) => {
      if (field.icons) return [field, iconPicker(field.icons, field.value)];
      const input = field.options
        ? el('select', { id: field.id }, field.options.map(([value, label]) => el('option', { value: String(value) }, label)))
        : el(field.type === 'textarea' ? 'textarea' : 'input', { id: field.id, spellcheck: false });
      if (field.type && field.type !== 'textarea') input.type = field.type;
      if (field.maxLength) input.maxLength = field.maxLength;
      if (field.value !== undefined && field.value !== null) input.value = String(field.value);
      return [field, input];
    });
    let result = null;
    const window_ = sheet(title);
    window_.body.append(el('form', {
      className: 'form',
      onsubmit: (event) => {
        event.preventDefault();
        result = Object.fromEntries(inputs.map(([field, input]) => [field.id, input.value]));
        window_.close();
      },
    },
    note ? el('p', { className: 'muted' }, note) : null,
    // Not a <label> around the icons: a click on its text would press the first one.
    inputs.map(([field, input]) => (field.icons
      ? el('div', { className: 'field' }, el('div', { className: 'field-head' }, field.label, input.caption), input)
      : el('label', {}, field.label, input))),
    el('div', { className: 'actions end' }, el('button', { type: 'button', onclick: () => window_.close() }, 'Cancel'),
      el('button', { type: 'submit', className: 'primary' }, submit))));
    window_.dialog.addEventListener('close', () => resolve(result));
    inputs.forEach(([, input]) => input.shown?.());
    inputs[0]?.[1].focus();
  });
}

export const facts = (pairs) => el('dl', { className: 'facts' },
  pairs.filter(([, value]) => value !== undefined && value !== null && value !== '')
    .flatMap(([label, value]) => [el('dt', {}, label), el('dd', {}, String(value))]));

export const bytes = (value) => (value >= 1e9 ? `${(value / 1e9).toFixed(1)} GB` : `${Math.round(value / 1e6)} MB`);

// ---- Loading -----------------------------------------------------------

// A spinner with words. After a few seconds it says how long it has been, so a slow MiSTer does not look like a hang.
export function spinner(text) {
  const label = el('span', {}, text);
  const node = el('div', { className: 'loader', role: 'status' }, el('span', { className: 'spinner' }), label);
  const started = Date.now();
  let shown = false;
  const timer = setInterval(() => {
    if (node.isConnected) shown = true;
    else if (shown) return clearInterval(timer);
    const seconds = Math.round((Date.now() - started) / 1000);
    if (seconds >= 3) label.textContent = `${text} The MiSTer is still working (${seconds} s)`;
  }, 1000);
  return node;
}

export const bone = (className) => el('span', { className: `bone ${className}` });
export const skeletonTiles = (count) => Array.from({ length: count }, () =>
  el('div', { className: 'tile skeleton', ariaHidden: 'true' }, el('span', { className: 'cover bone' }), bone('line'), bone('line short')));
export const skeletonGrid = (count = 18) => el('div', { className: 'grid' }, skeletonTiles(count));
export const skeletonPanels = (count) => el('div', { className: 'panels' }, Array.from({ length: count }, () =>
  el('div', { className: 'panel', ariaHidden: 'true' }, bone('title'), bone('line'), bone('line'), bone('line short'))));

export const failed = (message, retry) => el('div', { className: 'failed' },
  el('p', { className: 'error' }, message), el('button', { type: 'button', onclick: retry }, 'Try again'));

