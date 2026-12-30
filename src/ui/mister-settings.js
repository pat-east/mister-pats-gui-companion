// MiSTer.ini: every setting in its groups, as the GUI's "All settings", and the file itself.
import { button, call, el, form, sheet, spinner, failed, toast } from './dom.js';
import { state } from './state.js';

// The app cannot restart the MiSTer, and the change has to be kept on its screen (openapi.yaml, PUT /mister/ini).
const RESTART = 'Saved to MiSTer.ini. Restart the MiSTer at the device, then press A on its screen within 30 seconds to keep the change.';

export function openMisterSettings() {
  let section; // empty is the settings for every core
  const window_ = sheet('MiSTer settings', spinner('Reading MiSTer.ini.'));
  window_.dialog.classList.add('wide');

  async function load() {
    let data;
    try {
      data = await call('misterSettings', section);
    } catch (error) {
      window_.body.replaceChildren(failed(error.message, load));
      return;
    }
    render(data);
  }

  const shown = (item) => {
    if (item.value === null || item.value === undefined) return item.globalValue ? `${item.globalValue} (global)` : 'Default';
    return item.choices?.find((choice) => choice.value === item.value)?.label ?? item.value;
  };

  async function change(item) {
    const unset = '__default';
    const note = [item.help, item.advice && `Recommended: ${item.advice}`, item.warning, `MiSTer's default: ${item.default}`].filter(Boolean).join(' — ');
    const choices = item.kind === 'switch' && !item.choices?.length ? [{ value: '1', label: 'On' }, { value: '0', label: 'Off' }] : item.choices;
    const field = choices?.length
      ? { id: 'value', label: item.name, value: item.value ?? unset, options: [[unset, 'Default'], ...choices.map((choice) => [choice.value, choice.label])] }
      : { id: 'value', label: `${item.name}${item.unit ? ` (${item.unit})` : ''}${item.min !== undefined ? ` from ${item.min} to ${item.max}` : ''}. Leave empty for the default.`, value: item.value ?? '', type: item.kind === 'number' ? 'number' : 'text' };
    const values = await form(item.name, [field], 'Save', note);
    if (!values) return;
    const empty = values.value === unset || values.value === '';
    await call('changeMisterSettings', [empty ? { key: item.key, unset: true } : { key: item.key, value: values.value }], section);
    toast(RESTART);
    load();
  }

  function render(data) {
    const sections = el('select', { ariaLabel: 'Section' }, el('option', { value: '' }, 'All cores'),
      (data.sections ?? []).map((entry) => el('option', { value: entry.name }, `${entry.name}${entry.inFile ? ' (has own settings)' : ''}`)));
    if (section) {
      // The core's own answer has no list of cores.
      sections.append(el('option', { value: section }, section));
    }
    sections.value = section ?? '';
    sections.addEventListener('change', () => { section = sections.value || undefined; load(); });

    const pending = data.pending?.state && data.pending.state !== 'none'
      ? el('p', { className: 'warn' }, { savedNotRestarted: RESTART, confirming: `Keep the change on the MiSTer: ${data.pending.secondsLeft} seconds left.`, expired: 'The time ran out; the old settings come back.' }[data.pending.state])
      : '';

    window_.body.replaceChildren(
      el('div', { className: 'actions' }, sections, button('Edit MiSTer.ini', editFile, { disabled: !state.control })),
      pending,
      ...data.groups.flatMap((group) => {
        const items = data.items.filter((item) => item.group === group.id);
        if (!items.length) return [];
        return [el('details', {}, el('summary', {}, group.name, el('span', { className: 'muted' }, ` ${group.help ?? ''}`)),
          items.map((item) => el('button', {
            type: 'button',
            className: 'entry split',
            title: item.help,
            disabled: !state.control || !item.editable,
            onclick: () => change(item).catch((error) => toast(error.message)),
          }, el('span', {}, item.name), el('span', { className: item.state === 'set' ? 'set' : 'muted' }, shown(item)))))];
      }));
  }

  async function editFile() {
    const file = await call('misterIni');
    const values = await form('MiSTer.ini', [{ id: 'content', label: 'The whole file', value: file.content, type: 'textarea' }], 'Write to the MiSTer',
      'A wrong value can leave the MiSTer without a picture. The MiSTer keeps the old file until you confirm the new one.');
    if (!values || values.content === file.content) return;
    await call('saveMisterIni', values.content, file.sha256);
    toast(RESTART);
    load();
  }

  load();
}
