// 采集点：每种物资一个小模型 + 地上发光圈 + 浮动光点。位置在各区域可走范围内随机，采完过一会儿换个地方再长出来。
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { heightAt, inland, zoneAt, walkable, WALK, STREAM, streamZ, streamBed, POND, POND_LEVEL, TIDE_POOLS, poolLevel, SPRING, CAVE } from "./terrain.js";
import { ZONES, NODES, mulberry32 } from "./logic.js";
import { CHOP_SPOTS, SITES } from "./world.js";

const hqLoader = new GLTFLoader();
const HQ_PROP_FILES = {
  "玉石": { file: "jade_hq.glb", scale: 1.05 },
  "丹砂": { file: "cinnabar_hq.glb", scale: 1.15 },
  "铜":   { file: "copper_hq.glb", scale: 1.05 },
  "铁":   { file: "iron_hq.glb", scale: 1.05 },
  "蘑菇": { file: "mushroom_hq.glb", scale: 1.15 },
  "野菜": { file: "herb_hq.glb", scale: 1.15 },
  "雷木": { file: "thunderwood_hq.glb", scale: 1.0 },
};
const hqCache = {};
export async function loadHQProps() {
  await Promise.all(Object.entries(HQ_PROP_FILES).map(([type, info]) =>
    new Promise((res) => hqLoader.load(
      "assets/models/props_hq/" + info.file,
      (gltf) => { hqCache[type] = { scene: gltf.scene, scale: info.scale }; res(); },
      undefined,
      () => res()
    ))
  ));
}

