# 生成场景模型（原创，全部程序建模 + Python 手绘贴图），输出到 assets/models/env/*.glb
# 用法：python3 tools/gen-env-models.py            （全部重做）
#       python3 tools/gen-env-models.py world.glb  （只写出指定文件，其余照算不落盘）
import os, sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from glb import MB, write_glb, img_bytes

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'models', 'env')
os.makedirs(OUT, exist_ok=True)
R = np.random.default_rng(20261114)

# ================= 贴图 =================
def tile_noise(n, fx, fy, octaves, seed, gain=0.55):
    r = np.random.default_rng(seed)
    acc = np.zeros((n, n)); amp, tot = 1.0, 0.0
    for o in range(octaves):
        gx, gy = fx * 2 ** o, fy * 2 ** o
        g = r.random((gy, gx))
        xs = np.linspace(0, gx, n, endpoint=False); ys = np.linspace(0, gy, n, endpoint=False)
        x0 = np.floor(xs).astype(int); y0 = np.floor(ys).astype(int)
        tx = xs - x0; ty = ys - y0; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty)
        a = g[np.ix_(y0 % gy, x0 % gx)]; b = g[np.ix_(y0 % gy, (x0 + 1) % gx)]
        c = g[np.ix_((y0 + 1) % gy, x0 % gx)]; d = g[np.ix_((y0 + 1) % gy, (x0 + 1) % gx)]
        TX = tx[None, :]; TY = ty[:, None]
        acc += ((a * (1 - TX) + b * TX) * (1 - TY) + (c * (1 - TX) + d * TX) * TY) * amp
        tot += amp; amp *= gain
    return acc / tot

def to_img(rgb):
    return Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8))

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def card_tex(w, h, bg, draw_fn, ss=4):
    """在大画布上画（带 alpha 掩码），再缩小；透明处 RGB 用底色，避免黑边。"""
    W, H = w * ss, h * ss
    col = Image.new('RGB', (W, H), bg); mask = Image.new('L', (W, H), 0)
    dc = ImageDraw.Draw(col); dm = ImageDraw.Draw(mask)
    draw_fn(dc, dm, W, H)
    col = col.resize((w, h), Image.LANCZOS); mask = mask.resize((w, h), Image.LANCZOS)
    # 把颜色向透明区域扩一点
    blur = col.filter(ImageFilter.GaussianBlur(3))
    col = Image.composite(col, blur, mask.point(lambda v: 255 if v > 20 else 0))
    col.putalpha(mask)
    return col

def poly(dc, dm, pts, color):
    dc.polygon(pts, fill=color); dm.polygon(pts, fill=255)

def tex_needles():
    r = np.random.default_rng(11)
    def fn(dc, dm, W, H):
        cx = W / 2
        def twig_pts(x0, y0, ang, L, n):
            return [(x0 + math.sin(ang + 0.15 * math.sin(k * 0.6)) * L * k / n, y0 + math.cos(ang) * L * k / n) for k in range(n + 1)]
        twigs = [twig_pts(cx, 0, 0.0, H * 0.97, 40)]
        for k in range(14):
            t = 0.06 + k * 0.062; side = -1 if k % 2 else 1
            x0, y0 = twigs[0][int(t * 40)]
            L = H * (0.5 - 0.3 * t) * (0.8 + 0.4 * r.random())
            twigs.append(twig_pts(x0, y0, side * (0.75 + 0.2 * r.random()), L, 14))
        for layer in range(3):
            for tw in twigs:
                for i in range(1, len(tw)):
                    x, y = tw[i]; px, py = tw[i - 1]
                    d = math.atan2(x - px, y - py)
                    tip = i / (len(tw) - 1)
                    for s in (-1, 1):
                        if r.random() < 0.05: continue
                        a = d + s * (0.55 + 0.45 * r.random()) - 0.0
                        L = W * (0.09 + 0.06 * r.random()) * (1.0 - 0.35 * tip) * (1.05 - layer * 0.12)
                        x2, y2 = x + math.sin(a) * L, y + math.cos(a) * L
                        base = [(30, 58, 30), (44, 78, 38), (66, 104, 50)][layer]
                        tipc = [(52, 86, 42), (76, 116, 54), (112, 148, 70)][layer]
                        c = lerp(base, tipc, r.random() * 0.6 + tip * 0.4)
                        w = int(W * 0.011)
                        dc.line([(x, y), (x2, y2)], fill=c, width=w); dm.line([(x, y), (x2, y2)], fill=255, width=w)
            if layer == 0:
                for tw in twigs:
                    dc.line(tw, fill=(86, 62, 40), width=int(W * 0.018)); dm.line(tw, fill=255, width=int(W * 0.018))
    return card_tex(256, 256, (46, 76, 38), fn)

