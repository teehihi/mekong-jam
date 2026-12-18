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
  festivalReplay: ['festival-replay', .36, 500],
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

// Capacitor iOS dùng player native đã nạp trước cho tiếng ngắn.
type ImpactStyle = 'LIGHT' | 'MEDIUM';
type NativeHaptics = { impact(options: { style: ImpactStyle }): Promise<void> };
type NativeSfx = {
  warm(options: { names: string[] }): Promise<void>;
  play(options: { name: string; volume: number; priority: boolean }): Promise<void>;
  stopAll(): Promise<void>;
  setMusic(options: { name: Music; playing: boolean; volume: number }): Promise<void>;
};
const capacitor = () => (window as Window & {
  Capacitor?: {
    getPlatform?: () => string;
    isPluginAvailable?: (name: string) => boolean;
    Plugins?: { Haptics?: NativeHaptics; MekongSfx?: NativeSfx };
  };
}).Capacitor;
export const isNativeIOS = () => capacitor()?.getPlatform?.() === 'ios';
const nativeHaptics = () => isNativeIOS() && capacitor()?.isPluginAvailable?.('Haptics')
  ? capacitor()?.Plugins?.Haptics : undefined;
const nativeSfx = () => isNativeIOS() && capacitor()?.isPluginAvailable?.('MekongSfx')
  ? capacitor()?.Plugins?.MekongSfx : undefined;
let nativeWarmed = false;
const iosClips = new Map<Sample, HTMLAudioElement>();
const iosPlaying = new Map<HTMLAudioElement, boolean>();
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
let nativeMusicState = "";
let embeddedAssets: Record<string, string> | undefined;
function preference(key: string) {
  try { return globalThis.localStorage?.getItem('mekong-jam:' + key) !== 'off'; }
  catch { return true; }
}
function savePreference(key: string, on: boolean) {
  try { globalThis.localStorage?.setItem('mekong-jam:' + key, on ? 'on' : 'off'); }
  catch { /* Game still works if storage is unavailable. */ }
}
const clampVolume = (value: number) => Number.isFinite(value) ? Math.round(Math.max(0, Math.min(200, value))) : 100;
function savedVolume(key: string) {
  try {
    const value = globalThis.localStorage?.getItem('mekong-jam:' + key + '-volume');
    if (value != null) return clampVolume(Number(value));
  } catch { /* Storage is optional. */ }
  return preference(key) ? 100 : 0;
}
function writeVolume(key: string, value: number) {
  try { globalThis.localStorage?.setItem('mekong-jam:' + key + '-volume', String(value)); }
  catch { /* Storage is optional. */ }
}
export let musicVolume = savedVolume('music');
export let sfxVolume = savedVolume('effects');
export let hapticOn = preference('haptics');
export const hapticAvailable = () => !!nativeHaptics() || typeof navigator.vibrate === 'function';
export function toggleHaptic() {
  hapticOn = !hapticOn;
  savePreference('haptics', hapticOn);
}

function audioUrl(path: string) {
  const inline = document.getElementById('embedded-art')?.textContent;
  embeddedAssets ??= inline ? JSON.parse(inline) as Record<string, string> : {};
  return embeddedAssets[path] ?? import.meta.env.BASE_URL + 'assets/' + path;
}

export function syncMusic() {
  if (!track) return;
  const playing = musicVolume > 0 && musicUnlocked && !document.hidden && duck < 1;
  const native = nativeSfx();
  if (native) {
    // Cùng player native với SFX, không dùng hai đường phát tranh audio session.
    const volume = Math.round(musicVolume * (1 - duck) ** 2) / 100;
    const state = track + ':' + playing + ':' + volume;
    if (nativeMusicState !== state) {
      nativeMusicState = state;
      void native.setMusic({ name: track, playing, volume }).catch(() => {
        if (nativeMusicState === state) nativeMusicState = '';
      });
    }
    return;
  }
  if (!music) return;
  applyMusicVolume();
  if (!playing) music.pause();
  else if (music.paused) void music.play().catch(() => {});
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
  if (nativeSfx()) {
    track = next;
    duck = 0;
    syncMusic();
    return;
  }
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
  if (nativeSfx()) { syncMusic(); return; }
  if (!music) return;
  applyMusicVolume();
  if (duck === 1) music.pause();
}

function applyMusicVolume() {
  if (!music) return;
  const volume = (musicVolume / 100) * (1 - duck) ** 2;
  if (musicGain) musicGain.gain.setTargetAtTime(volume, musicGain.context.currentTime, .012);
  else music.volume = Math.min(1, volume);
}

