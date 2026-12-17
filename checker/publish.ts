import type { Level } from '../src/rules.ts';

export function onlinePublishing(current: () => Level) {
  const button = document.querySelector<HTMLButtonElement>('#publish')!;
  button.hidden = location.protocol !== 'https:';
  if (button.hidden) return () => {};
  const dialog = document.querySelector<HTMLDialogElement>('#publish-dialog')!;
  const form = document.querySelector<HTMLFormElement>('#publish-form')!;
  const key = document.querySelector<HTMLInputElement>('#publish-key')!;
  const confirm = document.querySelector<HTMLButtonElement>('#publish-confirm')!;
  const error = document.querySelector('#publish-error')!;
  const status = document.querySelector('#publish-status')!;

  button.onclick = () => {
    error.textContent = '';
    document.querySelector('#publish-target')!.textContent =
      'Màn ' + current().id + ' · ' + current().name + '. Nếu đã có màn này, bản mới sẽ thay bản cũ.';
    dialog.showModal();
  };
  document.querySelector<HTMLButtonElement>('#publish-cancel')!.onclick = () => dialog.close();
  dialog.addEventListener('close', () => { key.value = ''; });
  form.onsubmit = async event => {
    event.preventDefault();
    confirm.disabled = true;
    error.textContent = 'Đang kiểm và đưa lên GitHub…';
    try {
      const response = await fetch('/api/publish-level', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key.value.trim(), 'Content-Type': 'application/json' },
        body: JSON.stringify(current()),
      });
      const result = await response.json();
      if (!response.ok) { error.textContent = result.message; return; }
      status.textContent = result.message;
      dialog.close();
    } catch {
      error.textContent = 'Chưa xác nhận được kết quả. Kiểm tra danh sách màn trước khi gửi lại.';
    } finally {
      confirm.disabled = false;
    }
  };
  return (solved: boolean) => {
    button.disabled = !solved || current().id < 6;
    button.title = current().id < 6 ? 'Màn 1–5 nằm sẵn trong game.' : 'Cần kiểm có lời giải trước khi xuất bản.';
  };
}
