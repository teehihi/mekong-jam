/** MP3 cục bộ, gồm cả bản đóng gói HTML. Mỗi tiếng dùng một bản thu đã cắt. */
const clips = {
  button:  ['entry',   .18,  65],
  tap:     ['launch',  .22,  76],
  wake:    ['wake',    .18,  76],
  blocked: ['blocked', .205, 130],
  dock:    ['dock',    .25,  84],
  match:   ['match',   .345, 110],
  won:     ['won',     .32,  260],
  lost:    ['lost',    .23,  260],
} as const; // Tên tệp, âm lượng, khoảng nghỉ tối thiểu (ms).
type Sample = keyof typeof clips;
type Cue = Exclude<Sample, 'wake'>;
type Voice = { source: AudioBufferSourceNode; gain: GainNode; reward: boolean };

const files = new Map<Sample, Promise<ArrayBuffer | undefined>>();
const decoded = new Map<Sample, Promise<AudioBuffer | undefined>>();
const lastPlayed = new Map<Cue, number>();
const voices = new Set<Voice>();
const MAX_VOICES = 3;
let context: AudioContext | undefined;
let output: GainNode | undefined;
let resumed: Promise<void> | undefined;
let generation = 0;
let variant = false;
export let soundOn = true;

/** Chỉ tải byte trước. Không tạo hoặc mở AudioContext khi trang tự chạy. */
export function preloadAudio() {
  if (files.size || !window.AudioContext) return;
  const inline = document.getElementById('embedded-art')?.textContent;
  const embedded = inline ? JSON.parse(inline) as Record<string, string> : {};
  for (const key of Object.keys(clips) as Sample[]) {
    const path = 'sfx/' + clips[key][0] + '.mp3';
    const data = fetch(embedded[path] ?? import.meta.env.BASE_URL + 'assets/' + path)
      .then(r => r.ok ? r.arrayBuffer() : undefined).catch(() => undefined);
    files.set(key, data);
  }
}

/** Chỉ chạy đồng bộ từ thao tác thật, kể cả khi bật lại bằng bàn phím. */
export function unlockSound(event: Event) {
  if (!event.isTrusted || !soundOn || !window.AudioContext || context?.state === 'running') return;
  try {
    if (!context) {
      const audio = context = new AudioContext({ latencyHint: 'interactive' });
      output = audio.createGain();
      output.connect(audio.destination);
      preloadAudio();
      for (const [key, data] of files) {
        const buffer = data.then(bytes => bytes && audio.decodeAudioData(bytes)).catch(() => undefined);
        decoded.set(key, buffer);
      }
    }
    resumed = context.resume().catch(() => {});
  } catch { /* Trình duyệt có thể chặn âm. Lượt chơi vẫn tiếp tục. */ }
}

function fadeOut(voice: Voice) {
  const now = voice.gain.context.currentTime;
  const value = voice.gain.gain;
  value.cancelScheduledValues(now);
  value.setValueAtTime(value.value, now);
  value.linearRampToValueAtTime(0, now + .006);
  voice.source.stop(now + .006);
  voices.delete(voice);
}

/** Vô hiệu cả các tiếng còn đang giải mã khi đổi màn, thử lại hoặc tắt âm. */
export function resetSounds() {
  generation++;
  for (const voice of voices) fadeOut(voice);
  lastPlayed.clear();
  variant = false;
}

export function toggleSound(event: Event) {
  soundOn = !soundOn;
  if (soundOn) {
    unlockSound(event);
  } else resetSounds();
}

export function play(cue: Cue) {
  const audio = context, master = output;
  if (!soundOn || !audio || !master) return;
  const session = generation, requested = performance.now();
  const key = cue === 'tap' && variant ? 'wake' : cue;
  const [, volume, cooldown] = clips[key];
  const reward = cue === 'match' || cue === 'won' || cue === 'lost';
  // Không đợi các tệp khác. Bỏ tiếng đến quá muộn hoặc từ lượt chơi cũ.
  void Promise.all([decoded.get(key), resumed]).then(([buffer]) => {
    if (!buffer || !soundOn || generation !== session || audio.state !== 'running') return;
    const now = performance.now();
    if (now - requested > (cue === 'button' ? 180 : 125)) return;
    if (now - (lastPlayed.get(cue) ?? -Infinity) < cooldown) return;
    let when = audio.currentTime;
    if (voices.size >= MAX_VOICES) {
      if (!reward) return;
      const oldest = [...voices].find(v => !v.reward) ?? voices.values().next().value!;
      fadeOut(oldest);
      when += .006;
    }
    lastPlayed.set(cue, now);
    if (cue === 'tap') variant = !variant;
    const source = audio.createBufferSource(), gain = audio.createGain();
    source.buffer = buffer;
    gain.gain.value = volume;
    source.connect(gain).connect(master);
    const voice = { source, gain, reward };
    voices.add(voice);
    source.onended = () => { voices.delete(voice); source.disconnect(); gain.disconnect(); };
    source.start(when);
  }).catch(() => {});
}

// Bắt click sau hành động của nút, để đổi màn hoặc tắt âm không phát tiếng sai.
export function playButtonPop(event: Event) {
  if (!event.isTrusted) return;
  const button = event.composedPath().find(node => node instanceof HTMLButtonElement);
  if (button && !button.matches(':disabled, [aria-disabled="true"]')) play('button');
}

export function matchHaptic() {
  if (soundOn && typeof navigator.vibrate === 'function') navigator.vibrate(16);
}
