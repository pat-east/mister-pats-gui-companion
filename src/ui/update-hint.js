// Bottom right: the GUI's version on the MiSTer, and a word when there is a newer one. A click opens the update
// dialog. Only what the MiSTer already knows is read; looking for a release stays the user's (or the GUI's) step.
import { openUpdate } from './actions.js';
import { call, el, icon } from './dom.js';
import { state } from './state.js';

const BUSY = ['downloading', 'verifying', 'installing'];

// Always a button, whatever the MiSTer answers: the way to the update never closes.
function paint(slot, news) {
  slot.replaceChildren(el('button', {
    type: 'button',
    className: news ? 'news' : '',
    title: news ? `Running ${state.version}` : 'Updates',
    onclick: () => openUpdate(refreshVersion),
  }, news ? [icon('exclamation-circle'), ` ${news}`] : `Version ${state.version || 'unknown'}`));
}

export function versionSlot() {
  const slot = el('span', { id: 'gui-version' });
  paint(slot, '');
  return slot;
}

export async function refreshVersion() {
  let update;
  try {
    update = await call('guiUpdate');
  } catch {
    return; // the dialog says what is wrong
  }
  const slot = document.querySelector('#gui-version');
  if (!slot) return;
  state.version = update.currentVersion ?? state.version;
  const news = update.phase === 'ready' ? 'Restart the MiSTer at the device to finish the update'
    : BUSY.includes(update.phase) ? 'Updating…'
      : update.canInstall && update.latestVersion ? `Update ${update.latestVersion} available` : '';
  paint(slot, news);
}
