# 地面彩色贴图（原创，程序噪声 + 手绘笔触，可平铺）：沙、草地、林下落叶层。用法：python3 tools/gen-ground.py
import os, math, sys
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
from importlib import import_module
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'tex')
N = 512

def tile_noise(n, f, octaves, seed, gain=0.55):
    r = np.random.default_rng(seed); acc = np.zeros((n, n)); amp, tot = 1.0, 0.0
    for o in range(octaves):
        g = f * 2 ** o; G = r.random((g, g))
        xs = np.linspace(0, g, n, endpoint=False); x0 = np.floor(xs).astype(int); t = xs - x0; t = t * t * (3 - 2 * t)
        a = G[np.ix_(x0 % g, x0 % g)]; b = G[np.ix_(x0 % g, (x0 + 1) % g)]; c = G[np.ix_((x0 + 1) % g, x0 % g)]; d = G[np.ix_((x0 + 1) % g, (x0 + 1) % g)]
        TX = t[None, :]; TY = t[:, None]
        acc += ((a * (1 - TX) + b * TX) * (1 - TY) + (c * (1 - TX) + d * TX) * TY) * amp; tot += amp; amp *= gain
    return acc / tot

def strokes(img, count, seed, lenr, widr, colors, ang=None):
    r = np.random.default_rng(seed); d = ImageDraw.Draw(img)
    for _ in range(count):
        x, y = r.random() * N, r.random() * N
        a = r.random() * 6.283 if ang is None else ang + (r.random() - 0.5) * 0.9
        L = lenr[0] + r.random() * (lenr[1] - lenr[0]); w = int(widr[0] + r.random() * (widr[1] - widr[0]))
        c = tuple(int(v) for v in colors[r.integers(len(colors))])
        x2, y2 = x + math.cos(a) * L, y + math.sin(a) * L
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                d.line([(x + ox, y + oy), (x2 + ox, y2 + oy)], fill=c, width=w)

def dots(img, count, seed, rr, colors):
    r = np.random.default_rng(seed); d = ImageDraw.Draw(img)
    for _ in range(count):
        x, y = r.random() * N, r.random() * N; s = rr[0] + r.random() * (rr[1] - rr[0]); c = tuple(int(v) for v in colors[r.integers(len(colors))])
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                d.ellipse([x + ox - s, y + oy - s * 0.8, x + ox + s, y + oy + s * 0.8], fill=c)

def arr2img(a): return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))

# 沙
n1 = tile_noise(N, 4, 5, 1); n2 = tile_noise(N, 32, 2, 2); grain = np.random.default_rng(3).random((N, N))
yy, xx = np.mgrid[0:N, 0:N] / N
ripple = 0.5 + 0.5 * np.sin((yy * 22 + 0.8 * np.sin(xx * 2 * math.pi * 2) + 0.5 * (n1 - 0.5) * 4) * 2 * math.pi)
v = 0.9 + 0.12 * (n1 - 0.5) + 0.08 * (n2 - 0.5) + 0.1 * (grain - 0.5) + 0.04 * (ripple - 0.5)
sand = np.stack([0.93 * v, 0.84 * v, 0.66 * v], -1)
img = arr2img(sand)
dots(img, 260, 4, (0.6, 1.6), [(150, 128, 96), (120, 104, 84), (246, 236, 214), (200, 170, 130)])
dots(img, 22, 5, (2.0, 3.5), [(245, 232, 212), (230, 200, 180)])
img.save(os.path.join(OUT, 'sand_c.jpg'), quality=86, optimize=True)

# 草地
p = tile_noise(N, 3, 5, 11); q = tile_noise(N, 12, 3, 12)
g = np.stack([0.34 + 0.12 * (p - 0.5) + 0.06 * (q - 0.5), 0.5 + 0.12 * (p - 0.5) + 0.05 * (q - 0.5), 0.22 + 0.06 * (p - 0.5)], -1)
g = g * (1 - 0.25 * np.clip(p - 0.6, 0, 1)[..., None]) + np.array([0.55, 0.55, 0.3]) * 0.25 * np.clip(p - 0.6, 0, 1)[..., None]
img = arr2img(g)
strokes(img, 5200, 13, (5, 12), (1, 3), [(60, 96, 38), (82, 120, 48), (110, 146, 64), (48, 78, 30), (140, 160, 80)], ang=-math.pi / 2)
dots(img, 70, 14, (1.2, 2.2), [(240, 236, 210), (236, 206, 80)])
img.save(os.path.join(OUT, 'grass_c.jpg'), quality=86, optimize=True)

# 林下：松针落叶 + 苔藓斑
p = tile_noise(N, 3, 5, 21); moss = tile_noise(N, 5, 4, 22)
b = np.stack([0.42 + 0.08 * (p - 0.5), 0.36 + 0.06 * (p - 0.5), 0.24 + 0.04 * (p - 0.5)], -1)
mk = np.clip((moss - 0.55) * 4, 0, 1)[..., None]
b = b * (1 - mk) + np.array([0.3, 0.42, 0.18]) * mk
img = arr2img(b)
strokes(img, 3600, 23, (8, 18), (1, 2), [(150, 104, 58), (118, 82, 48), (170, 130, 76), (96, 70, 44), (186, 150, 96)])
dots(img, 40, 24, (2, 4), [(110, 96, 86), (130, 116, 100)])
img.save(os.path.join(OUT, 'litter_c.jpg'), quality=86, optimize=True)
print('ok', [os.path.getsize(os.path.join(OUT, f)) // 1024 for f in ('sand_c.jpg', 'grass_c.jpg', 'litter_c.jpg')])
