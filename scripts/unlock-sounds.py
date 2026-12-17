"""Render Mekong Jam's two original short progress chimes using FFmpeg."""
from math import exp, pi, sin
from pathlib import Path
import array
import subprocess

RATE = 32_000
OUT = Path(__file__).resolve().parents[1] / 'public/assets/sfx'
CHIMES = {
    'achievement-unlock': (1.25, [(0.0, 659.25), (.115, 783.99), (.235, 987.77), (.35, 1318.51)]),
    'boat-unlock': (1.06, [(0.0, 523.25), (.13, 659.25), (.26, 880.0)]),
}

for name, (duration, notes) in CHIMES.items():
    pcm = array.array('f')
    for i in range(int(duration * RATE)):
        sample = 0.
        for offset, pitch in notes:
            t = i / RATE - offset
            if t > 0:
                attack = min(1, t / .009)
                sample += attack * exp(-t / .20) * (
                    .245 * sin(2 * pi * pitch * t)
                    + .056 * exp(-t / .11) * sin(2 * pi * pitch * 2 * t)
                    + .027 * exp(-t / .06) * sin(2 * pi * pitch * 3 * t)
                )
        pcm.append(sample * min(1, (duration - i / RATE) / .09))
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'f32le',
                    '-ar', str(RATE), '-ac', '1', '-i', '-', '-b:a', '56k',
                    str(OUT / (name + '.mp3'))], input=pcm.tobytes(), check=True)