/** Chỉ tải byte trước. Không tạo hoặc mở AudioContext khi trang tự chạy. */
export function preloadAudio() {
  if (isNativeIOS()) {
    const native = nativeSfx();
    if (native) {
      if (!nativeWarmed) {
        nativeWarmed = true;
        void native.warm({ names: Object.values(clips).map(([name]) => name) })
          .catch(() => { nativeWarmed = false; });
      }
      return;
    }
    if (iosClips.size) return;
    for (const key of Object.keys(clips) as Sample[]) {
      const [name, volume] = clips[key];
      const clip = new Audio(audioUrl('sfx/' + name + '.mp3'));
      clip.preload = 'auto';
      clip.volume = volume;
      clip.addEventListener('ended', () => { iosPlaying.delete(clip); });
      iosClips.set(key, clip);
    }
    return;
  }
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
  if (!event.isTrusted) return;
  musicUnlocked = true;
  syncMusic();
  if (isNativeIOS()) {
    preloadAudio();
    return;
  }
  if ((sfxVolume === 0 && musicVolume === 0) || !window.AudioContext || context?.state === 'running') return;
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
  void nativeSfx()?.stopAll().catch(() => {});
  for (const clip of iosPlaying.keys()) clip.pause();
  iosPlaying.clear();
  lastPlayed.clear();
  variant = false;
}

export function setSfxVolume(value: number, event?: Event) {
  sfxVolume = clampVolume(value);
  writeVolume('effects', sfxVolume);
  if (sfxVolume === 0) resetSounds();
  else if (event) unlockSound(event);
}

export function setMusicVolume(value: number, event?: Event) {
  musicVolume = clampVolume(value);
  writeVolume('music', musicVolume);
  if (musicVolume > 0 && event) unlockSound(event);
  syncMusic();
}

export function play(cue: Cue) {
  if (sfxVolume === 0 || document.hidden) return;
  const nativeIOS = isNativeIOS();
  const audio = context, master = output;
  if (!nativeIOS && (!audio || !master)) return;
  const session = generation, requested = performance.now();
  const key = cue === 'tap' && variant ? 'wake' : cue;
  const [, volume, cooldown] = clips[key];
  const festival = cue === 'festival' || cue === 'festivalReplay';
  const reward = cue === 'start' || cue === 'match' || cue === 'won' || festival || cue === 'lost';
  if (nativeIOS) {
    if (!musicUnlocked) return;
    const native = nativeSfx();
    if (!native) {
      playIOS(cue, key, cooldown, reward);
      return;
    }
    if (requested - (lastPlayed.get(cue) ?? -Infinity) < cooldown) return;
    lastPlayed.set(cue, requested);
    if (cue === 'tap') variant = !variant;
    void native.play({ name: clips[key][0], volume: volume * sfxVolume / 100, priority: reward }).catch(() => {});
    return;
  }
  if (!audio || !master) return;
  // Không đợi các tệp khác. Bỏ tiếng đến quá muộn hoặc từ lượt chơi cũ.
  void Promise.all([decoded.get(key), resumed]).then(([buffer]) => {
    if (!buffer || sfxVolume === 0 || document.hidden || generation !== session || audio.state !== 'running') return;
    const now = performance.now();
    const lag = now - requested;
    if (lag > (cue === 'start' || festival ? 500 : cue === 'button' ? 180 : 125)) return;
    // Nếu khung đầu mất nhiều thời gian dựng, vào đúng phách đang hiện trên màn hình.
    const offset = festival ? lag / 1000 : 0;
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
    gain.gain.value = volume * sfxVolume / 100;
    source.connect(gain).connect(master);
    const voice = { source, gain, reward };
    voices.add(voice);
    source.onended = () => { voices.delete(voice); source.disconnect(); gain.disconnect(); };
    source.start(when, offset);
  }).catch(() => {});
}

function playIOS(cue: Cue, key: Sample, cooldown: number, reward: boolean) {
  const now = performance.now();
  if (now - (lastPlayed.get(cue) ?? -Infinity) < cooldown) return;
  preloadAudio();
  const clip = iosClips.get(key);
  if (!clip) return;
  if (!iosPlaying.has(clip) && iosPlaying.size >= MAX_VOICES) {
    if (!reward) return;
    const oldest = [...iosPlaying].find(([, important]) => !important)?.[0]
      ?? iosPlaying.keys().next().value;
    if (oldest) {
      oldest.pause();
      iosPlaying.delete(oldest);
    }
  }
  lastPlayed.set(cue, now);
  if (cue === 'tap') variant = !variant;
  clip.volume = Math.min(1, clips[key][1] * sfxVolume / 100);
  clip.currentTime = 0;
  iosPlaying.set(clip, reward);
  const session = generation;
  void clip.play().catch(() => {
    if (generation === session && clip.paused) iosPlaying.delete(clip);
  });
}

// Bắt click sau hành động của nút, để đổi màn hoặc tắt âm không phát tiếng sai.
export function buttonFeedback(event: Event) {
  if (!event.isTrusted) return;
  const button = event.composedPath().find(node => node instanceof HTMLButtonElement);
  if (!button || button.matches(':disabled, [aria-disabled="true"]')) return;
  play('button');
  tapHaptic();
}

function impact(style: ImpactStyle, webMatch = false) {
  if (!hapticOn || document.hidden) return;
  const native = nativeHaptics();
  if (native) {
    void native.impact({ style }).catch(() => {});
  } else if (webMatch && typeof navigator.vibrate === 'function') {
    navigator.vibrate(16);
  }
}

export const tapHaptic = () => impact('LIGHT');
export const blockedHaptic = () => impact('MEDIUM');
export const matchHaptic = () => impact('MEDIUM', true);
