export function settingsSwitch(key: string, label: string, enabled: () => boolean,
  change: (event: MouseEvent) => void, hint?: string) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'settings-row';
  button.setAttribute('role', 'switch');
  button.setAttribute('aria-label', label);

  const copy = document.createElement('span');
  copy.className = 'settings-label';
  copy.append(label);
  if (hint) {
    const note = document.createElement('small');
    note.textContent = hint;
    copy.append(note);
    note.id = 'settings-' + key + '-hint';
    button.setAttribute('aria-describedby', note.id);
  }
  const pill = document.createElement('span');
  pill.className = 'settings-switch';
  pill.setAttribute('aria-hidden', 'true');
  const value = document.createElement('span');
  pill.append(value);
  const update = () => {
    const on = enabled();
    button.setAttribute('aria-checked', String(on));
    value.textContent = on ? 'Bật' : 'Tắt';
  };
  button.onclick = event => { change(event); update(); };
  button.append(copy, pill);
  update();
  return button;
}
