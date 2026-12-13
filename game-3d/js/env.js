// 场景模型：从 assets/models/env/*.glb 读原创松树、棕榈、灌木、草、蕨、石头、残船、漂木、篝火。
// 任何一个文件读不到，就用程序拼的备用网格补上，游戏照常能玩，不会白屏。
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ENV_FILES, ENV_PARTS } from "./envlist.js";
export { ENV_FILES, ENV_PARTS };

function withTimeout(p, ms) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]); }

export async function loadEnv(base = "assets/models/env/", timeoutMs = 20000) {
  const loader = new GLTFLoader();
  const parts = {}, status = {};
  await Promise.all(ENV_FILES.map((f) => withTimeout(loader.loadAsync(base + f + ".glb"), timeoutMs)
    .then((g) => { g.scene.traverse((o) => { if (o.isMesh) parts[o.name] = o; }); status[f] = "ok"; })
    .catch((e) => { status[f] = "fallback"; console.warn("场景模型 " + f + ".glb 读取失败，改用备用网格：", e?.message || e); })));
  const fb = fallbackParts();
  let missing = 0;
  for (const name of ENV_PARTS) if (!parts[name]) { parts[name] = fb[name]; missing++; }
  return { parts, status, missing };
}

// ---------- 备用网格（比圆锥好看一点：锯齿下垂的多层松冠、凹凸石头）----------
function jag(geo, amt, seed) {
  const p = geo.attributes.position; let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) * (1 + (rnd() - 0.5) * amt), y + (rnd() - 0.5) * amt * 0.6, p.getZ(i) * (1 + (rnd() - 0.5) * amt)); }
  geo.computeVertexNormals(); return geo;
}
function colorize(geo, c) { const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; } geo.setAttribute("color", new THREE.BufferAttribute(a, 3)); return geo; }
function prep(geo) { if (!geo.attributes.uv) geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2)); if (!geo.attributes.color) colorize(geo, [1, 1, 1]); return geo.index ? geo.toNonIndexed() : geo; }
function mesh(name, geos, mat) { const g = mergeGeometries(geos.map(prep)); const m = new THREE.Mesh(g, mat); m.name = name; return m; }

