import { readLevelFeed } from '../src/level-feed.ts';
import type { Level } from '../src/rules.ts';

type Actions = { edit: (level: Level) => void; inspect: (level: Level) => void; create: (id: number) => void; saved: (level: Level) => void };
export function onlinePublishing(current: () => Level, actions: Actions) {
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const button = $<HTMLButtonElement>('publish');
  $('tabPublished').hidden = button.hidden = location.protocol !== 'https:';
  if (button.hidden) return { setEnabled() {}, async refresh() {}, async find() { return undefined; } };

  const dialog = $<HTMLDialogElement>('publish-dialog');
  const key = $<HTMLInputElement>('publish-key');
  const confirm = $<HTMLButtonElement>('publish-confirm');
  const error = $('publish-error');
  const toast = $<HTMLDialogElement>('publish-toast');
  const list = $('published-list');
  const listState = $('published-state');
  let chosen: Level | undefined;
  let removing = false;
  let live: Level[] = [];
  let notice = 0;
  // Hiện kết quả vừa lưu ngay cả khi Vercel chưa hoàn tất bản deploy mới.
  const pending = new Map<number, Level | null>();

  function ask(level: Level, remove: boolean) {
    chosen = structuredClone(level);
    removing = remove;
    error.textContent = '';
    $('publish-title').textContent = remove ? 'Xoá màn đã xuất bản?' : 'Đưa màn lên game';
    $('publish-target').textContent = 'Màn ' + level.id + ' · ' + level.name +
      (remove ? '. Màn sẽ rời danh sách online sau khi Vercel cập nhật.' : '. Nếu ID đã tồn tại, bản mới sẽ thay bản cũ.');
    confirm.textContent = remove ? 'Xác nhận xoá' : 'Xuất bản';
    confirm.classList.toggle('danger', remove);
    dialog.showModal();
  }

  function listedLevels() {
    const merged = new Map(live.map(level => [level.id, level]));
    for (const [id, value] of pending) {
      if (value) merged.set(id, value);
      else merged.delete(id);
    }
    return merged;
  }

  function paintList() {
    const merged = listedLevels();
    list.replaceChildren();
    for (const [id, level] of [...merged].sort(([a], [b]) => a - b)) {
      const row = document.createElement('div');
      const name = document.createElement('b');
      const inspectButton = document.createElement('button');
      const editButton = document.createElement('button');
      const removeButton = document.createElement('button');
      const details = document.createElement('div');
      name.textContent = 'Màn ' + id + ' · ' + level.name;
      const summary = document.createElement('p');
      const district = (level as Level & {district?: string}).district;
      const districts: Record<string,string> = { orchard:'Bến Vườn', market:'Chợ Nổi', junction:'Ngã Ba Mekong' };
      summary.textContent = (districts[district ?? 'orchard'] ?? 'Bến Vườn') + ' · ' +
        level.rows.length + ' hàng × ' + level.rows[0].length + ' cột';
      details.append(name, summary);
      inspectButton.textContent = 'Xem';
      inspectButton.setAttribute('aria-label', 'Xem màn ' + id);
      inspectButton.onclick = () => actions.inspect(level);
      editButton.textContent = 'Sửa';
      editButton.setAttribute('aria-label', 'Sửa màn ' + id);
      editButton.onclick = () => actions.edit(level);
      removeButton.textContent = 'Xoá';
      removeButton.className = 'danger';
      removeButton.setAttribute('aria-label', 'Xoá màn ' + id);
      removeButton.onclick = () => ask(level, true);
      const controls = document.createElement('div');
      controls.className = 'manage-actions';
      controls.append(inspectButton, editButton, removeButton);
      row.append(details, controls);
      list.append(row);
    }
    listState.textContent = pending.size ? 'Đang đồng bộ thay đổi lên game…' :
      merged.size ? 'Chỉ quản lý màn online. Màn 1–5 không đổi.' : 'Chưa có màn online.';
  }

  async function refresh() {
    try {
      const response = await fetch('/levels.json', { cache: 'no-store' });
      if (!response.ok) throw Error();
      live = readLevelFeed(await response.json(), []).filter(level => level.id > 5);
      $<HTMLButtonElement>('published-new').disabled = false;
      for (const [id, value] of pending) {
        if (JSON.stringify(live.find(level => level.id === id) ?? null) === JSON.stringify(value)) pending.delete(id);
      }
      paintList();
    } catch { listState.textContent = 'Chưa đọc được danh sách online.'; }
  }

  function notify(title: string, detail: string, done: boolean) {
    toast.dataset.done = String(done);
    $('publish-toast-title').textContent = title;
    $('publish-toast-detail').textContent = detail;
    $('publish-toast-play').hidden = !done;
  }

  async function watchUpdate(level: Level, remove: boolean) {
    const id = ++notice;
    const subject = 'Màn ' + level.id + ' · ' + level.name;
    notify(remove ? 'Đã lưu lệnh xoá' : 'Đã lưu ' + subject,
      remove ? subject + ' đang được gỡ khỏi game.' : 'Đang đồng bộ lên game. Không cần tải lại bản build.', false);
    toast.showModal();
    for (let i = 0; i < 10 && notice === id; i++) {
      await new Promise(resolve => setTimeout(resolve, 3500));
      if (notice !== id) return;
      await refresh();
      if (notice !== id) return;
      if (!pending.has(level.id)) {
        if (toast.open) notify((remove ? 'Đã xoá ' : 'Đã xuất bản ') + subject,
          remove ? 'Màn không còn trong danh sách online. Mở lại game để thấy thay đổi.' :
            'Màn đã có trong danh sách online. Mở lại game để cập nhật.', true);
        return;
      }
    }
    if (notice === id && toast.open) {
      notify('Đã lưu ' + subject, 'Game chưa nhận bản mới. Bấm Làm mới trong danh sách để kiểm tra lại.', false);
    }
  }

  $('publish-toast-close').onclick = () => toast.close();
  button.onclick = () => ask(current(), false);
  $('published-refresh').onclick = refresh;
  $('published-new').onclick = () => {
    const next = Math.max(5, ...listedLevels().keys()) + 1;
    actions.create(next);
  };
  $('publish-cancel').onclick = () => dialog.close();
  dialog.addEventListener('close', () => { key.value = ''; });
  $<HTMLFormElement>('publish-form').onsubmit = async event => {
    event.preventDefault();
    if (!chosen) return;
    const level = chosen;
    const remove = removing;
    confirm.disabled = true;
    error.textContent = 'Đang gửi thay đổi lên GitHub…';
    try {
      const response = await fetch('/api/publish-level', {
        method: remove ? 'DELETE' : 'POST',
        headers: { Authorization: 'Bearer ' + key.value.trim(), 'Content-Type': 'application/json' },
        body: JSON.stringify(level),
      });
      const result = await response.json();
      if (!response.ok) { error.textContent = result.message; return; }
      pending.set(level.id, remove ? null : readLevelFeed({ version: 1, levels: [level] }, [])[0]);
      paintList();
      if (!remove) actions.saved(level);
      dialog.close();
      void watchUpdate(level, remove);
    } catch {
      error.textContent = 'Chưa xác nhận được kết quả. Làm mới danh sách trước khi gửi lại.';
    } finally {
      confirm.disabled = false;
    }
  };
  void refresh();
  return {
    refresh,
    async find(id: number) { await refresh(); return listedLevels().get(id); },
    setEnabled(solved: boolean) {
      button.disabled = !solved || current().id < 6;
      button.title = current().id < 6 ? 'Màn 1–5 nằm sẵn trong game.' : 'Cần kiểm có lời giải trước khi xuất bản.';
    },
  };
}
