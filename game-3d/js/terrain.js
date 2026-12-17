// 地形：解析式高度函数，供建网格、走路贴地、水面、小地图共用（纯函数，Node 里也能测）。
// 整座岛连在一起，不切场景：南边海滩开局 → 北面林缘 → 溪谷（小溪、水潭）→ 密林；
// 往东是礁石岸；岛中偏东北是一座山：山脚 → 山洞（山脚西南侧的石洞）→ 山腰。
function hash(x, z) {
  let h = (x * 374761393 + z * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function smooth(t) { return t * t * (3 - 2 * t); }
export function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const tx = smooth(x - xi), tz = smooth(z - zi);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}
export function fbm(x, z, oct = 4) {
  let s = 0, a = 0.5, f = 1, t = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, z * f); t += a; a *= 0.5; f *= 2.03; }
  return s / t;
}
export function sstep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
const lerp = (a, b, t) => a + (b - a) * t;
function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }

export const WORLD = { minX: -206, maxX: 214, minZ: -324, maxZ: 92 };
// 可走范围（再往外是海、西岸石崖、北岸石崖）
export const WALK = { minX: -164, maxX: 168, minZ: -272, maxZ: 62 };

// ---------- 海岸线 ----------
// 南岸：z 值（越大越靠海）——开局海滩，和以前一样
export function shoreZ(x) { return 36 + 5 * Math.sin(x * 0.05) + 2.5 * Math.sin(x * 0.14 + 1.3); }
export function eastShoreX(z) { return 176 + 6 * Math.sin(z * 0.032 + 0.7) + 3.5 * Math.sin(z * 0.09 + 2.1); }
export function westShoreX(z) { return -174 + 6 * Math.sin(z * 0.03 + 1.9) + 3 * Math.sin(z * 0.1); }
export function northShoreZ(x) { return -296 + 8 * Math.sin(x * 0.025 + 0.3) + 3 * Math.sin(x * 0.07); }
// 离最近海岸进内陆的距离（正 = 陆地）
export function inland(x, z) {
  return smin(smin(shoreZ(x) - z, eastShoreX(z) - x, 18), smin(x - westShoreX(z), z - northShoreZ(x), 18), 18);
}

// ---------- 地标 ----------
export const MOUNT = { x: 74, z: -164, footR: 92, midR: 54 };         // 山：中心、山脚外圈、山腰外圈
export const CAVE = { x: 12, z: -96, ax: 0.8, az: -0.6, depth: 9, halfW: 4.4 }; // 洞口位置、朝山里的方向（山脚西南的石岗里）
export const KNOLL = { x: CAVE.x + CAVE.ax * 8, z: CAVE.z + CAVE.az * 8 };
export const POND = { x: -116, z: -56, r: 12.5 };                     // 溪谷西头的水潭
export const STREAM = { x0: POND.x + 7, x1: 42 };                     // 小溪从山脚泉眼（东）流到水潭（西）
export const SPRING = { x: 42.5, z: 0 };                              // 泉眼 z 在下面算
export function streamZ(x) { return -46 + 7 * Math.sin(x * 0.038 + 0.4) + 2.6 * Math.sin(x * 0.095 + 1.7); }
SPRING.z = streamZ(SPRING.x);
// 溪床高度：东高西低，水往水潭流
export function streamBed(x) { return 2.3 + (Math.min(STREAM.x1, Math.max(POND.x, x)) - POND.x) * 0.02; }
export const POND_LEVEL = streamBed(POND.x) + 0.1;
// 溪谷古风拱桥 & 桃林凉亭（实体可踩踏表面坐标，与 atmosphere.js 模型完全对齐）
export const BRIDGE = { x: -8, z: streamZ(-8), ry: 0.12, halfW: 1.56, halfL: 5.0, archH: 1.00 };
export const PAVILION = { x: -98, z: -98, r: 3.9, floorH: 0.72 };
// 礁石岸上的潮水坑
export const TIDE_POOLS = [[92, 24, 2.8], [114, 15, 3.2], [134, 4, 2.8], [148, -14, 3.0], [156, -36, 2.8], [160, -64, 2.8], [156, -96, 2.6]];

function mountain(x, z) {
  const r = Math.hypot(x - MOUNT.x, z - MOUNT.z);
  let m = 25 * sstep(106, 13, r);
  m *= 0.84 + 0.32 * fbm(x * 0.03 + 11, z * 0.03 - 5, 4);
  m += sstep(20, 6, r) * 19; // 山顶石峰（太陡，上不去，只当远景）
  return m;
}