export function fallbackParts() {
  const M = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, vertexColors: true, ...extra });
  const bark = M(0x6a4a32), needles = M(0x3d6b36, { flatShading: true }), leaf = M(0x4f8a3a, { flatShading: true, side: THREE.DoubleSide });
  const rock = M(0x8d8a82, { flatShading: true }), wood = M(0x8a6a4a), grassM = M(0x6f9a45, { side: THREE.DoubleSide });
  const out = {};
  const pine = (key, H, layers, R0) => {
    const tr = new THREE.CylinderGeometry(0.06, 0.28, H, 7).translate(0, H / 2, 0);
    out[key + "_trunk"] = mesh(key + "_trunk", [tr], bark);
    const g = [];
    for (let k = 0; k < layers; k++) {
      const t = k / layers, r = R0 * (1 - t * 0.8) + 0.3, h = 1.6 - t * 0.4;
      const c = jag(new THREE.ConeGeometry(r, h, 14, 2, true), 0.35, 11 + k).translate(0, H * 0.3 + t * H * 0.66 + h / 2, 0);
      g.push(c);
    }
    out[key + "_leaves"] = mesh(key + "_leaves", g, needles);
  };
  pine("pine_a", 10, 8, 2.4); pine("pine_b", 9, 5, 2.8); pine("pine_c", 6, 7, 1.7);
  out.stump_side = mesh("stump_side", [new THREE.CylinderGeometry(0.29, 0.38, 0.6, 9).translate(0, 0.12, 0)], bark);
  out.stump_top = mesh("stump_top", [new THREE.CircleGeometry(0.29, 9).rotateX(-Math.PI / 2).translate(0, 0.42, 0)], M(0xd8b88a));
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(0.3, 3.4, 0.1), new THREE.Vector3(1.5, 6.2, 0.5));
  out.palm_trunk = mesh("palm_trunk", [new THREE.TubeGeometry(curve, 10, 0.2, 7)], M(0x8c6b47));
  const fr = [];
  for (let k = 0; k < 9; k++) { const f = new THREE.PlaneGeometry(3.2, 0.8, 6, 1); const p = f.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 1.6; p.setXYZ(i, x, Math.sin(x / 3.2 * 2.5) * 0.7 - (x / 3.2) ** 2 * 1.4, p.getY(i) * Math.sin(Math.min(1, x / 3.2 * 1.1) * Math.PI)); } f.rotateY(k / 9 * Math.PI * 2).translate(1.5, 6.2, 0.5); fr.push(f); }
  out.palm_leaves = mesh("palm_leaves", fr, leaf);
  const bush = (s) => { const g = jag(new THREE.IcosahedronGeometry(s, 1), 0.3, 7); g.scale(1.2, 0.75, 1.2); g.translate(0, s * 0.6, 0); return g; };
  out.bush_a = mesh("bush_a", [bush(0.9)], leaf); out.bush_b = mesh("bush_b", [bush(0.7)], leaf);
  const blades = []; for (let k = 0; k < 3; k++) { const g = new THREE.PlaneGeometry(0.4, 0.55, 1, 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 0.275; p.setXYZ(i, p.getX(i) * Math.max(0, 1 - y / 0.6), y, 0); } g.rotateY(k * Math.PI / 3); blades.push(g); }
  out.grass_a = mesh("grass_a", blades, grassM); out.grass_b = mesh("grass_b", blades.map((b) => b.clone()), grassM); out.fern = mesh("fern", blades.map((b) => b.clone().scale(2, 1.2, 2)), grassM);
  const rk = (s, seed, sc) => jag(new THREE.DodecahedronGeometry(s, 1), 0.35, seed).scale(...sc).translate(0, s * sc[1] * 0.5, 0);
  out.rock_a = mesh("rock_a", [rk(1, 3, [1, 0.7, 0.9])], rock); out.rock_b = mesh("rock_b", [rk(1, 5, [1.3, 0.5, 1])], rock);
  out.rock_c = mesh("rock_c", [rk(0.9, 9, [1, 0.85, 0.9])], rock); out.rock_moss = mesh("rock_moss", [rk(1, 13, [1.1, 0.7, 1])], M(0x7f8a70, { flatShading: true }));
  const ring = (n, r, s) => Array.from({ length: n }, (_, k) => rk(s, 20 + k, [1, 0.7, 1]).translate(Math.cos(k / n * 6.28) * r, 0, Math.sin(k / n * 6.28) * r));
  out.pebbles = mesh("pebbles", ring(4, 0.2, 0.13), rock); out.camp_stones = mesh("camp_stones", ring(10, 0.78, 0.2), rock);
  const hull = []; for (let k = 0; k < 9; k++) { const a = -1.2 + k * 0.3; hull.push(new THREE.BoxGeometry(0.12, 0.3, 6 - Math.abs(k - 4) * 0.5).rotateZ(a).translate(Math.sin(a) * 1.3, 1.3 - Math.cos(a) * 1.1, 0)); }
  out.wreck = mesh("wreck", hull, wood); out.wreck_rope = mesh("wreck_rope", [new THREE.TorusGeometry(0.3, 0.05, 6, 14).rotateX(Math.PI / 2).translate(-1.6, 0.06, 1.9)], M(0xc2a46e));
  const log = (L) => new THREE.CylinderGeometry(0.15, 0.2, L, 7).rotateZ(Math.PI / 2).translate(0, 0.18, 0);
  out.driftwood_a = mesh("driftwood_a", [log(2.6)], M(0xb8ab98)); out.driftwood_b = mesh("driftwood_b", [log(3.4)], M(0xb8ab98));
  out.camp_logs = mesh("camp_logs", Array.from({ length: 5 }, (_, k) => new THREE.CylinderGeometry(0.06, 0.07, 0.8, 6).translate(0, 0.4, 0).rotateX(0.65).rotateY(k / 5 * 6.28)), wood);
  out.twigs = mesh("twigs", Array.from({ length: 5 }, (_, k) => new THREE.CylinderGeometry(0.03, 0.035, 0.9, 5).rotateZ(Math.PI / 2).rotateY(k * 0.7).translate(0, 0.05 + k * 0.03, 0)), wood);
  // world.glb 的备用：洞顶（半球壳）、礁石、阔叶树、雷击木、棚、木屋
  const hood = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2); hood.scale(5.9, 4.9, 8.4); hood.translate(0, -0.35, 2.6);
  out.cave_hood = mesh("cave_hood", [jag(hood, 0.12, 31)], M(0x6f6a64, { flatShading: true, side: THREE.DoubleSide }));
  out.reef_a = mesh("reef_a", [rk(1, 33, [1.5, 0.75, 1.15])], M(0x5a5e66, { flatShading: true })); out.reef_b = mesh("reef_b", [rk(1, 35, [1, 2.3, 0.95])], M(0x55595f, { flatShading: true }));
  out.broad_trunk = mesh("broad_trunk", [new THREE.CylinderGeometry(0.25, 0.5, 4.2, 8).translate(0, 2.1, 0)], bark);
  out.broad_leaves = mesh("broad_leaves", [bush(2.6).translate(0, 4.2, 0), bush(1.8).translate(1.6, 4.6, 0.8), bush(1.8).translate(-1.5, 4.4, -0.9)], leaf);
  out.dead_trunk = mesh("dead_trunk", [new THREE.CylinderGeometry(0.12, 0.32, 2.6, 7).translate(0, 1.3, 0)], M(0x3d3836));
  const post = (x, z, h) => new THREE.CylinderGeometry(0.07, 0.07, h, 6).translate(x, h / 2, z);
  out.shed_frame = mesh("shed_frame", [post(-1.7, 1.4, 2.25), post(1.7, 1.4, 2.25), post(-1.7, -1.4, 1.55), post(1.7, -1.4, 1.55), new THREE.BoxGeometry(2.2, 0.12, 1.3).translate(0.3, 0.22, -0.3)], wood);
  out.shed_roof = mesh("shed_roof", [new THREE.BoxGeometry(4.1, 0.12, 3.8).rotateX(0.24).translate(0, 1.95, 0)], M(0xc9a35e));
  out.cabin_base = mesh("cabin_base", [new THREE.BoxGeometry(6.5, 0.5, 5.3).translate(0, 0.2, 0)], rock);
  out.cabin_wood = mesh("cabin_wood", [new THREE.BoxGeometry(5.6, 2.5, 4.4).translate(0, 1.67, 0)], wood);
  out.cabin_red = mesh("cabin_red", [new THREE.BoxGeometry(1.1, 2.0, 0.1).translate(0, 1.42, 2.25)], M(0x9e1f17));
  const roofG = new THREE.CylinderGeometry(0.01, 4.6, 2.0, 4, 1).rotateY(Math.PI / 4); roofG.scale(1.25, 1, 1.05); roofG.translate(0, 3.9, 0);
  out.cabin_roof = mesh("cabin_roof", [roofG], M(0x4d5a60));
  out.cabin_dark = mesh("cabin_dark", [new THREE.BoxGeometry(5.8, 0.2, 0.2).translate(0, 4.75, 0)], M(0x2e2420));
  for (const m of Object.values(out)) m.userData.fallback = true;
  return out;
}

