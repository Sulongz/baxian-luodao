// 蓬莱青绿山水远景（三层远山天空 + 8 座海外仙崖金顶阁楼 + 动态飞瀑 + 飘渺岚气）。
// 兼容主工程的 EffectComposer/OutputPass（后处理线性管线）与低画质直出管线（DIRECT_OUTPUT）。
import * as THREE from "three";
import { fbm, sstep } from "./terrain.js";

const TAU = Math.PI * 2;

// 横轴为方位角，纵向四通道分别存三层山的仰角和山脊明暗。周期采样保证向后转没有接缝。
function ranges() {
  const n = 2048, data = new Uint8Array(n * 4);
  const contour = (a, k) => {
    const x = Math.sin(a), z = Math.cos(a);
    const noise = (scale, offset) => fbm(x * scale + 17 * k + offset, z * scale + 23, 4);
    const ridge = sstep(0.32, 0.7, noise(11 + k * 4, 3));
    const spine = noise(3.1, 7) * 0.85 + 0.14;
    const inlet = 0.38 + 0.62 * sstep(0.08, 0.45, Math.abs(x) + Math.max(0, -z));
    const h = (0.13 + ridge * 0.85 + noise(58, 6) * 0.24) * spine;
    // 两侧海峡让出日月与航道视野。
    const channel = z > 0 ? sstep(0.016, 0.19, Math.abs(x - (x > 0 ? 0.81 : -0.81))) : 1;
    return h * (1 - k * 0.26) * inlet * (0.16 + channel * 0.84);
  };
  for (let i = 0; i < n; i++) {
    const a = TAU * (i + 0.5) / n;
    for (let k = 0; k < 3; k++) data[i * 4 + k] = 255 * Math.min(1, contour(a, k));
    data[i * 4 + 3] = 255 * sstep(-0.09, 0.09, contour(a + 0.009, 1) - contour(a, 1));
  }
  const tex = new THREE.DataTexture(data, n, 1);
  tex.wrapS = THREE.RepeatWrapping;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// 小块可平铺的多尺度噪声，飞瀑和云层共用。随距离自动用 mip 降低细线闪烁。
function veilTexture() {
  const n = 256, data = new Uint8Array(n * n);
  for (let f = 4, weight = 126; f <= 128; f *= 2, weight *= 0.55) {
    const grid = new Float32Array(f * f);
    for (let i = 0; i < grid.length; i++) grid[i] = ((Math.sin(57.7 * i + f) * 142.21) % 1 + 1) % 1;
    const sample = (x, y) => grid[(x % f) + f * (y % f)];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = Math.floor(i * f / n), y = Math.floor(j * f / n);
      const u = sstep(0, 1, i * f / n - x), v = sstep(0, 1, j * f / n - y);
      const a = THREE.MathUtils.lerp(sample(x, y), sample(x + 1, y), u);
      const b = THREE.MathUtils.lerp(sample(x, y + 1), sample(x + 1, y + 1), u);
      const ix = i + j * n;
      data[ix] = Math.min(255, data[ix] + weight * THREE.MathUtils.lerp(a, b, v));
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RedFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function buildSky(scene, world, quality, directOutput = true) {
  const low = quality === "low" || quality === "fast";
  const sky = world.skyU = {
    topColor: { value: new THREE.Color(0x2372ac) },
    midColor: { value: new THREE.Color(0x6ab9cf) },
    horizonColor: { value: new THREE.Color(0xe6f0e8) },
    sunDir: { value: new THREE.Vector3(0.3, 0.6, 0.4).normalize() },
    sunColor: { value: new THREE.Color(0xffe1ac) },
    uTime: { value: 0 }, uNight: { value: 0 }, uWarm: { value: 0 },
    uVeil: { value: veilTexture() }, uRange: { value: ranges() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: sky, side: THREE.BackSide, depthWrite: false, fog: false,
    defines: { LOW: +low, DIRECT_OUTPUT: +!!directOutput },
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform vec3 topColor, midColor, horizonColor, sunDir, sunColor;
      uniform float uTime, uNight, uWarm;
      uniform sampler2D uVeil, uRange;
      void main() {
        vec3 d = normalize(ray);
        float h = max(0.0, d.y);
        float s = max(dot(d, sunDir), 0.0);
        float a = atan(d.x, d.z) / 6.2831853;
        vec3 haze = horizonColor * (0.82 + 0.24 * s);
        vec3 c = mix(haze, midColor, smoothstep(0.0, 0.235, h));
        c = mix(c, topColor, smoothstep(0.14, 0.64, h));
        vec3 glow = mix(vec3(1.02, 0.48, 0.16), vec3(0.15, 0.35, 0.6), uNight);
        c += glow * (0.20 + uWarm * 0.56) * pow(s, 10.0);
        float disc = length(d - sunDir);
        float radius = mix(0.030, 0.043, max(uNight, uWarm));
        c += sunColor * (0.34 * exp(-12.0 * disc) + 0.58 * exp(-30.0 * disc));
        c = mix(c, mix(vec3(2.8, 2.1, 1.15), vec3(0.88, 1.35, 1.6), uNight),
                (1.0 - smoothstep(radius - 0.0015, radius + 0.0015, disc)) * smoothstep(-0.04, 0.025, sunDir.y));
        vec2 p = d.xz / (0.29 + h) * 0.54 + vec2(0.0028, 0.0007) * uTime;
        float n = texture2D(uVeil, p).r;
        #if LOW == 0
          n = 0.76 * n + 0.24 * texture2D(uVeil, p * 3.12 - vec2(uTime * 0.004, 0.0)).r;
        #endif
        float cloud = smoothstep(0.46, 0.61, n) * smoothstep(0.028, 0.16, h);
        vec3 rim = mix(vec3(1.02, 0.96, 0.86), vec3(1.45, 0.72, 0.30), uWarm);
        rim = mix(rim, vec3(0.064, 0.14, 0.23), uNight);
        vec3 lit = mix(rim, mix(midColor, haze, 0.46), smoothstep(0.52, 0.72, n));
        c = mix(c, lit, cloud * (0.76 - 0.58 * pow(s, 140.0)));
        // 石青山脊、背光坡与山脚的留白。远处只占天空，不进入岛上交互物的深度。
        if (h < 0.37) {
          vec4 m = texture2D(uRange, vec2(a, 0.5));
          vec2 uv = vec2(a * 8.0, h * 4.0);
          float curl = texture2D(uVeil, uv + vec2(uTime * 0.003, 0.0)).r;
          float mist = texture2D(uVeil, uv * vec2(1.4, 2.7) - vec2(uTime * 0.002, 0.0)).r;
          vec3 ink = mix(vec3(0.025, 0.155, 0.22), vec3(0.105, 0.063, 0.155), uWarm);
          ink = mix(ink, vec3(0.004, 0.015, 0.05), uNight);
          vec3 bank = mix(haze, rim, 0.24 + 0.12 * s);
          float crest = 0.72 + 0.28 * smoothstep(0.05, 0.2, h);
          c = mix(c, mix(ink, haze, 0.54), crest * smoothstep(h - 0.003, h + 0.003, m.r * 0.37));
          vec3 slope = mix(ink, haze, 0.18 + 0.22 * m.a * curl);
          c = mix(c, slope, (0.46 + 0.45 * smoothstep(0.0, 0.13, h)) * smoothstep(h - 0.002, h + 0.002, m.g * 0.34));
          c = mix(c, bank, 0.58 * (1.0 - smoothstep(0.0, 0.063, abs(h - 0.055 * curl))));
          c = mix(c, ink, (0.55 + 0.25 * mist) * smoothstep(h - 0.0015, h + 0.0015, m.b * 0.31));
          float rolls = (curl * 0.6 + mist * 0.4) * 0.085 - 0.014;
          c = mix(c, bank, (0.56 + 0.22 * mist) * (1.0 - smoothstep(rolls - 0.025, rolls + 0.008, h)));
          c = mix(horizonColor, c, smoothstep(0.0, 0.014, h));
        }
        gl_FragColor = vec4(c, 1.0);
        #if DIRECT_OUTPUT == 1
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        #endif
      }`,
  });
  world.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mat);
  world.sky.frustumCulled = false;
  world.sky.renderOrder = 1; // 先画不透明近景，天空仅着色剩余像素
  scene.add(world.sky);
  world.updaters.push((dt, t) => { sky.uTime.value = t; });
}

// 所有岩柱、松冠、塔身共用一个带顶点色的网格，横截面按高度收放、偏移。
// 特别为南岸大仙舟与三批海盗战航道（x ∈ [-45, 50], z ∈ [36, 235]）留出宽阔海门。
export function buildSeascape(scene, world, quality, directOutput = true) {
  const low = quality === "low" || quality === "fast", high = quality === "high";
  const positions = [], pigments = [], indices = [], falls = [], spray = [];
  const sky = world.skyU;
  const group = new THREE.Group();
  group.name = "蓬莱云海";
  scene.add(group);
  world.seascape = group;

  function summit(x, y, z, scale, yaw, seed, floors, water) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const point = (u, v, w) => [x + (u * c + w * s) * scale, y + v * scale, z + (w * c - u * s) * scale];
    // 轮廓行的参数依次是高、半径、横移、色彩和檐角抬升量。
    function loft(ox, oy, oz, rows, sides, depth = 1, rough = 0) {
      const base = positions.length / 3;
      for (let j = 0; j < rows.length; j++) {
        const [h, r, lean, tint, lift = 0] = rows[j];
        const color = new THREE.Color(tint);
        for (let i = 0; i < sides; i++) {
          const a = TAU * i / sides, lane = Math.cos(a * 5 + seed) + 0.5 * Math.sin(a * 9 + ox);
          const radius = r * (1 + rough * (lane + 0.46 * Math.sin(4 * i + j * 2.1)));
          const rise = lift * Math.pow(Math.cos(3 * a), 6) + rough * r * 0.28 * Math.sin(i * 8.2 + j);
          positions.push(...point(ox + lean + Math.sin(a) * radius, oy + h + rise, oz + Math.cos(a) * radius * depth));
          const k = 0.8 + 0.18 * Math.sin(a + yaw + 0.5) + rough * lane;
          pigments.push(color.r * k, color.g * k, color.b * k);
          if (!j) continue;
          const b = base + (j - 1) * sides, m = b + i, n = b + (i + 1) % sides;
          indices.push(m, n, m + sides, n, n + sides, m + sides);
        }
      }
    }
    const cliff = 0x365367, light = 0x648a8b, jade = 0x2b7665, moss = 0x8abb70;
    const rock = (u, v, w, r, drop, rise, bend) => {
      loft(u, v, w, [
        [-drop, 0, bend, cliff], [-drop * 0.75, r * 0.32, bend, cliff], [-drop * 0.42, r * 0.63, bend * 0.5, light],
        [-drop * 0.36, r * 0.76, bend * 0.38, cliff], [-drop * 0.14, r * 0.83, 0, light],
        [-0.45, r, 0, cliff], [0, r * 0.94, 0, jade], [rise, r * 0.76, 0, moss], [rise, 0, 0, moss],
      ], low ? 10 : high ? 22 : 16, 0.8, 0.125);
    };
    rock(0, 0, 0, 13, 13, 0.4, -3);
    rock(-7, 2, -1, 6, 11, 0.5, 2);
    rock(7, -0.6, -0.7, 6, 9, 0.5, -1);
    if (!low) {
      rock(-3, -3.8, 3, 3, 11, 0.7, 1);
      rock(8, -1.8, 4, 2.4, 9, 0.4, -0.6);
      rock(-13, -4, -0.8, 1.65, 4.2, 0.3, 0.7);
    }
    function pine(u, v, w, size, sign) {
      const trunk = 0x293d3e, leaves = 0x135051;
      loft(u, v - 0.5, w, [
        [0, 0.43 * size, 0, trunk], [2.3 * size, 0.25 * size, sign * size, trunk],
        [4.3 * size, 0.10 * size, sign * 0.56 * size, trunk],
      ], 5);
      for (const [dx, dy, dz, r] of [[2.1, 2.5, 0, 2.5], [-0.55, 3.15, -0.4, 2], [0.75, 4.2, 0.1, 2.25]]) {
        loft(u + sign * dx * size, v + dy * size - 0.6, w + dz * size,
          [[-0.4 * size, 0, 0, leaves], [0, r * size, 0, leaves], [size * 0.52, r * size * 0.68, 0, jade], [size, 0, 0, moss]], low ? 6 : 10, 0.64, 0.15);
      }
    }
    pine(-9, 2.2, 0, 1.32, -1);
    pine(8, -0.4, 1, 1.05, 1);
    if (!low) { pine(-5, 1.7, 2, 0.65, -1); pine(5, 0.3, -2, 0.74, 1); }
    // 六角重檐，每层下缘压一线鎏金，灯窗在夜里保留暖色。
    const tile = 0x18334a, gold = 0xffb455;
    for (let j = 0; j < floors; j++) {
      const h = 0.35 + j * 3.5, r = 5.3 - j * 0.86;
      loft(0, h, -1, [
        [0, r * 0.6, 0, 0x592e26], [0.47, r * 0.6, 0, 0xbb4430], [0.54, r * 0.56, 0, gold],
        [2.1, r * 0.56, 0, gold], [2.2, r * 0.65, 0, 0x712d28],
      ], 6);
      for (let i = 0; i < 6; i++) {
        const a = TAU * i / 6;
        loft(Math.sin(a) * r * 0.57, h, Math.cos(a) * r * 0.57 - 1, [[0, 0.23, 0, 0x94261f], [2.4, 0.22, 0, 0x94261f]], 4);
      }
      loft(0, h, -1, [
        [1.95, 0, 0, tile], [2.1, r, 0, tile, 0.87], [2.3, r, 0, gold, 0.87],
        [2.48, r * 0.91, 0, tile, 0.46], [3.2, r * 0.5, 0, tile], [j === floors - 1 ? 4.9 : 3.74, 0, 0, 0x32807d],
      ], low ? 12 : 24);
    }
    if (floors) loft(0, 3.5 * floors + 0.6, -1, [[0, 0.34, 0, tile], [1.6, 0.34, 0, gold], [3.1, 0, 0, gold]], 6);
    if (water) {
      for (const [u, w, width] of [[-4.4, 7.5, 2.9], [0.4, 8.4, 1.6], [3.6, 8.2, 0.66]].slice(0, low ? 2 : 3)) {
        const start = falls.length / 5, steps = low ? 8 : 16;
        for (let i = 0; i <= steps; i++) {
          const v = i / steps, t = v * v;
          for (const k of [-1, 1]) {
            const p = point(u + k * width * (0.5 + 0.33 * t) + 0.7 * v, 0.68 - t * (y / scale + 0.56), w + 6.4 * v);
            falls.push(...p, (k + 1) / 2, v);
          }
        }
        spray.push({ start, steps });
      }
    }
  }
  // 东海门 / 西海门双峰夹护南岸海战航道，东、北、西远海仙崖呼应大岛轮廓
  summit(84, 24, 204, 1.12, Math.PI + 0.35, 8, 3, true);
  summit(-117, 32, 184, 1.37, 2.51, 17, 1, true);
  summit(312, 24, -35, 1.14, -1.62, 24, 2, true);
  summit(-155, 100, -412, 2.6, 0.35, 6, 3, true);
  if (!low) {
    summit(132, 28, 250, 0.62, Math.PI, 21, 0, false);
    summit(-165, 22, 178, 0.56, 2.2, 11, 0, false);
    summit(285, 21, -79, 0.54, -1.1, 22, 0, false);
    summit(-305, 31, -164, 1.18, 1.49, 1, 1, true);
  }
  const land = new THREE.BufferGeometry();
  land.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  land.setAttribute("color", new THREE.Float32BufferAttribute(pigments, 3));
  land.setIndex(indices);
  const rockMat = new THREE.ShaderMaterial({
    uniforms: sky, vertexColors: true, side: THREE.DoubleSide,
    defines: { DIRECT_OUTPUT: +!!directOutput },
    vertexShader: `
      uniform vec3 horizonColor, sunDir;
      uniform float uNight, uWarm;
      varying vec3 tint;
      void main(){
        vec3 diff = position - cameraPosition;
        float key = max(0.0, dot(normalize(diff), sunDir));
        float mist = smoothstep(90.0, 520.0, length(diff));
        float foot = 1.0 - smoothstep(0.0, 26.0, position.y);
        vec3 body = color * mix(vec3(1.0, 1.12, 1.18), vec3(0.075, 0.21, 0.4), uNight);
        body *= mix(vec3(1.0), vec3(1.38, 0.86, 0.68), uWarm);
        body += vec3(1.05, 0.34, 0.054) * smoothstep(0.40, 0.7, color.r) * (0.42 + uNight);
        tint = mix(body, horizonColor, clamp(0.08 + mist * 0.36 + foot * 0.27 + key * key * 0.12, 0.0, 0.8));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 tint;
      void main(){
        gl_FragColor = vec4(tint, 1.0);
        #if DIRECT_OUTPUT == 1
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        #endif
      }`,
  });
  const peaks = new THREE.Mesh(land, rockMat);
  peaks.name = "云崖与金顶";
  group.add(peaks);

  const sheets = new THREE.BufferGeometry();
  const buffer = new THREE.InterleavedBuffer(new Float32Array(falls), 5);
  sheets.setAttribute("position", new THREE.InterleavedBufferAttribute(buffer, 3, 0));
  sheets.setAttribute("uv", new THREE.InterleavedBufferAttribute(buffer, 2, 3));
  const quads = [];
  for (const { start, steps } of spray) for (let j = 0; j < steps; j++) {
    const k = start + j * 2;
    quads.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
  }
  sheets.setIndex(quads);
  const fall = new THREE.Mesh(sheets, new THREE.ShaderMaterial({
    uniforms: sky, transparent: true, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true,
    defines: { DIRECT_OUTPUT: +!!directOutput },
    vertexShader: `
      varying vec2 flow;
      void main(){
        flow = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime, uNight, uWarm;
      uniform sampler2D uVeil;
      varying vec2 flow;
      void main(){
        float n = texture2D(uVeil, vec2(flow.x * 0.68, flow.y * 1.3 - uTime * 0.63)).r;
        float edge = abs(flow.x - 0.5 + (n - 0.5) * 0.37);
        float alpha = (1.0 - smoothstep(0.26, 0.53, edge)) * (0.12 + n * 0.98) * (1.0 - smoothstep(0.81, 1.0, flow.y));
        vec3 c = mix(vec3(0.50, 0.94, 1.04), vec3(1.25, 0.92, 0.62), uWarm);
        gl_FragColor = vec4(mix(c, vec3(0.055, 0.34, 0.51), uNight), alpha);
        #if DIRECT_OUTPUT == 1
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        #endif
      }`,
  }));
  fall.name = "悬泉";
  group.add(fall);

  // 迎风面卷云和瀑脚的水雾共享一批相机朝向的四边形。
  const banks = [
    [84, 3, 182, 76, 9], [96, 17, 190, 46, 7], [68, 21, 202, 25, 4],
    [-106, 5, 166, 97, 12], [-130, 26, 170, 48, 7], [290, 5, -35, 92, 11],
    [301, 18, -44, 48, 6], [-147, 76, -382, 175, 24], [72, 28, -162, 105, 13],
  ];
  if (!low) banks.push(
    [122, 15, 234, 76, 8], [-76, 13, 204, 105, 8], [-268, 20, -164, 120, 16],
    [-300, 6, -160, 87, 12], [274, 16, -75, 61, 7], [-169, 16, 172, 53, 6], [45, 25, -139, 52, 8]
  );
  if (high) banks.push([60, 8, 216, 81, 6], [-124, 13, 179, 58, 6], [288, 9, -27, 54, 6], [-225, 102, -410, 134, 12]);
  const mist = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: sky, transparent: true, depthWrite: false,
    defines: { DIRECT_OUTPUT: +!!directOutput },
    vertexShader: `
      varying vec2 vUv;
      varying float phase, opacity;
      uniform float uTime;
      void main(){
        vUv = uv;
        vec4 p = viewMatrix * instanceMatrix[3];
        phase = instanceMatrix[3].x * 0.11;
        opacity = smoothstep(25.0, 95.0, -p.z);
        p.xy += position.xy * vec2(instanceMatrix[0].x, instanceMatrix[1].y);
        p.x += sin(uTime * 0.06 + phase) * 3.4;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying float phase, opacity;
      uniform sampler2D uVeil;
      uniform vec3 horizonColor, midColor;
      uniform float uTime, uNight;
      void main(){
        float n = texture2D(uVeil, vUv * vec2(2.45, 0.52) + vec2(phase - uTime * 0.012, 0.0)).r;
        vec2 edge = 2.0 * vUv - 1.0;
        float roll = texture2D(uVeil, vec2(vUv.x * 0.78 + phase, vUv.y * 0.34 - uTime * 0.005)).r;
        float d = dot(edge, edge) + (0.55 - n) * 1.64 + (0.49 - roll) * 1.29;
        float a = 1.0 - smoothstep(0.14, 1.0, d);
        vec3 c = mix(midColor, horizonColor * 1.15, smoothstep(0.05, 0.68, vUv.y));
        c = min(c, vec3(1.02));
        gl_FragColor = vec4(c, a * opacity * 0.62);
        #if DIRECT_OUTPUT == 1
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        #endif
      }`,
  }), banks.length);
  const matrix = new THREE.Matrix4();
  banks.forEach(([x, y, z, w, h], i) => mist.setMatrixAt(i, matrix.makeScale(w, h, 1).setPosition(x, y, z)));
  mist.name = "岚气";
  mist.renderOrder = 1;
  group.add(mist);
}