def tex_leaves():
    r = np.random.default_rng(12)
    def fn(dc, dm, W, H):
        for k in range(70):
            a = r.random() * 6.283; rad = math.sqrt(r.random()) * W * 0.4
            cx, cy = W / 2 + math.cos(a) * rad, H / 2 + math.sin(a) * rad
            L = W * (0.11 + 0.06 * r.random()); Wd = L * (0.42 + 0.12 * r.random()); rot = r.random() * 6.283
            shade = 0.35 + 0.65 * (k / 70)
            base = lerp((38, 70, 30), (96, 140, 58), shade * (0.7 + 0.3 * r.random()))
            pts = []; half = []
            for i in range(17):
                t = i / 16; w = math.sin(t * math.pi) ** 0.8 * Wd / 2
                pts.append((t * L - L / 2, w))
            pts += [(x, -y) for x, y in reversed(pts)]
            ca, sa = math.cos(rot), math.sin(rot)
            P = [(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in pts]
            poly(dc, dm, P, base)
            hl = [(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in pts[:17]] + [(cx + (L / 2) * ca, cy + (L / 2) * sa)]
            dc.polygon(hl, fill=lerp(base, (150, 185, 90), 0.25))
            dc.line([(cx - L / 2 * ca, cy - L / 2 * sa), (cx + L / 2 * ca, cy + L / 2 * sa)], fill=lerp(base, (30, 50, 20), 0.5), width=int(W * 0.006))
    return card_tex(256, 256, (60, 96, 44), fn)

def tex_grass():
    r = np.random.default_rng(13)
    def fn(dc, dm, W, H):
        half = W / 2
        for side in (0, 1):
            for k in range(46):
                x0 = side * half + half * (0.08 + 0.84 * r.random()); h = H * (0.45 + 0.52 * r.random())
                bw = W * (0.008 + 0.006 * r.random()); lean = (r.random() - 0.5) * half * 0.35
                base = lerp((44, 72, 30), (70, 100, 40), r.random()); tip = lerp((150, 168, 82), (190, 190, 110), r.random())
                n = 10
                for i in range(n):
                    t0, t1 = i / n, (i + 1) / n
                    def at(t): return (x0 + lean * t * t, H - h * t)
                    w0, w1 = bw * (1 - t0) ** 0.9, bw * (1 - t1) ** 0.9
                    (ax, ay), (bx, by) = at(t0), at(t1)
                    poly(dc, dm, [(ax - w0, ay), (ax + w0, ay), (bx + w1, by), (bx - w1, by)], lerp(base, tip, t1 ** 0.8))
            if side == 1:
                for k in range(9):
                    fx, fy = half + half * (0.12 + 0.76 * r.random()), H * (0.25 + 0.3 * r.random())
                    dc.line([(fx, fy), (fx + (r.random() - 0.5) * 20, H)], fill=(70, 100, 44), width=int(W * 0.005)); dm.line([(fx, fy), (fx, H)], fill=255, width=int(W * 0.005))
                    col = [(246, 240, 225), (240, 206, 70), (200, 150, 220)][k % 3]
                    for p in range(5):
                        a = p / 5 * 6.283; pr = W * 0.012
                        e = [fx + math.cos(a) * pr - pr * 0.8, fy + math.sin(a) * pr - pr * 0.8, fx + math.cos(a) * pr + pr * 0.8, fy + math.sin(a) * pr + pr * 0.8]
                        dc.ellipse(e, fill=col); dm.ellipse(e, fill=255)
                    c = [fx - W * 0.006, fy - W * 0.006, fx + W * 0.006, fy + W * 0.006]
                    dc.ellipse(c, fill=(220, 160, 40))
    return card_tex(512, 256, (70, 100, 44), fn, ss=3)

def tex_frond():
    r = np.random.default_rng(14)
    def fn(dc, dm, W, H):
        cx = W / 2
        n = 34
        for i in range(n):
            t = (i + 0.5) / n; y = t * H * 0.98
            L = W * 0.48 * (math.sin(min(1, t * 1.15) * math.pi) ** 0.6) + W * 0.03
            for s in (-1, 1):
                a = s * (0.95 - 0.25 * t)
                x2, y2 = cx + math.sin(a) * L, y + math.cos(a) * L * 0.55
                lw = W * 0.045 * (1 - 0.4 * t)
                c = lerp((52, 98, 40), (110, 152, 64), r.random() * 0.6 + 0.2)
                nx, ny = -(y2 - y), (x2 - cx); nl = math.hypot(nx, ny) or 1; nx, ny = nx / nl * lw, ny / nl * lw
                poly(dc, dm, [(cx, y - lw * 0.6), (cx + (x2 - cx) * 0.5 + nx, y + (y2 - y) * 0.5 + ny), (x2, y2), (cx + (x2 - cx) * 0.5 - nx, y + (y2 - y) * 0.5 - ny), (cx, y + lw * 0.6)], c)
                dc.line([(cx, y), (x2, y2)], fill=lerp(c, (160, 180, 90), 0.4), width=max(1, int(W * 0.006)))
        dc.line([(cx, 0), (cx, H)], fill=(120, 110, 60), width=int(W * 0.022)); dm.line([(cx, 0), (cx, H)], fill=255, width=int(W * 0.022))
    return card_tex(256, 512, (64, 108, 46), fn)

def tex_bark():
    n = 256
    plates = tile_noise(n, 6, 2, 4, 21)
    cr = tile_noise(n, 10, 3, 3, 22)
    fine = tile_noise(n, 32, 64, 2, 23)
    crack = np.clip(1 - np.abs(cr - 0.5) * 14, 0, 1) ** 1.5
    v = 0.55 + 0.45 * plates
    base = np.stack([0.52 * v, 0.41 * v, 0.33 * v], -1)
    base *= (0.85 + 0.3 * fine)[..., None]
    base = base * (1 - 0.75 * crack[..., None]) + np.array([0.12, 0.09, 0.07]) * (0.75 * crack[..., None])
    return to_img(base)

def tex_palm_bark():
    n = 128
    yy = np.linspace(0, 1, n, endpoint=False)[:, None] * np.ones((1, n))
    ring = 0.5 + 0.5 * np.cos(yy * 2 * np.pi * 2)
    fib = tile_noise(n, 24, 2, 2, 31)
    v = 0.6 + 0.25 * fib - 0.25 * ring ** 6
    return to_img(np.stack([0.62 * v, 0.5 * v, 0.38 * v], -1))

def tex_wood():
    n = 256
    grain = tile_noise(n, 2, 24, 3, 41)
    lines = 0.5 + 0.5 * np.sin((grain * 9 + np.linspace(0, 1, n)[:, None] * 30) * np.pi)
    knots = tile_noise(n, 6, 6, 2, 42)
    v = 0.62 + 0.18 * (lines - 0.5) + 0.2 * (tile_noise(n, 8, 64, 2, 43) - 0.5) - 0.25 * np.clip(knots - 0.78, 0, 1) * 5
    # 每块木板之间留一道暗缝（横向 4 块）
    seam = (np.abs(((np.arange(n) / n * 4) % 1) - 0.0) < 0.02)[:, None] * np.ones((1, n))
    v = v * (1 - 0.5 * seam)
    return to_img(np.stack([0.86 * v, 0.74 * v, 0.6 * v], -1) * 1.05)

def tex_rock():
    n = 256
    a = tile_noise(n, 4, 4, 6, 51); b = tile_noise(n, 16, 16, 3, 52); sp = R.random((n, n))
    cr = np.clip(1 - np.abs(tile_noise(n, 5, 5, 3, 53) - 0.5) * 18, 0, 1)
    cr = np.clip(1 - np.abs(tile_noise(n, 7, 7, 3, 53) - 0.5) * 40, 0, 1)
    v = 0.64 + 0.3 * (a - 0.5) + 0.18 * (b - 0.5) + 0.12 * (sp - 0.5) - 0.12 * cr
    col = np.stack([0.98 * v, 0.95 * v, 0.9 * v], -1)
    return to_img(col)

# ================= 几何工具 =================
def nrm(v): v = np.asarray(v, float); l = np.linalg.norm(v); return v / l if l > 1e-9 else v

def frame_along(pts):
    T = [nrm(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]) for i in range(len(pts))]
    up = np.array([0, 0, 1.0]) if abs(T[0][1]) < 0.9 else np.array([1.0, 0, 0])
    if abs(T[0][1]) > 0.9: up = np.array([1.0, 0, 0])
    N = [nrm(np.cross(T[0], np.cross(up, T[0])))]
    for i in range(1, len(pts)):
        b = np.cross(T[i - 1], T[i])
        n = N[-1]
        if np.linalg.norm(b) > 1e-6:
            b = nrm(b); ang = math.acos(max(-1, min(1, float(np.dot(T[i - 1], T[i])))))
            n = n * math.cos(ang) + np.cross(b, n) * math.sin(ang) + b * np.dot(b, n) * (1 - math.cos(ang))
        N.append(nrm(n - T[i] * np.dot(n, T[i])))
    return T, N

def tube(mb, pts, radii, sides, urep=1.0, vscale=1.0, colf=None, cap_end=False, cap_col=None, radial_mod=None):
    pts = [np.asarray(p, float) for p in pts]
    T, N = frame_along(pts)
    L = 0; prev = pts[0]; rows = []
    for i, p in enumerate(pts):
        L += np.linalg.norm(p - prev); prev = p
        B = np.cross(T[i], N[i]); row = []
        for j in range(sides + 1):
            a = j / sides * 2 * math.pi
            d = N[i] * math.cos(a) + B * math.sin(a)
            r = radii[i] * (radial_mod(i, j, a) if radial_mod else 1.0)
            c = colf(i, j, p) if colf else (1, 1, 1)
            row.append(mb.v(tuple(p + d * r), tuple(d), (j / sides * urep, L * vscale), c))
        rows.append(row)
    for i in range(len(rows) - 1):
        for j in range(sides):
            mb.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j])
    if cap_end:
        p = pts[-1]; c = mb.v(tuple(p), tuple(T[-1]), (0.5, 0.5), cap_col or (1, 1, 1))
        ring = []
        B = np.cross(T[-1], N[-1])
        for j in range(sides):
            a = j / sides * 2 * math.pi; d = N[-1] * math.cos(a) + B * math.sin(a)
            ring.append(mb.v(tuple(p + d * radii[-1]), tuple(T[-1]), (0.5 + 0.5 * math.cos(a), 0.5 + 0.5 * math.sin(a)), cap_col or (1, 1, 1)))
        for j in range(sides): mb.tri(c, ring[j], ring[(j + 1) % sides])
    return L

def strip(mb, center_pts, side_vecs, widths, u0, u1, nfun, colf, two_sided=False, ridge=0.0, ridge_dir=None):
    """沿一串中心点的带子（叶片/卡片）。两面各一份三角形，法线相同（柔和光照）。"""
    n = len(center_pts); rows = []
    for i in range(n):
        c = np.asarray(center_pts[i], float); s = np.asarray(side_vecs[i], float) * widths[i] / 2
        v = i / (n - 1)
        if ridge and ridge_dir is not None:
            mid = c + np.asarray(ridge_dir[i]) * ridge * widths[i]
            pts = [c - s, mid, c + s]; us = [u0, (u0 + u1) / 2, u1]
        else:
            pts = [c - s, c + s]; us = [u0, u1]
        rows.append([mb.v(tuple(p), tuple(nfun(p)), (u, v), colf(p, v)) for p, u in zip(pts, us)])
    m = len(rows[0])
    for i in range(n - 1):
        for j in range(m - 1):
            a, b, c2, d = rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]
            mb.quad(a, b, c2, d)
            if two_sided: mb.quad(a, d, c2, b)

def icosphere(sub):
    t = (1 + 5 ** 0.5) / 2
    V = [nrm(v) for v in [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]]
    F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    V = [np.array(v) for v in V]
    for _ in range(sub):
        cache = {}; NF = []
        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cache: V.append(nrm((V[a] + V[b]) / 2)); cache[k] = len(V) - 1
            return cache[k]
        for a, b, c in F:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
            NF += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        F = NF
    return np.array(V), F

def noise3(P, seed, freq=1.0, octs=3):
    P = np.asarray(P) * freq; tot = 0; amp = 1; s = 0
    rr = np.random.default_rng(seed); off = rr.random(3) * 50
    for o in range(octs):
        q = P * (2 ** o) + off
        s += amp * (np.sin(q[:, 0] * 1.7 + np.sin(q[:, 1] * 2.3)) * np.sin(q[:, 1] * 1.3 + np.sin(q[:, 2] * 1.9)) * np.sin(q[:, 2] * 1.1 + np.sin(q[:, 0] * 2.1)))
        tot += amp; amp *= 0.5
    return s / tot