// 风：按模型高度摆动（实例化和单个网格都能用）。同一材质只打一次补丁。
export function addWind(mat, strength, uTime) {
  if (!mat || mat.userData.wind) return mat;
  mat.userData.wind = strength;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        float hgt = max(position.y, 0.0);
        vec4 wp0 = modelMatrix * vec4(0.0,0.0,0.0,1.0);
        #ifdef USE_INSTANCING
          wp0 = modelMatrix * instanceMatrix * vec4(0.0,0.0,0.0,1.0);
        #endif
        float ph = wp0.x * 0.37 + wp0.z * 0.21;
        float gust = 0.75 + 0.25 * sin(uTime * 0.35 + wp0.x * 0.05);
        float flutter = sin(uTime * 4.0 + position.x * 3.0 + position.z * 2.0 + ph) * 0.15;
        transformed.x += (sin(uTime * 1.6 + ph) + flutter) * hgt * hgt * ${strength.toFixed(4)} * gust;
        transformed.z += (cos(uTime * 1.3 + ph) + flutter) * hgt * hgt * ${(strength * 0.6).toFixed(4)} * gust;`);
  };
  mat.customProgramCacheKey = () => "wind" + strength + (mat.userData.foliage ? "f" : "") + (mat.userData.nearFade ? "n" : "");
  return mat;
}
