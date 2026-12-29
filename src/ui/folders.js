// Game folders, as the GUI's page: the drives and added folders the games are read from. The dialog edits a copy, Save
// writes it and offers to build the game list.
import { button, call, confirm, el, failed, icon, sheet, spinner, toast } from './dom.js';
import { openJob } from './jobs.js';
import { state } from './state.js';

export const folderState = (folder) => {
  if (folder.reachable === false) return 'Not reachable';
  if (folder.systems === undefined) return '';
  return `${folder.systems} ${folder.systems === 1 ? 'system' : 'systems'}`;
};

export function openGameFolders(reload) {
  const window_ = sheet('Game folders');

  const load = async () => {
    window_.body.replaceChildren(spinner('Asking the MiSTer.'));
    try {
      edit(await call('gameFolders'));
    } catch (error) {
      window_.body.replaceChildren(failed(error.message, load));
    }
  };

  function edit(saved) {
    const off = !state.control;
    const folders = (saved.folders ?? []).map((folder) => ({ ...folder }));
    // Only what can be changed goes back; left out means removed, for an added folder.
    const wanted = () => ({ mergeSameSystem: merge.value === 'true', folders: folders.map(({ path, enabled }) => ({ path, enabled: Boolean(enabled) })) });

    const merge = el('select', { disabled: off },
      el('option', { value: 'false' }, 'Largest folder only'), el('option', { value: 'true' }, 'Merge'));
    merge.value = String(Boolean(saved.mergeSameSystem));
    const list = el('div', { className: 'folders' });
    const problem = el('p', { className: 'error', role: 'alert' });
    const path = el('input', { placeholder: '/media/cifs', ariaLabel: 'Folder to add', maxLength: 120, spellcheck: false, disabled: off });

    const save = button('Save', async () => {
      problem.textContent = '';
      if (JSON.stringify(wanted()) === before) return window_.close();
      try {
        await call('saveGameFolders', wanted());
      } catch (error) {
        if (error.status !== 400) throw error;
        problem.textContent = `Nothing was changed. Check the spelling of added folders and that a network share is mounted. (${error.message})`;
        return;
      }
      window_.close();
      reload();
      if (await confirm('Build the game list now?', 'The new folders apply once the game list is built again.', 'Build', 'primary')) {
        openJob('scan', 'Build game list', 'Searches the game folders for games.');
      } else toast('Saved. Build the game list to use the new folders.');
    }, { className: 'primary', disabled: off });
    const before = JSON.stringify(wanted());

    const paint = () => {
      list.replaceChildren(...(folders.length ? folders.map((folder) => el('div', { className: 'folder' },
        el('label', { className: 'check' },
          el('input', { type: 'checkbox', checked: Boolean(folder.enabled), disabled: off, onchange: (event) => { folder.enabled = event.target.checked; } }),
          el('span', {}, el('strong', {}, folder.path),
            el('span', { className: folder.reachable === false ? 'warn' : 'muted' }, folder.fresh ? 'Checked when you save' : folderState(folder)))),
        folder.added ? el('button', {
          type: 'button', title: 'Remove', ariaLabel: `Remove ${folder.path}`, disabled: off,
          onclick: () => { folders.splice(folders.indexOf(folder), 1); paint(); path.focus(); },
        }, icon('x-lg')) : null)) : [el('p', { className: 'muted' }, 'The MiSTer lists no folders.')]));
    };

    const add = () => {
      const value = path.value.trim().replace(/(.)\/+$/, '$1');
      problem.textContent = '';
      if (!value) return;
      if (!value.startsWith('/')) problem.textContent = 'Enter the full path, starting with /media.';
      else if (folders.some((folder) => folder.path === value)) problem.textContent = 'This folder is already in the list.';
      else {
        folders.push({ path: value, added: true, enabled: true, fresh: true });
        path.value = '';
        paint();
      }
    };

    window_.body.replaceChildren(
      el('div', { className: 'form' }, el('label', {}, 'System in two folders', merge)),
      list,
      el('form', { className: 'add-folder', onsubmit: (event) => { event.preventDefault(); add(); } },
        path, el('button', { type: 'submit', disabled: off }, icon('folder-plus'), ' Add folder')),
      problem,
      off ? el('p', { className: 'muted' }, 'To change folders, switch on "Allow control" on the MiSTer.') : '',
      el('div', { className: 'actions end' }, el('button', { type: 'button', onclick: () => window_.close() }, 'Cancel'), save));
    paint();
  }

  load();
}
