// 电影级画面氛围与国风地标系统：
// 1) Three.js EffectComposer + UnrealBloomPass 柔和泛光 + PMREM 环境反射 (IBL)
// 2) 动态大世界粒子：桃林飘落桃花瓣、竹海飘叶、密林/桃林丁达尔光柱、山洞灵气微粒
// 3) Blender 国风地标：桃林八角赏花凉亭、溪谷古风拱桥、山腰仙石古碑、沿路青石古灯笼（入夜自动亮暖光）
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { heightAt, streamZ, CAVE, BRIDGE, PAVILION } from "./terrain.js";
import { mulberry32 } from "./logic.js";

const loader = new GLTFLoader();

// ---------- 环境反射（IBL）：让玉石、丹砂、金属矿、神剑与水面拥有逼真高光 ----------
export function setupIBL(renderer, scene) {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.28; // 适度环境高光，立体层次分明、告别闷暗发平
    pmrem.dispose();
  } catch (e) {
    console.warn("IBL 环境贴图初始化跳过：", e?.message || e);
  }
}

// 电影级动漫色彩分级：暖金高光 + 柔和冷青阴影 + 适度饱和度与轻柔暗角
const ColorGradeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = tex.rgb;
      // 平滑胶片感 S 曲线（保护高光与暗部细节不裁切）
      vec3 sc = c * c * (3.0 - 2.0 * c);
      c = mix(c, sc, 0.20);
      // 暖金高光 / 清透青绿阴影分色调（国风仙侠山水质感）
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.95, 1.00, 1.05);
      vec3 highTint   = vec3(1.03, 1.01, 0.96);
      c *= mix(shadowTint, highTint, smoothstep(0.18, 0.80, lum));
      // 适度提饱和度 (+12%)，避免生硬过饱和
      c = mix(vec3(lum), c, 1.12);
      // 轻柔四角暗角，画面通透不发脏
      vec2 d = vUv - 0.5;
      c *= 1.0 - dot(d, d) * 0.18;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), tex.a);
    }`,
};

// ---------- 电影级泛光 + 色彩分级后处理（高/中画质开启，低画质自动直出保流畅） ----------
export function setupPostFX(renderer, scene, camera, quality) {
  if (quality === "low" || quality === "fast") return null;
  try {
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(innerWidth, innerHeight),
      quality === "high" ? 0.28 : 0.20, // 柔和辉光，不泛白
      0.58,
      1.06                               // 高阈值：仅真正自发光物（火焰、灯笼、玉石、丹砂、剑气）泛光
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    composer.addPass(new ShaderPass(ColorGradeShader));
    return {
      composer,
      bloom,
      resize(w, h) {
        composer.setSize(w, h);
        bloom.setSize(w, h);
      },
      render() {
        composer.render();
      },
    };
  } catch (e) {
    console.warn("后处理初始化失败，回退直出：", e?.message || e);
    return null;
  }
}

function petalTexture(colorA, colorB) {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d");
  const gr = g.createRadialGradient(16, 14, 2, 16, 16, 14);
  gr.addColorStop(0, colorA);
  gr.addColorStop(0.75, colorB);
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.beginPath();
  g.ellipse(16, 16, 13, 8, -0.3, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glowDotTex(rgba0, rgba1) {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const g = c.getContext("2d");
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, rgba0);
  gr.addColorStop(0.4, rgba1);
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class AtmosphereSystem {
  constructor(scene, world, quality, seed) {
    this.scene = scene;
    this.world = world;
    this.quality = quality;
    this.rnd = mulberry32(seed ^ 0x77a2b4c1);
    this.shadows = quality !== "low" && quality !== "fast";
    this.landmarks = []; // 可互动地标 { id, name, x, z, r, desc }
    this.lanternLights = [];
    this.sunbeams = [];
    this.drifters = []; // 飘落花瓣/竹叶/山洞灵气
    this.skyLanterns = []; // 入夜缓缓升空的祈福孔明灯

    this._buildLandmarks();
    this._buildSunbeams();
    this._buildDrifters();
    this._buildSkyLanterns();
  }

  _loadGLB(url, onLoad) {
    loader.load(url, (gltf) => onLoad(gltf.scene), undefined, (e) => console.warn("地标加载失败：", url, e?.message || e));
  }

  _buildLandmarks() {
    const dir = "assets/models/landmarks/";
    // 1. 桃林八角飞檐赏花凉亭（实体石台可走上去歇息）
    const pavX = PAVILION.x, pavZ = PAVILION.z;
    const pavY = heightAt(pavX, pavZ);
    this.landmarks.push({ id: "pavilion", name: "桃林赏花亭", x: pavX, z: pavZ, r: 4.8, desc: "在桃林凉亭中赏花品茶，体力与心境快速恢复" });
    this._loadGLB(dir + "pavilion.glb", (m) => {
      m.position.set(pavX, pavY - 0.08, pavZ);
      m.scale.setScalar(1.25);
      m.traverse((o) => { if (o.isMesh) { o.castShadow = this.shadows; o.receiveShadow = true; } });
      this.scene.add(m);
      // 凉亭中央石桌碰撞
      this.world.obstacles.push({ x: pavX, z: pavZ, r: 0.95 });
      const l = new THREE.PointLight(0xffa04a, 2.5, 16, 1.5);
      l.position.set(pavX, pavY + 3.6, pavZ);
      this.scene.add(l);
      this.lanternLights.push({ light: l, base: 1.2, night: 5.5 });
    });

    // 2. 溪谷古风红栏拱桥（实体拱桥，可稳稳走上桥面过河，两侧护栏带碰撞）
    const brX = BRIDGE.x, brZ = BRIDGE.z;
    const brY = heightAt(brX, brZ);
    this._loadGLB(dir + "bridge.glb", (m) => {
      m.position.set(brX, brY + 0.16, brZ);
      m.rotation.y = BRIDGE.ry;
      m.scale.setScalar(1.05);
      m.traverse((o) => { if (o.isMesh) { o.castShadow = this.shadows; o.receiveShadow = true; } });
      this.scene.add(m);
      // 桥两侧护栏细长碰撞体，防止从桥边掉下水
      const c = Math.cos(BRIDGE.ry), sn = Math.sin(BRIDGE.ry);
      for (const side of [-1, 1]) {
        const ox = side * (BRIDGE.halfW + 0.22);
        this.world.obstacles.push({ box: true, x: brX + ox * c, z: brZ - ox * sn, hw: 0.22, hd: BRIDGE.halfL - 0.3, ry: BRIDGE.ry });
      }
    });

    // 3. 山腰仙石祭坛与古碑
    const shX = 64, shZ = -104;
    const shY = heightAt(shX, shZ);
    this.landmarks.push({ id: "shrine", name: "山腰仙碑", x: shX, z: shZ, r: 3.6, desc: "参悟上古仙碑灵韵，恢复满体力并获得灵气祝福" });
    this._loadGLB(dir + "shrine.glb", (m) => {
      m.position.set(shX, shY - 0.12, shZ);
      m.rotation.y = -0.5;
      m.scale.setScalar(1.15);
      m.traverse((o) => { if (o.isMesh) { o.castShadow = this.shadows; o.receiveShadow = true; } });
      this.scene.add(m);
      this.world.obstacles.push({ x: shX, z: shZ, r: 1.4 });
      const l = new THREE.PointLight(0x64f0c0, 2.2, 14, 1.5);
      l.position.set(shX, shY + 3.8, shZ);
      this.scene.add(l);
      this.lanternLights.push({ light: l, base: 1.8, night: 4.5 });
    });

    // 4. 沿主要小路布置 10 盏青石古灯笼（入夜自动亮起柔和暖光）
    const lanternSpots = [
      [4.5, 16],                   // 营地入口
      [-12, 12],                   // 营地木屋侧
      [4, -8],                     // 林缘路边
      [-11, streamZ(-8) + 4.8],    // 拱桥南头
      [-5, streamZ(-8) - 4.8],     // 拱桥北头
      [-92, -92],                  // 桃林凉亭前
      [-38, -172],                 // 竹海入口
      [CAVE.x - CAVE.ax * 7.5, CAVE.z - CAVE.az * 7.5], // 山洞洞口
      [48, -62],                   // 山脚路口
      [88, 10],                    // 礁石岸路边
    ];
    this._loadGLB(dir + "lantern.glb", (src) => {
      for (const [lx, lz] of lanternSpots) {
        const m = src.clone();
        const ly = heightAt(lx, lz);
        m.position.set(lx, ly - 0.08, lz);
        m.rotation.y = this.rnd() * Math.PI * 2;
        m.traverse((o) => { if (o.isMesh) { o.castShadow = this.shadows; o.receiveShadow = true; } });
        this.scene.add(m);
        this.world.obstacles.push({ x: lx, z: lz, r: 0.42 });
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: glowDotTex("rgba(255,235,175,0.95)", "rgba(255,175,70,0.3)"),
          transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35,
        }));
        halo.scale.setScalar(1.9);
        halo.position.set(lx, ly + 1.52, lz);
        this.scene.add(halo);
        let pt = null;
        if (this.quality !== "low" && this.quality !== "fast") {
          pt = new THREE.PointLight(0xffb454, 0, 11, 1.8);
          pt.position.set(lx, ly + 1.65, lz);
          this.scene.add(pt);
        }
        this.lanternLights.push({ light: pt, halo, base: 0.25, night: 4.0 });
      }
    });
  }

  _buildSunbeams() {
    if (this.quality === "low" || this.quality === "fast") return;
    // 丁达尔斜射金光柱（软边缘菲涅尔 + 上下渐隐，消除硬几何圆锥边）
    const makeBeamMat = () => new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(0xfff0c2) }, uOpacity: { value: 0.06 } },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        void main(){
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        void main(){
          float edge = pow(abs(dot(normalize(vN), normalize(vView))), 2.2);
          float vFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.68, vUv.y);
          gl_FragColor = vec4(uColor, uOpacity * edge * vFade);
        }`,
    });
    const beamGeo = new THREE.CylinderGeometry(1.1, 3.2, 24, 16, 1, true);
    const spots = [
      [-94, -104], [-112, -96], [-86, -118], // 桃林
      [-28, -96], [-42, -118], [-18, -76],   // 密林
      [-44, -196], [-58, -220], [-28, -206], // 竹海
      [4, -14], [-14, streamZ(-14)],         // 林缘/溪谷
    ];
    for (const [x, z] of spots) {
      const m = new THREE.Mesh(beamGeo, makeBeamMat());
      const y = heightAt(x, z);
      m.position.set(x, y + 10.5, z);
      m.rotation.set(0.22, this.rnd() * 6, -0.26);
      this.scene.add(m);
      this.sunbeams.push({ mesh: m, phase: this.rnd() * 6.28, x, z });
    }
  }

  _buildDrifters() {
    const scaleN = this.quality === "fast" ? 0.22 : this.quality === "low" ? 0.35 : this.quality === "medium" ? 0.7 : 1.0;
    const makeGroup = (count, cx, cz, rx, rz, minH, maxH, mat, opts) => {
      const n = Math.max(8, Math.round(count * scaleN));
      for (let i = 0; i < n; i++) {
        const s = new THREE.Sprite(mat);
        const sc = opts.size * (0.7 + this.rnd() * 0.65);
        s.scale.set(sc, sc * (opts.aspect || 1), 1);
        const x = cx + (this.rnd() - 0.5) * rx * 2;
        const z = cz + (this.rnd() - 0.5) * rz * 2;
        const by = heightAt(x, z);
        const y = by + minH + this.rnd() * (maxH - minH);
        s.position.set(x, y, z);
        this.scene.add(s);
        this.drifters.push({
          s, cx, cz, rx, rz, minH, maxH,
          x, y, z, by,
          vy: opts.vy * (0.75 + this.rnd() * 0.5),
          sway: opts.sway,
          phase: this.rnd() * 6.28,
          range: opts.range || 65,
        });
      }
    };

    // 1. 桃林飘落粉色花瓣
    const petalMat = new THREE.SpriteMaterial({
      map: petalTexture("rgba(255,215,228,1)", "rgba(244,148,176,0.9)"),
      transparent: true, depthWrite: false, opacity: 0.9,
    });
    makeGroup(110, -104, -106, 36, 36, 0.5, 11.5, petalMat, { size: 0.34, aspect: 0.7, vy: -0.75, sway: 1.4, range: 75 });

    // 2. 竹海飘落翠绿竹叶
    const leafMat = new THREE.SpriteMaterial({
      map: petalTexture("rgba(155,230,145,1)", "rgba(85,175,92,0.88)"),
      transparent: true, depthWrite: false, opacity: 0.85,
    });
    makeGroup(85, -46, -206, 42, 38, 0.5, 12.5, leafMat, { size: 0.38, aspect: 0.55, vy: -0.6, sway: 1.6, range: 75 });

    // 3. 山洞内漂浮的翡翠与朱砂灵气微粒
    const caveMat = new THREE.SpriteMaterial({
      map: glowDotTex("rgba(180,255,225,1)", "rgba(110,235,190,0.4)"),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85,
    });
    makeGroup(36, CAVE.x + CAVE.ax * 4, CAVE.z + CAVE.az * 4, 4.5, 4.5, 0.3, 3.6, caveMat, { size: 0.24, vy: 0.35, sway: 0.4, range: 30 });
  }

  _buildSkyLanterns() {
    // 夜晚从营地、桃林亭与山腰仙碑缓缓升起的祈福孔明灯
    const count = this.quality === "fast" ? 6 : this.quality === "low" ? 10 : this.quality === "medium" ? 18 : 26;
    const bodyGeo = new THREE.CylinderGeometry(0.32, 0.20, 0.56, 8, 1, true);
    const bodyMat = new THREE.MeshBasicMaterial({ color: 0xffb858, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    const glowMat = new THREE.SpriteMaterial({
      map: glowDotTex("rgba(255,225,150,0.95)", "rgba(255,145,45,0.3)"),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8,
    });
    const anchors = [[0, 12], [PAVILION.x, PAVILION.z], [64, -104], [-10, -45]];
    for (let i = 0; i < count; i++) {
      const [ax, az] = anchors[i % anchors.length];
      const g = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      const glow = new THREE.Sprite(glowMat);
      glow.scale.setScalar(1.85);
      glow.position.y = -0.08;
      g.add(body, glow);
      const x = ax + (this.rnd() - 0.5) * 70;
      const z = az + (this.rnd() - 0.5) * 70;
      const baseY = Math.max(4, heightAt(x, z) + 5);
      const y = baseY + this.rnd() * 36;
      g.position.set(x, y, z);
      g.visible = false;
      this.scene.add(g);
      this.skyLanterns.push({ g, ax, az, x, y, z, baseY, vy: 0.55 + this.rnd() * 0.55, phase: this.rnd() * 6.28 });
    }
  }

  nearestLandmark(px, pz) {
    for (const lm of this.landmarks) {
      const d = Math.hypot(px - lm.x, pz - lm.z);
      if (d < lm.r) return { ...lm, d };
    }
    return null;
  }

  update(dt, t, camPos) {
    const nk = this.world.nightK || 0;
    // 石灯笼与凉亭灯：夜晚柔和亮起，带微弱呼吸火光
    for (let i = 0; i < this.lanternLights.length; i++) {
      const item = this.lanternLights[i];
      const flick = 1 + Math.sin(t * 7 + i * 1.9) * 0.08;
      const val = (item.base + (item.night - item.base) * nk) * flick;
      if (item.light) item.light.intensity = val;
      if (item.halo) item.halo.material.opacity = Math.min(0.95, 0.22 + nk * 0.65) * flick;
    }

    // 丁达尔光束：白天柔和显现，夜晚淡出
    const dayVis = Math.max(0, 1 - nk * 1.3);
    for (const b of this.sunbeams) {
      const d = Math.hypot(b.x - camPos.x, b.z - camPos.z);
      b.mesh.visible = dayVis > 0.05 && d < 95;
      if (b.mesh.visible) {
        const op = dayVis * (0.075 + 0.03 * Math.sin(t * 0.7 + b.phase));
        if (b.mesh.material.uniforms?.uOpacity) b.mesh.material.uniforms.uOpacity.value = op;
        else b.mesh.material.opacity = op;
      }
    }

    // 飘落花瓣、竹叶、山洞灵气
    for (const p of this.drifters) {
      const d = Math.hypot(p.x - camPos.x, p.z - camPos.z);
      p.s.visible = d < p.range;
      if (!p.s.visible) continue;
      p.y += p.vy * dt;
      p.x += Math.sin(t * 0.9 + p.phase) * p.sway * dt;
      p.z += Math.cos(t * 0.7 + p.phase) * p.sway * 0.7 * dt;
      if (p.vy < 0 && p.y < p.by + p.minH) {
        p.x = p.cx + (this.rnd() - 0.5) * p.rx * 2;
        p.z = p.cz + (this.rnd() - 0.5) * p.rz * 2;
        p.by = heightAt(p.x, p.z);
        p.y = p.by + p.maxH;
      } else if (p.vy > 0 && p.y > p.by + p.maxH) {
        p.y = p.by + p.minH;
      }
      p.s.position.set(p.x, p.y, p.z);
      p.s.material.rotation = t * 0.6 + p.phase;
    }

    // 夜晚祈福孔明灯缓缓升空
    const showLanterns = nk > 0.08;
    for (const sl of this.skyLanterns) {
      sl.g.visible = showLanterns;
      if (!showLanterns) continue;
      sl.y += sl.vy * dt;
      sl.x += Math.sin(t * 0.35 + sl.phase) * 0.45 * dt;
      sl.z += Math.cos(t * 0.28 + sl.phase) * 0.35 * dt;
      if (sl.y > sl.baseY + 42) {
        sl.x = sl.ax + (this.rnd() - 0.5) * 70;
        sl.z = sl.az + (this.rnd() - 0.5) * 70;
        sl.baseY = Math.max(4, heightAt(sl.x, sl.z) + 5);
        sl.y = sl.baseY;
      }
      sl.g.position.set(sl.x, sl.y, sl.z);
      sl.g.rotation.z = Math.sin(t * 1.1 + sl.phase) * 0.08;
    }
  }
}