def rock_mesh(mb, seed, scale, sub=3, amp=0.28, strata=0.0, moss=0.0, flat=False, offset=(0, 0, 0), tint=(1, 1, 1)):
    V, F = icosphere(sub)
    d = noise3(V, seed, 1.3, 4)
    d2 = noise3(V, seed + 7, 3.1, 2)
    P = V * (1 + amp * d + 0.08 * d2)[:, None]
    if strata: P[:, 1] = np.round(P[:, 1] / strata) * strata * 0.35 + P[:, 1] * 0.65
    P *= np.array(scale)
    P[:, 1] = np.maximum(P[:, 1], -0.15 * scale[1]); P[:, 1] += 0.15 * scale[1] * 0.6
    # 法线
    Nn = np.zeros_like(P)
    for a, b, c in F:
        fn = np.cross(P[b] - P[a], P[c] - P[a]); Nn[a] += fn; Nn[b] += fn; Nn[c] += fn
    Nn = Nn / np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9)
    ymin, ymax = P[:, 1].min(), P[:, 1].max()
    def col(i):
        hh = (P[i, 1] - ymin) / max(1e-6, ymax - ymin)
        cav = 0.75 + 0.25 * np.clip(d[i] * 2 + 0.5, 0, 1)
        c = np.array([0.74, 0.71, 0.66]) * tint * cav * (0.62 + 0.38 * min(1, hh * 2.2))
        if moss and Nn[i, 1] > 0.45:
            k = min(1, (Nn[i, 1] - 0.45) * 2.5) * moss * (0.6 + 0.4 * (d2[i] * 0.5 + 0.5))
            c = c * (1 - k) + np.array([0.36, 0.5, 0.22]) * k
        return tuple(c)
    o = np.array(offset)
    if flat:
        for a, b, c in F:
            fn = nrm(np.cross(P[b] - P[a], P[c] - P[a]))
            ids = [mb.v(tuple(P[k] + o), tuple(fn * 0.7 + Nn[k] * 0.3), (P[k, 0] * 0.6 + P[k, 2] * 0.3, P[k, 1] * 0.6 + P[k, 2] * 0.3), col(k)) for k in (a, b, c)]
            mb.tri(*ids)
    else:
        ids = [mb.v(tuple(P[k] + o), tuple(Nn[k]), (P[k, 0] * 0.6 + P[k, 2] * 0.3, P[k, 1] * 0.6 + P[k, 2] * 0.3), col(k)) for k in range(len(P))]
        for a, b, c in F: mb.tri(ids[a], ids[b], ids[c])

# ================= 松树 =================
def pine(seed, H, crown0, whorls, per, Lmax, droop, shape, lean=(0, 0), clumpy=False, rbase=0.3):
    r = np.random.default_rng(seed)
    trunk, fol = MB(), MB()
    # 树干路径
    n = 14
    lx, lz = lean
    pts = [np.array([lx * (k / n) ** 2 + 0.05 * math.sin(k * 1.3), H * k / n, lz * (k / n) ** 2 + 0.05 * math.cos(k * 1.1)]) for k in range(n + 1)]
    def axis_at(y):
        t = min(1, max(0, y / H)); return np.array([lx * t * t, y, lz * t * t])
    radii = [rbase * (1 - 0.88 * (k / n) ** 0.9) * (1 + 0.45 * max(0, 1 - k / n * 8)) for k in range(n + 1)]
    tube(trunk, pts, radii, 9, urep=2, vscale=0.45, colf=lambda i, j, p: (0.92 - 0.25 * max(0, 1 - p[1] / 1.2),) * 3)
    yb = H * crown0
    leaders = []
    def fcol(p, v, base):
        ax = axis_at(p[1]); rad = np.hypot(p[0] - ax[0], p[2] - ax[2])
        ht = (p[1] - yb) / max(0.1, H - yb)
        k = 0.42 + 0.42 * min(1, rad / (Lmax * 0.9)) + 0.28 * ht
        return tuple(np.clip(np.array(base) * k, 0, 1))
    def fnorm(p):
        ax = axis_at(p[1] - 0.6); d = p - ax; d[1] = d[1] * 0.6 + 0.5
        return nrm(d)
    ga = r.random() * 6.28
    for w in range(whorls):
        t = w / max(1, whorls - 1)
        y = yb + (H * 0.97 - yb) * t + (r.random() - 0.5) * 0.25
        ax = axis_at(y)
        L = Lmax * shape(t) * (0.85 + 0.3 * r.random())
        cnt = per if not clumpy else max(2, per - (1 if r.random() < 0.4 else 0))
        for b in range(cnt):
            ga += 2.39996 if clumpy else (2 * math.pi / cnt + (r.random() - 0.5) * 0.5)
            if clumpy and r.random() < 0.18: continue
            dirh = np.array([math.cos(ga), 0, math.sin(ga)])
            elev = (0.35 - droop * (1 - t)) + (r.random() - 0.5) * 0.25
            if clumpy: elev = 0.15 + 0.25 * t + (r.random() - 0.5) * 0.2
            D = nrm(dirh * math.cos(elev) + np.array([0, math.sin(elev), 0]))
            tip = ax + D * L
            # 枝条（木质）
            if clumpy or (L > 1.3 and b % 2 == 0):
                bp = [ax + D * L * s + np.array([0, -0.12 * L * s * s * (0 if clumpy else 1), 0]) for s in np.linspace(0, 0.85, 3)]
                tube(trunk, bp, [0.06 * (L / Lmax + 0.3) * (1 - 0.8 * s) for s in np.linspace(0, 1, 3)], 3 if not clumpy else 5, vscale=0.5, colf=lambda i, j, p: (0.8, 0.8, 0.8))
            side = nrm(np.cross(D, [0, 1, 0]))
            ncards = (4 if L > 1.6 else 3) if not clumpy else (3 if L > 1.2 else 2)
            base_col = (1.0, 1.0, 1.0) if r.random() < 0.7 else (0.92, 1.0, 0.9)
            for c in range(ncards):
                s = (c + 1) / ncards
                cl = max(1.0, L * (0.85 if not clumpy else 0.9))
                cw = cl * (0.85 if clumpy else 0.95)
                start = ax + D * (L * s - cl * 0.55) + D * 0.1
                roll = (r.random() - 0.5) * 0.7
                sv = nrm(side * math.cos(roll) + np.array([0, 1, 0]) * math.sin(roll))
                up = nrm(np.cross(sv, D))
                if up[1] < 0: up = -up
                cps = [start + D * cl * k / 2 - up * (droop * 0.25 * cl * (k / 2) ** 2) for k in range(3)]
                strip(fol, cps, [sv] * 3, [cw * (0.7 + 0.3 * math.sin(k / 2 * math.pi)) for k in range(3)], 0, 1, fnorm, lambda p, v: fcol(p, v, base_col))
                if c == ncards - 1 or clumpy or r.random() < 0.5:
                    sv2 = nrm(np.cross(D, sv))
                    strip(fol, cps, [sv2] * 3, [cw * 0.75] * 3, 0, 1, fnorm, lambda p, v: fcol(p, v, base_col))
            if clumpy:
                for k in range(2):
                    c0 = tip + np.array([0, 0.15 + 0.2 * k, 0]); sv = nrm(np.array([math.cos(ga + k), 0, math.sin(ga + k)]))
                    cps = [c0 - D * 0.7 + np.array([0, 0.05 * q, 0]) for q in range(0)] or [c0 - D * 0.75, c0 - D * 0.25, c0 + D * 0.25, c0 + D * 0.75]
                    strip(fol, cps, [sv] * 4, [1.2, 1.5, 1.5, 1.1], 0, 1, fnorm, lambda p, v: fcol(p, v, base_col))
    # 冠内填充：遮住树干和枝条，免得像一根杆子插着几片叶
    if not clumpy:
        for w in range(int(whorls * 1.3)):
            t = w / max(1, int(whorls * 1.3) - 1)
            y = yb + 0.3 + (H * 0.92 - yb - 0.3) * t
            ax = axis_at(y); rr = Lmax * shape(t) * 0.75 + 0.4
            for k in range(2):
                a = r.random() * math.pi
                sv = np.array([math.cos(a), 0, math.sin(a)])
                cps = [ax + np.array([0, -rr * 0.55 + rr * 0.45 * q, 0]) for q in range(4)]
                strip(fol, cps, [sv] * 4, [rr * 1.5, rr * 1.9, rr * 1.7, rr * 1.1], 0, 1, fnorm, lambda p, v: fcol(p, v, (0.9, 0.95, 0.9)))
    # 顶芽
    top = axis_at(H)
    for k in range(3):
        a = k / 3 * math.pi
        sv = np.array([math.cos(a), 0, math.sin(a)])
        cps = [top + np.array([0, -1.2 + 0.6 * q, 0]) for q in range(4)]
        strip(fol, cps, [sv] * 4, [0.9, 1.0, 0.8, 0.4], 0, 1, fnorm, lambda p, v: fcol(p, v, (1, 1, 1)))
    return trunk, fol

