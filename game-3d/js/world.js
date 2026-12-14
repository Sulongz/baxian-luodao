// 世界：整座岛的地形网格、海、溪、潭、潮水坑、天空日夜、各区植被（原创 glb，实例化 + 分块 + 远处剔除）、
// 礁石、山洞、营地与建筑（篝火、简易棚、木屋、仙灯）。
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  WORLD, heightAt, inland, surfaceMix, fbm, zoneAt, slopeAt, sstep, shoreZ, streamZ, streamBed, STREAM, POND, POND_LEVEL,
  TIDE_POOLS, poolLevel, CAVE, caveLocal, caveFloor, MOUNT, pathDist, reefWeight, SPRING, PATHS,
} from "./terrain.js";
import { mulberry32 } from "./logic.js";
import { addWind, fallbackParts } from "./env.js";

// 可砍的松树：林缘一排 + 密林里一些
export const CHOP_SPOTS = [[-9, -4], [8, -6], [-14, -12], [13, -14], [-5, -18], [6, -24], [-18, -24], [18, -2],
  [-14, -64], [-26, -72], [-48, -74], [-34, -84], [-44, -98], [-40, -64], [-56, -112], [-30, -114],
  [-22, -138], [-46, -146], [-12, -148], [-64, -104]];
const nearChop = (x, z, r) => CHOP_SPOTS.some(([a, b]) => Math.hypot(a - x, b - z) < r);
// 营地里的建筑位（海滩上，篝火西边）
export const CAMP = { x: -3, z: 14 };
export const SITES = { "简易棚": { x: -10.5, z: 16.8, ry: 0.25 }, "木屋": { x: -17.5, z: 7.2, ry: 0.4 } };

const QUALITY = {
  fast: { seg: 128, grass: 1600, shadow: 0, waves: 0.4, trees: 0.42, bushes: 0.4, ferns: 120, a2c: false, cull: 0.72, hTex: 96, wseg: 84 },
  low: { seg: 170, grass: 3600, shadow: 0, waves: 0.5, trees: 0.52, bushes: 0.52, ferns: 220, a2c: false, cull: 0.8, hTex: 120, wseg: 100 },
  medium: { seg: 210, grass: 7500, shadow: 1024, waves: 1, trees: 0.78, bushes: 0.78, ferns: 480, a2c: true, cull: 0.95, hTex: 140, wseg: 140 },
  high: { seg: 240, grass: 12000, shadow: 2048, waves: 1, trees: 1, bushes: 1, ferns: 780, a2c: true, cull: 1.15, hTex: 160, wseg: 168 },
};
export function qualityConf(q) { return QUALITY[q] || QUALITY.medium; }

const texLoader = new THREE.TextureLoader();
function loadTex(url, srgb = false) {
  const t = texLoader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

// 共享的风（草、树叶摇动）
export const windUniforms = { uTime: { value: 0 } };
// 挡镜头的树叶/洞顶：人和镜头之间的那一截做成镂空（半透明的感觉）
export const occlusionUniforms = { uOccP: { value: new THREE.Vector3(0, -999, 0) }, uOccR: { value: 2.4 } };
const OCC_GLSL = `
  { vec3 oa = vOccW - cameraPosition; vec3 ob = uOccP - cameraPosition; float ol = dot(ob, ob);
    float ot = dot(oa, ob) / max(ol, 1e-3);
    if (ot > 0.02 && ot < 0.93) { float od = length(oa - ob * ot); float rr = uOccR * (0.55 + 0.45 * ot);
      if (od < rr) { float ck = mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0);
        if (od < rr * 0.62 || ck < 1.0) discard; } } }`;
function addOcclusion(sh) {
  sh.uniforms.uOccP = occlusionUniforms.uOccP; sh.uniforms.uOccR = occlusionUniforms.uOccR;
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vOccW;")
    .replace("#include <project_vertex>", `#include <project_vertex>
      { vec4 ow = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        ow = instanceMatrix * ow;
      #endif
        vOccW = (modelMatrix * ow).xyz; }`);
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vOccW; uniform vec3 uOccP; uniform float uOccR;")
    .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\n" + OCC_GLSL);
}

function cloudTexture(seed) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 128;
  const g = c.getContext("2d"); const r = mulberry32(seed);
  for (let i = 0; i < 26; i++) {
    const x = 40 + r() * 176, y = 50 + r() * 40 - Math.abs(x - 128) * 0.12, rad = 18 + r() * 30;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const sh = 235 + r() * 20 | 0;
    gr.addColorStop(0, `rgba(${sh},${sh},${sh + 5 > 255 ? 255 : sh + 5},0.55)`); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function flameTexture() {
  const c = document.createElement("canvas"); c.width = 64; c.height = 128;
  const g = c.getContext("2d");
  const gr = g.createRadialGradient(32, 92, 2, 32, 80, 60);
  gr.addColorStop(0, "rgba(255,250,210,1)"); gr.addColorStop(0.25, "rgba(255,200,90,0.95)"); gr.addColorStop(0.6, "rgba(240,110,30,0.55)"); gr.addColorStop(1, "rgba(200,40,10,0)");
  g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.bezierCurveTo(56, 50, 62, 90, 32, 126); g.bezierCurveTo(2, 90, 8, 50, 32, 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function dotTexture(inner = "rgba(255,255,255,1)", mid = "rgba(255,255,255,0.35)") {
  const c = document.createElement("canvas"); c.width = c.height = 32; const g = c.getContext("2d");
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, inner); gr.addColorStop(0.35, mid); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function moonTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64); gr.addColorStop(0, "rgba(255,250,225,1)"); gr.addColorStop(0.42, "rgba(255,246,214,1)"); gr.addColorStop(0.47, "rgba(255,240,200,0.35)"); gr.addColorStop(1, "rgba(255,240,200,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  g.fillStyle = "rgba(200,190,160,0.35)"; for (const [x, y, r] of [[52, 54, 8], [74, 70, 6], [60, 78, 4], [76, 50, 3]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function fuTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  g.translate(64, 64); g.rotate(Math.PI / 4); g.fillStyle = "#c8281e"; g.fillRect(-42, -42, 84, 84);
  g.strokeStyle = "#f2c862"; g.lineWidth = 4; g.strokeRect(-38, -38, 76, 76); g.rotate(-Math.PI / 4);
  g.fillStyle = "#1b1410"; g.font = "bold 62px 'STKaiti','KaiTi','Kaiti SC','Noto Serif CJK SC','Songti SC',serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("福", 0, 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function bambooStalkTexture() {
  const c = document.createElement("canvas"); c.width = 64; c.height = 256;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 64, 0);
  grad.addColorStop(0, "#3d7a36"); grad.addColorStop(0.35, "#68b052"); grad.addColorStop(0.65, "#5a9f47"); grad.addColorStop(1, "#356c2f");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 256);
  // 细微纵向竹纤维
  g.fillStyle = "rgba(255,255,220,0.08)";
  for (let x = 2; x < 64; x += 5) g.fillRect(x, 0, 1.5, 256);
  // 6 节清晰的竹节环（暗绿槽 + 浅黄绿凸节线）
  for (let i = 1; i < 6; i++) {
    const y = Math.round((i / 6) * 256);
    g.fillStyle = "rgba(26,56,22,0.72)"; g.fillRect(0, y - 3, 64, 3);
    g.fillStyle = "rgba(205,232,148,0.78)"; g.fillRect(0, y, 64, 2.5);
    g.fillStyle = "rgba(32,68,26,0.45)"; g.fillRect(0, y + 2.5, 64, 2);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function bambooLeafTexture() {
  const c = document.createElement("canvas"); c.width = 128; c.height = 128;
  const g = c.getContext("2d");
  g.clearRect(0, 0, 128, 128);
  // 一簇 5 片细长国风竹叶
  const leaves = [
    [-0.58, 92, 13, "#4c9640", "#7cc95c"],
    [-0.28, 108, 15, "#54a246", "#8ad666"],
    [0.02, 114, 15, "#468e3b", "#78c658"],
    [0.32, 102, 14, "#58a84a", "#92dd6c"],
    [0.62, 84, 12, "#428437", "#6fb850"],
  ];
  for (const [ang, len, wid, c0, c1] of leaves) {
    g.save();
    g.translate(14, 64);
    g.rotate(ang);
    const gr = g.createLinearGradient(0, 0, len, 0);
    gr.addColorStop(0, c0); gr.addColorStop(0.6, c1); gr.addColorStop(1, c0);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.42, -wid * 0.65, len, 0);
    g.quadraticCurveTo(len * 0.42, wid * 0.65, 0, 0);
    g.fill();
    g.strokeStyle = "rgba(220,255,190,0.4)"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(2, 0); g.lineTo(len * 0.85, 0); g.stroke();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// 溪、潭、潮水坑的淡水（带阳光闪耀高光、水底焦散与流沫）
function freshWaterMaterial(flow) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 },
      uSky: { value: new THREE.Color(0xcfe3ee) },
      uSunDir: { value: new THREE.Vector3(0.3, 0.6, 0.4).normalize() },
      uSunCol: { value: new THREE.Color(0xfff1d6) },
      uLight: { value: 1 },
      uFlow: { value: flow },
    }]),
    transparent: true, depthWrite: false, fog: true,
    vertexShader: `varying vec2 vUv; varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; uniform float uLight; uniform float uFlow; uniform vec3 uSky; uniform vec3 uSunDir; uniform vec3 uSunCol; varying vec2 vUv; varying vec3 vW;
      #include <fog_pars_fragment>
      void main(){
        vec2 p = vW.xz;
        float r1 = sin(p.x*2.3 + p.y*1.7 - uTime*(1.2+uFlow*1.8) + sin(p.y*3.1+uTime)*0.6);
        float r2 = sin(p.x*4.4 - p.y*3.5 - uTime*(1.8+uFlow*2.2));
        float r3 = sin(p.x*7.8 + p.y*6.2 - uTime*(2.4+uFlow*2.5));
        float bank = uFlow > 0.5 ? abs(vUv.y - 0.5) * 2.0 : 0.0;
        float mid = uFlow > 0.5 ? 1.0 - smoothstep(0.16, 0.92, bank) : 1.0;
        vec3 c = mix(vec3(0.40, 0.78, 0.68), vec3(0.07, 0.42, 0.45), mid * 0.78);
        // 水底焦散光纹
        float caus = pow(abs(sin(p.x*2.4 - uTime*(1.0+uFlow*1.6) + sin(p.y*2.1)) * sin(p.y*2.6 + uTime*0.9 + sin(p.x*1.8))), 3.0);
        c += vec3(0.55, 0.96, 0.86) * caus * 0.22;
        vec3 V = normalize(cameraPosition - vW);
        vec3 N = normalize(vec3(r1*0.09 + r2*0.05 + r3*0.02, 1.0, r2*0.07 + r3*0.025));
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.2);
        c = mix(c, uSky * 1.06, clamp(fres * 0.72, 0.0, 0.72));
        // 太阳波光粼粼高光
        vec3 H = normalize(uSunDir + V);
        float nh = max(dot(N, H), 0.0);
        c += uSunCol * (pow(nh, 180.0) * 1.9 + pow(nh, 28.0) * 0.14);
        // 溪流白沫 + 岸边细浪花
        float streak = smoothstep(0.76, 1.0, sin(vUv.x * 8.5 - uTime * 2.8 + sin(vUv.y * 13.0) * 1.5) * 0.5 + 0.5) * 0.28 * uFlow;
        float edgeFoam = uFlow > 0.5 ? smoothstep(0.72, 0.98, bank) * (0.45 + 0.55 * (r2 * 0.5 + 0.5)) * 0.42 : 0.0;
        c = mix(c, vec3(0.96, 0.99, 0.98), clamp(streak + edgeFoam, 0.0, 0.85));
        c *= uLight;
        float alpha = uFlow > 0.5 ? mix(0.84, 0.52, smoothstep(0.78, 1.0, bank)) : 0.82;
        gl_FragColor = vec4(c, alpha);
        #include <fog_fragment>
      }`,
  });
}

