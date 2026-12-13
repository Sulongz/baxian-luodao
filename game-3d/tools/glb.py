# 极简 GLB 写出器（原创工具）：网格 + PBR 材质 + 内嵌贴图。
import json, struct, io
import numpy as np

class MB:
    """网格累加器：pos/nrm/uv/col 与三角形索引。"""
    def __init__(self):
        self.p, self.n, self.uv, self.c, self.i = [], [], [], [], []
    def v(self, p, n, uv, c=(1, 1, 1)):
        self.p.append(p); self.n.append(n); self.uv.append(uv); self.c.append(c)
        return len(self.p) - 1
    def tri(self, a, b, c):
        self.i += [a, b, c]
    def quad(self, a, b, c, d):  # a b c d 逆时针
        self.i += [a, b, c, a, c, d]
    def extend(self, o):
        base = len(self.p)
        self.p += o.p; self.n += o.n; self.uv += o.uv; self.c += o.c
        self.i += [k + base for k in o.i]
    def arrays(self):
        P = np.asarray(self.p, np.float32).reshape(-1, 3)
        N = np.asarray(self.n, np.float32).reshape(-1, 3)
        L = np.linalg.norm(N, axis=1, keepdims=True); L[L == 0] = 1; N = N / L
        U = np.asarray(self.uv, np.float32).reshape(-1, 2)
        C = np.clip(np.asarray(self.c, np.float32).reshape(-1, 3), 0, 1)
        I = np.asarray(self.i, np.uint32)
        return P, N, U, C, I
    @property
    def tris(self):
        return len(self.i) // 3

def img_bytes(pil, fmt):
    b = io.BytesIO()
    if fmt == 'jpeg':
        pil.convert('RGB').save(b, 'JPEG', quality=84, optimize=True); return b.getvalue(), 'image/jpeg'
    pil.save(b, 'PNG', optimize=True); return b.getvalue(), 'image/png'

def write_glb(path, nodes, materials, images):
    """nodes: [(name, MB, material_index)]; materials: [dict]; images: [(bytes, mime)]"""
    buf = bytearray(); views = []; accs = []
    def view(data, target=None):
        while len(buf) % 4: buf.append(0)
        off = len(buf); buf.extend(data)
        v = {"buffer": 0, "byteOffset": off, "byteLength": len(data)}
        if target: v["target"] = target
        views.append(v); return len(views) - 1
    def acc(arr, ctype, typ, target, minmax=False):
        vi = view(arr.tobytes(), target)
        a = {"bufferView": vi, "componentType": ctype, "count": int(arr.shape[0]), "type": typ}
        if minmax:
            a["min"] = [float(x) for x in arr.min(0)]; a["max"] = [float(x) for x in arr.max(0)]
        accs.append(a); return len(accs) - 1
    meshes, gnodes = [], []
    for name, mb, mi in nodes:
        P, N, U, C, I = mb.arrays()
        attrs = {"POSITION": acc(P, 5126, "VEC3", 34962, True), "NORMAL": acc(N, 5126, "VEC3", 34962),
                 "TEXCOORD_0": acc(U, 5126, "VEC2", 34962), "COLOR_0": acc(C, 5126, "VEC3", 34962)}
        if len(P) < 65536:
            ia = acc(I.astype(np.uint16), 5123, "SCALAR", 34963)
        else:
            ia = acc(I, 5125, "SCALAR", 34963)
        meshes.append({"name": name, "primitives": [{"attributes": attrs, "indices": ia, "material": mi}]})
        gnodes.append({"name": name, "mesh": len(meshes) - 1})
    gimgs = []
    for data, mime in images:
        gimgs.append({"bufferView": view(data), "mimeType": mime})
    gmats = []
    for m in materials:
        pbr = {"baseColorFactor": list(m.get("color", (1, 1, 1))) + [1.0], "metallicFactor": 0.0, "roughnessFactor": m.get("rough", 0.9)}
        if m.get("tex") is not None:
            pbr["baseColorTexture"] = {"index": m["tex"]}
        g = {"name": m["name"], "pbrMetallicRoughness": pbr}
        if m.get("alpha"):
            g["alphaMode"] = "MASK"; g["alphaCutoff"] = m.get("cutoff", 0.5)
        if m.get("double"):
            g["doubleSided"] = True
        gmats.append(g)
    samplers = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497},
                {"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}]
    textures = [{"sampler": 1 if materials_alpha(materials, i) else 0, "source": i} for i in range(len(gimgs))]
    while len(buf) % 4: buf.append(0)
    gltf = {"asset": {"version": "2.0", "generator": "baxian-luodao gen-env-models (original)"},
            "scene": 0, "scenes": [{"nodes": list(range(len(gnodes)))}], "nodes": gnodes, "meshes": meshes,
            "materials": gmats, "accessors": accs, "bufferViews": views, "buffers": [{"byteLength": len(buf)}]}
    if gimgs:
        gltf["images"] = gimgs; gltf["textures"] = textures; gltf["samplers"] = samplers
    js = json.dumps(gltf, separators=(",", ":")).encode()
    while len(js) % 4: js += b" "
    total = 12 + 8 + len(js) + 8 + len(buf)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(buf), 0x004E4942)); f.write(bytes(buf))
    return total

def materials_alpha(materials, img_index):
    return any(m.get("tex") == img_index and m.get("alpha") for m in materials)