def stump():
    mb = MB(); top = MB()
    n = 10
    pts = [np.array([0, -0.2, 0]), np.array([0, 0.15, 0]), np.array([0, 0.42, 0])]
    tube(mb, pts, [0.38, 0.32, 0.29], n, urep=2, vscale=0.45, colf=lambda i, j, p: (0.9, 0.9, 0.9))
    # 切面：年轮（顶点色）
    c = top.v((0, 0.42, 0), (0, 1, 0), (0.5, 0.5), (0.86, 0.72, 0.5))
    rings = []
    for k, rr in enumerate([0.08, 0.15, 0.22, 0.29]):
        ring = []
        for j in range(n):
            a = j / n * 2 * math.pi + 0.3 * math.sin(k)
            col = (0.82, 0.66, 0.44) if k % 2 else (0.9, 0.76, 0.54)
            if k == 3: col = (0.5, 0.36, 0.24)
            ring.append(top.v((math.cos(a) * rr, 0.42 + 0.01 * math.sin(j), math.sin(a) * rr), (0, 1, 0), (0.5, 0.5), col))
        rings.append(ring)
    for j in range(n): top.tri(c, rings[0][(j + 1) % n], rings[0][j])
    for k in range(3):
        for j in range(n):
            a, b = rings[k][j], rings[k][(j + 1) % n]; c2, d = rings[k + 1][(j + 1) % n], rings[k + 1][j]
            top.quad(a, b, c2, d) if False else top.quad(a, d, c2, b)
    return mb, top

# ================= 棕榈 =================
def palm(seed):
    r = np.random.default_rng(seed)
    trunk, fr = MB(), MB()
    H = 6.2; lean = np.array([1.5, 0, 0.5])
    pts = [lean * (k / 16) ** 2 + np.array([0, H * k / 16, 0]) for k in range(17)]
    tube(trunk, pts, [0.24 - 0.07 * k / 16 + (0.08 if k == 0 else 0) for k in range(17)], 8, vscale=1.0 / 0.55, colf=lambda i, j, p: (0.95, 0.95, 0.95),
         radial_mod=None)
    top = pts[-1]
    for k in range(4):
        a = k * 1.7; c = top + np.array([math.cos(a) * 0.2, -0.25, math.sin(a) * 0.2])
        V, F = icosphere(1)
        ids = [trunk.v(tuple(c + v * 0.15), tuple(v), (0.5, 0.2), (0.45, 0.33, 0.2)) for v in V]
        for f in F: trunk.tri(*[ids[q] for q in f])
    for k in range(11):
        a = k / 11 * 2 * math.pi + r.random() * 0.3
        dh = np.array([math.cos(a), 0, math.sin(a)])
        elev = 0.75 + r.random() * 0.4 if k % 3 else 1.1
        L = 3.8 + r.random() * 0.7
        cps, sides, ws, rd = [], [], [], []
        sv = nrm(np.cross(dh, [0, 1, 0]))
        for q in range(9):
            t = q / 8
            ang = elev - t * (1.9 + r.random() * 0.1)
            # 积分出弧线
            if q == 0: p = top + np.array([0, 0.05, 0])
            else:
                step = L / 8; ang2 = elev - (t - 1 / 16) * 2.0
                p = cps[-1] + (dh * math.cos(ang2) + np.array([0, math.sin(ang2), 0])) * step
            cps.append(p); sides.append(sv); ws.append(0.2 + 1.5 * math.sin(min(1, t * 1.1) * math.pi) ** 0.7)
            rd.append(np.array([0, 1, 0]))
        fn = lambda p: nrm((p - top) * 0.5 + np.array([0, 1.2, 0]))
        strip(fr, cps, sides, ws, 0, 1, fn, lambda p, v: tuple(np.array([1, 1, 1]) * (0.75 + 0.25 * v)), ridge=0.12, ridge_dir=rd)
    return trunk, fr

# ================= 灌木/草/蕨 =================
def bush(seed, cards, size, rad):
    r = np.random.default_rng(seed); mb = MB()
    C = np.array([0, rad[1] * 0.85, 0])
    for k in range(cards):
        u = r.normal(size=3); u = nrm(u); u[1] = abs(u[1]) * 0.9 - 0.15
        u = nrm(u); s = 0.25 + 0.75 * r.random() ** 0.4
        p = C + u * np.array(rad) * s
        t1 = nrm(np.cross(u, r.normal(size=3))); t2 = np.cross(u, t1)
        tilt = 0.5
        a = nrm(t1 + u * (r.random() - 0.5) * tilt); b = nrm(t2 + u * (r.random() - 0.5) * tilt)
        sz = size * (0.8 + 0.4 * r.random())
        cps = [p - a * sz / 2, p, p + a * sz / 2]
        fn = lambda q: nrm((q - C) / np.array(rad) + np.array([0, 0.5, 0]))
        def colf(q, v):
            dd = np.linalg.norm((q - C) / np.array(rad)); hh = q[1] / (rad[1] * 2)
            return tuple(np.clip(np.array([1, 1, 1]) * (0.45 + 0.4 * dd + 0.25 * hh), 0, 1))
        strip(mb, cps, [b] * 3, [sz] * 3, 0, 1, fn, colf)
    return mb

def grass_clump(u0, u1, seed):
    r = np.random.default_rng(seed); mb = MB()
    for k in range(3):
        a = k / 3 * math.pi + r.random() * 0.3
        sv = np.array([math.cos(a), 0, math.sin(a)]); nv = np.array([-math.sin(a), 0, math.cos(a)])
        bend = (r.random() - 0.5) * 0.25
        cps = [np.array([0, 0.62 * q / 2, 0]) + nv * bend * (q / 2) ** 2 for q in range(3)]
        # 贴图 v=0 在顶部（草尖），所以反着排
        cps = cps[::-1]
        strip(mb, cps, [sv] * 3, [0.7, 0.66, 0.6], u0, u1, lambda p: (0, 1, 0.15), lambda p, v: tuple(np.array([1, 1, 1]) * (1.0 - 0.45 * v)))
    return mb

def fern(seed):
    r = np.random.default_rng(seed); mb = MB()
    for k in range(9):
        a = k / 9 * 2 * math.pi + r.random() * 0.4
        dh = np.array([math.cos(a), 0, math.sin(a)]); sv = nrm(np.cross(dh, [0, 1, 0]))
        L = 0.8 + r.random() * 0.35; el = 1.0 + r.random() * 0.3
        cps = [np.array([0, 0.02, 0])]
        for q in range(1, 6):
            t = q / 5; ang = el - t * 1.7
            cps.append(cps[-1] + (dh * math.cos(ang) + np.array([0, math.sin(ang), 0])) * L / 5)
        ws = [0.05 + 0.45 * math.sin(min(1, q / 5 * 1.15) * math.pi) ** 0.7 for q in range(6)]
        strip(mb, cps, [sv] * 6, ws, 0, 1, lambda p: nrm(np.array([p[0] * 0.6, 1, p[2] * 0.6])), lambda p, v: (0.62 + 0.25 * v, 0.82 + 0.15 * v, 0.6 + 0.2 * v), ridge=0.1, ridge_dir=[np.array([0, 1, 0])] * 6)
    return mb

# ================= 道具 =================
def wreck():
    wood = MB(); rope = MB()
    Lh, B, D = 6.6, 2.5, 1.35
    def sec(u, th):
        b = B / 2 * max(0.0, 1 - abs(u) ** 2.4) ** 0.55
        top = D * (1 + 0.3 * u * u)
        x = b * math.sin(th * math.pi / 2) ** 0.75
        y = top * (1 - math.cos(th * math.pi / 2)) ** 1.0
        return np.array([x, y, u * Lh / 2])
    nseg = 26; planks = 8
    for side in (1, -1):
        for k in range(planks):
            t0, t1 = k / planks + 0.008, (k + 1) / planks - 0.008
            us = np.linspace(-0.97, 0.97, nseg)
            # 破洞：右舷中上部、左舷顶板一段
            keep = []
            for u in us:
                broken = (side == 1 and k >= 4 and -0.25 < u < 0.45 + 0.08 * k) or (side == -1 and k == planks - 1 and u > 0.1)
                keep.append(not broken)
            rows = []
            for u, kp in zip(us, keep):
                p0, p1 = sec(u, t0), sec(u, t1)
                p0[0] *= side; p1[0] *= side
                nn = nrm(np.array([side * 1.0, -0.3 + 0.6 * t0, 0]))
                vu = (u + 1) * Lh / 2 / 1.7
                col = tuple(np.array([0.85, 0.82, 0.78]) * (0.62 + 0.38 * t0) * (0.92 + 0.16 * ((k * 7) % 3) / 2))
                rows.append((wood.v(tuple(p0), tuple(nn), (k * 0.25 + 0.02, vu), col), wood.v(tuple(p1), tuple(nn), (k * 0.25 + 0.23, vu), col), kp))
            for i in range(len(rows) - 1):
                if rows[i][2] and rows[i + 1][2]:
                    a, b, c, d = rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]
                    if side == 1: wood.quad(a, d, c, b)
                    else: wood.quad(a, b, c, d)
    # 肋骨
    for u in np.linspace(-0.75, 0.75, 8):
        for side in (1, -1):
            pts = [sec(u, th) * np.array([side * 0.96, 1, 1]) + np.array([0, 0.03, 0]) for th in np.linspace(0, 1.08 if abs(u) < 0.5 else 1.0, 7)]
            tube(wood, pts, [0.06] * 7, 4, urep=0.2, vscale=0.6, colf=lambda i, j, p: (0.62, 0.58, 0.54))
    # 龙骨 + 船头柱
    kp = [np.array([0, 0.0, u * Lh / 2]) for u in np.linspace(-1, 1, 9)]
    tube(wood, kp, [0.12] * 9, 5, urep=0.3, vscale=0.4, colf=lambda i, j, p: (0.55, 0.5, 0.46))
    stem = [np.array([0, D * 1.3 * s ** 1.3, Lh / 2 + 0.25 * math.sin(s * 2)]) for s in np.linspace(0, 1, 6)]
    tube(wood, stem, [0.12 - 0.03 * s for s in np.linspace(0, 1, 6)], 5, urep=0.3, vscale=0.5, colf=lambda i, j, p: (0.6, 0.55, 0.5))
    # 断桅杆 + 横梁
    tube(wood, [np.array([0, 0, -0.6]), np.array([0.05, 1.9, -0.6]), np.array([0.1, 2.35, -0.55])], [0.13, 0.11, 0.08], 6, urep=0.4, vscale=0.4, colf=lambda i, j, p: (0.7, 0.66, 0.6))
    for u in (-0.45, 0.05):
        p0, p1 = sec(u, 1.0), sec(u, 1.0); p0[0] *= -1
        tube(wood, [p0 + np.array([0, -0.05, 0]), p1 + np.array([0, -0.05, 0])], [0.06, 0.06], 4, urep=0.2, vscale=0.5, colf=lambda i, j, p: (0.7, 0.66, 0.6))
    # 绳圈
    for k in range(3):
        pts = [np.array([math.cos(a) * (0.32 - k * 0.07) - 1.6, 0.06 + k * 0.05, math.sin(a) * (0.32 - k * 0.07) + 1.9]) for a in np.linspace(0, 2 * math.pi, 18)]
        tube(rope, pts, [0.045] * 18, 5, vscale=3, colf=lambda i, j, p: (0.78, 0.66, 0.44))
    return wood, rope

