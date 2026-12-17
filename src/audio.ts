/** Âm báo ngắn sinh từ Web Audio, chỉ khởi tạo sau tương tác đầu tiên. */
const notes = {
  tap: [490], blocked: [158], match: [660, 880, 1108],
  won: [523, 659, 784, 1047], lost: [370, 294, 220],
};

let context: AudioContext | undefined;
export let soundOn = true;

export function toggleSound() {
  soundOn = !soundOn;
  if (soundOn) play('tap');
}

export function play(event: keyof typeof notes) {
  if (!soundOn || !window.AudioContext) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => {});
    const audio = context;
    notes[event].forEach((hz, i) => {
      const start = audio.currentTime + i * .074;
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.frequency.value = hz;
      volume.gain.setValueAtTime(.001, start);
      volume.gain.exponentialRampToValueAtTime(.065, start + .008);
      volume.gain.exponentialRampToValueAtTime(.001, start + .155);
      tone.connect(volume).connect(audio.destination);
      tone.start(start);
      tone.stop(start + .16);
    });
  } catch { /* Vẫn chơi được khi trình duyệt chặn âm thanh. */ }
}
