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

/** Native range input: usable by touch and by keyboard on both builds. */
export function settingsVolume(key: string, label: string, value: number,
  change: (value: number, event: Event) => void, after?: () => void) {
  const row = document.createElement('label');
  row.className = 'settings-volume';
  const heading = document.createElement('span');
  heading.className = 'settings-volume-heading';
  heading.textContent = label;
  const output = document.createElement('output');
  output.className = 'settings-volume-value';
  heading.append(output);
  const input = document.createElement('input');
  input.id = 'volume-' + key;
  input.type = 'range';
  input.min = '0';
  input.max = '200';
  input.step = '5';
  input.setAttribute('aria-label', label);
  input.valueAsNumber = value;
  output.htmlFor.value = input.id;
  const refresh = () => {
    const next = input.valueAsNumber;
    output.textContent = next + '%';
    input.setAttribute('aria-valuetext', next + '%');
    input.style.setProperty('--volume-fill', next / 2 + '%');
  };
  input.oninput = event => { change(input.valueAsNumber, event); refresh(); };
  if (after) input.onchange = after;
  row.append(heading, input);
  refresh();
  return row;
}