def crate(mb, c, s, rot, col=(0.9, 0.86, 0.8)):
    ca, sa = math.cos(rot), math.sin(rot)
    def T(p): return (c[0] + p[0] * ca - p[2] * sa, c[1] + p[1], c[2] + p[0] * sa + p[2] * ca)
    def TN(n): return (n[0] * ca - n[2] * sa, n[1], n[0] * sa + n[2] * ca)
    h = s / 2
    faces = [((1, 0, 0), [(h, -h, -h), (h, h, -h), (h, h, h), (h, -h, h)]), ((-1, 0, 0), [(-h, -h, h), (-h, h, h), (-h, h, -h), (-h, -h, -h)]),
             ((0, 1, 0), [(-h, h, -h), (-h, h, h), (h, h, h), (h, h, -h)]), ((0, 0, 1), [(h, -h, h), (h, h, h), (-h, h, h), (-h, -h, h)]),
             ((0, 0, -1), [(-h, -h, -h), (-h, h, -h), (h, h, -h), (h, -h, -h)])]
    for n, q in faces:
        ids = [mb.v(T((p[0], p[1] + h, p[2])), TN(n), uv, col) for p, uv in zip(q, [(0, 0), (0.5, 0), (0.5, 0.5), (0, 0.5)])]
        mb.quad(ids[0], ids[1], ids[2], ids[3])

def driftwood(seed, L):
    r = np.random.default_rng(seed); mb = MB()
    pts = [np.array([L * (k / 8 - 0.5), 0.18 + 0.06 * math.sin(k * 0.9), 0.25 * math.sin(k / 8 * 3 + seed)]) for k in range(9)]
    rad = [0.2 * (1 - 0.45 * k / 8) for k in range(9)]
    col = lambda i, j, p: (0.92, 0.88, 0.8)
    tube(mb, pts, rad, 7, urep=0.5, vscale=0.5, colf=col, cap_end=True, cap_col=(1.0, 0.92, 0.78))
    tube(mb, pts[::-1][:2] + [pts[0] - (pts[1] - pts[0]) * 0.01], [rad[0]] * 3, 7, colf=col, cap_end=True, cap_col=(1.0, 0.92, 0.78))
    for k in (3, 6):
        b0 = pts[k]; d = nrm(np.array([0.4, 0.5 + r.random() * 0.4, (1 if k == 3 else -1) * 0.9]))
        tube(mb, [b0, b0 + d * 0.5, b0 + d * 0.9 + np.array([0.1, 0, 0])], [0.07, 0.05, 0.03], 5, urep=0.3, vscale=0.5, colf=col, cap_end=True, cap_col=(1, 0.92, 0.78))
    return mb

def campfire_logs():
    mb = MB()
    for k in range(5):
        a = k / 5 * 2 * math.pi
        b = np.array([math.cos(a) * 0.5, 0.03, math.sin(a) * 0.5]); t = np.array([math.cos(a) * 0.06, 0.65, math.sin(a) * 0.06])
        pts = [b + (t - b) * s for s in np.linspace(0, 1, 4)]
        tube(mb, pts, [0.07, 0.065, 0.06, 0.05], 6, urep=0.3, vscale=0.6, colf=lambda i, j, p: tuple(np.array([0.85, 0.8, 0.75]) * (1 - 0.8 * min(1, p[1] / 0.5))), cap_end=True, cap_col=(0.1, 0.07, 0.05))
    # 炭块
    for k in range(6):
        a = k * 1.1; c = np.array([math.cos(a) * 0.18, 0.04, math.sin(a) * 0.18])
        V, F = icosphere(0)
        ids = [mb.v(tuple(c + v * np.array([0.09, 0.05, 0.09])), tuple(v), (0, 0), (0.08, 0.06, 0.05)) for v in V]
        for f in F: mb.tri(*[ids[q] for q in f])
    return mb

def twigs(seed):
    r = np.random.default_rng(seed); mb = MB()
    for k in range(6):
        a = r.random() * 3.14; L = 0.7 + r.random() * 0.4
        d = np.array([math.cos(a), 0, math.sin(a)]); c = np.array([(r.random() - 0.5) * 0.2, 0.04 + k * 0.025, (r.random() - 0.5) * 0.2])
        pts = [c + d * L * (s - 0.5) + np.array([0, 0.03 * math.sin(s * 3), 0]) for s in np.linspace(0, 1, 5)]
        tube(mb, pts, [0.035, 0.032, 0.028, 0.024, 0.018], 5, urep=0.2, vscale=0.6, colf=lambda i, j, p: (0.75, 0.62, 0.48), cap_end=True, cap_col=(0.95, 0.82, 0.6))
        b0 = pts[2]; dd = nrm(d + np.array([0.4, 0.3, 0.6]))
        tube(mb, [b0, b0 + dd * 0.18, b0 + dd * 0.3], [0.015, 0.012, 0.008], 4, colf=lambda i, j, p: (0.75, 0.62, 0.48))
    return mb

# ================= 组装导出 =================
report = []
ALLN = []
ONLY = set(a for a in sys.argv[1:] if a.endswith('.glb'))
def export(name, nodes, mats, imgs):
    if ONLY and name not in ONLY: return
    ALLN.extend([(a, b) for a, b, _ in nodes])
    path = os.path.join(OUT, name)
    size = write_glb(path, nodes, mats, imgs)
    tris = sum(mb.tris for _, mb, _ in nodes)
    report.append((name, size, tris))

# --- trees.glb ---
needles, bark, frond, pbark = tex_needles(), tex_bark(), tex_frond(), tex_palm_bark()
imgs = [img_bytes(needles, 'png'), img_bytes(bark, 'jpeg'), img_bytes(frond, 'png'), img_bytes(pbark, 'jpeg')]
mats = [dict(name="pine_needles", tex=0, alpha=True, cutoff=0.45, rough=0.9, double=True), dict(name="pine_bark", tex=1, rough=1.0),
        dict(name="palm_leaf", tex=2, alpha=True, cutoff=0.45, rough=0.8, double=True), dict(name="palm_bark", tex=3, rough=1.0),
        dict(name="cut_wood", rough=0.95)]
nodes = []
conical = lambda t: 0.25 + 0.75 * (1 - t) ** 0.9
umbrella = lambda t: 0.55 + 0.6 * math.sin(min(1, t * 1.3 + 0.2) * math.pi * 0.85)
for nm, args in [("pine_a", dict(seed=1, H=10.5, crown0=0.3, whorls=13, per=7, Lmax=2.6, droop=0.55, shape=conical)),
                 ("pine_b", dict(seed=2, H=9.0, crown0=0.5, whorls=7, per=4, Lmax=2.6, droop=0.1, shape=umbrella, lean=(1.0, 0.4), clumpy=True, rbase=0.32)),
                 ("pine_c", dict(seed=3, H=6.0, crown0=0.14, whorls=11, per=6, Lmax=1.8, droop=0.45, shape=conical, rbase=0.2))]:
    t, f = pine(**args)
    nodes += [(nm + "_trunk", t, 1), (nm + "_leaves", f, 0)]
