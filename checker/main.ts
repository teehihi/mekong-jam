import { setupEditor } from './editor.ts';
import { onlinePublishing } from './publish.ts';
import logo from '../artwork/mekong-jam-logo.webp?inline';
import Checker from './worker.ts?worker&inline';
import { levels } from '../src/levels.ts';
import { validateLevel, COLORS, type Color, type Level } from '../src/rules.ts';
import type { checkLevel } from '../src/check-level.ts';

type Result = ReturnType<typeof checkLevel> & { level: Level };
const images = import.meta.glob('../public/assets/boats/*.webp', { eager: true, query: '?inline', import: 'default' });
const $ = (id: string) => document.getElementById(id)!;
($('logo') as HTMLImageElement).src = logo;
type StudioPage = 'check' | 'draw' | 'published';
function showPage(page: StudioPage, hash?: string) {
  if (hash !== undefined && location.hash !== hash) history.pushState(null, '', hash);
  for (const [view, button] of [['check', 'tabCheck'], ['draw', 'tabDraw'], ['published', 'tabPublished']]) {
    $(view).hidden = view !== page;
    $(button).setAttribute('aria-pressed', String(view === page));
  }
  window.scrollTo(0, 0);
}
const tab = (draw: boolean) => showPage(draw ? 'draw' : 'check', draw ? '#tao-man' : '#kiem-man');
$('tabCheck').onclick = () => tab(false);
$('tabDraw').onclick = () => tab(true);
$('tabPublished').onclick = () => { showPage('published', '#quan-ly'); void publishing.refresh(); };
const select = $('sample') as HTMLSelectElement;
const file = $('file') as HTMLInputElement;
const budget = $('limit') as HTMLInputElement;
let source = '';
let worker: Worker | undefined;
let result: Result | undefined;
let editable: Level | undefined;
let step = 0;
let revision = 0;

function boat(color: Color) {
  const image = new Image();
  image.src = images['../public/assets/boats/' + COLORS[color].asset + '.webp'] as string;
  image.alt = COLORS[color].color + ' · ' + COLORS[color].name;
  image.title = image.alt;
  return image;
}

function display(index: number) {
  if (!result) return;
  step = index;
  const { level, frames, path } = result;
  const state = frames[step];
  const columns = level.rows[0].length;
  const board = $('board');
  board.replaceChildren();
  board.style.gridTemplateColumns = 'repeat(' + columns + ',1fr)';
  board.style.maxWidth = 58 * columns + 'px';
  for (const [i, cell] of [...level.rows.join('')].entries()) {
    const tile = document.createElement('div');
    tile.textContent = String(i);
    if (cell === '#') tile.className = 'land';
    if (path?.[step] === i) tile.className = 'target';
    if (state.boats[i]) tile.append(boat(state.boats[i]));
    board.append(tile);
  }
  for (const [a,b] of level.barriers ?? []) {
    const start = Math.min(a[0],b[0]) * columns + Math.min(a[1],b[1]);
    board.children[start].classList.add(a[0] === b[0] ? 'right' : 'bottom');
  }
  $('dock').replaceChildren();
  const sorted = [...new Set(state.dock)].flatMap(f => state.dock.filter(v => v === f));
  for (let i = 0; i < level.dockCapacity; i++) {
    const slot = document.createElement('div');
    if (sorted[i]) slot.append(boat(sorted[i]));
    $('dock').append(slot);
  }
  $('back').toggleAttribute('disabled', !step);
  $('next').toggleAttribute('disabled', !path || step === path.length);
  $('step').textContent = path ? 'Bước ' + step + ' / ' + path.length : 'Ban đầu';
  $('hint').textContent = !path ? '' : step === path.length ? 'Đã dọn sạch bến!' :
    'Tiếp theo · Ô ' + path[step] + (step && state.dock.length < frames[step-1].dock.length ? ' · Vừa ghép bộ ba' : '');
  Array.from($('path').children).forEach((button,i) => {
    button.className = i < step ? 'done' : i === step ? 'upcoming' : '';
  });
}

function status(title: string, detail: string, color = '') {
  $('status').textContent = title;
  $('detail').textContent = detail;
  $('status').className = color;
}

function show(data: Result & { error?: string }) {
  // Cho phép sửa cả màn đúng schema nhưng có túi nước kín.
  if (data.level) {
    try {
      validateLevel(data.level);
      editable = data.level;
      $('edit').removeAttribute('disabled');
    } catch { /* Worker gửi lỗi cụ thể bên dưới. */ }
  }
  if (data.error) return status('Dữ liệu không hợp lệ', data.error, 'red');
  result = data;
  editor.checked(data.level, !!data.path);
  const { level, visited, capped, path } = data;
  $('name').textContent = 'Màn ' + level.id + ' · ' + level.name;
  const count = visited.toLocaleString('vi-VN') + ' trạng thái đã xét';
  if (capped) status('Hết ngân sách', count + '. Chưa kết luận được. Hãy tăng giới hạn.', 'amber');
  else if (!path) status('Vô nghiệm', count + '. Đã xét hết các khả năng.', 'red');
  else {
    status('Giải được', 'Tối thiểu ' + path.length + ' lượt · ' + count, 'green');
    $('note').textContent = 'Mỗi lượt lấy một ghe. Muốn dọn hết ' + data.count + ' ghe cần đúng ' + data.count + ' lượt.';
    path.forEach((cell,i) => {
      const button = document.createElement('button');
      button.textContent = String(cell);
      button.title = 'Bước ' + (i+1) + ' · Ô ' + cell;
      button.setAttribute('aria-label', button.title);
      button.onclick = () => display(i+1);
      $('path').append(button);
    });
  }
  display(0);
}