const S = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
const _slopeUp = new THREE.Vector3(0, 1, 0);
const _slopeN = new THREE.Vector3();
function alignToSlope(obj, x, z) {
  const e = 0.4;
  const dhx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
  const dhz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
  _slopeN.set(-dhx, 1, -dhz).normalize();
  obj.quaternion.setFromUnitVectors(_slopeUp, _slopeN);
}
let glowTex;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d");
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,250,220,1)"); gr.addColorStop(0.3, "rgba(255,220,140,0.7)"); gr.addColorStop(1, "rgba(255,200,100,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

// 用场景模型（glb）里的部件做采集物，读不到就用下面的几何体
function part(parts, name, s = 1) {
  const src = parts && parts[name]; if (!src) return null;
  const m = new THREE.Mesh(src.geometry, src.material); m.scale.setScalar(s); m.castShadow = true; m.receiveShadow = true; return m;
}
function model(type, rnd, parts) {
  if (hqCache[type]) {
    const g = new THREE.Group();
    const m = hqCache[type].scene.clone();
    m.scale.setScalar(hqCache[type].scale);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.add(m);
    return g;
  }
  const g = new THREE.Group();
  const add = (m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  if (type === "枯枝" && parts?.twigs) { g.add(part(parts, "twigs", 1.0)); return g; }
  if (type === "碎石" && parts?.pebbles) { g.add(part(parts, "pebbles", 1.15)); return g; }
  if (type === "野果" && parts?.bush_b) {
    g.add(part(parts, "bush_b", 0.78));
    const fruit = S(0xd2392c, { roughness: 0.35 }), fg = new THREE.SphereGeometry(0.055, 8, 6);
    for (let k = 0; k < 14; k++) { const a = rnd() * 6.28, h = 0.15 + rnd() * 0.75; const rr = 0.52 * Math.sqrt(Math.max(0.1, 1 - Math.pow((h - 0.42) / 0.5, 2))); add(new THREE.Mesh(fg, fruit), Math.cos(a) * rr, h, Math.sin(a) * rr); }
    return g;
  }
  const rockPart = (name, sc, color) => { const r = part(parts, name, sc); if (!r) return null; if (color) { r.material = r.material.clone(); r.material.color.set(color); } return r; };
  if (type === "青石") {
    const c = rockPart("rock_c", 0.42, 0x9fb4b0) || new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 0), S(0x7f9692, { flatShading: true }));
    add(c, 0, 0.05, 0); const c2 = rockPart("rock_a", 0.26, 0x8ea6a2); if (c2) { add(c2, 0.35, 0.02, 0.2); c2.rotation.y = 1.3; }
    return g;
  }
  if (type === "玉石" || type === "丹砂") {
    const jade = type === "玉石";
    const base = rockPart("rock_b", jade ? 0.3 : 0.34, jade ? 0x7d7a74 : 0x5c3a34); if (base) add(base, 0, 0, 0);
    const mat = S(jade ? 0x8ff0c4 : 0xff4538, { roughness: 0.22, emissive: jade ? 0x23a676 : 0xe02418, emissiveIntensity: jade ? 0.9 : 1.35 });
    const cg = new THREE.OctahedronGeometry(jade ? 0.13 : 0.145, 0); cg.scale(0.75, 2.2, 0.75);
    for (let k = 0; k < (jade ? 6 : 8); k++) { const a = rnd() * 6.28, r = 0.08 + rnd() * 0.24; const m = add(new THREE.Mesh(cg, mat), Math.cos(a) * r, 0.28 + rnd() * 0.14, Math.sin(a) * r); m.rotation.set((rnd() - 0.5) * 0.75, rnd() * 6, (rnd() - 0.5) * 0.75); m.scale.setScalar(0.85 + rnd() * 0.65); }
    g.userData.gem = mat;
    return g;
  }
  if (type === "铜" || type === "铁") {
    const cu = type === "铜";
    const base = rockPart(cu ? "rock_a" : "rock_c", 0.5, cu ? 0x8b7d6c : 0x5f6266) || new THREE.Mesh(new THREE.DodecahedronGeometry(0.4, 0), S(0x6f6a64, { flatShading: true }));
    add(base, 0, 0, 0);
    const ore = S(cu ? 0xd9894a : 0x9aa6b4, { metalness: 0.75, roughness: 0.3, emissive: cu ? 0x40200a : 0x101820 });
    const og = new THREE.DodecahedronGeometry(0.09, 0);
    for (let k = 0; k < 8; k++) { const a = rnd() * 6.28, r = 0.25 + rnd() * 0.2; const m = add(new THREE.Mesh(og, ore), Math.cos(a) * r, 0.2 + rnd() * 0.35, Math.sin(a) * r); m.rotation.set(rnd() * 3, rnd() * 3, 0); m.scale.setScalar(0.6 + rnd() * 0.8); }
    return g;
  }
  if (type === "雷木") {
    const t = part(parts, "dead_trunk", 0.55) || new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 1.4, 7), S(0x3a3330));
    add(t, 0, 0, 0);
    // 树身上一道道发光的雷纹
    const zap = new THREE.MeshBasicMaterial({ color: 0xa8d8ff, transparent: true, opacity: 0.85 });
    for (let k = 0; k < 3; k++) { const z = add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.03), zap), Math.cos(k * 2.1) * 0.17, 0.4 + k * 0.32, Math.sin(k * 2.1) * 0.17); z.rotation.z = (k % 2 ? 0.5 : -0.5); }
    g.userData.zap = zap;
    return g;
  }
  if (type === "鱼") {
    const body = S(0x7fa6b8, { roughness: 0.35, metalness: 0.3 });
    const fish = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const f = new THREE.Group();
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 6), k === 0 ? S(0xe3743a, { roughness: 0.4 }) : body); b.scale.set(0.45, 0.5, 1.4); f.add(b);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.18, 4), b.material); tail.rotation.x = -Math.PI / 2; tail.position.z = -0.27; tail.scale.x = 0.3; f.add(tail);
      f.userData = { a: k * 2.1, r: 0.35 + k * 0.12 }; fish.add(f);
    }
    g.add(fish); g.userData.fish = fish;
    const rip = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.38, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false }));
    rip.rotation.x = -Math.PI / 2; rip.position.y = 0.02; g.add(rip); g.userData.ripple = rip;
    return g;
  }
  switch (type) {
    case "枯枝": {
      const m = S(0x7b5634, { roughness: 1 });
      for (let k = 0; k < 5; k++) { const b = add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.8 + rnd() * 0.4, 5), m), (rnd() - 0.5) * 0.2, 0.06 + k * 0.02, (rnd() - 0.5) * 0.2); b.rotation.set(Math.PI / 2, 0, rnd() * 3); }
      const twig = add(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.35, 4), m), 0.15, 0.15, 0); twig.rotation.z = 1;
      break;
    }
    case "碎石": {
      const m = S(0x8a8680, { flatShading: true, roughness: 1 });
      for (let k = 0; k < 4; k++) { const r = add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.12 + rnd() * 0.08, 0), m), (rnd() - 0.5) * 0.45, 0.08, (rnd() - 0.5) * 0.45); r.rotation.set(rnd(), rnd(), rnd()); r.scale.y = 0.7; }
      break;
    }
    case "野果": {
      const leaf = S(0x3f7a34, { flatShading: true });
      const b = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), leaf), 0, 0.42, 0); b.scale.set(1.1, 0.85, 1.1);
      const fruit = S(0xd2392c, { roughness: 0.35 });
      for (let k = 0; k < 9; k++) { const a = rnd() * 6.28, y = 0.25 + rnd() * 0.5; add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), fruit), Math.cos(a) * 0.48, y, Math.sin(a) * 0.48); }
      break;
    }
    case "蟹": {
      const shell = S(0xd0582c, { roughness: 0.5 });
      const body = add(new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), shell), 0, 0.12, 0); body.scale.set(1.25, 0.5, 0.9);
      const legs = new THREE.Group(); g.add(legs);
      for (const s of [-1, 1]) {
        for (let k = 0; k < 3; k++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.01, 0.2, 4), shell); l.position.set(0.2 * s, 0.07, -0.06 + k * 0.07); l.rotation.z = 1.0 * s; legs.add(l); }
        const arm = add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 5), shell), 0.13 * s, 0.12, 0.15); arm.rotation.set(1.1, 0, -0.5 * s);
        const claw = add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), shell), 0.17 * s, 0.15, 0.22); claw.scale.set(1, 0.6, 1.4);
        add(new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), S(0x111111)), 0.05 * s, 0.2, 0.12);
      }
      g.userData.crab = true;
      break;
    }
    case "清泉": {
      const rock = S(0x8f8a82, { flatShading: true });
      for (let k = 0; k < 8; k++) { const a = k / 8 * 6.28; const r = parts?.rock_moss ? part(parts, k % 2 ? "rock_moss" : "rock_c", 0.2) : new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), rock); add(r, Math.cos(a) * 0.62, 0.0, Math.sin(a) * 0.62); r.rotation.y = k; if (!parts?.rock_moss) r.scale.y = 0.6; }
      const pool = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshStandardMaterial({ color: 0x5ab7d6, roughness: 0.1, metalness: 0.1, emissive: 0x1d6f8a, emissiveIntensity: 0.4 }));
      pool.rotation.x = -Math.PI / 2; pool.position.y = 0.05; g.add(pool); g.userData.pool = pool;
      break;
    }
    case "野菜": {
      const m = S(0x5aa043, { side: THREE.DoubleSide, flatShading: true });
      for (let k = 0; k < 7; k++) { const l = add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4, 0, Math.PI), m), 0, 0.1, 0); l.scale.set(0.5, 1.2, 1); l.rotation.set(-0.7, k * 0.9, 0); }
      break;
    }
    case "蘑菇": {
      const stem = S(0xf0e6d2), cap = S(0xb4562e, { roughness: 0.6 });
      for (let k = 0; k < 4; k++) {
        const s = 0.6 + rnd() * 0.6, x = (rnd() - 0.5) * 0.4, z = (rnd() - 0.5) * 0.4;
        add(new THREE.Mesh(new THREE.CylinderGeometry(0.03 * s, 0.04 * s, 0.18 * s, 6), stem), x, 0.09 * s, z);
        const c = add(new THREE.Mesh(new THREE.SphereGeometry(0.1 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), cap), x, 0.17 * s, z); c.scale.y = 0.7;
        for (let d = 0; d < 3; d++) add(new THREE.Mesh(new THREE.SphereGeometry(0.012 * s, 4, 3), stem), x + Math.cos(d * 2) * 0.05 * s, 0.22 * s, z + Math.sin(d * 2) * 0.05 * s);
      }
      break;
    }
    case "麻": {
      const m = S(0x9aa05a, { flatShading: true });
      for (let k = 0; k < 9; k++) { const h = 0.9 + rnd() * 0.5; const st = add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, h, 4), m), (rnd() - 0.5) * 0.4, h / 2, (rnd() - 0.5) * 0.4); st.rotation.set((rnd() - 0.5) * 0.2, 0, (rnd() - 0.5) * 0.2); const top = add(new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.18, 4), S(0xc9b56a)), st.position.x, h, st.position.z); }
      break;
    }
  }
  return g;
}