s1, s2 = stump(); nodes += [("stump_side", s1, 1), ("stump_top", s2, 4)]
pt, pf = palm(5); nodes += [("palm_trunk", pt, 3), ("palm_leaves", pf, 2)]
export("trees.glb", nodes, mats, imgs)

# --- plants.glb ---
leaves, grass = tex_leaves(), tex_grass()
imgs = [img_bytes(leaves, 'png'), img_bytes(grass, 'png'), img_bytes(frond.resize((128, 256), Image.LANCZOS), 'png')]
mats = [dict(name="leaf", tex=0, alpha=True, cutoff=0.5, rough=0.85, double=True), dict(name="grass", tex=1, alpha=True, cutoff=0.42, rough=1.0, double=True), dict(name="fern", tex=2, alpha=True, cutoff=0.45, rough=0.9, double=True)]
nodes = [("bush_a", bush(31, 70, 0.9, (0.95, 0.62, 0.95)), 0), ("bush_b", bush(32, 50, 0.75, (0.7, 0.55, 0.7)), 0),
         ("grass_a", grass_clump(0.0, 0.5, 41), 1), ("grass_b", grass_clump(0.5, 1.0, 42), 1), ("fern", fern(51), 2)]
export("plants.glb", nodes, mats, imgs)

# --- rocks.glb ---
rock = tex_rock()
imgs = [img_bytes(rock, 'jpeg')]
mats = [dict(name="rock", tex=0, rough=0.92)]
nodes = []
for nm, kw in [("rock_a", dict(seed=61, scale=(1, 0.72, 0.9), sub=2, amp=0.3)), ("rock_b", dict(seed=62, scale=(1.35, 0.5, 1.0), sub=2, amp=0.22, strata=0.18)),
               ("rock_c", dict(seed=63, scale=(0.9, 0.8, 0.85), sub=2, amp=0.35, flat=True)), ("rock_moss", dict(seed=64, scale=(1.1, 0.75, 1.0), sub=2, amp=0.28, moss=1.0, tint=(0.95, 0.97, 0.92)))]:
    mb = MB(); rock_mesh(mb, **kw); nodes.append((nm, mb, 0))
pebbles = MB()
for k in range(5):
    a = k * 1.3; rock_mesh(pebbles, 70 + k, (0.16 + 0.05 * (k % 2), 0.11, 0.14), sub=1, amp=0.3, flat=True, offset=(math.cos(a) * 0.22 * (k > 0), 0, math.sin(a) * 0.22 * (k > 0)), tint=(1.0, 0.98, 0.95))
nodes.append(("pebbles", pebbles, 0))
stones = MB()
for k in range(10):
    a = k / 10 * 2 * math.pi; rock_mesh(stones, 80 + k, (0.2, 0.15, 0.17), sub=1, amp=0.3, flat=True, offset=(math.cos(a) * 0.78, -0.02, math.sin(a) * 0.78), tint=(0.95, 0.93, 0.9))
nodes.append(("camp_stones", stones, 0))
export("rocks.glb", nodes, mats, imgs)

# --- props.glb ---
wood = tex_wood()
imgs = [img_bytes(wood, 'jpeg')]
mats = [dict(name="wood", tex=0, rough=0.95, double=True), dict(name="rope", rough=1.0), dict(name="char", rough=1.0)]
wk, rp = wreck()
cr = MB(); crate(cr, (-2.3, 0, 1.4), 0.8, 0.5); crate(cr, (-2.6, 0, 0.3), 0.55, 1.1, (0.8, 0.76, 0.7))
wk.extend(cr)
nodes = [("wreck", wk, 0), ("wreck_rope", rp, 1), ("driftwood_a", driftwood(91, 2.6), 0), ("driftwood_b", driftwood(92, 3.4), 0),
         ("camp_logs", campfire_logs(), 0), ("twigs", twigs(95), 0)]
export("props.glb", nodes, mats, imgs)

# ================= 第三期：整岛拓展用的原创模型 → world.glb =================
def tex_thatch():
    n = 256; r = np.random.default_rng(301)
    img = np.zeros((n, n, 3))
    base = tile_noise(n, 3, 8, 3, 302)
    fib = tile_noise(n, 64, 4, 2, 303)
    rows = (np.arange(n)[:, None] / n * 6) % 1
    v = 0.62 + 0.25 * (fib - 0.5) + 0.15 * (base - 0.5) - 0.28 * np.clip(rows - 0.82, 0, 1) * 5
    img = np.stack([0.86 * v, 0.70 * v, 0.42 * v], -1)
    return to_img(img)

def tex_tiles():
    n = 256
    x = np.linspace(0, 1, n, endpoint=False)[None, :] * np.ones((n, 1)); y = np.linspace(0, 1, n, endpoint=False)[:, None] * np.ones((1, n))
    cols, rows = 6, 8
    cx = (x * cols) % 1; ry = (y * rows) % 1
    ridge = np.abs(np.sin(cx * math.pi))            # 筒瓦拱起
    gap = np.clip(1 - np.abs(cx - 0.5) * 2, 0, 1) ** 8
    lip = np.clip((ry - 0.86) * 8, 0, 1)            # 每排瓦头的阴影
    nz = tile_noise(n, 8, 8, 3, 311)
    v = 0.35 + 0.42 * ridge ** 0.6 - 0.25 * lip - 0.12 * gap + 0.12 * (nz - 0.5)
    return to_img(np.stack([0.78 * v, 0.86 * v, 0.92 * v], -1))

def box(mb, c, size, rot=0.0, col=(1, 1, 1), uvs=1.0):
    ca, sa = math.cos(rot), math.sin(rot)
    hx, hy, hz = size[0] / 2, size[1] / 2, size[2] / 2
    def T(p): return (c[0] + p[0] * ca + p[2] * sa, c[1] + p[1], c[2] - p[0] * sa + p[2] * ca)
    def TN(n): return (n[0] * ca + n[2] * sa, n[1], -n[0] * sa + n[2] * ca)
    F = [((1, 0, 0), [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)], (size[2], size[1])),
         ((-1, 0, 0), [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)], (size[2], size[1])),
         ((0, 1, 0), [(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)], (size[0], size[2])),
         ((0, -1, 0), [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)], (size[0], size[2])),
         ((0, 0, 1), [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)], (size[0], size[1])),
         ((0, 0, -1), [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)], (size[0], size[1]))]
    for n, q, (w, h) in F:
        uv = [(0, 0), (w * uvs, 0), (w * uvs, h * uvs), (0, h * uvs)]
        ids = [mb.v(T(p), TN(n), uv[i], col) for i, p in enumerate(q)]
        mb.quad(*ids)

def beam(mb, a, b, rad, col=(1, 1, 1), sides=6):
    a = np.asarray(a, float); b = np.asarray(b, float)
    tube(mb, [a, (a + b) / 2, b], [rad, rad * 0.97, rad * 0.94], sides, urep=0.5, vscale=0.5, colf=lambda i, j, p: col, cap_end=True, cap_col=col)

def cave_hood():
    """洞顶：半个椭球壳，外面岩色、里面更暗，前面开口。局部 +z 朝山里。"""
    outer, inner = MB(), MB()
    V, F = icosphere(4)
    d = noise3(V, 501, 1.6, 4); d2 = noise3(V, 502, 4.0, 2)
    R = np.array([5.9, 4.9, 8.4])
    P = V * (1 + 0.16 * d + 0.06 * d2)[:, None] * R
    P[:, 2] += 2.6
    keep = lambda k: V[k, 1] > -0.12 and V[k, 2] > -0.5 + 0.12 * math.sin(V[k, 0] * 5)
    for shell, k_in in ((outer, 1.0), (inner, 0.9)):
        ids = {}
        for a, b, c in F:
            if not (keep(a) and keep(b) and keep(c)): continue
            tri = []
            for k in (a, b, c):
                if k not in ids:
                    p = P[k].copy()
                    if k_in < 1: p = p * np.array([k_in, k_in, 0.96]) + np.array([0, 0, 0.1])
                    p[1] = max(p[1], -0.3) - 0.35
                    nn = V[k] * (1 if k_in == 1 else -1)
                    hh = max(0.0, V[k, 1])
                    if k_in == 1:
                        cav = 0.72 + 0.28 * np.clip(d[k] * 2 + 0.5, 0, 1)
                        col = tuple(np.array([0.74, 0.71, 0.66]) * cav * (0.7 + 0.3 * hh))
                        if V[k, 1] > 0.55: col = tuple(np.array(col) * 0.6 + np.array([0.36, 0.5, 0.22]) * 0.4)
                    else:
                        col = tuple(np.array([0.36, 0.34, 0.33]) * (0.6 + 0.4 * (1 - hh)) * (0.8 + 0.4 * np.clip(d2[k] + 0.5, 0, 1)))
                    ids[k] = shell.v(tuple(p), tuple(nn), (p[0] * 0.25 + p[2] * 0.1, p[1] * 0.25 + p[2] * 0.15), col)
                tri.append(ids[k])
            if k_in == 1: shell.tri(*tri)
            else: shell.tri(tri[0], tri[2], tri[1])
    # 钟乳石
    r = np.random.default_rng(503)
    for k in range(12):
        x = (r.random() - 0.5) * 6.5; z = 0.5 + r.random() * 8.5
        top = 4.9 * 0.86 * math.sqrt(max(0.05, 1 - (x / 5.9) ** 2 - ((z - 2.6) / 8.4) ** 2)) - 0.45
        L = 0.4 + r.random() * 0.8
        tube(inner, [np.array([x, top + 0.2, z]), np.array([x, top - L * 0.5, z]), np.array([x + 0.03, top - L, z])], [0.16, 0.08, 0.01], 5, colf=lambda i, j, p: (0.5, 0.48, 0.46))
    outer.extend(inner)
    return outer