// 不含溪谷/洞/潮水坑的“底子”
function baseHeight(x, z, knoll = true) {
  const d = inland(x, z);
  let h;
  if (d < 0) {
    h = -0.12 + d * 0.11; // 浅海缓坡
    h = Math.max(h, -5 + fbm(x * 0.05, z * 0.05) * 1.2);
  } else {
    const dune = (fbm(x * 0.09, z * 0.09) - 0.45) * 0.7 * sstep(4, 14, d);
    h = d * 0.065 + dune;
    if (d > 20) h -= (d - 20) * 0.03 * sstep(20, 60, d); // 内陆别一直往上长
    const hill = (fbm(x * 0.035 + 7, z * 0.035 - 3, 5) - 0.35) * 5.5 + 1.2;
    h += sstep(20, 42, d) * Math.max(0, hill);
    h += sstep(40, 110, d) * 3;
    // 密林：林地更起伏
    h += sstep(-44, -64, z) * (fbm(x * 0.06 - 4, z * 0.06 + 9, 3) - 0.42) * 4;
  }
  // 礁石岸：东南、东边海岸上的嶙峋岩面
  const reef = reefWeight(x, z);
  if (reef > 0) h += reef * Math.max(0, fbm(x * 0.2 + 3, z * 0.2 - 8, 3) - 0.46) * 2.4;
  // 西边岬角石崖（海滩那段靠近，北边退到更西）
  const wEdge = z > -4 ? -104 : z < -36 ? -152 : lerp(-104, -152, (-4 - z) / 32);
  h += sstep(wEdge, wEdge - 18, x) * (7 + fbm(x * 0.1, z * 0.1) * 6);
  // 北岸石崖
  h += sstep(-258, -280, z) * (8 + fbm(x * 0.08, z * 0.08) * 6);
  h += mountain(x, z);
  // 山洞所在的石岗
  if (knoll) { const kd = Math.hypot(x - KNOLL.x, z - KNOLL.z); if (kd < 15) h += 7.5 * sstep(15, 5, kd) * (0.85 + 0.3 * fbm(x * 0.2, z * 0.2, 2)); }
  return h;
}
export function reefWeight(x, z) { return sstep(76, 104, x) * sstep(42, 10, inland(x, z)); }

const CAVE_FLOOR = baseHeight(CAVE.x, CAVE.z, false) + 0.1;
const CAVE_OUT = baseHeight(CAVE.x - CAVE.ax * 13, CAVE.z - CAVE.az * 13, false); // 洞口外的坡底
export function caveLocal(x, z) {
  const dx = x - CAVE.x, dz = z - CAVE.z;
  return { along: dx * CAVE.ax + dz * CAVE.az, lat: -dx * CAVE.az + dz * CAVE.ax };
}
// 掏洞：一条从坡下缓缓上去的洞道，洞里是平地
function caveCarve(x, z) {
  const { along, lat } = caveLocal(x, z);
  if (along < -15 || along > CAVE.depth + 2) return 0;
  const wide = CAVE.halfW + 1.2 * sstep(-2, -9, along); // 洞口外喇叭口
  return sstep(wide + 1.6, wide - 0.4, Math.abs(lat)) * sstep(-15, -12.5, along) * sstep(CAVE.depth + 1.8, CAVE.depth - 0.8, along);
}
function caveFloorAt(x, z) { const { along } = caveLocal(x, z); const t = Math.min(1, Math.max(0, (along + 13) / 12)); return lerp(CAVE_OUT, CAVE_FLOOR, t * t * (1.5 - 0.5 * t)); }
// 0..1：在洞里有多深（1 = 洞内平地）
export function caveWeight(x, z) {
  const w = caveCarve(x, z); if (!w) return 0;
  return w * sstep(-2.5, -0.5, caveLocal(x, z).along);
}
export function caveFloor() { return CAVE_FLOOR; }

function valleyWeight(x, z) {
  const dz = Math.abs(z - streamZ(x));
  return sstep(17, 5, dz) * sstep(STREAM.x1 + 9, STREAM.x1 + 1, x) * sstep(POND.x - 6, POND.x + 4, x);
}

