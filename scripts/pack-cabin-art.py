"""Pack the four original RGBA cutouts into the Phaser boat frames (requires Pillow)."""
from collections import deque
import json
import sys
from pathlib import Path
from PIL import Image

art = Image.open(sys.argv[1]).convert("RGBA")
w, h = art.width // 2, art.height // 2
fruits = (("banana", 0, 0, 3), ("dragonfruit", 1, 0, 1),
          ("watermelon", 0, 1, 0), ("orange", 1, 1, 1))
target = Path(__file__).resolve().parents[1] / "public/assets/boats"

def main_silhouette(alpha):
    """Keep the connected boat, excluding detached matte speckles."""
    w, h = alpha.size
    values = bytearray(alpha.tobytes())
    seed = max((i for i, value in enumerate(values) if value >= 110),
               key=lambda i: -abs(i % w - w // 2) - abs(i // w - h // 2))
    kept = bytearray(len(values))
    queue = deque([seed])
    kept[seed] = values[seed]
    while queue:
        i = queue.popleft()
        x = i % w
        for j in (i - 1 if x else -1, i + 1 if x < w - 1 else -1, i-w, i+w):
            if 0 <= j < len(values) and values[j] and not kept[j]:
                kept[j] = values[j]
                queue.append(j)
    return Image.frombytes("L", alpha.size, bytes(kept))

outline = set()
for name, col, row, y_offset in fruits:
    cutout = art.crop((col * w, row * h, (col + 1) * w, (row + 1) * h))
    # Drop the near-transparent generated matte; preserve antialiased edges.
    alpha = cutout.getchannel("A").point(lambda p: round(min(1, max(0, (p - 23) / 229)) * 255))
    alpha = main_silhouette(alpha)
    cutout.putalpha(alpha)
    cutout = cutout.crop(alpha.getbbox()).resize((127, 167), Image.Resampling.LANCZOS)
    frame = Image.new("RGBA", (152, 192))
    frame.paste(cutout, (12, 12 + y_offset))
    frame.save(target / (name + ".webp"), quality=94, method=6)
    # Each horizontal span contains its entire opaque row; use the outer pixel edges.
    alpha = frame.getchannel("A")
    for y in range(frame.height):
        span = alpha.crop((0, y, frame.width, y + 1)).point(lambda p: 255 if p >= 80 else 0).getbbox()
        if span:
            outline.update((x - 76, dy - 96) for x in (span[0], span[2]) for dy in (y, y + 1))

def half(points):
    edge = []
    for point in points:
        while len(edge) > 1:
            a, b = edge[-2:]
            cross = (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0])
            if cross > 0:
                break
            edge.pop()
        edge.append(point)
    return edge[:-1]

order = sorted(outline)
footprint = half(order) + half(reversed(order))
(target.parents[2] / "tests/fixtures/boat-footprint.json").write_text(json.dumps(footprint) + "\n")