def broad_tree(seed, H=8.5):
    """阔叶大树（樟树一类）：粗干分几根大枝，枝头一团团叶片卡片。"""
    r = np.random.default_rng(seed)
    trunk, fol = MB(), MB()
    n = 8
    pts = [np.array([0.06 * math.sin(k), H * 0.42 * k / n, 0.06 * math.cos(k * 1.3)]) for k in range(n + 1)]
    tube(trunk, pts, [0.48 * (1 - 0.45 * k / n) * (1 + 0.5 * max(0, 1 - k / n * 5)) for k in range(n + 1)], 10, urep=2, vscale=0.45, colf=lambda i, j, p: (0.85,) * 3)
    fork = pts[-1]
    centers = []
    nb = 4
    for b in range(nb):
        a = b / nb * 2 * math.pi + r.random() * 0.6
        el = 0.75 + r.random() * 0.35
        L = H * (0.42 + r.random() * 0.12)
        D = nrm(np.array([math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el)]))
        bp = [fork + D * L * s + np.array([0, -0.4 * s * s, 0]) for s in np.linspace(0, 1, 5)]
        tube(trunk, bp, [0.26 * (1 - 0.75 * s) for s in np.linspace(0, 1, 5)], 6, urep=1, vscale=0.5, colf=lambda i, j, p: (0.8,) * 3)
        centers.append(bp[-1] + np.array([0, 0.5, 0]))
        centers.append(bp[2] + np.array([0, 0.9, 0]) + D * 0.6)
    centers.append(fork + np.array([0, H * 0.5, 0]))
    allc = np.mean(centers, axis=0)
    for ci, C in enumerate(centers):
        rad = np.array([1.9, 1.4, 1.9]) * (0.8 + 0.3 * r.random()) * (1.15 if ci == len(centers) - 1 else 1.0)
        for k in range(22):
            u = nrm(r.normal(size=3)); u[1] = abs(u[1]) * 0.8 - 0.1; u = nrm(u)
            s = 0.3 + 0.7 * r.random() ** 0.5
            p = C + u * rad * s
            t1 = nrm(np.cross(u, r.normal(size=3))); t2 = np.cross(u, t1)
            sz = 1.5 * (0.8 + 0.4 * r.random())
            cps = [p - t1 * sz / 2, p, p + t1 * sz / 2]
            fn = lambda q: nrm((q - allc) * np.array([0.6, 0.4, 0.6]) + np.array([0, 1.5, 0]))
            def colf(q, v, C=C, rad=rad):
                dd = np.linalg.norm((q - C) / rad); hh = (q[1] - fork[1]) / (H * 0.7)
                return tuple(np.clip(np.array([1, 1, 1]) * (0.5 + 0.32 * dd + 0.28 * hh), 0, 1))
            strip(fol, cps, [t2] * 3, [sz] * 3, 0, 1, fn, colf)
    return trunk, fol

def dead_trunk():
    mb = MB(); r = np.random.default_rng(521)
    pts = [np.array([0.08 * math.sin(k * 1.7), 2.6 * k / 6, 0.06 * math.cos(k)]) for k in range(7)]
    tube(mb, pts, [0.32, 0.28, 0.25, 0.22, 0.19, 0.16, 0.12], 8, urep=1.5, vscale=0.5, colf=lambda i, j, p: tuple(np.array([0.42, 0.38, 0.36]) * (0.7 + 0.3 * (j % 3 == 0))), cap_end=True, cap_col=(0.12, 0.1, 0.1))
    for k, (y, a) in enumerate([(1.5, 0.4), (2.0, 2.6), (1.1, 4.2)]):
        b0 = np.array([0, y, 0]); D = nrm(np.array([math.cos(a), 0.6, math.sin(a)]))
        tube(mb, [b0, b0 + D * 0.5, b0 + D * 0.95 + np.array([0, 0.1, 0])], [0.09, 0.06, 0.02], 5, colf=lambda i, j, p: (0.35, 0.32, 0.3))
    return mb

def shed():
    frame, roof = MB(), MB()
    W, D, Hf, Hb = 3.4, 2.8, 2.25, 1.55
    pc = (0.95, 0.9, 0.82)
    for sx in (-1, 1):
        beam(frame, (sx * W / 2, -0.1, D / 2), (sx * W / 2, Hf, D / 2), 0.07, pc)
        beam(frame, (sx * W / 2, -0.1, -D / 2), (sx * W / 2, Hb, -D / 2), 0.07, pc)
        beam(frame, (sx * W / 2, Hf - 0.1, D / 2 + 0.1), (sx * W / 2, Hb - 0.1, -D / 2 - 0.1), 0.05, pc)  # 侧梁
        beam(frame, (sx * W / 2, 0.6, D / 2), (sx * W / 2, 0.6, -D / 2), 0.035, pc)
    beam(frame, (-W / 2 - 0.15, Hf - 0.05, D / 2), (W / 2 + 0.15, Hf - 0.05, D / 2), 0.06, pc)
    beam(frame, (-W / 2 - 0.15, Hb - 0.05, -D / 2), (W / 2 + 0.15, Hb - 0.05, -D / 2), 0.06, pc)
    # 后墙：竖排细木
    for k in range(13):
        x = -W / 2 + 0.15 + k * (W - 0.3) / 12
        beam(frame, (x, -0.05, -D / 2 - 0.05), (x, Hb - 0.1, -D / 2 - 0.05), 0.045, (0.85, 0.8, 0.72), sides=5)
    # 睡铺
    box(frame, (0.3, 0.22, -0.3), (2.2, 0.12, 1.3), 0, (0.9, 0.82, 0.7), 0.6)
    for x, z in ((-0.7, 0.3), (1.3, 0.3), (-0.7, -0.9), (1.3, -0.9)): box(frame, (x, 0.08, z), (0.1, 0.16, 0.1), 0, (0.8, 0.75, 0.65))
    # 茅草顶（前高后低，带出檐，边缘参差）
    rr = np.random.default_rng(531)
    nu, nv = 10, 6
    rows = []
    for j in range(nv + 1):
        v = j / nv; row = []
        for i in range(nu + 1):
            u = i / nu
            x = (u - 0.5) * (W + 0.7)
            z = D / 2 + 0.45 - v * (D + 0.9)
            y = Hf + 0.08 + (Hb - Hf) * v + 0.06 * math.sin(u * math.pi) * (1 - abs(v - 0.5) * 2) + (0.05 * rr.random() if j in (0, nv) else 0)
            if j == 0: y -= 0.08 + 0.06 * rr.random()
            row.append(roof.v((x, y, z), (0, 1, 0.25), (u * 2.5, v * 2.0), (1.0 - 0.15 * (j in (0, nv)),) * 3))
        rows.append(row)
    for j in range(nv):
        for i in range(nu):
            roof.quad(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i])
    return frame, roof