export function heightAt(x, z) {
  let h = baseHeight(x, z);
  // 溪谷：两边缓坡夹着一条浅溪
  const vw = valleyWeight(x, z);
  if (vw > 0) {
    const dz = Math.abs(z - streamZ(x)), bed = streamBed(x);
    const end = sstep(STREAM.x1 + 1.5, STREAM.x1 - 1.5, x); // 泉眼以东没有水槽
    const ch = bed - 0.4 * end + 0.85 * sstep(0.8, 3.0, dz) * end + Math.max(0, dz - 3.0) * 0.3 + (fbm(x * 0.3, z * 0.3, 2) - 0.5) * 0.25 * sstep(3, 6, dz);
    h = lerp(h, ch, vw);
  }
  // 水潭
  const pr = Math.hypot(x - POND.x, z - POND.z);
  if (pr < POND.r + 9) {
    const ph = POND_LEVEL + 0.35 - 1.4 * sstep(POND.r - 0.5, POND.r - 4.5, pr) + Math.max(0, pr - POND.r) * 0.18;
    h = lerp(h, ph, sstep(POND.r + 9, POND.r + 1, pr));
  }
  // 山洞：在山坡上掏出一块平地
  const cw = caveCarve(x, z);
  if (cw > 0) h = lerp(h, caveFloorAt(x, z) + (fbm(x * 0.5, z * 0.5, 2) - 0.5) * 0.15, cw);
  // 潮水坑
  for (const [px, pz, r] of TIDE_POOLS) {
    const d = Math.hypot(x - px, z - pz);
    if (d < r + 0.6) h -= 0.55 * sstep(r + 0.6, r * 0.35, d);
  }
  return h;
}

// 实体建筑可踩踏表面高度（拱桥桥面、桃林凉亭石台）；不在建筑上返回 null
export function bridgeHeightAt(x, z) {
  const dx = x - BRIDGE.x, dz = z - BRIDGE.z;
  const c = Math.cos(BRIDGE.ry), sn = Math.sin(BRIDGE.ry);
  const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
  if (Math.abs(lx) <= BRIDGE.halfW && Math.abs(lz) <= BRIDGE.halfL) {
    const t = Math.min(1, Math.abs(lz) / BRIDGE.halfL);
    const base = heightAt(BRIDGE.x, BRIDGE.z);
    return base + 0.28 + BRIDGE.archH * (1 - t * t);
  }
  return null;
}
export function structureHeightAt(x, z) {
  const bh = bridgeHeightAt(x, z);
  if (bh !== null) return bh;
  const dp = Math.hypot(x - PAVILION.x, z - PAVILION.z);
  if (dp <= PAVILION.r + 0.7) {
    const base = heightAt(PAVILION.x, PAVILION.z);
    const k = sstep(PAVILION.r + 0.7, PAVILION.r - 0.5, dp);
    return base + PAVILION.floorH * k;
  }
  return null;
}
export function groundHeightAt(x, z) {
  const g = heightAt(x, z);
  const sh = structureHeightAt(x, z);
  return sh !== null ? Math.max(g, sh) : g;
}

// 溪、潭、潮水坑的水面高度（没有水返回 null；海面是 0，单独算）
export function poolLevel(i) { const [px, pz] = TIDE_POOLS[i]; return baseHeight(px, pz) + reefLevelBias(px, pz); }
function reefLevelBias() { return -0.18; }
export function waterLevelAt(x, z) {
  if (x > STREAM.x0 - 2 && x < STREAM.x1 + 1 && Math.abs(z - streamZ(x)) < 3.2) return streamBed(x) + 0.08;
  if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 1) return POND_LEVEL;
  for (let i = 0; i < TIDE_POOLS.length; i++) { const [px, pz, r] = TIDE_POOLS[i]; if (Math.hypot(x - px, z - pz) < r + 0.3) return poolLevel(i); }
  return null;
}
// 脚下的水有多深（含海）
export function waterDepthAt(x, z) {
  const g = heightAt(x, z);
  const lv = waterLevelAt(x, z);
  return Math.max(0, -g, lv === null ? 0 : lv - g);
}

// ---------- 区域 ----------
export const ZONE_ORDER = ["海滩", "林缘", "溪谷", "密林", "桃林", "竹海", "礁石岸", "山脚", "山洞", "山腰"];
export function zoneAt(x, z) {
  if (caveWeight(x, z) > 0.45) return "山洞";
  const r = Math.hypot(x - MOUNT.x, z - MOUNT.z);
  if (r < MOUNT.midR) return "山腰";
  if (r < MOUNT.footR) return "山脚";
  const d = inland(x, z);
  if (x > 92 && d < 40) return "礁石岸";
  if (d < 26 && z > -14) return "海滩";
  const sz = streamZ(x);
  if ((x < STREAM.x1 + 10 && x > POND.x - 16 && Math.abs(z - sz) < 13) || Math.hypot(x - POND.x, z - POND.z) < POND.r + 9) return "溪谷";
  if (z < -164 && x < 34) return "竹海";
  if (x < -72 && z > -156 && z < sz - 8) return "桃林";
  if (z < sz) return "密林";
  return "林缘";
}
// 各区一个“走到这儿就算到了”的代表点（小地图标签、测试用）
export const ZONE_POINTS = {
  "海滩": [1, 20], "林缘": [2, -12], "溪谷": [-18, streamZ(-18) + 4], "密林": [-34, -112],
  "桃林": [-108, -110], "竹海": [-46, -214],
  "礁石岸": [124, 6], "山脚": [64, -74], "山洞": [CAVE.x + CAVE.ax * 4, CAVE.z + CAVE.az * 4], "山腰": [72, -116],
};

