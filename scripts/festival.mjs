// Tạo lại bằng Node 22.18+ và FFmpeg. Toàn bộ nốt, bộ gõ và hiệu ứng được tổng hợp tại đây.
// Dùng một bản phối ngắn để không tạo hàng chục nguồn Web Audio cho mỗi lần thắng.
import { execFileSync } from 'node:child_process';
import { FINALE as at, letterTime } from '../src/finale-timing.ts';

// Nhạc nhấn khi ruy băng gần dừng hẳn. Giữ đúng bản thu trước khi đổi nhịp vào của chữ.
const praiseHit = 1880;
const replay = process.argv.includes('--replay');
const hz = 44100, tau = 2 * Math.PI;
const samples = new Float32Array(Math.ceil(hz * (at.ready + 240) / 1000));
const tone = midi => 440 * 2 ** ((midi - 69) / 12);
const wave = phase => Math.sin(tau * phase);
let seed = 26317;
const noise = () => (seed = (seed * 16807) % 2147483647) / 1073741824 - 1;

function mix(ms, duration, volume, sound, attack = .004) {
  const offset = Math.round(ms * hz / 1000);
  const length = Math.min(samples.length - offset, Math.ceil(duration * hz));
  for (let i = 0; i < length; i++) {
    const t = i / hz;
    const env = Math.min(t / attack, 1, (length - i) / (hz * .026));
    samples[offset + i] += volume * env * sound(t, t / duration);
  }
}

// Thanh gỗ, chuông và dây gảy có bồi âm và độ ngân riêng.
function pluck(ms, note, strength = .22, decay = .28) {
  const f = tone(note);
  mix(ms, decay, strength, (t, u) => {
    const p = f * t + .12 * (1 - Math.exp(-t * 320));
    return (wave(p) + .34 * wave(2 * p) * Math.exp(-9 * u) +
      .22 * wave(3.99 * p) * Math.exp(-22 * u)) * Math.exp(-4.1 * u);
  }, .002);
}

function chime(ms, note, strength, duration = .4) {
  const f = tone(note);
  mix(ms, duration, strength, (t, u) =>
    (wave(f * t) + .24 * wave(2.006 * f * t) + .13 * wave(3.48 * f * t) * Math.exp(-14 * u))
      * Math.exp(-4.3 * u), .001);
}

function horn(ms, note, duration, strength) {
  const f = tone(note);
  mix(ms, duration, strength, (t, u) => {
    const p = f * (t + .0004 * Math.exp(-78 * t)) + .012 * wave(5.1 * t);
    const body = wave(p) + .51 * wave(2 * p) + .24 * wave(3 * p) +
      .20 * wave(4 * p) + .07 * wave(5 * p) + .04 * wave(6 * p);
    return (.72 * body + .28 * wave(p * 1.004)) * (1 - .45 * u) * Math.min(1, 3 * (1 - u));
  }, .019);
}

function fizz(ms, duration, strength, softness = .24) {
  let low = 0, mid = 0;
  mix(ms, duration, strength, (t, u) => {
    mid += softness * (noise() - mid);
    low += .06 * (mid - low);
    return (mid - low) * Math.exp(-4 * u);
  }, .0015);
}

function thump(ms, strength) {
  mix(ms, .24, strength, (t, u) => wave(78 * t + 2.45 * (1 - Math.exp(-t * 47))) * Math.exp(-6 * u));
  fizz(ms, .09, strength * .63);
}