function clear() {
  worker?.terminate();
  $('edit').toggleAttribute('disabled', true);
  result = undefined;
  editable = undefined;
  for (const id of ['board','path','dock','step','hint','note']) $(id).replaceChildren();
  $('name').textContent = 'Bản đồ';
  for (const id of ['next','back']) $(id).toggleAttribute('disabled', true);
}

function run() {
  clear();
  if (!Number.isSafeInteger(budget.valueAsNumber) || budget.valueAsNumber < 1)
    return status('Giới hạn không hợp lệ', 'Nhập một số nguyên dương.', 'red');
  status('Đang kiểm…', 'Bạn có thể chọn màn khác để dừng.');
  try {
    const task = worker = new Checker();
    task.onmessage = event => {
      if (worker === task) show(event.data);
      task.terminate();
    };
    task.onerror = () => {
      if (worker === task) status('Chưa kết luận', 'Trình duyệt không chạy được Worker.', 'red');
      task.terminate();
    };
    task.postMessage({ text: source, limit: budget.valueAsNumber });
  } catch {
    status('Chưa kết luận', 'Không khởi động được Worker.', 'red');
  }
}

async function loadFile(f?: File) {
  if (!f) return;
  tab(false);
  const version = ++revision;
  clear();
  select.value = '';
  $('filename').textContent = f.name;
  $('run').toggleAttribute('disabled', true);
  status('Đang đọc…', '');
  try {
    const text = await f.text();
    if (version !== revision) return;
    source = text;
    $('run').toggleAttribute('disabled', false);
    run();
  } catch {
    if (version === revision) status('Không đọc được file', 'Hãy chọn lại file JSON.', 'red');
  }
}

let publishing: ReturnType<typeof onlinePublishing>;
function verifyDraft(text: string, hash = '#kiem-man') {
  revision++;
  source = text;
  select.value = '';
  $('filename').textContent = 'Bản vẽ · Chọn file khác';
  $('run').removeAttribute('disabled');
  showPage('check', hash);
  run();
}
const editor = setupEditor(boat, verifyDraft, ready => publishing?.setEnabled(ready));
publishing = onlinePublishing(editor.current, levels, {
  edit(level) {
    if (editor.open(level, true)) showPage('draw', '#chinh-sua/' + level.id);
  },
  inspect(level) { verifyDraft(JSON.stringify(level, null, 2), '#xem/' + level.id); },
  create(id) { if (editor.create(id)) tab(true); },
  saved: editor.saved,
});
$('edit').onclick = () => {
  if (editable && editor.open(editable)) tab(true);
};
select.add(new Option('File riêng', ''));
select.options[0].disabled = true;
for (const level of levels) select.add(new Option('Màn ' + level.id + ' · ' + level.name, String(level.id)));
function sample() {
  revision++;
  $('run').toggleAttribute('disabled', false);
  $('filename').textContent = 'Chọn hoặc thả file JSON';
  source = JSON.stringify(levels.find(l => l.id === Number(select.value)));
  run();
}
select.onchange = sample;
file.onchange = () => { void loadFile(file.files?.[0]); file.value = ''; };
document.ondragover = e => e.preventDefault();
document.ondrop = e => { e.preventDefault(); void loadFile(e.dataTransfer?.files[0]); };
document.querySelector('form')!.onsubmit = e => { e.preventDefault(); run(); };
$('back').onclick = () => display(step-1);
$('next').onclick = () => display(step+1);
select.value = String(levels.find(l => l.id === 5)?.id ?? levels[0].id);
sample();
async function restorePage() {
  const route = location.hash.slice(1);
  const match = /^(chinh-sua|xem)\/(\d+)$/.exec(route);
  if (location.protocol === 'https:' && match) {
    showPage('published');
    const id = Number(match[2]);
    const level = (match[1] === 'xem' ? levels.find(level => level.id === id) : undefined) ?? await publishing.find(id);
    if (location.hash !== '#' + route) return;
    if (level && match[1] === 'chinh-sua' && editor.open(level, true)) showPage('draw');
    else if (level && match[1] === 'xem') verifyDraft(JSON.stringify(level, null, 2), location.hash);
    return;
  }
  showPage(route === 'tao-man' ? 'draw' : route === 'quan-ly' && location.protocol === 'https:' ? 'published' : 'check');
}
window.addEventListener('popstate', () => void restorePage());
void restorePage();