export function slopeAt(x, z) {
  const e = 0.5;
  const dx = heightAt(x + e, z) - heightAt(x - e, z);
  const dz = heightAt(x, z + e) - heightAt(x, z - e);
  return Math.sqrt(dx * dx + dz * dz) / (2 * e);
}

export function walkable(x, z) {
  if (x < WALK.minX || x > WALK.maxX || z < WALK.minZ || z > WALK.maxZ) return false;
  if (bridgeHeightAt(x, z) !== null) return true; // 拱桥桥面始终畅通可走
  if (heightAt(x, z) < -0.55) return false; // 海水太深
  if (slopeAt(x, z) > 0.75) return false;
  return true;
}

// 地表混合权重：沙/草/岩（支持传入预计算的 h, sl 加速大世界构建）
export function surfaceMix(x, z, hArg, slArg) {
  const d = inland(x, z);
  const n = fbm(x * 0.15 + 30, z * 0.15, 3);
  let grass = sstep(17, 27, d + (n - 0.5) * 8);
  const h = hArg !== undefined ? hArg : heightAt(x, z), mr = Math.hypot(x - MOUNT.x, z - MOUNT.z);
  const sl = slArg !== undefined ? slArg : slopeAt(x, z);
  let rock = Math.min(1, sstep(0.55, 1.0, sl) + sstep(-108, -130, x) * 0.8 * sstep(-2, 10, z)
    + reefWeight(x, z) * (0.55 + n * 0.6) + sstep(MOUNT.midR + 4, MOUNT.midR - 14, mr) * (0.35 + n * 0.5) + caveWeight(x, z) + sstep(-254, -276, z));
  rock = Math.min(1, rock);
  // 溪边：湿沙碎石
  const vz = Math.abs(z - streamZ(x));
  if (x > STREAM.x0 - 2 && x < STREAM.x1 + 2 && vz < 4.2) { const k = sstep(4.2, 2.2, vz); grass *= 1 - k; rock = Math.max(rock, k * 0.55); }
  if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 1.5) { grass *= 0.3; rock = Math.max(rock, 0.4); }
  if (h > 0 && d < 23 && z > -10) rock *= 0.9;
  grass *= (1 - rock);
  const sand = Math.max(0, 1 - grass - rock);
  return [sand, grass, rock];
}

// ---------- 小路（踩出来的沙土路，指引小朋友往各区走）----------
export const PATHS = [
  // 营地 → 林缘 → 过溪（踏石）→ 密林深处 → 北境竹海
  [[1, 22], [2, 6], [1, -12], [-4, -28], [-8, -44], [-14, -66], [-24, -92], [-34, -118], [-40, -166], [-46, -214]],
  // 营地 → 往东 → 礁石岸
  [[5, 19], [24, 18], [48, 16], [76, 13], [102, 9], [124, 6], [140, -4]],
  // 林缘 → 泉眼 → 山脚 → 山腰
  [[1, -12], [16, -28], [34, -44], [52, -58], [62, -74], [68, -94], [72, -116]],
  // 溪边小路 → 山洞洞口
  [[-10, -52], [CAVE.x - CAVE.ax * 16, CAVE.z - CAVE.az * 16], [CAVE.x + CAVE.ax * 3, CAVE.z + CAVE.az * 3]],
  // 溪谷西头水潭 → 西坡桃林（沿潭边缓坡绕行，不撞陡岸）
  [[-8, -44], [-36, -38], [-72, -44], [POND.x + 21, POND.z - 2], [-102, -84], [-108, -110]],
];
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
  const t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L)) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
export function pathDist(x, z) {
  let best = 1e9;
  for (const P of PATHS) for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1];
    if (Math.min(a[0], b[0]) - 6 > x || Math.max(a[0], b[0]) + 6 < x || Math.min(a[1], b[1]) - 6 > z || Math.max(a[1], b[1]) + 6 < z) continue;
    const d = segDist(x, z, a[0], a[1], b[0], b[1]); if (d < best) best = d;
  }
  return best;
}