export class NodeManager {
  constructor(scene, world, seed) {
    this.scene = scene; this.world = world;
    this.rnd = mulberry32(seed);
    this.nodes = [];
    this.pickables = [];
    this.ringGeo = new THREE.RingGeometry(0.55, 0.72, 32); this.ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false });
    this.spriteMat = new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.hitGeo = new THREE.SphereGeometry(1, 8, 6);
    this.hitMat = new THREE.MeshBasicMaterial({ visible: false });
    // 固定的东西：清泉一处（海滩靠林边），可砍松树若干（林缘）
    this.spawnFixed();
    for (const [zone, def] of Object.entries(ZONES)) for (const [type, n] of Object.entries(def.resources)) {
      if (zone === "山洞" && type === "丹砂") continue; // 丹砂固定刷新在山洞内
      for (let i = 0; i < n; i++) this.spawn(type, zone);
    }
  }

  spawnFixed() {
    this.add("清泉", 9, 12, "海滩");
    this.add("清泉", SPRING.x - 2.2, SPRING.z + 1.6, "溪谷");
    // 山洞内固定刷新的丹砂点（洞口内侧、洞中右侧、洞底正中，醒目发光且采完原地刷新）
    for (const [along, lat] of [[1.2, -1.6], [3.8, 1.4], [6.2, -0.6]]) {
      const cx = CAVE.x + CAVE.ax * along - CAVE.az * lat;
      const cz = CAVE.z + CAVE.az * along + CAVE.ax * lat;
      const dn = this.add("丹砂", cx, cz, "山洞");
      if (dn) {
        dn.fixed = true;
        dn.ring.material.color.set(0xff5a4a);
        dn.sprite.material.color.set(0xff7868);
      }
    }
    // 可砍的松树（林缘前排，沿小路两侧）
    const spots = CHOP_SPOTS;
    for (const [i, [x, z]] of spots.entries()) {
      const tree = this.world.makePine(x, z, 0.85 + this.rnd() * 0.3);
      this.scene.add(tree);
      this.world.obstacles.push({ x, z, r: 0.5, crown: 1.5 });
      this.add("松木", x, z, i < 8 ? "林缘" : "密林", tree);
    }
  }

  // 每个区可走的点（2 米一格），生成时从里面随机挑
  zoneCells(zone) {
    if (!NodeManager.cells) {
      const c = {};
      for (let x = WALK.minX; x <= WALK.maxX; x += 2) for (let z = WALK.minZ; z <= WALK.maxZ; z += 2) {
        if (!walkable(x, z)) continue; const zn = zoneAt(x, z); (c[zn] ||= []).push([x, z]);
      }
      NodeManager.cells = c;
    }
    return NodeManager.cells[zone] || [];
  }

  free(x, z, gap = 2.6) {
    if (Math.hypot(x - this.world.camp.x, z - this.world.camp.z) < 3.5) return false;
    if (Math.hypot(x - 1, z - 22) < 3) return false; // 出生点
    for (const k in SITES) if (Math.hypot(x - SITES[k].x, z - SITES[k].z) < (k === "木屋" ? 6 : 4.5)) return false; // 建筑位
    const near = this.world.obstaclesNear ? this.world.obstaclesNear(x, z) : this.world.obstacles;
    if (near.some((o) => o.r && Math.hypot(o.x - x, o.z - z) < o.r + 0.9)) return false;
    if (near.some((o) => o.box && Math.hypot(o.x - x, o.z - z) < Math.max(o.hw, o.hd) + 1)) return false;
    if (this.nodes.some((n) => n.alive && Math.hypot(n.x - x, n.z - z) < gap)) return false;
    return true;
  }

  randomSpot(zone) {
    const cells = this.zoneCells(zone); if (!cells.length) return null;
    for (let i = 0; i < 200; i++) {
      const [cx, cz] = cells[Math.floor(this.rnd() * cells.length)];
      const x = cx + (this.rnd() - 0.5) * 1.8, z = cz + (this.rnd() - 0.5) * 1.8;
      if (zoneAt(x, z) !== zone || !walkable(x, z)) continue;
      const d = inland(x, z);
      if (zone === "海滩" && (d < 1 || d > 21)) continue;
      if (!this.free(x, z)) continue;
      return [x, z];
    }
    return null;
  }

  // 鱼：溪里、潭里、礁石岸的潮水坑
  fishSpot(zone) {
    for (let i = 0; i < 80; i++) {
      let x, z;
      if (zone === "礁石岸") { const [px, pz, r] = TIDE_POOLS[Math.floor(this.rnd() * TIDE_POOLS.length)]; const a = this.rnd() * 6.28; x = px + Math.cos(a) * r * 0.4; z = pz + Math.sin(a) * r * 0.4; }
      else if (this.rnd() < 0.3) { const a = this.rnd() * 6.28, r = this.rnd() * (POND.r - 2.5); x = POND.x + Math.cos(a) * r; z = POND.z + Math.sin(a) * r; }
      else { x = STREAM.x0 + 4 + this.rnd() * (STREAM.x1 - STREAM.x0 - 8); z = streamZ(x) + (this.rnd() - 0.5) * 1.6; }
      if (this.nodes.some((n) => n.alive && Math.hypot(n.x - x, n.z - z) < 4)) continue;
      return [x, z];
    }
    return null;
  }
  fishLevel(x, z) {
    for (let i = 0; i < TIDE_POOLS.length; i++) { const [px, pz, r] = TIDE_POOLS[i]; if (Math.hypot(x - px, z - pz) < r + 0.3) return poolLevel(i); }
    if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 1) return POND_LEVEL;
    return streamBed(x) + 0.08;
  }

  // 蟹：海滩湿沙、礁石岸边
  crabSpot(zone) {
    const cells = this.zoneCells(zone);
    for (let i = 0; i < 200; i++) {
      const [cx, cz] = cells[Math.floor(this.rnd() * cells.length)] || [0, 28];
      const x = cx + (this.rnd() - 0.5) * 1.8, z = cz + (this.rnd() - 0.5) * 1.8;
      const d = inland(x, z); if (d < -0.4 || d > 5 || !walkable(x, z) || zoneAt(x, z) !== zone) continue;
      if (!this.free(x, z)) continue;
      return [x, z];
    }
    return this.randomSpot(zone);
  }

  spawn(type, zone) {
    const spot = type === "蟹" ? this.crabSpot(zone) : type === "鱼" ? this.fishSpot(zone) : this.randomSpot(zone);
    if (!spot) return null;
    return this.add(type, spot[0], spot[1], zone);
  }

  add(type, x, z, zone, tree = null) {
    const g = tree ? new THREE.Group() : model(type, this.rnd, this.world.parts);
    const y = type === "鱼" ? this.fishLevel(x, z) : heightAt(x, z);
    g.position.set(x, y, z);
    if (!tree) g.rotation.y = this.rnd() * 6.28;
    const ring = new THREE.Mesh(this.ringGeo, this.ringMat.clone()); ring.position.set(x, y + 0.06, z); ring.renderOrder = 3;
    if (type !== "鱼") alignToSlope(ring, x, z);
    const sp = new THREE.Sprite(this.spriteMat.clone()); sp.scale.set(0.5, 0.5, 0.5); sp.position.set(x, y + (tree ? 2.2 : 1.1), z);
    const r = tree ? 1.1 : type === "野果" ? 0.9 : type === "鱼" ? 1.6 : 0.75;
    const hit = new THREE.Mesh(this.hitGeo, this.hitMat); hit.scale.setScalar(tree ? 1.4 : 1.0); hit.position.set(x, y + (tree ? 1.2 : 0.4), z);
    const node = { type, zone, x, z, y, group: g, ring, sprite: sp, hit, tree, alive: true, r, born: 0, hover: 0, phase: this.rnd() * 6 };
    hit.userData.node = node;
    if (!tree) this.scene.add(g);
    this.scene.add(ring, sp, hit);
    this.nodes.push(node); this.pickables.push(hit);
    if (type === "野果" || type === "清泉") this.world.obstacles.push(node.obs = { x, z, r: type === "野果" ? 0.55 : 0.6 });
    return node;
  }

  harvest(node) {
    const def = NODES[node.type];
    if (def.infinite) { node.cool = 4; return; }
    node.alive = false; node.dying = 0;
    if (node.obs) node.obs.r = 0;
    node.respawn = node.tree ? 120 : 45 + this.rnd() * 45;
  }

  update(dt, t, camera) {
    for (const n of [...this.nodes]) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 3 + n.phase);
      if (n.cool) n.cool = Math.max(0, n.cool - dt);
      const show = n.alive && !n.cool;
      n.ring.visible = show; n.sprite.visible = show;
      if (show) {
        const hv = n.hover;
        n.ring.material.opacity = 0.35 + pulse * 0.35 + hv * 0.3;
        n.ring.scale.setScalar(1 + pulse * 0.08 + hv * 0.15);
        n.sprite.position.y = n.y + (n.tree ? 2.2 : 1.0) + Math.sin(t * 2 + n.phase) * 0.12;
        n.sprite.material.opacity = 0.6 + pulse * 0.4;
        const s = 0.4 + pulse * 0.15 + hv * 0.2; n.sprite.scale.set(s, s, s);
      }
      if (n.born < 1 && n.alive) { n.born = Math.min(1, n.born + dt * 2); const k = n.born; if (!n.tree) n.group.scale.setScalar(0.01 + (1 - Math.pow(1 - k, 3)) * 0.99); }
      // 蟹：横着小步走一走
      if (n.alive && n.group.userData.crab) {
        const wig = Math.sin(t * 1.3 + n.phase);
        n.group.position.x = n.x + Math.sin(t * 0.5 + n.phase) * 0.4;
        n.group.children.forEach((c, i) => { if (c.isGroup) c.rotation.z = Math.sin(t * 14 + i) * 0.15 * Math.abs(wig); });
      }
      const ud = n.group.userData;
      if (ud.fish && n.alive) { ud.fish.children.forEach((f) => { const u = f.userData; const a = t * 0.9 + u.a; f.position.set(Math.cos(a) * u.r, -0.12, Math.sin(a) * u.r); f.rotation.y = -a; f.children[1].rotation.y = Math.sin(t * 12 + u.a) * 0.5; }); ud.ripple.scale.setScalar(1 + ((t * 0.6 + n.phase) % 1) * 1.6); ud.ripple.material.opacity = 0.45 * (1 - ((t * 0.6 + n.phase) % 1)); }
      if (ud.gem) ud.gem.emissiveIntensity = 0.5 + pulse * 0.7;
      if (ud.zap) ud.zap.opacity = 0.4 + 0.6 * Math.abs(Math.sin(t * 5 + n.phase)) * (Math.sin(t * 17) > 0.3 ? 1 : 0.4);
      if (n.group.userData.pool) n.group.userData.pool.material.emissiveIntensity = 0.3 + pulse * 0.3;
      if (!n.alive) {
        if (n.dying !== undefined && n.dying < 1) {
          n.dying = Math.min(1, n.dying + dt * 2.5);
          if (n.tree) {
            const top = n.tree.userData.top; top.rotation.x = -Math.pow(n.dying, 2) * 1.5; // 树往后倒
            if (n.dying >= 1) { top.visible = false; n.tree.userData.stump.visible = true; }
          } else n.group.scale.setScalar(Math.max(0.001, 1 - n.dying));
          if (n.dying >= 1 && !n.tree) n.group.visible = false;
        }
        n.respawn -= dt;
        if (n.respawn <= 0) {
          if (n.tree) { n.alive = true; n.tree.userData.top.visible = true; n.tree.userData.top.rotation.x = 0; n.tree.userData.stump.visible = false; n.dying = undefined; }
          else if (n.fixed) { n.alive = true; n.born = 0; n.dying = undefined; n.group.visible = true; n.group.scale.setScalar(0.01); }
          else { this.remove(n); this.spawn(n.type, n.zone); }
        }
      }
    }
  }

  // 摇一摇（采集时的反馈）
  shake(n, t) {
    const obj = n.tree ? n.tree.userData.top : n.group;
    obj.rotation.z = Math.sin(t * 40) * 0.05;
  }

  remove(n) {
    this.scene.remove(n.group, n.ring, n.sprite, n.hit);
    this.nodes.splice(this.nodes.indexOf(n), 1);
    this.pickables.splice(this.pickables.indexOf(n.hit), 1);
  }

  nearest(x, z, maxD = 3) {
    let best = null, bd = maxD;
    for (const n of this.nodes) { if (!n.alive || n.cool) continue; const d = Math.hypot(n.x - x, n.z - z) - n.r; if (d < bd) { bd = d; best = n; } }
    return best;
  }
}