def cabin():
    """国风小木屋：石台基、木板墙、朱红柱和门、窗格、青瓦屋顶带起翘的檐角。门朝 +z。"""
    base, wood, red, roof, dark = MB(), MB(), MB(), MB(), MB()
    W, D, H = 5.6, 4.4, 2.5
    by = 0.42
    # 台基 + 台阶
    box(base, (0, by / 2 - 0.05, 0), (W + 0.9, by + 0.1, D + 0.9), 0, (0.92, 0.9, 0.86), 0.5)
    box(base, (0, 0.14, D / 2 + 0.75), (1.8, 0.28, 0.5), 0, (0.88, 0.86, 0.82), 0.5)
    # 墙：横木板（前墙留门和两扇窗）
    wc = (0.95, 0.88, 0.78)
    def wall_x(z, xs, y0, y1, nz):
        box(wood, ((xs[0] + xs[1]) / 2, (y0 + y1) / 2, z), (xs[1] - xs[0], y1 - y0, 0.14), 0, wc, 0.5)
    y0 = by; y1 = by + H
    # 后墙、侧墙
    box(wood, (0, (y0 + y1) / 2, -D / 2), (W, H, 0.16), 0, wc, 0.5)
    box(wood, (-W / 2, (y0 + y1) / 2, 0), (0.16, H, D), 0, wc, 0.5)
    box(wood, (W / 2, (y0 + y1) / 2, 0), (0.16, H, D), 0, wc, 0.5)
    # 前墙分段：门洞 1.1 宽 2.0 高，两窗 0.9×0.8
    dw, dh = 1.1, 2.0; ww, wh, wy = 0.95, 0.85, by + 1.05
    zf = D / 2
    for sx in (-1, 1):
        x0, x1 = (dw / 2, W / 2) if sx > 0 else (-W / 2, -dw / 2)
        xa, xb = sorted((x0, x1))
        wx0, wx1 = (1.35, 1.35 + ww) if sx > 0 else (-1.35 - ww, -1.35)
        box(wood, ((xa + wx0) / 2 if sx > 0 else (xa + wx0) / 2, (y0 + y1) / 2, zf), (abs(wx0 - xa), H, 0.14), 0, wc, 0.5)
        box(wood, ((wx1 + xb) / 2, (y0 + y1) / 2, zf), (abs(xb - wx1), H, 0.14), 0, wc, 0.5)
        box(wood, ((wx0 + wx1) / 2, (y0 + wy) / 2, zf), (ww, wy - y0, 0.14), 0, wc, 0.5)
        box(wood, ((wx0 + wx1) / 2, (wy + wh + y1) / 2, zf), (ww, y1 - wy - wh, 0.14), 0, wc, 0.5)
        # 窗纸（米白）+ 窗格（深木）
        box(base, ((wx0 + wx1) / 2, wy + wh / 2, zf - 0.02), (ww, wh, 0.03), 0, (1.0, 0.97, 0.88), 0.0)
        for k in range(1, 4):
            box(dark, (wx0 + ww * k / 4, wy + wh / 2, zf + 0.04), (0.04, wh, 0.04), 0, (1, 1, 1))
            box(dark, ((wx0 + wx1) / 2, wy + wh * k / 4, zf + 0.04), (ww, 0.04, 0.04), 0, (1, 1, 1))
        box(red, ((wx0 + wx1) / 2, wy - 0.04, zf + 0.06), (ww + 0.16, 0.08, 0.1), 0, (1, 1, 1))
        box(red, ((wx0 + wx1) / 2, wy + wh + 0.04, zf + 0.06), (ww + 0.16, 0.08, 0.1), 0, (1, 1, 1))
    box(wood, (0, (by + dh + y1) / 2, zf), (dw, y1 - by - dh, 0.14), 0, wc, 0.5)
    # 门：两扇朱红门板 + 门框 + 金色门环
    for sx in (-1, 1):
        box(red, (sx * dw / 4, by + dh / 2, zf - 0.03), (dw / 2 - 0.03, dh - 0.04, 0.06), 0, (0.92, 0.92, 0.92))
        V, F = icosphere(1)
        ids = [dark.v(tuple(np.array([sx * 0.1, by + 1.05, zf + 0.03]) + v * 0.045), tuple(v), (0, 0), (2.2, 1.7, 0.6)) for v in V]
        for f in F: dark.tri(*[ids[q] for q in f])
    box(red, (0, by + dh + 0.05, zf + 0.04), (dw + 0.2, 0.1, 0.1), 0, (1, 1, 1))
    for sx in (-1, 1): box(red, (sx * (dw / 2 + 0.05), by + dh / 2, zf + 0.04), (0.1, dh, 0.1), 0, (1, 1, 1))
    # 朱红柱子
    for x, z in ((-W / 2 - 0.05, D / 2 + 0.05), (W / 2 + 0.05, D / 2 + 0.05), (-W / 2 - 0.05, -D / 2 - 0.05), (W / 2 + 0.05, -D / 2 - 0.05), (-dw / 2 - 0.45, D / 2 + 0.55), (dw / 2 + 0.45, D / 2 + 0.55)):
        beam(red, (x, by - 0.02, z), (x, y1 + 0.22, z), 0.12, (1, 1, 1), sides=10)
    # 额枋（柱顶横梁）
    box(red, (0, y1 + 0.16, D / 2 + 0.55), (W + 0.3, 0.2, 0.16), 0, (1, 1, 1))
    box(red, (0, y1 + 0.12, -D / 2 - 0.05), (W + 0.3, 0.18, 0.14), 0, (1, 1, 1))
    # 屋顶：两坡、凹曲面、四角起翘
    L = W / 2 + 0.9; ridgeY = y1 + 1.75; drop = 1.55; ov = D / 2 + 1.05
    nu, nv = 16, 8
    for side in (1, -1):
        rows = []
        for j in range(nv + 1):
            v = j / nv; row = []
            for i in range(nu + 1):
                u = i / nu * 2 - 1
                x = u * L
                z = side * (0.05 + v * ov)
                y = ridgeY - drop * (2 * v - v * v) * 0.95 - 0.12 * v + 0.55 * (v ** 3) * (abs(u) ** 5)
                x *= 1 + 0.06 * v * abs(u) ** 4
                row.append(roof.v((x, y, z), (0, 1, side * 0.6), ((u + 1) * 3.0, v * 3.2), (1, 1, 1)))
            rows.append(row)
        for j in range(nv):
            for i in range(nu):
                a, b, c, d = rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]
                if side > 0: roof.quad(a, d, c, b)
                else: roof.quad(a, b, c, d)
    # 山墙（两端三角木板）
    for sx in (-1, 1):
        x = sx * (W / 2)
        a = wood.v((x, y1, -D / 2 - 0.1), (sx, 0, 0), (0, 0), wc); b = wood.v((x, y1, D / 2 + 0.1), (sx, 0, 0), (2, 0), wc); c = wood.v((x, ridgeY - 0.1, 0), (sx, 0, 0), (1, 1), wc)
        wood.tri(a, b, c) if sx > 0 else wood.tri(a, c, b)
    # 屋脊 + 两端翘起的鸱尾
    rp = [np.array([x, ridgeY + 0.08 + 0.35 * max(0, abs(x) / L - 0.75) ** 2 * 16, 0]) for x in np.linspace(-L - 0.1, L + 0.1, 12)]
    tube(dark, rp, [0.13] * 12, 6, colf=lambda i, j, p: (0.55, 0.6, 0.62))
    for sx in (-1, 1):
        e = rp[-1] if sx > 0 else rp[0]
        tube(dark, [e, e + np.array([sx * 0.15, 0.35, 0]), e + np.array([sx * 0.05, 0.6, 0])], [0.12, 0.09, 0.04], 6, colf=lambda i, j, p: (0.55, 0.6, 0.62))
    return base, wood, red, roof, dark

ww_imgs = [img_bytes(tex_rock(), 'jpeg'), img_bytes(tex_wood(), 'jpeg'), img_bytes(tex_bark(), 'jpeg'), img_bytes(tex_leaves(), 'png'), img_bytes(tex_thatch(), 'jpeg'), img_bytes(tex_tiles(), 'jpeg')]
ww_mats = [dict(name="w_rock", tex=0, rough=0.95), dict(name="w_wood", tex=1, rough=0.9, double=True), dict(name="w_bark", tex=2, rough=1.0),
           dict(name="w_leaf", tex=3, alpha=True, cutoff=0.5, rough=0.85, double=True), dict(name="w_thatch", tex=4, rough=1.0, double=True),
           dict(name="w_tiles", tex=5, rough=0.6, double=True), dict(name="w_red", color=(0.62, 0.12, 0.09), rough=0.55, double=True),
           dict(name="w_dark", color=(0.18, 0.13, 0.1), rough=0.7)]
bt, bf = broad_tree(611)
reef_a = MB(); rock_mesh(reef_a, 621, (1.5, 0.75, 1.15), sub=2, amp=0.32, strata=0.16, moss=0.45, tint=(0.62, 0.64, 0.68))
reef_b = MB(); rock_mesh(reef_b, 622, (1.0, 2.3, 0.95), sub=2, amp=0.3, strata=0.22, moss=0.3, tint=(0.58, 0.6, 0.64))
sf, sr = shed()
cb, cw, cr_, cro, cd = cabin()
ww_nodes = [("cave_hood", cave_hood(), 0), ("reef_a", reef_a, 0), ("reef_b", reef_b, 0), ("broad_trunk", bt, 2), ("broad_leaves", bf, 3), ("dead_trunk", dead_trunk(), 2),
            ("shed_frame", sf, 1), ("shed_roof", sr, 4), ("cabin_base", cb, 0), ("cabin_wood", cw, 1), ("cabin_red", cr_, 6), ("cabin_roof", cro, 5), ("cabin_dark", cd, 7)]
export("world.glb", ww_nodes, ww_mats, ww_imgs)

for nm_, mb_ in ALLN: print('   ', nm_, mb_.tris)
for n, s, t in report: print(f"{n:12s} {s/1024:7.1f} KB  {t:6d} tris")
