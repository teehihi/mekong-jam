
const get = (id: string) => document.getElementById(id)!;
const app = get('app');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

function decode(id: string) {
  const img = get(id) as HTMLImageElement;
  return img.decode().catch(() => {
    if (!img.naturalWidth) throw Error('Không thể nạp ' + id);
  });
}

// Màn ghi nhận giữ riêng. Tranh và tiến độ dùng chung một màn.
let loadingStartedAt = 0;

export async function opening() {
  const cover = get('opening');
  const credit = get('credit');
  let skipped = false;
  let current = credit.querySelector('.marks')!.getAnimations()[0];
  function dismiss() { skipped = true; current?.finish(); }
  function key(event: KeyboardEvent) {
    if (['Enter', 'Escape', ' '].includes(event.key)) dismiss();
  }
  cover.addEventListener('click', dismiss);
  window.addEventListener('keydown', key);
  try {
    await Promise.all([decode('vnggames'), current?.finished]);
    if (!skipped) {
      const frames = reduced.matches ? [{ opacity: 1 }, { opacity: 1 }] :
        [{ opacity: 1 }, { opacity: 1, offset: .74 }, { opacity: 0 }];
      current = credit.animate(frames, { duration: reduced.matches ? 880 : 950, fill: 'both' });
      await current.finished;
      current.cancel();
    }
  } finally {
    window.removeEventListener('keydown', key);
    cover.removeEventListener('click', dismiss);
  }
  cover.hidden = true;
  document.documentElement.classList.remove('first-splash');
  document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = '#07344d';
  get('loading').hidden = false;
  app.dataset.screen = 'loading';
  loadingStartedAt = performance.now();
  await new Promise(requestAnimationFrame);
}

// Tiến độ của Phaser là tỷ lệ số tệp đã tải, không phải byte hay thời gian.
export function progress(value: number) {
  const percent = Math.floor(value * 100);
  get('load-percent').textContent = percent + '%';
  get('loading').style.setProperty('--progress', percent + '%');
  document.querySelector('.track')!.setAttribute('aria-valuenow', String(percent));
}

export async function artReady() {
  // Ảnh bản đồ cũng phải giải mã xong trước khi người chơi thấy trang chủ.
  await Promise.all([decode('hero'), decode('brand-art'), decode('dawn'), decode('journey-atlas'), decode('journey-river-art'), decode('loading-art').catch(() => {})]);
  // Nếu tải từ bộ nhớ đệm, giữ tranh một nhịp ngắn; không giả tiến độ.
  const rest = (reduced.matches ? 0 : 850) - (performance.now() - loadingStartedAt);
  if (rest > 0) await new Promise(resolve => window.setTimeout(resolve, rest));
  progress(1);
  get('loading').hidden = true;
  const mascot = get('mascot');
  let sulkTimer = 0;
  mascot.addEventListener('click', () => {
    mascot.classList.add('sulking');
    window.clearTimeout(sulkTimer);
    sulkTimer = window.setTimeout(() => mascot.classList.remove('sulking'), 950);
  });
  mascot.addEventListener('blur', () => {
    window.clearTimeout(sulkTimer);
    mascot.classList.remove('sulking');
  });
}

export function showProblem() {
  app.dataset.screen = 'error';
  for (const id of ['opening', 'loading', 'harbour', 'hud']) get(id).hidden = true;
  get('problem').hidden = false;
  get('reload').onclick = () => location.reload();
}