// Lấy đà ở La trưởng, sau đó là chín tiếng gõ theo từng chữ.
thump(0, .25);
mix(0, .31, .15, (t, u) => wave(127 * t + 288 * t * t) * (1 - u) ** 2);
[57, 64, 69, 73, 76].forEach((n, i) => pluck(32 + i * 49, n, .245, .31));
chime(letterTime(0) - at.letterLead, 88, .065, .24);
[69, 73, 76, 78, 76, 73, 76, 80, 81].forEach((n, i) => {
  const ms = letterTime(i);
  const gap = ms === at.burst ? 100 : letterTime(i + 1) - ms;
  pluck(ms, n, .24, gap * .0026);
  // Tiếng bật ngắn như bong bóng nổi trên mặt nước.
  mix(ms, gap * .0008, .09, (t, u) => wave(tone(n + 9) * t * (.84 + .63 * u)) * (1 - u) ** 2, .001);
  if (i % 2 === 0) chime(ms, n + 12, .038, .19);
});
for (const [ms, root, harmony] of [
  [50, 45, [57, 64, 73]], [letterTime(0), 42, [54, 61, 69]],
  [letterTime(3), 38, [57, 62, 66]], [letterTime(6), 47, [56, 64, 68]],
  [at.burst, 45, [57, 64, 69, 73]], [at.burst + 416, 52, [57, 64, 69]],
  [praiseHit, 38, [54, 57, 62, 69]], [praiseHit + 194, 40, [56, 59, 64]],
  [at.coin, 45, [57, 61, 64]], [2650, 40, [56, 62, 64]],
  [at.paid, 45, [57, 61, 64, 69]],
]) {
  const main = ms === at.burst || ms === at.paid;
  pluck(ms, root, main ? .34 : .23, main ? .56 : .37);
  for (const n of harmony) horn(ms, n, main ? .49 : .179, main ? .085 : .051);
  if (main || root !== 47) thump(ms, main ? .19 : .118);
  fizz(ms + 100, .1, .07, .48);
}

// Tiếng ngân theo cú nhún của ghe, dẫn vào lời khen ở đúng nhịp cũ.
[85, 88, 93].forEach((n, i) => chime(at.burst + 418 + i * 117, n, .057 - i * .008, .38));

// Hai chùm pháo và đuôi giấy lách tách.
for (const ms of [at.burst, at.burst + 185]) {
  thump(ms, .19);
  fizz(ms, .355, .28, .32);
  for (let i = 0; i < 12; i++) fizz(ms + 34 + i * 21 + noise() * 9, .035, .105, .58);
}
for (const [ms, n] of [[at.burst, 81], [praiseHit, 78], [praiseHit + 180, 80], [at.coin, 81]]) {
  horn(ms, n - 12, .23, .083);
  chime(ms, n, .092);
  pluck(ms, n, .17, .31);
}
[73, 76, 81].forEach((n, i) => chime(at.coin + i * 32, n + 12, .058));
// Hai bản chung giai điệu và đuôi ngân; chỉ tắt lớp đếm xu khi thắng lại.
if (!replay) {
  for (let i = 0; i < 7; i++) {
    const ms = at.count + i * (at.paid - at.count) / 7;
    chime(ms, 85 + i, .084, .167);
    chime(ms + 13, 97 + i, .035, .105);
    fizz(ms, .04, .075, .66);
  }
}
[81, 85, 88, 93].forEach((n, i) => chime(at.paid + i * 55, n, .108 - i * .009, .52));
pluck(at.paid, 69, .21, .44);
pluck(at.navigation + 95, 81, .14, .47);

// Phản xạ ngắn và nén đỉnh mềm. Xuất một MP3 mono như các tiếng trong game.
const dry = samples.slice();
for (const [delay, gain] of [[.031, .104], [.061, .081], [.109, .059], [.157, .044], [.206, .023]]) {
  const offset = Math.floor(delay * hz);
  for (let i = offset; i < samples.length; i++) samples[i] += dry[i - offset] * gain;
}
for (let i = 0; i < samples.length; i++) samples[i] = .765 * Math.tanh(samples[i] * 2.56);
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'f32le', '-ac', '1',
  '-ar', String(hz), '-i', 'pipe:0', '-map_metadata', '-1', '-b:a', '112k', replay ? 'public/assets/sfx/festival-replay.mp3' : 'public/assets/sfx/festival.mp3'],
{ input: Buffer.from(samples.buffer) });
