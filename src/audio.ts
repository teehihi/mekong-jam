/** MP3 cục bộ, gồm cả bản đóng gói HTML. Mỗi tiếng dùng một bản thu đã cắt. */
const clips = {
  button:  ['entry',   .18,  65],
  start:   ['startingSound', .58, 0],
  tap:     ['launch',  .22,  76],
  wake:    ['wake',    .18,  76],
  blocked: ['blocked', .205, 130],
  dock:    ['dock',    .25,  84],
  match:   ['match',   .345, 110],
  won:     ['won',     .32,  260],
  festival: ['festival', .36,  500],
  lost:    ['lost',    .23,  260],
  achievementUnlock: ['achievement-unlock', .29, 900],
  boatUnlock: ['boat-unlock', .26, 900],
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
type Music = 'harbour' | 'gameplay';
let track: Music | undefined;
let music: HTMLAudioElement | undefined;
let musicUnlocked = false;
let musicGain: GainNode | undefined;
let duck = 0;
let embeddedAssets: Record<string, string> | undefined;
export let soundOn = true;
export let hapticOn = true;
export const hapticAvailable = () => typeof navigator.vibrate === 'function';
export function toggleHaptic() { hapticOn = !hapticOn; }

function audioUrl(path: string) {
  const inline = document.getElementById('embedded-art')?.textContent;
  embeddedAssets ??= inline ? JSON.parse(inline) as Record<string, string> : {};
  return embeddedAssets[path] ?? import.meta.env.BASE_URL + 'assets/' + path;
}

export function syncMusic() {
  if (!music || !track) return;
  if (!soundOn || document.hidden || duck >= 1) music.pause();
  else if (musicUnlocked && music.paused) void music.play().catch(() => {});
}

// Có thể chạm bỏ qua màn giới thiệu trước khi sảnh chọn bài nhạc.
function connectMusic() {
  if (musicGain || !music || !context?.createMediaElementSource || !output) return;
  try {
    const volume = context.createGain();
    context.createMediaElementSource(music).connect(volume).connect(output);
    musicGain = volume;
    music.volume = 1;
    duckMusic(duck);
  } catch { /* Giữ đầu ra HTMLAudio nếu trình duyệt không cho nối Web Audio. */ }
}

// Nhạc dài phát qua trình phát của trình duyệt, không cần giải mã cả bài vào RAM.
export function selectMusic(next: Music) {
  duckMusic(0);
  if (next !== track) {
    music ??= document.querySelector<HTMLAudioElement>('#background-music') ?? undefined;
    if (!music) return;
    music.pause();
    music.src = audioUrl('music/' + next + '.mp3');
    track = next;
    connectMusic();
  }
  syncMusic();
}

/** Chạy cùng đồng hồ của bến. Trình duyệt khoá volume của thẻ audio vẫn dùng được GainNode. */
export function duckMusic(progress: number) {
  duck = Math.max(0, Math.min(1, progress));
  if (!music) return;
  const volume = (1 - duck) ** 2;
  if (musicGain) musicGain.gain.setTargetAtTime(volume, musicGain.context.currentTime, .012);
  else music.volume = volume;
  if (duck === 1) music.pause();
}

/** Chỉ tải byte trước. Không tạo hoặc mở AudioContext khi trang tự chạy. */
export function preloadAudio() {
  if (files.size || !window.AudioContext) return;
  for (const key of Object.keys(clips) as Sample[]) {
    const path = 'sfx/' + clips[key][0] + '.mp3';
    const data = fetch(audioUrl(path))
      .then(r => r.ok ? r.arrayBuffer() : undefined).catch(() => undefined);
    files.set(key, data);
  }
}

/** Chỉ chạy đồng bộ từ thao tác thật, kể cả khi bật lại bằng bàn phím. */
export function unlockSound(event: Event) {
  if (!event.isTrusted || !soundOn) return;
  musicUnlocked = true;
  syncMusic();
  if (!window.AudioContext || context?.state === 'running') return;
  try {
    if (!context) {
      const audio = context = new AudioContext({ latencyHint: 'interactive' });
      output = audio.createGain();
      output.connect(audio.destination);
      connectMusic();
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
  } else {
    resetSounds();
    syncMusic();
  }
}

export function play(cue: Cue, duration?: number) {
  const audio = context, master = output;
  if (!soundOn || document.hidden || !audio || !master) return;
  const session = generation, requested = performance.now();
  const key = cue === 'tap' && variant ? 'wake' : cue;
  const [, volume, cooldown] = clips[key];
  const reward = cue === 'start' || cue === 'match' || cue === 'won' || cue === 'festival' || cue === 'lost';
  // Không đợi các tệp khác. Bỏ tiếng đến quá muộn hoặc từ lượt chơi cũ.
  void Promise.all([decoded.get(key), resumed]).then(([buffer]) => {
    if (!buffer || !soundOn || document.hidden || generation !== session || audio.state !== 'running') return;
    const now = performance.now();
    const lag = now - requested;
    if (lag > (cue === 'start' || cue === 'festival' ? 500 : cue === 'button' ? 180 : 125)) return;
    // Nếu khung đầu mất nhiều thời gian dựng, vào đúng phách đang hiện trên màn hình.
    const offset = cue === 'festival' ? lag / 1000 : 0;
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
    if (duration && duration < buffer.duration) {
      const length = duration - offset;
      gain.gain.setValueAtTime(volume, when + length - .075);
      gain.gain.linearRampToValueAtTime(0, when + length);
      source.start(when, offset, length);
    } else source.start(when, offset);
  }).catch(() => {});
}

// Bắt click sau hành động của nút, để đổi màn hoặc tắt âm không phát tiếng sai.
export function playButtonPop(event: Event) {
  if (!event.isTrusted) return;
  const button = event.composedPath().find(node => node instanceof HTMLButtonElement);
  if (button && !button.matches(':disabled, [aria-disabled="true"]')) play('button');
}

export function matchHaptic() {
  if (hapticOn && hapticAvailable()) navigator.vibrate(16);
}