export function buildWorld(scene, quality, seed, env) {
  const Q = qualityConf(quality);
  const rnd = mulberry32(seed ^ 0x9e3779b9);
  const P = env?.parts || fallbackParts();
  const world = { obstacles: [], updaters: [], choppable: [], parts: P, stats: { instanced: 0, chunks: 0 }, chunks: [], freshWater: [], nightK: 0 };

  // ---------- 天空（大气散射 + 程序化国风手绘流云） ----------
  const skyU = {
    topColor: { value: new THREE.Color(0x2d74d6) },
    midColor: { value: new THREE.Color(0x63b2ec) },
    horizonColor: { value: new THREE.Color(0xdcf0f7) },
    sunDir: { value: new THREE.Vector3(0.3, 0.6, 0.4).normalize() },
    sunColor: { value: new THREE.Color(0xfff0c8) },
    uTime: { value: 0 },
    uNight: { value: 0 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(680, 40, 24),
    new THREE.ShaderMaterial({
      uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }`,
      fragmentShader: `uniform vec3 topColor; uniform vec3 midColor; uniform vec3 horizonColor; uniform vec3 sunDir; uniform vec3 sunColor; uniform float uTime; uniform float uNight; varying vec3 vDir;
        float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vn(vec2 p){
          vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y);
        }
        float cfbm(vec2 p){
          float s = 0.0, a = 0.52;
          for(int i=0;i<4;i++){ s += a * vn(p); p = p * 2.04 + vec2(17.1, 31.7); a *= 0.5; }
          return s;
        }
        void main(){
          vec3 dir = normalize(vDir);
          float h = max(dir.y, 0.0);
          // 三段式通透天空渐变（天顶深蓝 → 中天晴蓝 → 地平线暖雾）
          vec3 c = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
          c = mix(c, topColor, smoothstep(0.22, 0.85, h));
          // 地平线大气瑞利泛光
          c = mix(c, horizonColor * 1.08, exp(-h * 14.0) * 0.55);
          if (dir.y < 0.0) c = mix(horizonColor * 0.92, midColor * 0.55, clamp(-dir.y * 3.0, 0.0, 1.0));
          // 太阳本体 + 米氏散射金晕
          float s = max(dot(dir, sunDir), 0.0);
          c += sunColor * (pow(s, 750.0) * 3.2 + pow(s, 36.0) * 0.28 + pow(s, 5.0) * 0.16);
          // 手绘感层叠流云（阳光金白顶面 + 冷紫蓝暗底）
          if (dir.y > 0.03) {
            vec2 cuv = dir.xz / (dir.y + 0.22) * 1.45 + vec2(uTime * 0.012, uTime * 0.004);
            float n1 = cfbm(cuv);
            float n2 = cfbm(cuv * 2.2 - vec2(uTime * 0.008, 0.0));
            float cov = smoothstep(0.47, 0.76, n1 * 0.72 + n2 * 0.28);
            float fade = smoothstep(0.03, 0.22, dir.y) * (1.0 - smoothstep(0.75, 0.98, dir.y));
            float cl = cov * fade * (1.0 - uNight * 0.78);
            float lit = clamp(0.45 + 0.55 * pow(s, 2.0) + (n1 - 0.5) * 0.5, 0.0, 1.0);
            vec3 cDark = mix(midColor * 0.72, horizonColor * 0.82, 0.45);
            vec3 cLit = mix(vec3(1.0, 0.99, 0.96), sunColor * 1.08, 0.42);
            vec3 cloudCol = mix(cDark, cLit, smoothstep(0.25, 0.88, lit));
            c = mix(c, cloudCol, cl * 0.88);
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
  );
  sky.renderOrder = -1; sky.frustumCulled = false;
  scene.add(sky);
  world.sky = sky; world.skyU = skyU;
  world.updaters.push((dt, t) => { skyU.uTime.value = t; });
  scene.fog = new THREE.Fog(0xd4ebf5, 55, 240);
  // 星星和月亮（夜里才看得见）
  {
    const n = 700, pos = new Float32Array(n * 3), r = mulberry32(seed + 99);
    for (let i = 0; i < n; i++) { const u = r() * 2 - 1, a = r() * 6.283, y = Math.abs(u) * 0.95 + 0.05, s = Math.sqrt(1 - y * y); pos.set([Math.cos(a) * s * 640, y * 640, Math.sin(a) * s * 640], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xfff6e0, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    stars.renderOrder = -1; stars.frustumCulled = false; scene.add(stars); world.stars = stars;
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture(), transparent: true, depthWrite: false, fog: false, opacity: 0 }));
    moon.scale.setScalar(34); moon.renderOrder = -1; scene.add(moon); world.moon = moon;
  }

  // ---------- 光（暖金主光 + 冷青天空阴影对比，告别发灰发平） ----------
  const hemi = new THREE.HemisphereLight(0x7ac4ff, 0x3b584c, 0.72);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe9c2, 3.05);
  sun.position.set(36, 48, 28);
  if (Q.shadow) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(Q.shadow, Q.shadow);
    const c = sun.shadow.camera; c.left = -30; c.right = 30; c.top = 30; c.bottom = -30; c.near = 1; c.far = 160;
    sun.shadow.bias = -0.00045; sun.shadow.normalBias = 0.04;
  }
  scene.add(sun); scene.add(sun.target);
  world.sun = sun; world.hemi = hemi;

  // ---------- 地形（两遍构建 + O(1) 高度/坡度缓存表，极大提速开局加载） ----------
  const W = WORLD.maxX - WORLD.minX, D = WORLD.maxZ - WORLD.minZ;
  const segX = Q.seg, segZ = Math.round(Q.seg * D / W);
  const cols = segX + 1, rows = segZ + 1;
  const dxStep = W / segX, dzStep = D / segZ;
  const geo = new THREE.PlaneGeometry(W, D, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate((WORLD.minX + WORLD.maxX) / 2, 0, (WORLD.minZ + WORLD.maxZ) / 2);
  const pos = geo.attributes.position;
  const hGrid = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const h = heightAt(pos.getX(i), pos.getZ(i));
    hGrid[i] = h;
    pos.setY(i, h);
  }
  const fastH = (x, z) => {
    const fx = (x - WORLD.minX) / dxStep, fz = (z - WORLD.minZ) / dzStep;
    const i0 = Math.max(0, Math.min(segX - 1, fx | 0)), j0 = Math.max(0, Math.min(segZ - 1, fz | 0));
    const tx = Math.max(0, Math.min(1, fx - i0)), tz = Math.max(0, Math.min(1, fz - j0));
    const k = j0 * cols + i0;
    const a = hGrid[k], b = hGrid[k + 1], c = hGrid[k + cols], d = hGrid[k + cols + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  };
  const fastSlope = (x, z) => {
    const i = Math.max(1, Math.min(segX - 1, Math.round((x - WORLD.minX) / dxStep)));
    const j = Math.max(1, Math.min(segZ - 1, Math.round((z - WORLD.minZ) / dzStep)));
    const k = j * cols + i;
    const dhx = (hGrid[k + 1] - hGrid[k - 1]) / (2 * dxStep);
    const dhz = (hGrid[k + cols] - hGrid[k - cols]) / (2 * dzStep);
    return Math.sqrt(dhx * dhx + dhz * dhz);
  };
  const fastMix = (x, z) => surfaceMix(x, z, fastH(x, z), fastSlope(x, z));

  const mix = new Float32Array(pos.count * 3), extra = new Float32Array(pos.count * 2), col = new Float32Array(pos.count * 3);
  for (let j = 0; j < rows; j++) for (let ii = 0; ii < cols; ii++) {
    const i = j * cols + ii;
    const x = pos.getX(i), z = pos.getZ(i), h = hGrid[i];
    const il = Math.max(0, ii - 1), ir = Math.min(segX, ii + 1), ju = Math.max(0, j - 1), jd = Math.min(segZ, j + 1);
    const dhx = (hGrid[j * cols + ir] - hGrid[j * cols + il]) / Math.max(1e-3, (ir - il) * dxStep);
    const dhz = (hGrid[jd * cols + ii] - hGrid[ju * cols + ii]) / Math.max(1e-3, (jd - ju) * dzStep);
    const m = surfaceMix(x, z, h, Math.sqrt(dhx * dhx + dhz * dhz));
    const d = inland(x, z), n = fbm(x * 0.06 + 3, z * 0.06 - 2, 3), n2 = fbm(x * 0.21, z * 0.21, 2);
    const mr = Math.hypot(x - MOUNT.x, z - MOUNT.z);
    // 林下落叶：林缘深处、密林最多；山上、溪边、洞里少
    let litter = Math.max(sstep(24, 38, d + (n - 0.5) * 14), sstep(-42, -56, z + (n - 0.5) * 10)) * (1 - sstep(MOUNT.midR + 6, MOUNT.midR - 4, mr) * 0.8);
    const sdz = Math.abs(z - streamZ(x)), inStreamX = x > STREAM.x0 - 3 && x < STREAM.x1 + 2;
    if (inStreamX) litter *= sstep(3, 8, sdz);
    // 湿：海边、溪边、潭边、潮水坑
    let wet = sstep(2.6, -0.2, d + (n2 - 0.5) * 0.8);
    if (inStreamX) wet = Math.max(wet, sstep(3.6, 2.2, sdz));
    const pd = Math.hypot(x - POND.x, z - POND.z);
    if (pd < POND.r + 1.8) wet = Math.max(wet, sstep(POND.r + 1.8, POND.r, pd));
    for (const [px, pz, r] of TIDE_POOLS) { const dd = Math.hypot(x - px, z - pz); if (dd < r + 1.2) wet = Math.max(wet, sstep(r + 1.2, r, dd)); }
    // 小路：踩出来的沙土
    const pw = sstep(2.3, 0.9, pathDist(x, z) + (n2 - 0.5) * 0.9) * (1 - wet);
    let [ms, mg, mk] = m;
    mg *= 1 - pw * 0.92; mk *= 1 - pw * 0.6; litter *= 1 - pw; ms = Math.max(0, 1 - mg - mk);
    mix[i * 3] = ms; mix[i * 3 + 1] = mg; mix[i * 3 + 2] = mk;
    extra[i * 2] = litter; extra[i * 2 + 1] = wet;
    const tint = 0.9 + 0.2 * n;
    const warm = sstep(0.55, 0.75, fbm(x * 0.03 - 9, z * 0.03 + 4, 3)) * mg;
    let r = tint * (1 + warm * 0.12), g = tint * (1 + warm * 0.03), b = tint * (1 - warm * 0.15);
    if (d < -0.2) { r *= 0.85; g *= 0.88; b *= 0.9; }
    const reef = reefWeight(x, z); if (reef > 0) { r *= 1 - reef * 0.3; g *= 1 - reef * 0.26; b *= 1 - reef * 0.16; }
    const dense = sstep(-44, -60, z) * (1 - sstep(MOUNT.footR, MOUNT.footR - 10, mr)); if (dense > 0) { r *= 1 - dense * 0.2; g *= 1 - dense * 0.1; b *= 1 - dense * 0.18; }
    if (pw > 0) { r *= 1 + pw * 0.06; g *= 1 + pw * 0.02; b *= 1 - pw * 0.06; }
    const hi = sstep(10, 22, h) * sstep(MOUNT.footR, MOUNT.midR, mr); if (hi > 0) { r *= 1 - hi * 0.05; g *= 1 - hi * 0.08; b *= 1 + hi * 0.02; }
    col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
  }
  geo.setAttribute("aMix", new THREE.BufferAttribute(mix, 3));
  geo.setAttribute("aExtra", new THREE.BufferAttribute(extra, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const tSand = loadTex("assets/tex/sand_c.jpg", true), tGrass = loadTex("assets/tex/grass_c.jpg", true), tLitter = loadTex("assets/tex/litter_c.jpg", true), tRock = loadTex("assets/tex/rock.webp");
  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  terrainMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tSand: { value: tSand }, tGrass: { value: tGrass }, tLitter: { value: tLitter }, tRock: { value: tRock } });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aMix; attribute vec2 aExtra; varying vec3 vMix; varying vec2 vExtra; varying vec2 vWXZ;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMix = aMix; vExtra = aExtra; vWXZ = (modelMatrix*vec4(position,1.0)).xz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tSand; uniform sampler2D tGrass; uniform sampler2D tLitter; uniform sampler2D tRock; varying vec3 vMix; varying vec2 vExtra; varying vec2 vWXZ;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec2 w = vWXZ;
        float macro = sin(w.x * 0.037 + sin(w.y * 0.029) * 1.4) * cos(w.y * 0.041 - w.x * 0.021) * 0.5 + 0.5;
        vec3 sand = mix(texture2D(tSand, w*0.16).rgb, texture2D(tSand, w*0.043 + 0.37).rgb, 0.42);
        sand *= mix(vec3(0.95, 0.90, 0.80), vec3(1.06, 1.00, 0.88), macro);
        vec3 ga = texture2D(tGrass, w*0.2).rgb;
        vec3 grass = mix(ga, texture2D(tGrass, w*0.051 + 0.21).rgb, 0.45);
        // 提升草地翠绿通透感（类塞尔达阳光草坡）
        grass *= mix(vec3(0.76, 1.04, 0.68), vec3(1.02, 1.14, 0.74), macro);
        vec3 litter = mix(texture2D(tLitter, w*0.17).rgb, texture2D(tLitter, w*0.047 + 0.6).rgb, 0.4);
        litter *= vec3(0.92, 0.84, 0.72);
        float rk = texture2D(tRock, w*0.18).r * 0.6 + texture2D(tRock, w*0.05).r * 0.4;
        vec3 rock = mix(vec3(0.36, 0.40, 0.43), vec3(0.56, 0.54, 0.50), rk) * (0.65 + 0.65 * rk);
        float rw = vMix.z, gw = vMix.y;
        float gl = dot(ga, vec3(0.333));
        gw = clamp(gw + (gl - 0.3) * 2.2 * gw * (1.0 - gw), 0.0, 1.0 - rw);
        vec3 ground = mix(grass, litter, vExtra.x);
        vec3 c = sand * max(0.0, 1.0 - gw - rw) + ground * gw + rock * rw;
        c = mix(c, c * vec3(0.58, 0.57, 0.55), vExtra.y * (1.0 - gw));
        diffuseColor.rgb = c * vColor.rgb;`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.32, vExtra.y * (1.0 - vMix.y));");
  };
  const terrain = new THREE.Mesh(geo, terrainMat);
  terrain.receiveShadow = true;
  terrain.name = "terrain";
  scene.add(terrain);
  world.terrain = terrain;

  // ---------- 海 ----------
  const HN = Q.hTex || 140;
  const hData = new Float32Array(HN * HN);
  const WX0 = -360, WX1 = 380, WZ0 = -440, WZ1 = 240; // 海面覆盖整座超大岛四周
  for (let j = 0; j < HN; j++) for (let i = 0; i < HN; i++) {
    const x = WX0 + (WX1 - WX0) * i / (HN - 1), z = WZ0 + (WZ1 - WZ0) * j / (HN - 1);
    const inside = x > WORLD.minX && x < WORLD.maxX && z > WORLD.minZ && z < WORLD.maxZ;
    hData[j * HN + i] = inside ? fastH(x, z) : -6;
  }
  const hTex = new THREE.DataTexture(hData, HN, HN, THREE.RedFormat, THREE.FloatType);
  hTex.magFilter = THREE.LinearFilter; hTex.minFilter = THREE.LinearFilter; hTex.needsUpdate = true;
  const waterU = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    uTime: { value: 0 }, uAmp: { value: Q.waves }, uHeight: { value: null },
    uRect: { value: new THREE.Vector4(WX0, WZ0, WX1 - WX0, WZ1 - WZ0) },
    uSunDir: { value: new THREE.Vector3(0.3, 0.6, 0.4) }, uSky: { value: new THREE.Color(0xcfe3ee) },
    uSunCol: { value: new THREE.Color(0xfff1d6) }, uLight: { value: 1 },
  }]);
  waterU.uHeight.value = hTex;
  const wseg = Q.wseg || 140;
  const waterGeo = new THREE.PlaneGeometry(WX1 - WX0, WZ1 - WZ0, wseg, wseg);
  waterGeo.rotateX(-Math.PI / 2);
  waterGeo.translate((WX0 + WX1) / 2, 0, (WZ0 + WZ1) / 2);
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterU, transparent: true, fog: true, depthWrite: false,
    vertexShader: `uniform float uTime; uniform float uAmp; varying vec3 vW; varying vec3 vN;
      #include <fog_pars_vertex>
      vec3 wave(vec2 p){
        float a1 = sin(dot(p, vec2(0.12, 0.35)) * 1.0 - uTime*1.3);
        float a2 = sin(dot(p, vec2(-0.3, 0.22)) * 1.0 - uTime*1.7 + 1.0);
        float a3 = sin(dot(p, vec2(0.6, 0.9)) - uTime*2.6);
        float h = (a1*0.16 + a2*0.09 + a3*0.035) * uAmp;
        float dx = (cos(dot(p, vec2(0.12,0.35)) - uTime*1.3)*0.12*0.16 + cos(dot(p, vec2(-0.3,0.22)) - uTime*1.7+1.0)*-0.3*0.09 + cos(dot(p,vec2(0.6,0.9))-uTime*2.6)*0.6*0.035)*uAmp;
        float dz = (cos(dot(p, vec2(0.12,0.35)) - uTime*1.3)*0.35*0.16 + cos(dot(p, vec2(-0.3,0.22)) - uTime*1.7+1.0)*0.22*0.09 + cos(dot(p,vec2(0.6,0.9))-uTime*2.6)*0.9*0.035)*uAmp;
        return vec3(h, dx, dz);
      }
      void main(){
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 w = wave(wp.xz);
        wp.y += w.x;
        vW = wp.xyz; vN = normalize(vec3(-w.y, 1.0, -w.z));
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; uniform sampler2D uHeight; uniform vec4 uRect; uniform vec3 uSunDir; uniform vec3 uSky; uniform vec3 uSunCol; uniform float uLight;
      varying vec3 vW; varying vec3 vN;
      #include <fog_pars_fragment>
      void main(){
        vec2 uv = (vW.xz - uRect.xy) / uRect.zw;
        float ground = texture2D(uHeight, uv).r;
        float depth = vW.y - ground;
        if (depth < -0.05) discard;
        vec2 p = vW.xz;
        vec3 shallow = vec3(0.32, 0.80, 0.74), mid = vec3(0.09, 0.50, 0.62), deep = vec3(0.03, 0.20, 0.38);
        vec3 c = mix(shallow, mid, smoothstep(0.05, 1.3, depth));
        c = mix(c, deep, smoothstep(1.3, 4.8, depth));
        vec3 V = normalize(cameraPosition - vW);
        vec3 N = normalize(vN + vec3(
          sin(p.x*1.7 + p.y*0.6 + uTime*1.1)*0.05 + sin(p.x*3.9 - p.y*2.7 + uTime*2.3)*0.03 + sin(p.x*7.3 + p.y*5.1 - uTime*3.1)*0.015,
          0.0,
          cos(p.y*1.9 - p.x*0.5 - uTime*0.9)*0.05 + cos(p.y*4.3 + p.x*2.2 + uTime*1.9)*0.03 + cos(p.y*6.7 - p.x*4.9 + uTime*2.7)*0.015));
        float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
        c = mix(c, uSky * 1.05, clamp(fres * 0.85, 0.0, 0.8));
        vec3 H = normalize(uSunDir + V);
        float nh = max(dot(N, H), 0.0);
        c += uSunCol * (pow(nh, 220.0) * 2.2 + pow(nh, 30.0) * 0.12);
        float caus = pow(abs(sin(p.x*2.1 + uTime*1.3 + sin(p.y*1.7)) * sin(p.y*2.3 - uTime*1.1 + sin(p.x*1.9))), 3.0);
        c += vec3(0.6, 0.95, 0.85) * caus * 0.2 * smoothstep(1.6, 0.1, depth);
        float nz = sin(p.x*3.1 + uTime*0.7) * sin(p.y*2.7 - uTime*0.6) * 0.5 + 0.5;
        float band = sin(depth * 9.0 - uTime * 2.2 + sin(vW.x*0.3 + vW.z*0.3)*1.5) * 0.5 + 0.5;
        float foam = smoothstep(0.42, 0.0, depth) * (0.45 + 0.55 * band) * (0.55 + 0.6 * nz) + smoothstep(0.07, 0.0, depth);
        foam += smoothstep(0.97, 1.0, band) * smoothstep(1.4, 0.4, depth) * 0.5 * nz;
        c = mix(c, vec3(0.97, 0.98, 0.96), clamp(foam, 0.0, 1.0) * 0.85);
        c *= uLight;
        float alpha = clamp(0.3 + smoothstep(0.0, 1.8, depth) * 0.62 + foam * 0.3 + fres * 0.2, 0.0, 0.96);
        gl_FragColor = vec4(c, alpha);
        #include <fog_fragment>
      }`,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.renderOrder = 2;
  scene.add(water);
  world.water = water; world.waterU = waterU;

  // ---------- 溪、潭、潮水坑（淡水，单独的水面） ----------
  {
    const flowMat = freshWaterMaterial(1), stillMat = freshWaterMaterial(0);
    world.freshWater.push(flowMat, stillMat);
    // 小溪：沿溪线的一条带子，水面随溪床往西慢慢变低
    const xs = []; for (let x = STREAM.x0 - 2; x <= STREAM.x1 + 0.6; x += 0.7) xs.push(x);
    const half = 2.9, n = xs.length;
    const sp = new Float32Array(n * 2 * 3), suv = new Float32Array(n * 2 * 2), idx = [];
    xs.forEach((x, i) => {
      const z = streamZ(x), dz = (streamZ(x + 0.5) - streamZ(x - 0.5)), L = Math.hypot(1, dz);
      const nx = -dz / L, nz = 1 / L, y = streamBed(x) + 0.08;
      sp.set([x + nx * half, y, z + nz * half, x - nx * half, y, z - nz * half], i * 6);
      suv.set([x * 0.12, 0, x * 0.12, 1], i * 4);
      if (i < n - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(sp, 3)); sg.setAttribute("uv", new THREE.BufferAttribute(suv, 2)); sg.setIndex(idx);
    const stream = new THREE.Mesh(sg, flowMat); stream.renderOrder = 3; scene.add(stream); world.stream = stream;
    // 水潭
    const pg = new THREE.CircleGeometry(POND.r + 0.9, 40); pg.rotateX(-Math.PI / 2);
    const pond = new THREE.Mesh(pg, stillMat); pond.position.set(POND.x, POND_LEVEL, POND.z); pond.renderOrder = 3; scene.add(pond);
    // 潮水坑
    TIDE_POOLS.forEach(([px, pz, r], i) => {
      const g = new THREE.CircleGeometry(r + 0.25, 24); g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, stillMat); m.position.set(px, poolLevel(i), pz); m.renderOrder = 3; scene.add(m);
    });
    // 潭上的荷叶
    const padMat = new THREE.MeshStandardMaterial({ color: 0x3f8a4a, roughness: 0.7, side: THREE.DoubleSide });
    const padG = new THREE.CircleGeometry(0.55, 14, 0.3, Math.PI * 2 - 0.6); padG.rotateX(-Math.PI / 2);
    const pads = new THREE.InstancedMesh(padG, padMat, 14);
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf3a6b8, roughness: 0.6, emissive: 0x401018 });
    const flowers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.18, 8, 6), flowerMat, 4);
    const pm = new THREE.Matrix4(), pq = new THREE.Quaternion(), pe = new THREE.Euler();
    for (let k = 0; k < 14; k++) {
      const a = rnd() * 6.28, r = 2 + rnd() * (POND.r - 2.5), s = 0.7 + rnd() * 0.8;
      pm.compose(new THREE.Vector3(POND.x + Math.cos(a) * r, POND_LEVEL + 0.03, POND.z + Math.sin(a) * r), pq.setFromEuler(pe.set(0, rnd() * 6.28, 0)), new THREE.Vector3(s, 1, s));
      pads.setMatrixAt(k, pm);
      if (k < 4) { pm.compose(new THREE.Vector3(POND.x + Math.cos(a) * r, POND_LEVEL + 0.15, POND.z + Math.sin(a) * r), pq, new THREE.Vector3(1, 0.7, 1)); flowers.setMatrixAt(k, pm); }
    }
    scene.add(pads, flowers);
    world.updaters.push((dt, t) => { for (const m of world.freshWater) m.uniforms.uTime.value = t; });
  }

  // ---------- 远处的岛影、云 ----------
  const farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  for (const [x, z, s, sd] of [[-260, 240, 22, 1], [210, 265, 28, 2], [355, 140, 18, 3], [-355, 50, 20, 4], [385, -170, 25, 5], [-345, -345, 26, 6], [95, -425, 22, 7]]) {
    const g = new THREE.IcosahedronGeometry(1, 4); const p = g.attributes.position; const cc = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      let vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const n = fbm(vx * 2 + sd * 7, vz * 2 + vy, 4);
      const r = 0.8 + n * 0.5; vy = Math.max(vy, -0.05);
      p.setXYZ(i, vx * r * 2.2, vy * r * (0.7 + n * 0.4), vz * r * 1.5);
      const k = Math.min(1, Math.max(0, vy * 2.5)); const rock = n < 0.45 ? 0.5 : 0;
      cc[i * 3] = 0.42 + 0.2 * rock - 0.1 * k; cc[i * 3 + 1] = 0.5 + 0.06 * k - 0.05 * rock; cc[i * 3 + 2] = 0.42 - 0.08 * k;
    }
    g.setAttribute("color", new THREE.BufferAttribute(cc, 3)); g.computeVertexNormals(); g.scale(s, s, s);
    const m = new THREE.Mesh(g, farMat); m.position.set(x, -1.5, z); m.rotation.y = sd; scene.add(m);
  }
  const clouds = new THREE.Group();
  const cloudTex = [cloudTexture(5), cloudTexture(9), cloudTexture(13)];
  for (let i = 0; i < 18; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex[i % 3], transparent: true, depthWrite: false, fog: false, opacity: 0.85 + rnd() * 0.15 }));
    const a = rnd() * Math.PI * 2, r = 250 + rnd() * 100;
    s.position.set(Math.cos(a) * r, 45 + rnd() * 50, Math.sin(a) * r);
    const sc = 90 + rnd() * 70; s.scale.set(sc, sc * 0.45, 1);
    s.renderOrder = -1; clouds.add(s);
  }
  scene.add(clouds); world.clouds = clouds;
  // 仙山主峰缠绕的流动山腰云雾带（远景仙侠大气层感）
  const mountMist = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex[i % 3], transparent: true, depthWrite: false, opacity: 0.42 + rnd() * 0.22 }));
    const a = (i / 16) * Math.PI * 2 + rnd() * 0.3;
    const r = 34 + rnd() * 24;
    s.position.set(MOUNT.x + Math.cos(a) * r, 21 + rnd() * 11, MOUNT.z + Math.sin(a) * r);
    const sc = 36 + rnd() * 26;
    s.scale.set(sc, sc * 0.36, 1);
    s.userData = { a, r, sp: 0.015 + rnd() * 0.015, y: s.position.y };
    mountMist.add(s);
  }
  scene.add(mountMist);
  world.updaters.push((dt, t) => {
    clouds.rotation.y += dt * 0.004;
    for (const s of mountMist.children) {
      const u = s.userData;
      u.a += dt * u.sp;
      s.position.set(MOUNT.x + Math.cos(u.a) * u.r, u.y + Math.sin(t * 0.35 + u.r) * 0.8, MOUNT.z + Math.sin(u.a) * u.r);
    }
  });

  // ---------- 植被（原创 glb 模型，按区域撒） ----------
  const cast = !!Q.shadow;
  const foliageMats = new Set();
  function prepMat(mat, wind, { foliage = false, nearFade = false, occ = false } = {}) {
    if (!mat) return mat;
    if (!mat.userData.prepped) {
      mat.userData.prepped = true; mat.userData.nearFade = nearFade;
      if (foliage) { foliageMats.add(mat); mat.side = THREE.DoubleSide; mat.alphaToCoverage = !!Q.a2c && mat.alphaTest > 0; }
      // 卡片两面用同一套朝外法线；离镜头太近的叶子不画；挡在人和镜头之间的做成镂空
      mat.onBeforeCompile = (sh) => {
        if (foliage) sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;", ""));
        if (nearFade) sh.fragmentShader = sh.fragmentShader.replace("#include <alphatest_fragment>", `#include <alphatest_fragment>
          if (length(vViewPosition) < 2.8) discard;`);
        if (occ) addOcclusion(sh);
      };
      mat.customProgramCacheKey = () => `f${+foliage}n${+nearFade}o${+occ}w${wind || 0}`;
    }
    if (wind) addWind(mat, wind, windUniforms.uTime);
    return mat;
  }
  for (const v of ["a", "b", "c"]) { prepMat(P["pine_" + v + "_leaves"].material, 0.0025, { foliage: true, nearFade: true, occ: true }); prepMat(P["pine_" + v + "_trunk"].material, 0.0025, { occ: true }); }
  prepMat(P.palm_leaves.material, 0.004, { foliage: true, nearFade: true, occ: true }); prepMat(P.palm_trunk.material, 0.004, { occ: true });
  prepMat(P.broad_leaves.material, 0.003, { foliage: true, nearFade: true, occ: true }); prepMat(P.broad_trunk.material, 0.003, { occ: true });
  prepMat(P.dead_trunk.material, 0, { occ: true });
  prepMat(P.bush_a.material, 0.03, { foliage: true, nearFade: true }); prepMat(P.bush_b.material, 0.03, { foliage: true, nearFade: true });
  prepMat(P.grass_a.material, 0.3, { foliage: true }); prepMat(P.grass_b.material, 0.3, { foliage: true }); prepMat(P.fern.material, 0.08, { foliage: true });

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), e3 = new THREE.Euler();
  const CH = 36; // 分块边长：每块一个 InstancedMesh，远处的块整块不画（含阴影）
  function instances(src, list, { castShadow = cast, receive = true, colors = true } = {}) {
    if (!src || !list.length) return [];
    const buckets = new Map();
    for (const it of list) { const k = Math.floor(it.x / CH) + "," + Math.floor(it.z / CH); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(it); }
    const out = [];
    for (const [key, items] of buckets) {
      const im = new THREE.InstancedMesh(src.geometry, src.material, items.length);
      items.forEach((it, i) => {
        m4.compose(p3.set(it.x, it.y, it.z), q.setFromEuler(e3.set(it.rx || 0, it.ry || 0, it.rz || 0)), s3.set(it.s, it.sy || it.s, it.s));
        im.setMatrixAt(i, m4);
        if (colors && it.c) im.setColorAt(i, it.c);
      });
      im.computeBoundingSphere();
      im.castShadow = castShadow; im.receiveShadow = receive;
      im.name = src.name + "_inst";
      scene.add(im); out.push(im);
      const [cx, cz] = key.split(",").map(Number);
      world.chunks.push({ mesh: im, x: (cx + 0.5) * CH, z: (cz + 0.5) * CH, small: !castShadow });
      world.stats.instanced += items.length; world.stats.chunks++;
    }
    return out;
  }
  // 远处的块不画；草和蕨更早不画
  world.cull = (cp) => {
    const far = 100 * Q.cull + CH * 0.7, near = 55 * Q.cull + CH * 0.7;
    for (const c of world.chunks) { const d = Math.hypot(c.x - cp.x, c.z - cp.z); c.mesh.visible = d < (c.small ? near : far); }
  };

  // 空地：营地、建筑位、小路、溪水、潭、洞口、潮水坑、出生点
  const inStream = (x, z, pad) => x > STREAM.x0 - 3 && x < STREAM.x1 + 2 && Math.abs(z - streamZ(x)) < pad;
  const caveClear = (x, z, pad) => { const c = caveLocal(x, z); return c.along > -16 && c.along < CAVE.depth + 2 && Math.abs(c.lat) < CAVE.halfW + pad; };
  function clearing(x, z, pad = 0) {
    if (Math.hypot(x - CAMP.x, z - CAMP.z) < 6 + pad) return true;
    for (const k in SITES) if (Math.hypot(x - SITES[k].x, z - SITES[k].z) < 6.5 + pad) return true;
    if (Math.hypot(x - 1, z - 22) < 4 + pad) return true;
    if (inStream(x, z, 3.6 + pad)) return true;
    if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 2 + pad) return true;
    if (caveClear(x, z, 1.5 + pad)) return true;
    for (const [px, pz, r] of TIDE_POOLS) if (Math.hypot(x - px, z - pz) < r + 1 + pad) return true;
    return false;
  }
  world.clearing = clearing;
  const onPath = (x, z) => pathDist(x, z) < 2.4;
  world.onPath = onPath;

  // 网格加速的最小间距散点
  function scatter(count, bounds, test, minDist, maxTries = 14) {
    const out = [], cell = minDist, grid = new Map();
    const key = (i, j) => i * 100003 + j;
    for (let n = 0; n < count * maxTries && out.length < count; n++) {
      const x = bounds[0] + rnd() * (bounds[1] - bounds[0]), z = bounds[2] + rnd() * (bounds[3] - bounds[2]);
      const md = test(x, z); if (!md) continue;
      const r = typeof md === "number" ? md : minDist;
      const gi = Math.floor(x / cell), gj = Math.floor(z / cell); let ok = true;
      for (let a = -2; a <= 2 && ok; a++) for (let b = -2; b <= 2 && ok; b++) {
        const l = grid.get(key(gi + a, gj + b)); if (!l) continue;
        for (const p of l) { const dx = p[0] - x, dz = p[1] - z; if (dx * dx + dz * dz < r * r) { ok = false; break; } }
      }
      if (!ok) continue;
      const k = key(gi, gj); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([x, z]); out.push([x, z]);
    }
    return out;
  }
  const LAND = [WORLD.minX + 8, WORLD.maxX - 8, WORLD.minZ + 8, 34];
  const tint = () => new THREE.Color(0.86 + rnd() * 0.18, 0.9 + rnd() * 0.14, 0.82 + rnd() * 0.16);
  const zoneOf = (x, z) => zoneAt(x, z);

  // 树：林缘松林、密林（松 + 阔叶，很密）、溪谷两岸阔叶、桃林粉桃、竹海翠竹、山脚疏松、山腰矮松和雷击木、海滩棕榈和伞松
  const TREE_DENS = { "海滩": 0.03, "林缘": 0.52, "溪谷": 0.45, "密林": 0.96, "桃林": 0.65, "竹海": 0.35, "礁石岸": 0.02, "山脚": 0.3, "山洞": 0.1, "山腰": 0.18 };
  const TREE_GAP = { "海滩": 7, "林缘": 3.8, "溪谷": 3.6, "密林": 2.9, "桃林": 4.0, "竹海": 4.4, "礁石岸": 7, "山脚": 4.4, "山洞": 4, "山腰": 5.2 };
  const treeSpots = scatter(Math.round(3100 * Q.trees), LAND, (x, z) => {
    const d = inland(x, z); if (d < 16 || fastSlope(x, z) > 0.62) return false;
    if (pathDist(x, z) < 4.2 || clearing(x, z) || inStream(x, z, 6.5) || nearChop(x, z, 3.4)) return false;
    const zn = zoneOf(x, z);
    const dens = (TREE_DENS[zn] || 0.2) * (0.6 + 0.8 * fbm(x * 0.05 + 11, z * 0.05 - 7, 3));
    if (rnd() > dens) return false;
    return TREE_GAP[zn] || 4;
  }, 2.9);
  const L = { a: [], b: [], c: [], broad: [], dead: [], palm: [] };
  for (const [x, z] of treeSpots) {
    const zn = zoneOf(x, z), r = rnd(), y = fastH(x, z) - 0.12;
    let v;
    if (zn === "密林") v = r < 0.45 ? "a" : r < 0.85 ? "broad" : r < 0.93 ? "c" : "dead";
    else if (zn === "桃林") v = "broad";
    else if (zn === "竹海") v = r < 0.65 ? "a" : "broad";
    else if (zn === "溪谷") v = r < 0.6 ? "broad" : r < 0.85 ? "a" : "c";
    else if (zn === "林缘") v = r < 0.35 ? "b" : r < 0.65 ? "c" : r < 0.85 ? "a" : "broad";
    else if (zn === "山腰") v = r < 0.55 ? "c" : r < 0.8 ? "b" : "dead";
    else if (zn === "山脚") v = r < 0.4 ? "b" : r < 0.75 ? "c" : "a";
    else v = inland(x, z) < 24 ? "palm" : "b";
    let s = v === "a" ? 0.78 + rnd() * 0.35 : v === "b" ? 0.85 + rnd() * 0.3 : v === "broad" ? 0.8 + rnd() * 0.45 : v === "dead" ? 0.8 + rnd() * 0.4 : 0.8 + rnd() * 0.5;
    if (zn === "密林" && v === "a") s *= 1.15;
    if (zn === "桃林") s *= 0.92;
    if (zn === "山腰" && v === "c") s *= 0.8;
    const col = zn === "桃林"
      ? new THREE.Color(1.42 + rnd() * 0.18, 0.78 + rnd() * 0.14, 0.96 + rnd() * 0.16)
      : tint();
    L[v].push({ x, z, y, ry: rnd() * 6.28, s, sy: s * (0.92 + rnd() * 0.18), c: col });
    const rr = v === "c" ? 0.4 : v === "broad" ? 0.6 : v === "palm" ? 0.4 : 0.55;
    world.obstacles.push({ x, z, r: rr * s, crown: (v === "c" ? 1.5 : v === "broad" ? 2.6 : v === "dead" ? 0 : 2.0) * s });
  }
  // 竹海翠竹（高挑挺拔的青竹丛）
  {
    const bamSpots = scatter(Math.round(520 * Q.trees), [-154, 32, -268, -162], (x, z) => {
      if (zoneOf(x, z) !== "竹海" || inland(x, z) < 12 || fastSlope(x, z) > 0.6) return false;
      if (pathDist(x, z) < 3.6 || clearing(x, z) || nearChop(x, z, 2.5)) return false;
      return 2.6;
    }, 2.6);
    if (bamSpots.length) {
      const stalkTex = bambooStalkTexture();
      const leafTex = bambooLeafTexture();
      const stalkG = new THREE.CylinderGeometry(0.052, 0.086, 6.8, 7, 3); stalkG.translate(0, 3.4, 0);
      const stalkM = new THREE.MeshStandardMaterial({ map: stalkTex, roughness: 0.52, metalness: 0.04 });
      addWind(stalkM, 0.008, windUniforms.uTime);
      const leafG = new THREE.PlaneGeometry(1.35, 1.25); leafG.translate(0.55, 0, 0);
      const leafM = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.35, roughness: 0.62, side: THREE.DoubleSide });
      addWind(leafM, 0.14, windUniforms.uTime);
      const stalks = [], leaves = [];
      for (const [bx, bz] of bamSpots) {
        const y = heightAt(bx, bz) - 0.1;
        const cnt = 2 + Math.floor(rnd() * 3);
        for (let k = 0; k < cnt; k++) {
          const sx = bx + (rnd() - 0.5) * 1.15, sz = bz + (rnd() - 0.5) * 1.15, sy = 0.82 + rnd() * 0.58;
          stalks.push({ x: sx, y, z: sz, rx: (rnd() - 0.5) * 0.11, ry: rnd() * 6.28, rz: (rnd() - 0.5) * 0.11, s: 1, sy, c: new THREE.Color(0.88 + rnd() * 0.22, 0.96 + rnd() * 0.12, 0.82 + rnd() * 0.18) });
          for (let lv = 0; lv < 5; lv++) {
            leaves.push({ x: sx, y: y + (2.9 + lv * 0.85) * sy, z: sz, rx: 0.18 + rnd() * 0.35, ry: rnd() * 6.28, rz: (rnd() - 0.5) * 0.32, s: 0.85 + rnd() * 0.55, c: new THREE.Color(0.88 + rnd() * 0.2, 1.0, 0.82 + rnd() * 0.12) });
          }
        }
        world.obstacles.push({ x: bx, z: bz, r: 0.45 });
      }
      instances({ geometry: stalkG, material: stalkM, name: "bamboo_stalk" }, stalks);
      instances({ geometry: leafG, material: leafM, name: "bamboo_leaf" }, leaves, { castShadow: false });
    }
  }
  // 海滩上的棕榈和零星伞松
  const palmSpots = scatter(Math.round(26 * Q.trees + 8), LAND, (x, z) => { const d = inland(x, z); return d > 6 && d < 21 && z > -30 && !onPath(x, z) && !clearing(x, z, 1) && Math.hypot(x - 15, z - 24) > 5; }, 7);
  for (const [x, z] of palmSpots) { const s = 0.85 + rnd() * 0.35; L.palm.push({ x, z, y: heightAt(x, z) - 0.1, ry: rnd() * 6.28, s, c: tint() }); world.obstacles.push({ x, z, r: 0.4 }); }
  for (const v of ["a", "b", "c"]) { instances(P["pine_" + v + "_trunk"], L[v], { colors: false }); instances(P["pine_" + v + "_leaves"], L[v]); }
  instances(P.broad_trunk, L.broad, { colors: false }); instances(P.broad_leaves, L.broad);
  instances(P.dead_trunk, L.dead);
  instances(P.palm_trunk, L.palm, { colors: false }); instances(P.palm_leaves, L.palm);
  world.pineCount = L.a.length + L.b.length + L.c.length;
  world.treeCount = world.pineCount + L.broad.length + L.dead.length + L.palm.length;

  // 可砍的松树（单独网格，砍倒后留树桩）
  world.makePine = (x, z, s = 1) => {
    const g = new THREE.Group();
    const v = Math.abs(Math.round(x * 7 + z * 3)) % 3 === 0 ? "a" : "c";
    const k = v === "a" ? 0.62 : 1.0;
    const t = new THREE.Mesh(P["pine_" + v + "_trunk"].geometry, P["pine_" + v + "_trunk"].material);
    const f = new THREE.Mesh(P["pine_" + v + "_leaves"].geometry, P["pine_" + v + "_leaves"].material);
    t.castShadow = f.castShadow = cast; t.receiveShadow = f.receiveShadow = true;
    const top = new THREE.Group(); top.add(t, f); top.scale.setScalar(k);
    const stump = new THREE.Group();
    stump.add(new THREE.Mesh(P.stump_side.geometry, P.stump_side.material), new THREE.Mesh(P.stump_top.geometry, P.stump_top.material));
    stump.scale.setScalar(v === "a" ? 1.0 : 0.85); stump.visible = false;
    stump.traverse((o) => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = true; } });
    g.add(top, stump); g.scale.setScalar(s);
    g.position.set(x, heightAt(x, z) - 0.1, z);
    g.rotation.y = (x * 13.7 + z * 7.1) % 6.28;
    g.userData = { top, stump, foliage: f };
    return g;
  };

  // 灌木
  const bushSpots = scatter(Math.round(520 * Q.bushes), LAND, (x, z) => {
    const d = inland(x, z), zn = zoneOf(x, z);
    if (d < 14 || pathDist(x, z) < 3 || clearing(x, z) || nearChop(x, z, 1.8) || fastSlope(x, z) > 0.7) return false;
    return rnd() < ({ "密林": 1, "林缘": 0.8, "溪谷": 0.8, "山脚": 0.5, "山腰": 0.3, "山洞": 0.4 }[zn] || 0.15);
  }, 2.2);
  const bushL = { a: [], b: [] };
  for (const [x, z] of bushSpots) {
    const s = 0.55 + rnd() * 0.7, d = inland(x, z);
    const c = d > 30 ? new THREE.Color(0.78 + rnd() * 0.15, 0.85 + rnd() * 0.15, 0.75 + rnd() * 0.15) : new THREE.Color(0.95 + rnd() * 0.1, 0.95 + rnd() * 0.08, 0.75 + rnd() * 0.12);
    (rnd() < 0.55 ? bushL.a : bushL.b).push({ x, z, y: fastH(x, z) - 0.12, ry: rnd() * 6.28, s: s * 1.1, sy: s * (0.85 + rnd() * 0.3), c });
  }
  instances(P.bush_a, bushL.a); instances(P.bush_b, bushL.b);

  // 蕨（林下、溪边）
  const fernL = [];
  for (let i = 0; i < Q.ferns * 3 * 10 && fernL.length < Q.ferns * 3; i++) {
    const x = LAND[0] + rnd() * (LAND[1] - LAND[0]), z = LAND[2] + rnd() * (LAND[3] - LAND[2]), d = inland(x, z);
    const zn = zoneOf(x, z);
    if (d < 24 || (onPath(x, z) && rnd() < 0.85) || fastSlope(x, z) > 0.6 || inStream(x, z, 2.6)) continue;
    if (rnd() > ({ "密林": 1, "溪谷": 0.9, "林缘": 0.5, "山脚": 0.25, "山洞": 0.5 }[zn] || 0.05)) continue;
    const s = 0.7 + rnd() * 0.7;
    fernL.push({ x, z, y: fastH(x, z) - 0.03, ry: rnd() * 6.28, s, c: new THREE.Color(0.85 + rnd() * 0.2, 0.9 + rnd() * 0.15, 0.8 + rnd() * 0.15) });
  }
  instances(P.fern, fernL, { castShadow: false });

  // 草丛（原创草叶贴图卡片；带小野花的变体）；溪边、潭边长高高的芦苇
  const grassL = { a: [], b: [] };
  const GB = [-166, 170, -274, 40];
  for (let i = 0; i < Q.grass * 5 && grassL.a.length + grassL.b.length < Q.grass; i++) {
    const x = GB[0] + rnd() * (GB[1] - GB[0]), z = GB[2] + rnd() * (GB[3] - GB[2]);
    const m = fastMix(x, z), d = inland(x, z);
    const dune = m[0] > 0.6 && d > 9 && d < 21 && rnd() < 0.05;
    if (m[1] < 0.3 && !dune) continue;
    if (onPath(x, z) && rnd() < 0.7) continue;
    if (inStream(x, z, 2.4) || Math.hypot(x - POND.x, z - POND.z) < POND.r + 0.6) continue;
    const s = dune ? 0.7 + rnd() * 0.5 : 0.6 + rnd() * 0.7;
    const forest = sstep(26, 38, d);
    const c = dune ? new THREE.Color(1.15, 1.05, 0.7) : new THREE.Color(0.85 + rnd() * 0.25 - forest * 0.15, 0.9 + rnd() * 0.2 - forest * 0.1, 0.75 + rnd() * 0.2 - forest * 0.1);
    (rnd() < 0.14 && !dune ? grassL.b : grassL.a).push({ x, z, y: fastH(x, z) - 0.03, ry: rnd() * 6.28, s, sy: s * (0.7 + rnd() * 0.6), c });
  }
  for (let i = 0; i < 260 * Q.trees; i++) { // 芦苇：溪岸、潭岸
    let x, z;
    if (rnd() < 0.7) { x = STREAM.x0 + rnd() * (STREAM.x1 - STREAM.x0); z = streamZ(x) + (rnd() < 0.5 ? -1 : 1) * (2.7 + rnd() * 1.4); }
    else { const a = rnd() * 6.28, r = POND.r + 0.6 + rnd() * 1.8; x = POND.x + Math.cos(a) * r; z = POND.z + Math.sin(a) * r; }
    if (onPath(x, z)) continue;
    const s = 0.8 + rnd() * 0.4;
    grassL.a.push({ x, z, y: fastH(x, z) - 0.05, ry: rnd() * 6.28, s: s * 0.8, sy: s * (1.8 + rnd() * 0.8), c: new THREE.Color(0.95 + rnd() * 0.1, 1.0, 0.7 + rnd() * 0.1) });
  }
  instances(P.grass_a, grassL.a, { castShadow: false }); instances(P.grass_b, grassL.b, { castShadow: false });
  world.grassCount = grassL.a.length + grassL.b.length;

  // ---------- 漫山野花与桃林落英（丰富地面近景细节） ----------
  {
    const flCount = quality === "fast" ? 180 : quality === "low" ? 380 : quality === "medium" ? 900 : 1400;
    const flGeo = new THREE.PlaneGeometry(0.24, 0.24);
    flGeo.rotateX(-Math.PI * 0.38);
    flGeo.translate(0, 0.12, 0);
    const flCanvas = document.createElement("canvas"); flCanvas.width = flCanvas.height = 64;
    const fg = flCanvas.getContext("2d");
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      fg.fillStyle = "rgba(255,255,255,0.95)";
      fg.beginPath(); fg.ellipse(32 + Math.cos(a) * 13, 32 + Math.sin(a) * 13, 11, 8, a, 0, Math.PI * 2); fg.fill();
    }
    fg.fillStyle = "#ffd84a"; fg.beginPath(); fg.arc(32, 32, 8, 0, Math.PI * 2); fg.fill();
    const flTex = new THREE.CanvasTexture(flCanvas); flTex.colorSpace = THREE.SRGBColorSpace;
    const flMat = new THREE.MeshStandardMaterial({ map: flTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7 });
    addWind(flMat, 0.22, windUniforms.uTime);
    const flList = [];
    const palette = [
      new THREE.Color(0xfff6d0), // 暖白雏菊
      new THREE.Color(0xffd25a), // 金黄野花
      new THREE.Color(0xffa4be), // 粉红桃花瓣
      new THREE.Color(0x9ed8ff), // 淡蓝勿忘我
    ];
    for (let i = 0; i < flCount * 5 && flList.length < flCount; i++) {
      const x = GB[0] + rnd() * (GB[1] - GB[0]), z = GB[2] + rnd() * (GB[3] - GB[2]);
      const zn = zoneOf(x, z), m = fastMix(x, z);
      if (zn === "山洞" || zn === "礁石岸" || m[1] < 0.35 || onPath(x, z) || clearing(x, z)) continue;
      const col = zn === "桃林" ? palette[2] : palette[Math.floor(rnd() * palette.length)];
      const s = 0.75 + rnd() * 0.85;
      flList.push({ x, z, y: fastH(x, z) + 0.02, ry: rnd() * 6.28, s, c: col });
    }
    instances({ geometry: flGeo, material: flMat, name: "wildflower" }, flList, { castShadow: false });
  }

  // ---------- 石头：海边乱石、礁石岸、山上大石、溪里卵石和过河踏石 ----------
  const rockL = { rock_a: [], rock_b: [], rock_c: [], rock_moss: [], reef_a: [], reef_b: [], pebbles: [] };
  const rockSpots = scatter(420, LAND, (x, z) => {
    const d = inland(x, z), zn = zoneOf(x, z);
    if (onPath(x, z) || clearing(x, z, -1) || d < -2.5) return false;
    if (zn === "礁石岸") return rnd() < 0.9 ? 2.4 : false;
    if (zn === "山腰" || zn === "山洞") return rnd() < 0.7 ? 3 : false;
    if (zn === "山脚") return rnd() < 0.35 ? 3.5 : false;
    if (d > -2.5 && d < 2) return rnd() < 0.35 ? 3 : false;
    if (zn === "密林" || zn === "溪谷") return rnd() < 0.18 ? 3.5 : false;
    return rnd() < 0.06 ? 4 : false;
  }, 3);
  for (const [x, z] of rockSpots) {
    const zn = zoneOf(x, z), rw = reefWeight(x, z);
    let kind, s;
    if (zn === "礁石岸" || rw > 0.4) { kind = rnd() < 0.55 ? "reef_a" : "reef_b"; s = 0.6 + rnd() * 1.3; }
    else if (zn === "山腰" || zn === "山洞") { kind = rnd() < 0.5 ? "rock_a" : rnd() < 0.5 ? "rock_b" : "rock_c"; s = 0.5 + rnd() * 1.8; }
    else if (zn === "密林" || zn === "溪谷") { kind = rnd() < 0.7 ? "rock_moss" : "rock_c"; s = 0.4 + rnd() * 0.9; }
    else { kind = rnd() < 0.4 ? "rock_a" : rnd() < 0.6 ? "rock_b" : "rock_c"; s = 0.4 + rnd() * 1.1; }
    const g = 0.9 + rnd() * 0.15;
    const c = kind.startsWith("reef") ? new THREE.Color(g * 0.95, g * 0.92, g * 0.9) : new THREE.Color(g, g * 0.98, g * 0.95);
    rockL[kind].push({ x, z, y: heightAt(x, z) - s * 0.18, rx: (rnd() - 0.5) * 0.3, ry: rnd() * 6.28, rz: (rnd() - 0.5) * 0.3, s, c });
    if (s > 0.6) world.obstacles.push({ x, z, r: s * (kind === "reef_b" ? 0.7 : 0.85) });
  }
  // 海里的礁柱
  for (let k = 0; k < 15; k++) {
    const z = 24 - k * 12 + rnd() * 4, x = 178 + rnd() * 14 + (k % 2) * 4; const s = 1.5 + rnd() * 1.8;
    rockL.reef_b.push({ x, z, y: heightAt(x, z) - 0.6, ry: rnd() * 6.28, s, sy: s * (1 + rnd() * 0.6), c: new THREE.Color(0.85, 0.83, 0.8) });
  }
  // 溪里卵石、过河的踏石
  for (let k = 0; k < 70; k++) {
    const x = STREAM.x0 + rnd() * (STREAM.x1 - STREAM.x0), z = streamZ(x) + (rnd() - 0.5) * 6;
    rockL.pebbles.push({ x, z, y: heightAt(x, z) - 0.02, ry: rnd() * 6.28, s: 0.7 + rnd() * 0.6 });
  }
  const stepX = [];
  for (const pl of PATHS) for (let i = 0; i < pl.length - 1; i++) {
    const [ax, az] = pl[i], [bx, bz] = pl[i + 1];
    for (let t = 0; t <= 1; t += 0.02) { const x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (x > STREAM.x0 && x < STREAM.x1 && Math.abs(z - streamZ(x)) < 0.4 && !stepX.some((v) => Math.abs(v - x) < 3)) stepX.push(x); }
  }
  for (const x0 of stepX) for (let k = -2; k <= 2; k++) {
    const x = x0 + (rnd() - 0.5) * 0.6, z = streamZ(x0) + k * 1.05;
    rockL.rock_c.push({ x, z, y: streamBed(x0) - 0.05, ry: rnd() * 6.28, s: 0.45, sy: 0.4, c: new THREE.Color(0.95, 0.93, 0.9) });
  }
  world.streamCrossings = stepX;
  for (const k in rockL) instances(P[k], rockL[k], { colors: k !== "pebbles" });
  // 泉眼：青石围泉 + 灵泉水雾喷涌 + 涟漪扩散
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * 6.28 + 0.4, x = SPRING.x + Math.cos(a) * 1.8, z = SPRING.z + Math.sin(a) * 1.8;
    const m = new THREE.Mesh(P.rock_moss.geometry, P.rock_moss.material); m.scale.setScalar(0.5 + (k % 3) * 0.15); m.position.set(x, heightAt(x, z) - 0.1, z); m.rotation.y = a; m.castShadow = cast; m.receiveShadow = true; scene.add(m);
  }
  {
    const sy0 = heightAt(SPRING.x, SPRING.z) + 0.15;
    const spDrops = [];
    const dropMat = new THREE.SpriteMaterial({ map: dotTexture("rgba(235,255,252,0.92)", "rgba(130,235,220,0.35)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let k = 0; k < 14; k++) {
      const s = new THREE.Sprite(dropMat.clone());
      s.scale.setScalar(0.28 + (k % 3) * 0.12);
      s.userData = { t: k / 14, ang: k * 2.39, rad: 0.35 + (k % 4) * 0.22 };
      scene.add(s); spDrops.push(s);
    }
    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.62, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xcffef4, transparent: true, opacity: 0.55, depthWrite: false })
    );
    ripple.position.set(SPRING.x, sy0 + 0.04, SPRING.z);
    scene.add(ripple);
    world.updaters.push((dt, t) => {
      for (const s of spDrops) {
        const u = (t * 0.85 + s.userData.t) % 1;
        const h = Math.sin(u * Math.PI) * 1.35;
        const r = u * s.userData.rad;
        s.position.set(SPRING.x + Math.cos(s.userData.ang + t * 0.5) * r, sy0 + h, SPRING.z + Math.sin(s.userData.ang + t * 0.5) * r);
        s.material.opacity = (1 - u) * 0.85;
      }
      const rk = (t * 0.65) % 1;
      ripple.scale.setScalar(0.4 + rk * 2.4);
      ripple.material.opacity = (1 - rk) * 0.45;
    });
  }

  // ---------- 山洞 ----------
  {
    const a = Math.atan2(CAVE.ax, CAVE.az), fy = caveFloor();
    prepMat(P.cave_hood.material, 0, { occ: true });
    const hood = new THREE.Mesh(P.cave_hood.geometry, P.cave_hood.material);
    hood.position.set(CAVE.x + CAVE.ax * 2.6, fy - 0.35, CAVE.z + CAVE.az * 2.6); hood.rotation.y = a; hood.scale.set(1.05, 1.05, 1.05);
    hood.castShadow = cast; hood.receiveShadow = true; scene.add(hood); world.caveHood = hood;
    // 洞里两侧挡一下（别走进石壁）
    for (let t = 0; t <= CAVE.depth; t += 1.5) for (const sd of [-1, 1]) {
      world.obstacles.push({ x: CAVE.x + CAVE.ax * (t + 1) + CAVE.az * sd * 4.6, z: CAVE.z + CAVE.az * (t + 1) - CAVE.ax * sd * 4.6, r: 0.9 });
    }
    // 洞口两块大石
    for (const sd of [-1, 1]) {
      const x = CAVE.x - CAVE.ax * 0.6 + CAVE.az * sd * 5.4, z = CAVE.z - CAVE.az * 0.6 - CAVE.ax * sd * 5.4;
      const m = new THREE.Mesh(P.rock_b.geometry, P.rock_b.material); m.scale.setScalar(1.5); m.position.set(x, heightAt(x, z) - 0.3, z); m.rotation.y = sd; m.castShadow = cast; scene.add(m);
      world.obstacles.push({ x, z, r: 1.2 });
    }
    // 会发光的晶石（玉绿、天蓝）+ 洞里暖一点的光
    const crystals = new THREE.Group();
    const cg = new THREE.OctahedronGeometry(0.28, 0); cg.scale(0.6, 1.8, 0.6);
    const cmats = [new THREE.MeshStandardMaterial({ color: 0x6fe0b6, emissive: 0x2fb88a, emissiveIntensity: 1.2, roughness: 0.3 }), new THREE.MeshStandardMaterial({ color: 0x8fd0ff, emissive: 0x3a8fe0, emissiveIntensity: 1.2, roughness: 0.3 })];
    for (let k = 0; k < 18; k++) {
      const t = 2 + rnd() * (CAVE.depth - 2), sd = (rnd() < 0.5 ? -1 : 1) * (2.6 + rnd() * 1.2);
      const x = CAVE.x + CAVE.ax * t + CAVE.az * sd, z = CAVE.z + CAVE.az * t - CAVE.ax * sd;
      const m = new THREE.Mesh(cg, cmats[k % 2]); m.position.set(x, heightAt(x, z) + 0.15, z); m.rotation.set((rnd() - 0.5) * 0.8, rnd() * 6, (rnd() - 0.5) * 0.8); m.scale.setScalar(0.6 + rnd() * 0.9); crystals.add(m);
    }
    scene.add(crystals);
    const cl1 = new THREE.PointLight(0x7fe8c4, 5, 11, 1.6); cl1.position.set(CAVE.x + CAVE.ax * 4, fy + 1.6, CAVE.z + CAVE.az * 4);
    const cl2 = new THREE.PointLight(0x9fc8ff, 4, 9, 1.6); cl2.position.set(CAVE.x + CAVE.ax * 8, fy + 1.4, CAVE.z + CAVE.az * 8);
    scene.add(cl1, cl2);
    // 洞里飘的小光点
    const motes = []; const mm = new THREE.SpriteMaterial({ map: dotTexture(), color: 0xaef5d8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    for (let k = 0; k < 16; k++) { const s = new THREE.Sprite(mm); s.scale.setScalar(0.18); s.userData = { t: rnd() * 6, along: 1 + rnd() * 8, sd: (rnd() - 0.5) * 5 }; scene.add(s); motes.push(s); }
    world.updaters.push((dt, t) => {
      for (const s of motes) { const u = s.userData; const al = u.along + Math.sin(t * 0.3 + u.t) * 0.6;
        s.position.set(CAVE.x + CAVE.ax * al + CAVE.az * u.sd, fy + 1.2 + Math.sin(t * 0.7 + u.t) * 0.8, CAVE.z + CAVE.az * al - CAVE.ax * u.sd); }
      cl1.intensity = 5 + Math.sin(t * 1.3) * 0.8;
    });
  }

  // ---------- 残骸（原创：搁浅木船、木箱、缆绳）----------
  const wreck = new THREE.Group();
  for (const n of ["wreck", "wreck_rope"]) { const m = new THREE.Mesh(P[n].geometry, P[n].material); m.castShadow = cast; m.receiveShadow = true; wreck.add(m); }
  const wx = 15, wz = shoreZ(15) - 6;
  wreck.position.set(wx, heightAt(wx, wz) - 0.45, wz); wreck.rotation.y = 0.7; wreck.rotation.z = 0.15;
  scene.add(wreck);
  world.obstacles.push({ x: wx, z: wz, r: 2.2 }, { x: wx + 1.4, z: wz - 1.4, r: 1.4 });
  world.wreck = wreck;
  for (let k = 0; k < 10; k++) {
    const x = -50 + rnd() * 95, z = shoreZ(x) - 2 - rnd() * 4;
    if (Math.abs(x - wx) < 5 || Math.abs(x - 1) < 3 || clearing(x, z)) continue;
    const src = P[k % 2 ? "driftwood_a" : "driftwood_b"];
    const log = new THREE.Mesh(src.geometry, src.material);
    log.rotation.y = rnd() * 6.28; log.position.set(x, heightAt(x, z) - 0.08, z); log.castShadow = cast; log.receiveShadow = true; scene.add(log);
  }
  const shellMat = new THREE.MeshStandardMaterial({ color: 0xf3e6d2, roughness: 0.6 });
  const shellG = new THREE.SphereGeometry(0.08, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2); shellG.scale(1, 0.5, 1.3);
  const shells = new THREE.InstancedMesh(shellG, shellMat, 60);
  for (let k = 0; k < 60; k++) {
    const x = -55 + rnd() * 100, z = shoreZ(x) - rnd() * 6;
    m4.compose(p3.set(x, heightAt(x, z) + 0.01, z), q.setFromEuler(e3.set(0, rnd() * 6, 0)), s3.set(1, 1, 1)); shells.setMatrixAt(k, m4);
  }
  scene.add(shells);

  // ---------- 营地（篝火位） ----------
  const camp = new THREE.Group();
  const cx = CAMP.x, cz = CAMP.z;
  const stones = new THREE.Mesh(P.camp_stones.geometry, P.camp_stones.material); stones.castShadow = cast; stones.receiveShadow = true; camp.add(stones);
  const logsG = new THREE.Mesh(P.camp_logs.geometry, P.camp_logs.material); logsG.castShadow = cast;
  logsG.visible = false; camp.add(logsG);
  const seat = new THREE.Mesh(P.driftwood_a.geometry, P.driftwood_a.material); seat.scale.setScalar(0.7); seat.position.set(-1.6, -0.05, 0.6); seat.rotation.y = 1.2; seat.castShadow = cast; camp.add(seat);
  const flame = new THREE.Group();
  const fTex = flameTexture();
  for (let k = 0; k < 6; k++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: k < 2 ? 0.8 : 0.45 }));
    s.position.set(Math.cos(k * 1.3) * 0.08, 0.4, Math.sin(k * 1.3) * 0.08); s.scale.set(0.34, 0.66, 1); s.userData.k = k; flame.add(s);
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture("rgba(255,190,90,0.9)", "rgba(255,140,40,0.25)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
  glow.scale.setScalar(3.2); glow.position.y = 0.6; flame.add(glow);
  const embers = [];
  const emberMat = new THREE.SpriteMaterial({ color: 0xffb050, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  for (let k = 0; k < 14; k++) { const e = new THREE.Sprite(emberMat.clone()); e.scale.setScalar(0.05); e.userData = { t: rnd() * 2 }; flame.add(e); embers.push(e); }
  flame.visible = false; camp.add(flame);
  const fireLight = new THREE.PointLight(0xff9a40, 0, 14, 1.6); fireLight.position.y = 0.9; camp.add(fireLight);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x7a5636, roughness: 1 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.8, 6), poleMat); pole.position.set(1.3, 0.9, -0.6); camp.add(pole);
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xc23b2a, side: THREE.DoubleSide, roughness: 0.8 });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.4, 4, 1), flagMat);
  flag.position.set(1.6, 1.55, -0.6); camp.add(flag);
  camp.position.set(cx, heightAt(cx, cz), cz);
  scene.add(camp);
  world.obstacles.push({ x: cx, z: cz, r: 0.9 });
  world.camp = { group: camp, x: cx, z: cz, logs: logsG, flame, light: fireLight, flag, lit: false };
  world.updaters.push((dt, t) => {
    flag.rotation.y = Math.sin(t * 2.3) * 0.25;
    if (world.camp.lit) {
      flame.children.forEach((f) => {
        if (f.userData.k === undefined) return;
        const k = f.userData.k, s = 0.85 + Math.sin(t * 9 + k * 2.1) * 0.15 + Math.sin(t * 23 + k) * 0.06;
        f.scale.set(0.34 * s, 0.66 * s * (1 + Math.sin(t * 7 + k) * 0.18), 1); f.position.y = 0.38 + 0.05 * Math.sin(t * 11 + k);
      });
      glow.material.opacity = 0.45 + Math.sin(t * 7) * 0.08 + world.nightK * 0.3;
      for (const e of embers) { e.userData.t += dt; const u = e.userData.t % 1.8; e.position.set(Math.sin(e.userData.t * 3 + u) * 0.15 * u, 0.4 + u * 1.3, Math.cos(e.userData.t * 2) * 0.15 * u); e.material.opacity = 1 - u / 1.8; }
      fireLight.intensity = (6 + Math.sin(t * 13) * 1.2 + Math.sin(t * 29) * 0.6) * (1 + world.nightK * 0.6);
    }
  });
  world.lightCamp = () => { world.camp.lit = true; logsG.visible = true; flame.visible = true; fireLight.intensity = 6; };

  // ---------- 建筑：简易棚、木屋（虚影 → 一点点盖起来 → 落成） ----------
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0x8ff0c8, transparent: true, opacity: 0.22, depthWrite: false });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  const fu = fuTexture();
  function buildModel(names) {
    const g = new THREE.Group();
    for (const n of names) { const m = new THREE.Mesh(P[n].geometry, P[n].material); m.castShadow = cast; m.receiveShadow = true; g.add(m); }
    return g;
  }
  world.buildings = {};
  const DEF = {
    "简易棚": { parts: ["shed_frame", "shed_roof"], ring: 2.8, obst: (s) => [[-1.75, 1.45], [1.75, 1.45], [-1.75, -1.45], [1.75, -1.45]].map(([x, z]) => rot(s, x, z, 0.3)) },
    "木屋": { parts: ["cabin_base", "cabin_wood", "cabin_red", "cabin_roof", "cabin_dark"], ring: 4.2, box: [3.3, 2.75] },
  };
  function rot(s, x, z, r) { const c = Math.cos(s.ry), sn = Math.sin(s.ry); return { x: s.x + x * c + z * sn, z: s.z - x * sn + z * c, r }; }
  for (const name in SITES) {
    const s = SITES[name], d = DEF[name], y = heightAt(s.x, s.z);
    const group = new THREE.Group(); group.position.set(s.x, y, s.z); group.rotation.y = s.ry; scene.add(group);
    const model = buildModel(d.parts); model.visible = false; group.add(model);
    const ghost = buildModel(d.parts); ghost.traverse((o) => { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; o.receiveShadow = false; } }); group.add(ghost);
    const ring = new THREE.Mesh(new THREE.RingGeometry(d.ring - 0.25, d.ring, 48), ringMat.clone()); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; group.add(ring);
    // 地上的木桩标记（四个角）
    const stakes = new THREE.Group();
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.6, 6), poleMat); p.position.set(sx * d.ring * 0.6, 0.3, sz * d.ring * 0.5); stakes.add(p); }
    group.add(stakes);
    const b = { name, site: s, group, model, ghost, ring, stakes, built: false, rise: 0 };
    if (name === "木屋") {
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), new THREE.MeshStandardMaterial({ map: fu, transparent: true, roughness: 0.7 }));
      plaque.position.set(0, 2.55, 2.33); model.add(plaque);
      const lanternMat = new THREE.MeshStandardMaterial({ color: 0xd8342a, emissive: 0xff5a2a, emissiveIntensity: 0.6, roughness: 0.6 });
      const tassel = new THREE.MeshStandardMaterial({ color: 0xf2c862, roughness: 0.6 });
      b.lanterns = [];
      for (const sx of [-1.9, 1.9]) {
        const l = new THREE.Group(); const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), lanternMat); body.scale.y = 0.85;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 10), tassel); cap.position.y = 0.26; const bot = cap.clone(); bot.position.y = -0.26;
        const tas = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.3, 6), tassel); tas.position.y = -0.45; l.add(body, cap, bot, tas);
        l.position.set(sx, 2.95, 2.75); model.add(l); b.lanterns.push(l);
      }
      const lamp = new THREE.PointLight(0xffb070, 0, 10, 1.6); lamp.position.set(0, 2.6, 3.4); model.add(lamp); b.lampLight = lamp;
    }
    world.buildings[name] = b;
  }
  // 仙灯：木屋前的精雕青铜莲台翡翠仙灯（加载 Blender PBR 模型 xian_lamp.glb，内置旋转悬浮玉芯）
  {
    const s = SITES["木屋"], g = new THREE.Group();
    const px = s.x + Math.sin(s.ry) * 4.4 + Math.cos(s.ry) * 3.6, pz = s.z + Math.cos(s.ry) * 4.4 - Math.sin(s.ry) * 3.6;
    const fallbackGroup = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.9, 8), new THREE.MeshStandardMaterial({ color: 0x9e2a22, roughness: 0.6 })); post.position.y = 0.95;
    const jade = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 1), new THREE.MeshStandardMaterial({ color: 0x9ff2cf, emissive: 0x3fd09a, emissiveIntensity: 1.6, roughness: 0.25 })); jade.position.y = 2.15;
    fallbackGroup.add(post, jade);
    g.add(fallbackGroup);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture("rgba(190,255,225,0.95)", "rgba(110,230,180,0.32)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.setScalar(2.6); halo.position.y = 2.08;
    const runeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.86, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x6ff5c0, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    runeRing.position.y = 0.06;
    const light = new THREE.PointLight(0x8ff0c8, 4.8, 14, 1.5); light.position.y = 2.15;
    g.add(halo, runeRing, light); g.position.set(px, heightAt(px, pz), pz); g.visible = false; scene.add(g);
    let jadeCore = jade;
    new GLTFLoader().load("assets/models/landmarks/xian_lamp.glb", (gltf) => {
      const m = gltf.scene;
      m.traverse((o) => {
        if (o.isMesh) { o.castShadow = cast; o.receiveShadow = true; }
        if (o.name === "JadeCore") jadeCore = o;
      });
      g.add(m);
      fallbackGroup.visible = false;
    });
    world.xianLamp = { group: g, jade, halo, light, x: px, z: pz };
    world.updaters.push((dt, t) => {
      if (!g.visible) return;
      jadeCore.rotation.y += dt * 1.4;
      jadeCore.position.y = 2.08 + Math.sin(t * 2.2) * 0.07;
      halo.material.opacity = 0.72 + Math.sin(t * 3) * 0.2;
      runeRing.rotation.z = t * 0.45;
      runeRing.material.opacity = 0.35 + Math.sin(t * 2.5) * 0.15;
    });
  }
  world.setSiteProgress = (name, frac) => {
    const b = world.buildings[name]; if (!b || b.built) return;
    b.ghost.scale.y = 0.3 + 0.7 * frac;
    ghostMat.opacity = 0.18 + 0.16 * frac;
  };
  world.setBuilt = (name, animate = false) => {
    if (name === "篝火") { world.lightCamp(); return; }
    if (name === "仙灯") { world.xianLamp.group.visible = true; world.obstacles.push({ x: world.xianLamp.x, z: world.xianLamp.z, r: 0.3 }); return; }
    const b = world.buildings[name]; if (!b || b.built) return;
    b.built = true; b.model.visible = true; b.ghost.visible = false; b.ring.visible = false; b.stakes.visible = false;
    b.rise = animate ? 1 : 0; if (animate) b.model.position.y = -3;
    const d = DEF[name], s = b.site;
    if (d.box) world.obstacles.push({ box: true, x: s.x, z: s.z, hw: d.box[0], hd: d.box[1], ry: s.ry });
    if (d.obst) world.obstacles.push(...d.obst(s));
  };
  world.updaters.push((dt, t) => {
    for (const n in world.buildings) {
      const b = world.buildings[n];
      if (!b.built) { b.ring.material.opacity = 0.3 + Math.sin(t * 3) * 0.2; continue; }
      if (b.rise > 0) { b.rise = Math.max(0, b.rise - dt * 0.8); const k = 1 - b.rise; b.model.position.y = -3 * (1 - (1 - Math.pow(1 - k, 3))); b.model.scale.set(1, 0.6 + 0.4 * k + Math.sin(k * Math.PI) * 0.08, 1); }
      if (b.lanterns) { b.lanterns.forEach((l, i) => { l.rotation.z = Math.sin(t * 1.6 + i) * 0.08; }); b.lampLight.intensity = 1.5 + world.nightK * 6; }
    }
  });

  // ---------- 萤火虫（夜里林子、溪边） ----------
  {
    const ffMat = new THREE.SpriteMaterial({ map: dotTexture("rgba(255,255,200,1)", "rgba(220,255,120,0.4)"), color: 0xe8ff9a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const ff = [];
    for (let k = 0; k < 70; k++) {
      let x, z;
      if (k < 40) { x = STREAM.x0 + rnd() * (STREAM.x1 - STREAM.x0); z = streamZ(x) + (rnd() - 0.5) * 12; } else { x = -40 + rnd() * 50; z = -10 - rnd() * 30; }
      const s = new THREE.Sprite(ffMat); s.scale.setScalar(0.22); s.userData = { x, z, y: heightAt(x, z) + 0.6 + rnd() * 1.4, p: rnd() * 6 }; scene.add(s); ff.push(s);
    }
    world.updaters.push((dt, t) => {
      ffMat.opacity = world.nightK * (0.75 + Math.sin(t * 2.3) * 0.2);
      if (world.nightK < 0.05) return;
      for (const s of ff) { const u = s.userData; s.position.set(u.x + Math.sin(t * 0.4 + u.p) * 1.5, u.y + Math.sin(t * 0.9 + u.p * 2) * 0.4, u.z + Math.cos(t * 0.33 + u.p) * 1.5); }
    });
  }

  // ---------- 海鸥 ----------
  const gullG = new THREE.BufferGeometry();
  gullG.setAttribute("position", new THREE.Float32BufferAttribute([-0.6, 0.15, 0, 0, 0, 0.1, 0, 0, -0.1, 0.6, 0.15, 0, 0, 0, 0.1, 0, 0, -0.1], 3));
  gullG.computeVertexNormals();
  const gullMat = new THREE.MeshBasicMaterial({ color: 0xf6f6f2, side: THREE.DoubleSide });
  const gulls = [];
  for (let k = 0; k < 8; k++) {
    const east = k >= 5;
    const g = new THREE.Mesh(gullG, gullMat); g.userData = { r: 16 + rnd() * 22, a: rnd() * 6, sp: 0.15 + rnd() * 0.15, cx: east ? 168 + rnd() * 14 : -15 + rnd() * 40, cz: east ? -14 + rnd() * 30 : 44 + rnd() * 18, h: 9 + rnd() * 6 };
    scene.add(g); gulls.push(g);
  }
  world.updaters.push((dt, t) => {
    for (const g of gulls) {
      const u = g.userData; u.a += dt * u.sp;
      g.position.set(u.cx + Math.cos(u.a) * u.r, u.h + Math.sin(t * 0.7 + u.r) * 0.8, u.cz + Math.sin(u.a) * u.r * 0.6);
      g.rotation.y = -u.a; g.scale.y = 1 + Math.sin(t * 6 + u.r) * 0.8;
    }
  });

  // 障碍物按格子查（树很多，碰撞和镜头只看附近的）
  let gridN = -1; const og = new Map(); const OC = 8;
  world.obstaclesNear = (x, z) => {
    if (gridN !== world.obstacles.length) {
      og.clear(); gridN = world.obstacles.length;
      for (const o of world.obstacles) { const k = Math.floor(o.x / OC) + "," + Math.floor(o.z / OC); if (!og.has(k)) og.set(k, []); og.get(k).push(o); }
    }
    const out = [], i0 = Math.floor(x / OC), j0 = Math.floor(z / OC);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = og.get((i0 + a) + "," + (j0 + b)); if (l) out.push(...l); }
    return out;
  };

  return world;
}

// 每个区的气氛：雾远近、颜色偏一点、亮度
export const MOODS = {
  "海滩": { near: 50, far: 230, tint: 0xfff4dc, tk: 0.0, light: 1 },
  "林缘": { near: 42, far: 195, tint: 0xd8ecd0, tk: 0.12, light: 0.97 },
  "溪谷": { near: 34, far: 170, tint: 0xd6f0ea, tk: 0.22, light: 0.95 },
  "密林": { near: 20, far: 125, tint: 0x9fc29a, tk: 0.3, light: 0.82 },
  "桃林": { near: 36, far: 185, tint: 0xffdce6, tk: 0.2, light: 1.02 },
  "竹海": { near: 26, far: 145, tint: 0xc2e6c8, tk: 0.25, light: 0.9 },
  "礁石岸": { near: 55, far: 240, tint: 0xd8eef6, tk: 0.1, light: 1.03 },
  "山脚": { near: 46, far: 215, tint: 0xe6e4dc, tk: 0.08, light: 1 },
  "山洞": { near: 8, far: 60, tint: 0x40584e, tk: 0.5, light: 0.55 },
  "山腰": { near: 60, far: 260, tint: 0xe8f0fa, tk: 0.12, light: 1.05 },
};

const C = (h) => new THREE.Color(h);
const KEYS = [
  [0.0,  C(0x0b1630), C(0x1f3154), 0.28, 0.28],
  [0.2,  C(0x192c54), C(0x7d627d), 0.45, 0.40],
  [0.27, C(0x3a76cc), C(0xf7b880), 1.95, 0.62],
  [0.35, C(0x2870d8), C(0xccebf8), 3.05, 0.74],
  [0.65, C(0x2870d8), C(0xd2eef8), 3.05, 0.74],
  [0.75, C(0x3f60b2), C(0xf59d68), 2.15, 0.62],
  [0.82, C(0x1a2852), C(0x6e5274), 0.45, 0.38],
  [1.0,  C(0x0b1630), C(0x1f3154), 0.28, 0.28],
];
const _tint = new THREE.Color();
// 日夜：t 0..1；mood 是平滑过的区域气氛 {near, far, tint(Color), tk, light}
export function applyDaylight(world, scene, t, focus, mood) {
  let a = KEYS[0], b = KEYS[1];
  for (let i = 0; i < KEYS.length - 1; i++) if (t >= KEYS[i][0] && t <= KEYS[i + 1][0]) { a = KEYS[i]; b = KEYS[i + 1]; break; }
  const k = (t - a[0]) / Math.max(1e-5, b[0] - a[0]);
  const top = a[1].clone().lerp(b[1], k), hor = a[2].clone().lerp(b[2], k);
  let sunI = a[3] + (b[3] - a[3]) * k, hemiI = a[4] + (b[4] - a[4]) * k;
  const lightK = mood ? mood.light : 1;
  world.skyU.topColor.value.copy(top); world.skyU.horizonColor.value.copy(hor);
  if (world.skyU.midColor) world.skyU.midColor.value.copy(top).lerp(hor, 0.48);
  if (world.skyU.uNight) world.skyU.uNight.value = world.nightK;
  scene.fog.color.copy(hor);
  if (mood) {
    _tint.copy(mood.tint).multiplyScalar(Math.min(1, hemiI / 1.1) * 0.9 + 0.1);
    scene.fog.color.lerp(_tint, mood.tk);
    scene.fog.near = mood.near; scene.fog.far = mood.far;
  }
  const ang = (t - 0.25) * Math.PI * 2;
  const night = t < 0.22 || t > 0.8;
  world.nightK = Math.max(0, Math.min(1, t < 0.5 ? (0.27 - t) / 0.07 : (t - 0.77) / 0.07));
  const dir = night ? new THREE.Vector3(-0.3, 0.8, 0.3) : new THREE.Vector3(Math.cos(ang) * 0.8, Math.max(0.15, Math.sin(ang)), 0.45);
  dir.normalize();
  world.skyU.sunDir.value.copy(dir);
  world.sun.intensity = sunI * lightK;
  world.sun.color.set(night ? 0x9ab4f0 : (sunI < 2.3 ? 0xffb470 : 0xffe8be));
  world.skyU.sunColor.value.copy(world.sun.color).multiplyScalar(night ? 0.2 : 1);
  world.hemi.intensity = hemiI * (0.55 + 0.45 * lightK);
  world.hemi.color.set(night ? 0x3b5280 : (sunI < 2.3 ? 0x8ea6e6 : 0x76c2ff));
  world.hemi.groundColor.set(night ? 0x16202c : 0x39584a);
  world.sun.position.copy(focus).addScaledVector(dir, 60);
  world.sun.target.position.copy(focus);
  world.waterU.uSunDir.value.copy(dir);
  world.waterU.uSky.value.copy(hor);
  world.waterU.uSunCol.value.copy(world.sun.color).multiplyScalar(night ? 0.3 : 1);
  const wl = 0.45 + Math.min(1, sunI / 2.4) * 0.55;
  world.waterU.uLight.value = wl;
  for (const m of world.freshWater) {
    m.uniforms.uSky.value.copy(hor);
    m.uniforms.uLight.value = wl;
    if (m.uniforms.uSunDir) m.uniforms.uSunDir.value.copy(dir);
    if (m.uniforms.uSunCol) m.uniforms.uSunCol.value.copy(world.sun.color).multiplyScalar(night ? 0.3 : 1);
  }
  // 星星、月亮
  if (world.stars) world.stars.material.opacity = world.nightK * 0.9;
  if (world.moon) { world.moon.material.opacity = world.nightK; world.moon.position.set(focus.x - 120, 150, focus.z - 200); }
  world.camFocus = focus;
}
