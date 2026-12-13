# 生成可平铺的细节纹理（原创，程序噪声），输出 WebP。用法：python3 tools/gen-textures.py
import numpy as np
from PIL import Image
import os
N = 256
rng = np.random.default_rng(7)
out = os.path.join(os.path.dirname(__file__), '..', 'assets', 'tex')

def tile_noise(octaves, seed):
    r = np.random.default_rng(seed)
    acc = np.zeros((N, N))
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        f = 4 * 2 ** o
        g = r.random((f, f))
        # 周期双线性插值 -> 可平铺
        ys = np.linspace(0, f, N, endpoint=False)
        y0 = np.floor(ys).astype(int); ty = ys - y0
        ty = ty * ty * (3 - 2 * ty)
        a = g[y0 % f][:, y0 % f]; b = g[y0 % f][:, (y0 + 1) % f]
        c = g[(y0 + 1) % f][:, y0 % f]; d = g[(y0 + 1) % f][:, (y0 + 1) % f]
        tx = ty[None, :]; tyy = ty[:, None]
        v = (a * (1 - tx) + b * tx) * (1 - tyy) + (c * (1 - tx) + d * tx) * tyy
        acc += v * amp; tot += amp; amp *= 0.55
    return acc / tot

def save(name, arr):
    arr = np.clip(arr, 0, 1)
    img = Image.fromarray((arr * 255).astype(np.uint8))
    img.save(os.path.join(out, name), 'WEBP', quality=82)

# 沙：细颗粒 + 风纹
n = tile_noise(5, 1)
grain = rng.random((N, N))
xx, yy = np.meshgrid(np.arange(N), np.arange(N))
ripple = 0.5 + 0.5 * np.sin((yy + 6 * np.sin(xx * 2 * np.pi / N * 2)) * 2 * np.pi / N * 16)
sand = 0.62 + 0.22 * (n - 0.5) + 0.14 * (grain - 0.5) + 0.06 * (ripple - 0.5)
save('sand.webp', sand)
# 草地：草叶条纹 + 斑块
n2 = tile_noise(5, 2)
blades = rng.random((N, N))
blades = np.repeat(blades[::4, :], 4, axis=0)  # 竖向条纹
grass = 0.6 + 0.28 * (n2 - 0.5) + 0.18 * (blades - 0.5)
save('grass.webp', grass)
# 岩石：裂纹
n3 = tile_noise(6, 3)
crack = np.abs(tile_noise(4, 9) - 0.5)
rock = 0.55 + 0.35 * (n3 - 0.5) - 0.25 * np.clip(0.06 - crack, 0, 1) * 10
save('rock.webp', rock)
print('ok')
