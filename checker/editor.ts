import { COLORS, colorCodes, colorRows, validateLevel, type Color, type Level } from '../src/rules.ts';

type Draft = Level & { district?: string };
type Brush = Color | '.' | '#';
const tools = [...colorCodes, '.', '#'] as const;
function label(key: Brush) {
  return key === '.' ? 'Nước' : key === '#' ? 'Cồn' : COLORS[key].color;
}
const $ = (id: string) => document.getElementById(id)!;
const field = (id: string) => $(id) as HTMLInputElement;
const blank = (id = 6): Draft => ({
  id, name: 'Chợ sớm', district: 'market', hint: '', dockCapacity: 5, rows: Array(5).fill('.....'),
});

export function setupEditor(boat: (f: Color) => HTMLImageElement, verify: (text: string) => void, canPublish: (ready: boolean) => void) {
  const grid = $('canvas');
  const history: Draft[] = [];
  let draft = blank();
  let brush: Brush = 'y';
  const solved = new Set<string>();
  let changed = false;
  let valid = false;
  let endpoints = new Set<number>();
  const json = () => JSON.stringify(draft, null, 2);
  let fixedId = false;

  function remember() {
    history.push(structuredClone(draft));
    if (history.length > 60) history.shift();
    changed = true;
  }

  function update() {
    const cells = draft.rows.join('');
    const boats = cells.replace(/[.#]/g, '');
    $('json').textContent = json();
    $('totals').textContent = boats.length + ' ghe · Bến 5 chỗ';
    for (const color of colorCodes) {
      const count = boats.split(color).length - 1;
      $('count'+color).textContent = color + ' · ' + count;
      $('count'+color).className = count % 3 ? 'red' : 'green';
    }
    const warning = $('warning');
    valid = false;
    try {
      validateLevel(draft);
      valid = true;
      const ok = solved.has(json());
      warning.className = ok ? 'green' : 'amber';
      warning.textContent = ok ? 'Đã kiểm · Giải được trong ' + boats.length + ' lượt.' :
        'Chưa có lời giải đã xác nhận. Chỉ tải bản nháp nếu chưa kiểm xong.';
    } catch (error) {
      warning.className = 'red';
      warning.textContent = (error as Error).message;
    }
    $('undo').toggleAttribute('disabled', !history.length);
    $('save').toggleAttribute('disabled', !valid);
    canPublish(valid && solved.has(json()));
    $('verify').toggleAttribute('disabled', !valid);
  }

  function paintTile(tile: HTMLElement, i: number, ch: Brush) {
    tile.textContent = String(i);
    tile.setAttribute('aria-label', 'Ô ' + i + ' · ' + label(ch));
    tile.classList.toggle('land', ch === '#');
    if (ch !== '.' && ch !== '#') tile.append(boat(ch));
  }

  function render() {
    const width = draft.rows[0].length;
    field('id').value = String(draft.id);
    field('id').readOnly = fixedId;
    $('editor-title').textContent = fixedId ? 'Chỉnh Màn ' + draft.id : 'Thông tin màn';
    field('title').value = draft.name;
    field('tip').value = draft.hint;
    field('district').value = draft.district ?? '';
    field('height').value = String(draft.rows.length);
    field('width').value = String(width);
    const locked = !!draft.barriers?.length;
    field('height').disabled = field('width').disabled = locked;
    $('walls').textContent = locked ? 'Giữ nguyên gờ đất màu nâu. Không thể đổi kích thước hoặc đặt cồn ở hai đầu gờ.' : '';
    grid.replaceChildren();
    grid.style.gridTemplateColumns = 'repeat(' + width + ',1fr)';
    grid.style.maxWidth = width * 68 + 'px';
    for (const [i,ch] of [...draft.rows.join('')].entries()) {
      const tile = document.createElement('button');
      tile.dataset.index = String(i);
      paintTile(tile, i, ch as Brush);
      tile.onclick = e => { if (!e.detail) { stroke = false; paint(i); } };
      grid.append(tile);
    }
    endpoints = new Set();
    for (const [a,b] of draft.barriers ?? []) {
      const first = a[0]*width+a[1], second = b[0]*width+b[1];
      endpoints.add(first);
      endpoints.add(second);
      grid.children[Math.min(first,second)].classList.add(a[0] === b[0] ? 'right' : 'bottom');
    }
    update();
  }

  for (const key of tools) {
    const button = document.createElement('button');
    button.dataset.tool = key;
    button.setAttribute('aria-pressed', String(key === brush));
    const text = document.createElement('span');
    text.textContent = label(key);
    if (key === '.' || key === '#') {
      const swatch = document.createElement('span');
      swatch.className = key === '.' ? 'swatch' : 'swatch land';
      swatch.textContent = key;
      button.append(swatch);
    } else {
      button.title = COLORS[key].color + ' · ' + COLORS[key].name;
      button.style.setProperty("--swatch", COLORS[key].hull);
      const count = document.createElement('b');
      count.id = 'count'+key;
      text.append(document.createElement('br'), count);
      const image = boat(key);
      image.alt = '';
      button.append(image);
    }
    button.append(text);
    button.onclick = () => {
      brush = key;
      for (const item of $('palette').children) item.setAttribute('aria-pressed', String(item === button));
    };
    $('palette').append(button);
  }

  // Một lần kéo là một lần hoàn tác. Nội suy nếu con trỏ đi qua nhiều ô giữa hai sự kiện.
  let stroke = false;
  let pointer = -1;
  let last: number | undefined;
  function paint(index: number) {
    const width = draft.rows[0].length;
    const row = Math.floor(index / width), col = index % width;
    const line = draft.rows[row];
    if (line[col] === brush || (brush === '#' && endpoints.has(index))) return;
    if (!stroke) remember();
    stroke = true;
    draft.rows[row] = line.slice(0,col) + brush + line.slice(col+1);
    paintTile(grid.children[index] as HTMLElement, index, brush);
    update();
  }
  function drag(e: PointerEvent) {
    if (e.pointerId !== pointer) return;
    const tile = document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-index]');
    if (!tile) return;
    const index = Number(tile.dataset.index);
    const w = draft.rows[0].length;
    const prev = last ?? index;
    const x = prev % w, y = Math.floor(prev/w);
    const dx = index % w - x, dy = Math.floor(index/w) - y;
    const n = Math.max(1, Math.abs(dx), Math.abs(dy));
    for (let i = 1; i <= n; i++) paint(Math.round(y+dy*i/n)*w + Math.round(x+dx*i/n));
    last = index;
  }
  grid.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    pointer = e.pointerId;
    stroke = false;
    last = undefined;
    grid.setPointerCapture(pointer);
    drag(e);
  };
  grid.onpointermove = drag;
  grid.onlostpointercapture = () => { pointer = -1; };

  for (const [id,max] of [['height',8],['width',7]] as const) {
    const select = $(id) as HTMLSelectElement;
    for (let n=1; n<=max; n++) select.add(new Option(String(n)));
    select.onchange = () => {
      remember();
      const width = Number(field('width').value);
      draft.rows = Array.from({length:Number(field('height').value)}, (_,i) =>
        (draft.rows[i] ?? '').padEnd(width,'.').slice(0,width));
      render();
    };
  }
  for (const id of ['id','title','tip','district']) {
    field(id).oninput = () => {
      changed = true;
      draft.id = Number(field('id').value);
      draft.name = field('title').value;
      draft.hint = field('tip').value;
      if (field('district').value) draft.district = field('district').value;
      else delete draft.district;
      update();
    };
  }
  $('undo').onclick = () => {
    const previous = history.pop();
    if (!previous) return;
    draft.rows = previous.rows;
    render();
  };
  function open(level: Draft, lockId = false) {
    if (changed && !confirm('Thay bản vẽ hiện tại? Các thay đổi chưa tải sẽ mất.')) return false;
    history.length = 0;
    changed = false;
    draft = structuredClone(level);
    fixedId = lockId;
    draft.rows = colorRows(level.rows);
    render();
    return true;
  }
  $('fresh').onclick = () => open(blank());
  $('verify').onclick = () => { if (valid) verify(json()); };
  $('save').onclick = () => {
    if (!valid || (!solved.has(json()) && !confirm('Màn chưa được xác nhận có lời giải. Tải bản nháp JSON?'))) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([json()+'\n'], {type:'application/json'}));
    link.download = String(draft.id).padStart(2,'0') + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  render();
  return { open, current: () => draft, create: (id: number) => open(blank(id)),
    saved(level: Level) { if (JSON.stringify(level) === JSON.stringify(draft)) changed = false; },
    checked(level: Level, ok: boolean) {
    if (ok) solved.add(JSON.stringify({ ...level, rows: colorRows(level.rows) },null,2));
    update();
  }};
}
