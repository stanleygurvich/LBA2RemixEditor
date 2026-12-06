"""The sun-glint sea texture: 128 x 128, tiles both ways, grey (white = a wave face that catches the sun).

Pixel art in the spirit of the game's own sea page: short horizontal crests of 2-7 pixels, a bright core with dimmer
ends, gathered into wavy bands (the swell) and broken by single dots. The editor overlays it on the original sea
along the sun's path (Sun on the water), drifting in two layers like the original's moving water.
Edit the PNG in any paint program (keep it 128 x 128 and tileable), or change the numbers here and run:
    python sea_glint.py
"""
import math, random
from PIL import Image

N = 128
rnd = random.Random(7)
img = [[0] * N for _ in range(N)]

def put(x, y, v):
    x %= N; y %= N
    img[y][x] = max(img[y][x], v)

def band(y):   # the swell: crests gather on three wavy bands
    return 0.5 + 0.5 * math.sin(2 * math.pi * (y * 3 / N))

strokes = 0
while strokes < 210:
    x, y = rnd.randrange(N), rnd.randrange(N)
    if rnd.random() > 0.25 + 0.75 * band(y): continue
    L = rnd.choice([2, 3, 3, 4, 4, 5, 6, 7])
    slope = rnd.choice([0, 0, 0, 1, -1])
    for i in range(L):
        yy = y + (slope if i >= L // 2 and L > 3 else 0)
        core = 0 < i < L - 1 or L <= 2
        put(x + i, yy, 255 if core else 150)
    if L >= 5 and rnd.random() < 0.5:   # a softer under-glow under the longest
        for i in range(1, L - 1): put(x + i, y + 1, 90)
    strokes += 1
for _ in range(90):   # single sparkle pixels between them
    x, y = rnd.randrange(N), rnd.randrange(N)
    put(x, y, rnd.choice([120, 170, 220]))

im = Image.new('L', (N, N))
im.putdata([v for row in img for v in row])
im.save(__file__.replace('sea_glint.py', 'sea-glint.png'))
print('wrote sea-glint.png')
