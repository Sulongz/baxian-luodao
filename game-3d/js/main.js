// 八仙落岛 · 立体试玩版：入口、主循环、镜头、操作、玩法流程。
import * as THREE from "three";
import { buildWorld, applyDaylight, windUniforms, qualityConf, occlusionUniforms, MOODS, SITES } from "./world.js";
import { heightAt, groundHeightAt, bridgeHeightAt, walkable, zoneAt, inland, surfaceMix, caveWeight, caveFloor, ZONE_POINTS, waterLevelAt, streamZ, STREAM } from "./terrain.js";
import { zoneList, drawMini, islandImage, worldToMap, arrowAngle, ZONE_COLORS, bearingWord } from "./minimap.js";
import { Character, LOOKS } from "./character.js";
import { NodeManager, loadHQProps } from "./nodes.js?v=4";
import { initAudio, sfx, setMuted, isMuted, setMusicMuted, isMusicMuted, setSeaLevel, setStreamLevel, setFireLevel, tickMusic } from "./audio.js?v=4";
import * as G from "./logic.js";
import { loadEnv } from "./env.js";
import { joyVector, joyWorldDir, joySpeed, JOY_RUN } from "./joymath.js";
import { AnimalManager } from "./animals.js";
import { TreasureSystem } from "./treasures.js";
import { setupIBL, setupPostFX, AtmosphereSystem } from "./atmosphere.js";
import { QuestSystem } from "./quest.js";
import { createNavigator } from "./navigation.js";
import { createStorage } from "./storage.js";

const $ = (id) => document.getElementById(id);
const storage = createStorage();
const isTouch = matchMedia("(pointer: coarse)").matches;
let joyEnabled = isTouch; // 触屏才显示摇杆；电脑上第一次用手指点屏幕也会打开
const QKEY = "baxian-luodao-3d-quality";
let quality = storage.get(QKEY) || (isTouch ? "medium" : "high");
const PR_CAP = { fast: 1, low: 1, medium: 1.5, high: 2 }[quality] || 1.5;

// ---------- 渲染器 ----------
const canvas = $("c");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== "low" && quality !== "fast", powerPreference: "high-performance" });
} catch (e) {
  $("loadMsg").textContent = "这台设备打不开 3D 画面（WebGL 不可用）。";
  throw e;
}
let pixelRatio = Math.min(devicePixelRatio || 1, PR_CAP);
renderer.setPixelRatio(pixelRatio);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const QC = qualityConf(quality);
renderer.shadowMap.enabled = !!QC.shadow;
renderer.shadowMap.type = quality === "high" ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 950);
if (quality !== "fast") setupIBL(renderer, scene);
const postFX = setupPostFX(renderer, scene, camera, quality);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  if (postFX) postFX.resize(w, h);
  camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? 62 : 50; // 竖屏视野放宽，人物仍完整
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize); resize();

// ---------- 存档（主档+自动校验备份） ----------
const loadedSave = storage.read();
let state = loadedSave.state;
const seed = state ? state.seed : (Math.random() * 1e9) | 0;
$("loadMsg").textContent = quality === "fast" ? "极速加载仙岛……" : "正在搭仙岛……（海滩、桃林、竹海、溪谷、密林、山洞、古亭）";
const env = quality === "fast" ? await loadEnv() : (await Promise.all([loadEnv(), loadHQProps()]))[0];
const world = buildWorld(scene, quality, seed, env, { hasPostFX: !!postFX });
const nav = createNavigator(world.obstaclesNear, walkable);
const nodes = new NodeManager(scene, world, seed + 17);
const animals = new AnimalManager(scene, world, seed + 53, { shadows: !!QC.shadow });
const atmosphere = new AtmosphereSystem(scene, world, quality, seed + 89);
let hitstopT = 0;
function floatDamage(x, y, z, text, crit = false) {
  const s = toScreen(x, y, z);
  if (!s.vis) return;
  const ft = document.createElement("div");
  ft.className = "dmgtxt" + (crit ? " crit" : "");
  ft.textContent = text;
  ft.style.left = s.x + "px";
  ft.style.top = s.y + "px";
  $("fly").appendChild(ft);
  ft.animate(
    [{ transform: "translate(-50%,0) scale(.7)", opacity: 1 }, { transform: "translate(-50%,-18px) scale(1.2)", opacity: 1, offset: 0.25 }, { transform: "translate(-50%,-56px) scale(.95)", opacity: 0 }],
    { duration: crit ? 1050 : 800, easing: "ease-out" }
  ).onfinish = () => ft.remove();
}
const quest = new QuestSystem(scene, world, {
  puff, burstRing, sfx, toast, bigTag, floatDamage, updateHUD, save,
  setShake: (v) => { shakeT = Math.max(shakeT, v); },
  hitstop: (v) => { hitstopT = Math.max(hitstopT, v); },
  onVictory: () => victory("ship"),
});
const treasures = new TreasureSystem(scene, {
  puff, burstRing, sfx, toast, bigTag, flyItem, updateHUD, save,
  setShake: (v) => { shakeT = Math.max(shakeT, v); },
  hitstop: (v) => { hitstopT = Math.max(hitstopT, v); },
  floatDamage,
  onCombatHit: (x, z, r, dmg, fin) => quest.onPlayerAttack(state, x, z, r, dmg, fin),
});

// 营地也能点
const campHit = new THREE.Mesh(new THREE.SphereGeometry(1.3, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
campHit.position.set(world.camp.x, heightAt(world.camp.x, world.camp.z) + 0.6, world.camp.z);
campHit.userData.camp = true; scene.add(campHit);
const campRing = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.3, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff9a5a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
campRing.position.set(world.camp.x, heightAt(world.camp.x, world.camp.z) + 0.07, world.camp.z); scene.add(campRing);
// 建筑位也能点
const siteHits = [];
for (const name in SITES) {
  const s = SITES[name], h = new THREE.Mesh(new THREE.SphereGeometry(name === "木屋" ? 3.2 : 2.2, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
  h.position.set(s.x, heightAt(s.x, s.z) + 1.2, s.z); h.userData.site = name; scene.add(h); siteHits.push(h);
}
const xianHit = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
xianHit.position.set(world.xianLamp.x, heightAt(world.xianLamp.x, world.xianLamp.z) + 1, world.xianLamp.z); xianHit.userData.site = "仙灯"; scene.add(xianHit); siteHits.push(xianHit);
// 采到东西时地上一圈金光
const burstRings = [];
const burstGeo = new THREE.RingGeometry(0.7, 0.9, 40).rotateX(-Math.PI / 2);
function burstRing(x, y, z, color = 0xffe08a, size = 1) {
  const m = new THREE.Mesh(burstGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.set(x, y + 0.08, z); m.scale.setScalar(0.3 * size); m.renderOrder = 4; scene.add(m); burstRings.push({ m, t: 0, size });
}
// 镜头轻轻一震（砍树、盖房）
let shakeT = 0;
// 目标信标（大地图上点了区域后，地上立一道光柱）
const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 40, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
beacon.visible = false; scene.add(beacon);

// 点地标记
const clickMark = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.36, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0, depthWrite: false }));
scene.add(clickMark);

// 脚印
const FP = 48, footprints = [];
const fpGeo = new THREE.PlaneGeometry(0.11, 0.24).rotateX(-Math.PI / 2);
for (let i = 0; i < FP; i++) {
  const m = new THREE.Mesh(fpGeo, new THREE.MeshBasicMaterial({ color: 0x7a6440, transparent: true, opacity: 0, depthWrite: false }));
  m.renderOrder = 1; scene.add(m); footprints.push({ m, life: 0 });
}
let fpIdx = 0;
// 沙尘/落地光点
const puffTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 32; const g = c.getContext("2d"); const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const puffs = [];
function puff(pos, color, n = 8, spread = 1, up = 1, size = 0.5, life = 1.0, additive = false) {
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    s.position.copy(pos); s.scale.setScalar(size);
    const a = Math.random() * 6.28;
    puffs.push({ s, v: new THREE.Vector3(Math.cos(a) * spread * (0.5 + Math.random()), up * (0.4 + Math.random()), Math.sin(a) * spread * (0.5 + Math.random())), life, max: life, size });
    scene.add(s);
  }
}

// ---------- 玩家 ----------
const SPAWN = { x: 1, z: 22, h: Math.PI };
const player = { x: SPAWN.x, z: SPAWN.z, y: 0, h: SPAWN.h, speed: 0, target: null, path: [], task: null, busy: 0, char: null, vy: 0, restDrop: 0 };
function setCharacter(name) {
  if (player.char) { scene.remove(player.char.root); player.char.dispose(); }
  player.char = new Character(name, { shadows: !!QC.shadow });
  scene.add(player.char.root);
}

// ---------- 镜头 ----------
const cam = { yaw: Math.PI, dist: isTouch ? 5.6 : 5.2, pitch: 0.36, slopeBias: 0, manual: 0, mode: "title", pos: new THREE.Vector3(), look: new THREE.Vector3() };
const fwd = (h) => new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

function updateCamera(dt) {
  const p = new THREE.Vector3(player.x, player.y, player.z);
  let wantPos, wantLook, k = 1 - Math.exp(-dt * 6);
  if (cam.mode === "title") {
    const t = performance.now() / 1000;
    wantPos = new THREE.Vector3(Math.sin(t * 0.05) * 18, 7, 46 + Math.cos(t * 0.05) * 4);
    wantLook = new THREE.Vector3(0, 3, 0); k = 1 - Math.exp(-dt * 1.5);
  } else if (cam.mode === "select") {
    const f = fwd(player.h);
    const side = new THREE.Vector3(f.z, 0, -f.x);
    const portrait = camera.aspect < 0.9;
    wantPos = p.clone().addScaledVector(f, portrait ? 3.9 : 3.0).addScaledVector(side, portrait ? 0 : -0.75); wantPos.y += portrait ? 1.5 : 1.3;
    wantLook = p.clone().addScaledVector(side, portrait ? 0 : -0.75); wantLook.y += portrait ? 0.55 : 1.0;
    k = 1 - Math.exp(-dt * 3);
  } else if (cam.mode === "intro") {
    wantPos = new THREE.Vector3(player.x + 4, heightAt(player.x, player.z) + 3.5, player.z + 9);
    wantLook = new THREE.Vector3(player.x, player.y + 2, player.z);
    k = 1 - Math.exp(-dt * 2);
  } else {
    // 第三人称：镜头在背后上方，背影朝着我们
    if (cam.manual > 0) cam.manual -= dt;
    else {
      // 摇杆往前推时镜头跟到背后；横推/后拉时镜头先不动，免得原地打转
      const rate = joy.mag > 0 ? 3.0 * joy.fwd : (player.speed > 0.2 || player.busy ? 3.2 : 1.2);
      if (rate > 0) cam.yaw += angDiff(cam.yaw, player.h) * (1 - Math.exp(-dt * rate));
    }
    const f = fwd(cam.yaw);
    const aheadH = groundHeightAt(p.x + f.x * 2.5, p.z + f.z * 2.5) - p.y;
    const wantSlope = THREE.MathUtils.clamp(aheadH * 0.12, -0.14, 0.22);
    cam.slopeBias += (wantSlope - cam.slopeBias) * Math.min(1, dt * 4);
    const effPitch = THREE.MathUtils.clamp(cam.pitch + cam.slopeBias, 0.12, 0.92);
    let horiz = Math.cos(effPitch) * cam.dist; const vert = Math.sin(effPitch) * cam.dist;
    // 镜头别钻进身后的树冠：身后有树就把镜头拉近一点
    for (const o of world.obstaclesNear(p.x, p.z)) {
      if (!o.crown) continue;
      const dx = o.x - p.x, dz = o.z - p.z, along = -(dx * f.x + dz * f.z);
      if (along < 0.2 || along > horiz + o.crown) continue;
      const perp = Math.abs(dx * f.z - dz * f.x);
      if (perp < o.crown) horiz = Math.min(horiz, Math.max(1.7, along - Math.sqrt(o.crown * o.crown - perp * perp) - 0.2));
    }
    // 洞里：镜头拉近、压低，别穿出洞顶
    const cw = caveWeight(p.x, p.z);
    let vv = vert;
    if (cw > 0.05) { horiz = THREE.MathUtils.lerp(horiz, Math.min(horiz, 3.0), cw); vv = THREE.MathUtils.lerp(vert, Math.min(vert, 0.9), cw); }
    wantPos = p.clone().addScaledVector(f, -horiz); wantPos.y += 1.35 + vv;
    if (cw > 0.05) wantPos.y = Math.min(wantPos.y, caveFloor() + 3.2 + (1 - cw) * 6);
    const ground = heightAt(wantPos.x, wantPos.z);
    if (wantPos.y < ground + 0.8) wantPos.y = ground + 0.8;
    wantLook = p.clone().addScaledVector(f, 2.2); wantLook.y += 1.2;
    k = 1 - Math.exp(-dt * 8);
  }
  cam.pos.lerp(wantPos, k); cam.look.lerp(wantLook, k);
  camera.position.copy(cam.pos);
  if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); const a = shakeT * 0.12; camera.position.x += (Math.random() - 0.5) * a; camera.position.y += (Math.random() - 0.5) * a; }
  camera.lookAt(cam.look);
  // 挡在人和镜头之间的树叶做成镂空
  occlusionUniforms.uOccP.value.set(player.x, player.y + 1.0, player.z);
}

// ---------- 界面 ----------
function toast(msg, ms = 2200) {
  const d = document.createElement("div"); d.className = "tmsg"; d.textContent = msg; $("toast").appendChild(d);
  while ($("toast").children.length > 3) $("toast").firstChild.remove();
  setTimeout(() => { d.style.transition = "opacity .4s"; d.style.opacity = 0; setTimeout(() => d.remove(), 400); }, ms);
}
let bigTagTimer;
function bigTag(text, small = "") {
  const el = $("bigTag"); el.innerHTML = text + (small ? "<small>" + small + "</small>" : ""); el.style.opacity = 1;
  clearTimeout(bigTagTimer); bigTagTimer = setTimeout(() => (el.style.opacity = 0), 2200);
}
function show(id, on = true) { const el = $(id); if (el.classList.contains("screen")) el.classList.toggle("show", on); else el.hidden = !on; }
function badge(name) { const it = G.ITEMS[name] || { glyph: name[0], color: "#888" }; return `<div class="g" style="background:${it.color}">${it.glyph}</div>`; }

function updateHUD() {
  const s = state.stats;
  for (const [id, v] of [["barH", s.hunger], ["barT", s.thirst], ["barS", s.stamina]]) { $(id).style.width = v + "%"; $(id).parentElement.classList.toggle("low", v < 20); }
  $("hud").classList.toggle("low-warn", s.hunger < 20 || s.thirst < 20);
  $("dayTxt").textContent = "第" + state.day + "天"; $("timeTxt").textContent = G.clockText(state.time);
  const n = Object.values(state.inv).reduce((a, b) => a + b, 0); $("bagCount").textContent = n;
}
function renderBag() {
  $("bagWeight").textContent = `负重 ${G.carryNow(state)} / ${G.carryMax(state)}`;
  const c = G.CHARACTERS[state.character];
  const tr = G.treasureOf(state);
  const coatText = state.built["皮毛大衣"] ? `<div class="coat-on">已穿戴：<b>皮毛大衣</b>（保暖御寒，饱食与体力消耗大幅减缓）</div>` : "";
  if (G.isTreasureUnlocked(state) && tr) {
    $("bagRelic").innerHTML = `法宝已觉醒：<b>${tr.name}</b> — ${tr.desc}（按 F 或点右下角法宝键施展，可击打小动物获皮毛与肉）` + coatText;
  } else {
    $("bagRelic").innerHTML = `法器：${c.start_item}（点亮木屋前「仙灯」彩蛋后觉醒神力）` + coatText;
  }
  const list = $("bagList"); list.innerHTML = "";
  if (!state.built["皮毛大衣"] && ((state.inv["兽皮"] || 0) > 0 || state.built["篝火"])) {
    const cost = G.costOf(state, "皮毛大衣");
    const canCoat = G.canCraft(state, "皮毛大衣");
    const cb = document.createElement("button");
    cb.className = "bi coatbtn" + (canCoat ? " use" : "");
    cb.innerHTML = `<div class="g" style="background:#a87442">衣</div><b>制作皮毛大衣</b><small>兽皮 ${state.inv["兽皮"] || 0}/${cost["兽皮"]} · 麻 ${state.inv["麻"] || 0}/${cost["麻"]}${canCoat ? " · 点我缝制" : ""}</small>`;
    cb.onclick = () => {
      if (!state.built["篝火"]) { sfx.deny(); toast("需要先在营地生起篝火才能缝制大衣"); return; }
      const r = G.craft(state, "皮毛大衣");
      if (r.ok) {
        sfx.magic();
        bigTag("皮毛大衣做好了！", "暖烘烘的仙衣上身，体力与饱食消耗大幅减缓");
        save(); renderBag(); updateHUD();
      } else { sfx.deny(); toast("制作皮毛大衣还差：" + lackText(G.remainingCost(state, "皮毛大衣"))); }
    };
    list.appendChild(cb);
  }
  const entries = Object.entries(state.inv).sort((a, b) => G.CATS.indexOf((G.ITEMS[a[0]] || {}).cat) - G.CATS.indexOf((G.ITEMS[b[0]] || {}).cat));
  if (!entries.length && !list.children.length) list.innerHTML = '<div class="empty">还是空的。去点发光的东西采集吧。</div>';
  let lastCat = null;
  for (const [name, n] of entries) {
    const cat = (G.ITEMS[name] || {}).cat || "其他";
    if (cat !== lastCat) { const h = document.createElement("div"); h.className = "bagcat"; h.textContent = cat; list.appendChild(h); lastCat = cat; }
    const it = G.ITEMS[name] || {};
    const edible = it.hunger || it.thirst;
    const b = document.createElement("button"); b.className = "bi" + (edible && !it.cook ? " use" : "");
    const hint = edible ? (it.cook ? " · 篝火烤熟" : it.thirst && !it.hunger ? ` · 解渴+${it.thirst}` : ` · 饱食+${it.hunger}`) : "";
    b.innerHTML = badge(name) + `${name} <em>×${n}</em><small>${it.cat || ""}${hint}</small>`;
    let clickTimer = null;
    b.onclick = () => {
      if (clickTimer) {
        clearTimeout(clickTimer);
        clickTimer = null;
        // 双击丢弃 ×1
        if (G.removeItem(state, name, 1)) {
          sfx.click();
          toast(`丢弃了 ${name} ×1`);
          save();
          renderBag();
          updateHUD();
        }
        return;
      }
      clickTimer = setTimeout(() => {
        clickTimer = null;
        if (!edible) { toast(name + "：" + (G.ITEMS[name]?.desc || "留着生火、盖房用（双击可丢弃）")); return; }
        const r = G.consume(state, name);
        if (r.ok) { sfx.got(); toast((it.thirst && !it.hunger ? "喝了" : "吃了") + name); save(); } else { sfx.deny(); toast(r.reason); }
        renderBag(); updateHUD();
      }, 240);
    };
    list.appendChild(b);
  }
}
function openBag() { renderBag(); show("bag", true); sfx.click(); }
$("btnBag").onclick = () => ($("bag").hidden ? openBag() : show("bag", false));
document.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => { show(b.dataset.close, false); }));
$("btnSound").onclick = () => { setMuted(!isMuted()); $("btnSound").classList.toggle("off", isMuted()); };
$("btnMusic").onclick = () => { initAudio(); setMusicMuted(!isMusicMuted()); $("btnMusic").classList.toggle("off", isMusicMuted()); toast(isMusicMuted() ? "已关闭背景古筝乐" : "已开启国风背景乐"); };
$("btnQ").onclick = () => {
  const order = ["fast", "low", "medium", "high"], names = { fast: "极速", low: "流畅", medium: "均衡", high: "精细" };
  const nq = order[(order.indexOf(quality) + 1) % order.length];
  save(); storage.set(QKEY, nq); toast("画质换成「" + names[nq] + "」，重新载入……"); setTimeout(() => location.reload(), 500);
};

// 世界坐标 -> 屏幕
const v3 = new THREE.Vector3();
function toScreen(x, y, z) { v3.set(x, y, z).project(camera); return { x: (v3.x * 0.5 + 0.5) * innerWidth, y: (-v3.y * 0.5 + 0.5) * innerHeight, vis: v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 }; }

function flyItem(node, name, n) {
  const from = toScreen(node.x, node.y + 1, node.z);
  const bag = $("btnBag").getBoundingClientRect();
  const to = { x: bag.left + bag.width / 2, y: bag.top + bag.height / 2 };
  const it = G.ITEMS[name];
  const sp = document.createElement("div"); sp.className = "flyburst"; sp.style.left = from.x + "px"; sp.style.top = from.y + "px"; sp.style.setProperty("--c", it.color); $("fly").appendChild(sp);
  sp.animate([{ transform: "translate(-50%,-50%) scale(.2)", opacity: 1 }, { transform: "translate(-50%,-50%) scale(1.6)", opacity: 0 }], { duration: 600, easing: "ease-out" }).onfinish = () => sp.remove();
  const ft = document.createElement("div"); ft.className = "floattxt"; ft.textContent = `+${n} ${name}`; ft.style.left = from.x + "px"; ft.style.top = from.y - 30 + "px"; $("fly").appendChild(ft);
  ft.animate([{ transform: "translate(-50%,0)", opacity: 1 }, { transform: "translate(-50%,-50px)", opacity: 0 }], { duration: 1300, easing: "ease-out" }).onfinish = () => ft.remove();
  for (let i = 0; i < Math.min(n, 4); i++) {
    const d = document.createElement("div"); d.className = "flyicon"; d.style.background = it.color; d.textContent = it.glyph; $("fly").appendChild(d);
    const mid = { x: (from.x + to.x) / 2 + (Math.random() - 0.5) * 60, y: Math.min(from.y, to.y) - 120 };
    const kf = [];
    for (let s = 0; s <= 12; s++) { const t = s / 12; const x = (1 - t) * (1 - t) * from.x + 2 * (1 - t) * t * mid.x + t * t * to.x; const y = (1 - t) * (1 - t) * from.y + 2 * (1 - t) * t * mid.y + t * t * to.y; kf.push({ left: x + "px", top: y + "px", transform: `scale(${1.2 - t * 0.5})`, opacity: t > 0.92 ? 0 : 1 }); }
    d.animate(kf, { duration: 750, delay: i * 90, easing: "cubic-bezier(.4,0,.6,1)", fill: "both" }).onfinish = () => { d.remove(); if (i === 0) { $("btnBag").classList.remove("bump"); void $("btnBag").offsetWidth; $("btnBag").classList.add("bump"); sfx.got(); updateHUD(); } };
  }
}

// 世界里的标签（采集点 / 营地）
const labelPool = [];
function setLabels(list) {
  while (labelPool.length < list.length) { const d = document.createElement("div"); d.className = "wlabel"; $("labels").appendChild(d); labelPool.push(d); }
  labelPool.forEach((d, i) => {
    const L = list[i];
    if (!L) { d.style.display = "none"; return; }
    const s = toScreen(L.x, L.y, L.z);
    if (!s.vis) { d.style.display = "none"; return; }
    d.style.display = "block"; d.className = "wlabel" + (L.camp ? " camp" : "") + (L.cls ? " " + L.cls : ""); d.textContent = L.text;
    const lx = Math.max(56, Math.min(innerWidth - 56, s.x));
    const ly = Math.max(82, Math.min(innerHeight - 96, s.y));
    d.style.left = lx + "px"; d.style.top = ly + "px";
  });
}

// ---------- 操作 ----------
const keys = {};
addEventListener("keydown", (e) => {
  if (e.repeat && (e.code === "KeyE" || e.code === "Space")) return;
  keys[e.code] = true;
  if (cam.mode !== "play") return;
  if (e.code === "Escape") { show("bag", false); show("help", false); show("bigmap", false); }
  if (e.code === "KeyB" || e.code === "KeyI" || e.code === "Tab") { e.preventDefault(); $("bag").hidden ? openBag() : show("bag", false); }
  if (e.code === "KeyE" || e.code === "Space") { e.preventDefault(); interactNearest(); }
  if (e.code === "KeyF" || e.code === "KeyQ") { e.preventDefault(); treasures.cast(state, player, nodes, animals); }
  if (e.code === "KeyJ") { e.preventDefault(); treasures.slash(state, player, animals); }
  if (e.code === "KeyH") show("help", $("help").hidden);
  if (e.code === "KeyM") { $("bigmap").hidden ? openBigMap() : show("bigmap", false); }
});
addEventListener("keyup", (e) => { keys[e.code] = false; });
addEventListener("blur", () => { for (const k in keys) keys[k] = false; });

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function setNDC(cx, cy) { ndc.set((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); }
function pickNode() {
  const hits = ray.intersectObjects([...nodes.pickables, campHit, ...siteHits], false);
  for (const h of hits) { if (h.object.userData.camp) return { camp: true }; if (h.object.userData.site && siteOpen(h.object.userData.site)) return { site: h.object.userData.site }; const n = h.object.userData.node; if (n && n.alive && !n.cool) return { node: n }; }
  return null;
}
function pickGround() {
  // 沿视线步进，和解析高度场求交
  const o = ray.ray.origin, d = ray.ray.direction;
  let prev = 0;
  for (let t = 0.5; t < 160; t += 0.3) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    const g = Math.max(groundHeightAt(x, z), -0.3);
    if (y <= g) {
      let a = prev, b = t;
      for (let i = 0; i < 8; i++) { const m = (a + b) / 2; const yy = o.y + d.y * m, xx = o.x + d.x * m, zz = o.z + d.z * m; if (yy <= Math.max(groundHeightAt(xx, zz), -0.3)) b = m; else a = m; }
      return new THREE.Vector3(o.x + d.x * b, 0, o.z + d.z * b);
    }
    prev = t;
  }
  return null;
}
function planPath(gx, gz, stop = 0.2) {
  const pts = nav.route(player, { x: gx, z: gz }, stop);
  player.path = Array.isArray(pts) && pts.length ? pts : [];
}
function moveTo(p, silent) {
  let x = p.x, z = p.z;
  if (!walkable(x, z)) { // 往回找最近可走的地方
    const dx = x - player.x, dz = z - player.z, L = Math.hypot(dx, dz);
    let ok = false;
    for (let k = 1; k <= 20 && L > 0.1; k++) { x = p.x - dx / L * k * 0.5; z = p.z - dz / L * k * 0.5; if (walkable(x, z)) { ok = true; break; } }
    if (!ok) { if (!silent) toast("那边过不去"); return; }
  }
  player.target = { x, z }; player.task = null;
  planPath(x, z, 0.2);
  clickMark.position.set(x, Math.max(groundHeightAt(x, z), 0) + 0.05, z); clickMark.material.opacity = 0.9; clickMark.scale.setScalar(1.4);
}
function goGather(n) { player.task = { node: n }; player.target = null; planPath(n.x, n.z, n.r + 0.55); }
function goCamp() { player.task = { camp: true }; player.target = null; planPath(world.camp.x, world.camp.z, 1.9); }
function goSite(name) {
  player.task = { site: name }; player.target = null;
  const sp = sitePos(name), stop = name === "木屋" ? 4.0 : name === "仙灯" ? 1.4 : 2.8;
  planPath(sp.x, sp.z, stop);
}
function interactNearest() {
  if (player.busy) return;
  const qi = quest.nearestInteract(state, player.x, player.z);
  if (qi) {
    if (qi.kind === "rescue") { quest.rescueCaptive(state, qi.cap); return; }
    if (qi.kind === "build_ship") {
      const res = G.contribute(state, "仙舟");
      if (!res.ok) { sfx.deny(); toast(res.reason || "材料不够（需松木、麻、雷木）"); return; }
      sfx.build();
      if (res.done) quest.onShipBuilt(state);
      else { toast("已投料造仙舟：" + Object.entries(res.put).map(([k, n]) => k + "×" + n).join("、")); updateHUD(); save(); }
      return;
    }
    if (qi.kind === "sail") { quest.startSailing(state, player); return; }
  }
  const n = nodes.nearest(player.x, player.z, 3.5);
  const dc = Math.hypot(player.x - world.camp.x, player.z - world.camp.z);
  if (dc < 3 && (!n || dc < Math.hypot(n.x - player.x, n.z - player.z))) { campAction(true); return; }
  const st = nearSite();
  if (st && (!n || st.d < Math.hypot(n.x - player.x, n.z - player.z))) { siteAction(st.name, true); return; }
  if (n) goGather(n); else toast("附近没有能采的，找找发光的东西");
}

const ptr = { id: null, sx: 0, sy: 0, lx: 0, ly: 0, t0: 0, drag: false, hold: false };
canvas.addEventListener("pointerdown", (e) => {
  initAudio();
  if (cam.mode !== "play" || ptr.id !== null) return;
  ptr.id = e.pointerId; ptr.sx = ptr.lx = e.clientX; ptr.sy = ptr.ly = e.clientY; ptr.t0 = performance.now(); ptr.drag = false; ptr.hold = false;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (cam.mode !== "play") return;
  if (e.pointerId === ptr.id) {
    const dx = e.clientX - ptr.lx, dy = e.clientY - ptr.ly; ptr.lx = e.clientX; ptr.ly = e.clientY;
    if (!ptr.hold && !ptr.drag && Math.hypot(e.clientX - ptr.sx, e.clientY - ptr.sy) > 9) ptr.drag = true;
    if (ptr.drag) { cam.yaw -= dx * 0.006; cam.pitch = THREE.MathUtils.clamp(cam.pitch + dy * 0.003, 0.12, 0.85); cam.manual = 2.2; }
  } else if (e.pointerType === "mouse") hoverAt(e.clientX, e.clientY);
});
const endPtr = (e) => {
  if (e.pointerId !== ptr.id) return;
  if (!ptr.drag && !ptr.hold) tapAt(e.clientX, e.clientY);
  ptr.id = null; ptr.hold = false;
};
canvas.addEventListener("pointerup", endPtr);
canvas.addEventListener("pointercancel", (e) => { if (e.pointerId === ptr.id) ptr.id = null; });
canvas.addEventListener("wheel", (e) => { if (cam.mode === "play") cam.dist = THREE.MathUtils.clamp(cam.dist + e.deltaY * 0.004, 3.6, 9); }, { passive: true });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch" && !joyEnabled) { joyEnabled = true; if (cam.mode === "play") showJoy(true); } });

// ---------- 手机虚拟摇杆（左下）+「采」键（右下）----------
// 左手按住摇杆走；右手在画面上拖动转镜头。两只手指各管各的（各自 pointerId + pointer capture）。
const joy = { id: null, x: 0, y: 0, mag: 0, fwd: 0, cx: 0, cy: 0, R: 50 };
const joyEl = $("joy"), joyBase = joyEl.querySelector(".joy-base"), joyKnob = joyEl.querySelector(".joy-knob");
function showJoy(on) { joyEl.hidden = !on; $("btnUse").hidden = !on; if (!on) joyRelease(); }
function joyMove(cx, cy) {
  const v = joyVector(cx - joy.cx, cy - joy.cy, joy.R);
  joyKnob.style.transform = `translate(${v.knobX.toFixed(1)}px, ${v.knobY.toFixed(1)}px)`;
  joy.mag = v.mag; joy.x = v.x; joy.y = v.y; joy.fwd = Math.max(0, -joy.y);
  joyEl.classList.toggle("run", joy.mag > JOY_RUN);
}
function joyRelease() { joy.id = null; joy.x = joy.y = joy.mag = joy.fwd = 0; joyKnob.style.transform = ""; joyEl.classList.remove("active", "run"); }
joyEl.addEventListener("pointerdown", (e) => {
  e.preventDefault(); e.stopPropagation(); initAudio();
  if (cam.mode !== "play" || joy.id !== null) return;
  joy.id = e.pointerId; try { joyEl.setPointerCapture(e.pointerId); } catch {}
  const r = joyBase.getBoundingClientRect(); joy.cx = r.left + r.width / 2; joy.cy = r.top + r.height / 2; joy.R = r.width / 2 - 4;
  joyEl.classList.add("active"); joyMove(e.clientX, e.clientY);
  if (!$("help").hidden) show("help", false);
});
joyEl.addEventListener("pointermove", (e) => { if (e.pointerId === joy.id) { e.preventDefault(); joyMove(e.clientX, e.clientY); } });
const joyEnd = (e) => { if (e.pointerId === joy.id) joyRelease(); };
joyEl.addEventListener("pointerup", joyEnd); joyEl.addEventListener("pointercancel", joyEnd); joyEl.addEventListener("lostpointercapture", joyEnd);
joyEl.addEventListener("contextmenu", (e) => e.preventDefault());
$("btnUse").addEventListener("pointerdown", (e) => { e.preventDefault(); initAudio(); });
$("btnUse").onclick = () => { if (cam.mode === "play") interactNearest(); };
$("btnRelic").addEventListener("pointerdown", (e) => { e.preventDefault(); initAudio(); });
$("btnRelic").onclick = () => { if (cam.mode === "play") treasures.cast(state, player, nodes, animals); };
$("btnSlash").addEventListener("pointerdown", (e) => { e.preventDefault(); initAudio(); });
$("btnSlash").onclick = () => { if (cam.mode === "play") treasures.slash(state, player, animals); };
function refreshUse() {
  if ($("btnUse").hidden) return;
  const b = $("btnUse");
  const n = nodes.nearest(player.x, player.z, 2.6);
  const dc = Math.hypot(player.x - world.camp.x, player.z - world.camp.z);
  let txt = "采", ready = false;
  const st = nearSite();
  if (dc < 3 && !world.camp.lit && (!n || dc < Math.hypot(n.x - player.x, n.z - player.z))) { txt = "火"; ready = true; }
  else if (st && (!n || st.d < Math.hypot(n.x - player.x, n.z - player.z))) { txt = st.name === "仙灯" ? "点" : "盖"; ready = true; }
  else if (n) { txt = G.NODES[n.type].verb; ready = true; }
  if (b.textContent !== txt) b.textContent = txt;
  b.classList.toggle("ready", ready && !player.busy);
}

function tapAt(x, y) {
  if (!$("help").hidden) show("help", false); // 一动手就收起说明，不挡人
  if (player.busy) return;
  setNDC(x, y);
  const hit = pickNode();
  if (hit?.node) { goGather(hit.node); sfx.click(); return; }
  if (hit?.camp) { goCamp(); sfx.click(); return; }
  if (hit?.site) { goSite(hit.site); sfx.click(); return; }
  const g = pickGround(); if (g) moveTo(g);
}
let hovered = null, lastHover = 0;
function hoverAt(x, y) {
  const now = performance.now(); if (now - lastHover < 50) return; lastHover = now;
  setNDC(x, y);
  const hit = pickNode();
  hovered = hit?.node || (hit?.camp ? "camp" : hit?.site ? "site:" + hit.site : null);
  canvas.style.cursor = hit ? "pointer" : "default";
}

// ---------- 营地 ----------
const lackText = (rem) => Object.entries(rem).filter(([k, n]) => n > 0).map(([k, n]) => `${k} ${Math.min(n, state.inv[k] || 0)}/${n}`).join("，");
function campAction(fromKey) {
  if (!world.camp.lit) {
    if (G.canCraft(state, "篝火")) {
      G.craft(state, "篝火"); world.lightCamp(); sfx.fire(); player.char.play("pick", 1.2);
      const cp = new THREE.Vector3(world.camp.x, heightAt(world.camp.x, world.camp.z) + 0.5, world.camp.z);
      puff(cp, 0xffb060, 22, 0.8, 2.2, 0.55, 1.4, true); puff(cp, 0xffe0a0, 10, 1.6, 0.5, 0.35, 1.0, true);
      burstRing(cp.x, cp.y - 0.5, cp.z, 0xffa040, 2.2); shakeT = 0.25;
      bigTag("篝火生起来了", "营地有了火，夜里不怕黑。蟹和鱼可以在这儿烤熟。");
      save(); updateHUD();
    } else {
      toast("生篝火还差：" + lackText(G.costOf(state, "篝火"))); if (fromKey) sfx.deny();
    }
  }
}
// 建筑位：简易棚、木屋、仙灯
function siteOpen(name) { const r = G.RECIPES[name]; return !state?.built[name] && (!r.req || state.built[r.req]); }
function sitePos(name) { return name === "仙灯" ? { x: world.xianLamp.x, z: world.xianLamp.z } : SITES[name]; }
function nearSite(maxD) {
  if (!state) return null;
  let best = null;
  for (const name of ["简易棚", "木屋", "仙灯"]) {
    if (!siteOpen(name)) continue;
    const p = sitePos(name), d = Math.hypot(player.x - p.x, player.z - p.z);
    const lim = maxD || (name === "木屋" ? 5 : name === "仙灯" ? 2.2 : 3.8);
    if (d < lim && (!best || d < best.d)) best = { name, d };
  }
  return best;
}
function siteAction(name, fromKey) {
  if (!siteOpen(name)) { const r = G.RECIPES[name]; if (r.req && !state.built[r.req]) toast("要先盖好" + r.req); return; }
  if (name === "仙灯") {
    if (!G.canCraft(state, "仙灯")) { toast("点仙灯还差：" + lackText(G.costOf(state, "仙灯"))); if (fromKey) sfx.deny(); return; }
  }
  const r = G.contribute(state, name);
  if (!r.ok) { toast(`${name}还差：${lackText(G.remainingCost(state, name))}`); if (fromKey) sfx.deny(); return; }
  player.char.play("chop", 1.0); sfx.chop();
  const sp = sitePos(name), y = heightAt(sp.x, sp.z);
  puff(new THREE.Vector3(sp.x, y + 1, sp.z), 0xd8c8a0, 12, 1.4, 0.8, 0.6, 1.0);
  const put = Object.entries(r.put).map(([k, n]) => `${k}×${n}`).join(" ");
  if (r.done) {
    world.setBuilt(name, true); shakeT = 0.4; sfx.fire();
    burstRing(sp.x, y, sp.z, 0xffd36a, name === "木屋" ? 6 : 4);
    puff(new THREE.Vector3(sp.x, y + 2, sp.z), 0xffe6a0, 30, 2.4, 1.6, 0.5, 1.6, true);
    if (name === "木屋") setTimeout(victory, 1300);
    else if (name === "仙灯") {
      const tr = G.treasureOf(state);
      sfx.awaken();
      bigTag("仙灯亮了 · 法宝觉醒！", tr ? `${state.character}的「${tr.name}」重焕神光！按 J 三连挥砍 / 按 F 施展法宝` : "玉石的光照着小木屋，八仙的神力回来了！");
      puff(new THREE.Vector3(sp.x, y + 2.2, sp.z), 0x8ff0c8, 36, 1.4, 2.2, 0.55, 2.2, true);
    }
    else bigTag(name + "盖好了", name === "简易棚" ? "下雨天、夜里可以躲在棚下歇着。下一步：盖木屋！" : "");
  } else {
    toast(`放下了 ${put}。${name}还差：${lackText(G.remainingCost(state, name))}`, 3000);
    world.setSiteProgress(name, G.buildProgress(state, name));
  }
  save(); updateHUD();
}
// 胜利：木屋落成 / 八仙过海
function victory(mode = "cabin") {
  const v = $("victory"); if (!v) return;
  if (mode === "ship") {
    $("vicSeal").textContent = "天庭";
    $("vicTitle").textContent = "八仙过海 · 抵达天庭！";
    $("vicDesc").innerHTML = "力克二郎神、救出七仙、击溃三批海上强盗，<br>八仙乘大仙舟凯旋天庭，游戏圆满通关！";
  } else {
    $("vicSeal").textContent = "安家";
    $("vicTitle").textContent = "小木屋盖好啦！";
    $("vicDesc").innerHTML = "八仙在荒岛上有了自己的家。<br>海风暖暖的，篝火噼啪响，今晚可以睡个好觉了。";
  }
  $("vicStats").innerHTML = `第 <b>${state.day}</b> 天 · 采了 <b>${state.stats2?.gathered || 0}</b> 件东西 · 已救仙友 <b>${(state.rescued || []).length}/7</b>`;
  v.hidden = false; v.classList.remove("on"); void v.offsetWidth; v.classList.add("on"); sfx.got();
  const box = $("vicPetals"); box.innerHTML = "";
  for (let i = 0; i < 26; i++) { const d = document.createElement("i"); d.style.left = Math.random() * 100 + "%"; d.style.animationDelay = (Math.random() * 3).toFixed(2) + "s"; d.style.animationDuration = (4 + Math.random() * 3).toFixed(2) + "s"; box.appendChild(d); }
}
let sleeping = false;
function doSleepToDawn() {
  if (sleeping || faint) return;
  const r = G.sleepToDawn(state);
  if (!r.ok) { sfx.deny(); toast(r.reason); return; }
  sleeping = true; player.resting = false; player.target = null; player.task = null; player.path = [];
  sfx.flute();
  const f = $("fade"); f.classList.add("dark", "on");
  setTimeout(() => {
    f.classList.remove("on"); setTimeout(() => f.classList.remove("dark"), 600);
    bigTag(`第${state.day}天 · 晨曦`, "睡了个好觉，体力全满，精神抖擞！");
    save(); updateHUD(); sleeping = false;
  }, 900);
}
function refreshActions() {
  const a1 = $("btnAct"), a2 = $("btnAct2"), a3 = $("btnAct3");
  if (a3) a3.hidden = true;
  const qi = quest.nearestInteract(state, player.x, player.z);
  if (qi) {
    a1.hidden = false; a1.disabled = false; a2.hidden = true;
    if (qi.kind === "rescue") {
      a1.textContent = qi.label;
      a1.onclick = () => quest.rescueCaptive(state, qi.cap);
    } else if (qi.kind === "build_ship") {
      const pct = Math.round(G.buildProgress(state, "仙舟") * 100);
      a1.textContent = `造仙舟 ${pct}%（投材料）`;
      a1.onclick = () => {
        const res = G.contribute(state, "仙舟");
        if (!res.ok) { sfx.deny(); toast(res.reason || "材料不够（需松木、麻、雷木）"); return; }
        sfx.build();
        if (res.done) quest.onShipBuilt(state);
        else { toast("已投料造仙舟：" + Object.entries(res.put).map(([k, n]) => k + "×" + n).join("、")); updateHUD(); save(); }
      };
    } else if (qi.kind === "sail") {
      a1.textContent = "登船 · 扬帆前往天庭！";
      a1.onclick = () => quest.startSailing(state, player);
    }
    return;
  }
  const nearCamp = Math.hypot(player.x - world.camp.x, player.z - world.camp.z) < 3.2;
  const st = nearSite();
  const shed = state.built["简易棚"] && Math.hypot(player.x - SITES["简易棚"].x, player.z - SITES["简易棚"].z) < 2.6;
  const lm = atmosphere.nearestLandmark(player.x, player.z);
  if (lm && !nearCamp && !st) {
    a1.hidden = false; a1.disabled = false; a2.hidden = true;
    if (lm.id === "pavilion") {
      a1.textContent = player.resting ? "起身离开凉亭" : "亭中赏花歇息";
      a1.onclick = () => {
        player.resting = !player.resting;
        if (player.resting) {
          sfx.flute();
          puff(new THREE.Vector3(lm.x, heightAt(lm.x, lm.z) + 2.2, lm.z), 0xffb8cc, 18, 2.2, 0.6, 0.35, 1.6);
          toast("在桃林赏花亭品茶小憩，体力恢复飞快！");
        } else toast("起身继续探索");
      };
    } else if (lm.id === "shrine") {
      a1.textContent = "参悟山腰仙碑";
      a1.onclick = () => {
        sfx.awaken();
        state.stats.stamina = 100; G.clampStats(state);
        treasures.speedBoost = Math.max(treasures.speedBoost, 12);
        burstRing(lm.x, heightAt(lm.x, lm.z), lm.z, 0x74f0c0, 3.6);
        puff(new THREE.Vector3(lm.x, heightAt(lm.x, lm.z) + 2.2, lm.z), 0x8ff4cc, 28, 1.6, 2.0, 0.45, 1.6, true);
        bigTag("参悟仙碑", "灵气灌顶，体力全满并获得 12 秒轻身疾行！");
        save(); updateHUD();
      };
    }
    return;
  }
  if (st && !nearCamp) {
    a1.hidden = false; a1.disabled = false; a2.hidden = true;
    if (st.name === "仙灯") { a1.textContent = "点亮仙灯（" + lackText(G.costOf(state, "仙灯")) + "）"; a1.disabled = !G.canCraft(state, "仙灯"); }
    else { const pct = Math.round(G.buildProgress(state, st.name) * 100); a1.textContent = `盖${st.name} ${pct}%（放材料）`; }
    a1.onclick = () => siteAction(st.name, true);
    return;
  }
  const hasBed = !!(state.built["简易棚"] || state.built["木屋"]);
  if (shed && !nearCamp) {
    a1.hidden = true; a2.hidden = false; a2.textContent = player.resting ? "起身" : "棚下歇一会";
    a2.onclick = () => { player.resting = !player.resting; toast(player.resting ? "在棚下歇着，体力回得快" : "起来干活"); };
    if (a3 && hasBed) { a3.hidden = false; a3.disabled = sleeping; a3.textContent = "睡到天亮"; a3.onclick = doSleepToDawn; }
    return;
  }
  if (!nearCamp) { a1.hidden = a2.hidden = true; return; }
  if (!world.camp.lit) {
    const cost = G.costOf(state, "篝火");
    a1.hidden = false; a1.textContent = `生篝火（枝${state.inv["枯枝"] || 0}/${cost["枯枝"]} 石${state.inv["碎石"] || 0}/${cost["碎石"]}）`;
    a1.disabled = !G.canCraft(state, "篝火"); a1.onclick = () => campAction(true);
    a2.hidden = true;
  } else {
    const raw = G.RAW_MEATS.find((k) => state.inv[k] > 0) || null;
    const canCoat = !state.built["皮毛大衣"] && G.canCraft(state, "皮毛大衣");
    if (raw) {
      const cookedName = "烤" + raw, cooked = G.ITEMS[cookedName], rawN = state.inv[raw] || 0;
      a1.hidden = false; a1.disabled = false;
      a1.textContent = rawN > 1 ? `全烤${raw} ×${rawN}（饱食+${cooked?.hunger || 30}）` : `烤${raw} ×1（饱食+${cooked?.hunger || 30}）`;
      a1.onclick = () => {
        const res = rawN > 1 ? G.craftAll(state, cookedName) : G.craft(state, cookedName);
        if (res.ok) {
          const gotN = (res.got && res.got[cookedName]) || res.count || 1;
          sfx.sizzle(); puff(new THREE.Vector3(world.camp.x, heightAt(world.camp.x, world.camp.z) + 0.8, world.camp.z), 0xffc070, 12, 0.45, 1.4, 0.4, 1, true);
          toast(`烤好了 ${cookedName} ×${gotN}（饱食+${cooked?.hunger || 30}），去行囊里吃！`); save(); updateHUD();
        }
      };
    } else if (canCoat) {
      a1.hidden = false; a1.disabled = false; a1.textContent = "缝制皮毛大衣";
      a1.onclick = () => { if (G.craft(state, "皮毛大衣").ok) { sfx.magic(); bigTag("皮毛大衣做好了！", "暖烘烘的仙衣上身，体力与饱食消耗大幅减缓"); save(); updateHUD(); } };
    } else {
      a1.hidden = true;
    }
    a2.hidden = false; a2.textContent = player.resting ? "起身" : "烤火歇一会";
    a2.onclick = () => { player.resting = !player.resting; toast(player.resting ? "坐在火边歇着，体力回得快" : "起来干活"); };
    if (a3 && hasBed) { a3.hidden = false; a3.disabled = sleeping; a3.textContent = "睡到天亮"; a3.onclick = doSleepToDawn; }
  }
}

// ---------- 采集 ----------
function startGather(n) {
  const def = G.NODES[n.type];
  if (state.stats.stamina < def.stamina) { toast("太累了，先吃点东西或到篝火边歇歇"); sfx.deny(); return; }
  let dur = def.time;
  if (def.action === "chop") dur /= G.bonusOf(state, "chop_wood");
  if (n.type === "松木") dur = Math.max(1.2, dur);
  player.busy = dur; player.busyNode = n;
  player.h = Math.atan2(n.x - player.x, n.z - player.z);
  player.char.play(def.action, dur);
  if (def.action !== "chop") sfx.pick();
}
function finishGather(n) {
  const r = G.gather(state, n.type);
  if (!r.ok) { toast(r.reason); sfx.deny(); return; }
  nodes.harvest(n);
  flyItem(n, n.type, r.got);
  const col = new THREE.Color(G.ITEMS[n.type].color);
  puff(new THREE.Vector3(n.x, n.y + 0.4, n.z), col, 10, 1.0, 1.8, 0.32, 0.8, true);
  puff(new THREE.Vector3(n.x, n.y + 0.6, n.z), 0xfff2c0, 6, 0.5, 2.2, 0.18, 0.9, true);
  burstRing(n.x, n.y, n.z, 0xffe08a, n.tree ? 2 : 1.2);
  if (n.type === "鱼") puff(new THREE.Vector3(n.x, n.y + 0.1, n.z), 0xe8fbff, 14, 1.2, 1.6, 0.3, 0.8);
  if (n.type === "松木") { toast("树倒了！过一会儿会再长出来"); shakeT = 0.35; puff(new THREE.Vector3(n.x, n.y + 0.2, n.z), 0xd8c8a0, 16, 2.2, 0.6, 0.9, 1.4); puff(new THREE.Vector3(n.x, n.y + 2.5, n.z), 0x6f9a4a, 14, 1.8, -0.2, 0.35, 1.6); }
  if (r.full) toast("背包快满了");
  firstTimeHints(n.type);
  save();
}
const seenHint = {};
// 新物资第一次拿到时的提示
function firstTimeHints(type) {
  if (seenHint[type]) return; seenHint[type] = 1;
  const tips = { "枯枝": "枯枝可以生火。凑够 4 根和 2 块碎石去营地生篝火。", "蟹": "蟹是生的，生了篝火后烤熟再吃。", "鱼": "鱼也要在篝火边烤熟再吃。", "清泉": "口渴了就打开行囊喝清泉。", "松木": "松木是盖棚子、木屋的主料。", "野果": "野果能直接吃，又解饿又解渴。", "青石": "青石给木屋打地基。", "铁": "铁可以打成钉子，盖木屋要用。", "玉石": "玉石亮晶晶的，和丹砂、雷木、铜一起能做仙灯。", "雷木": "被雷劈过的木头，做仙灯要用。" };
  if (tips[type]) setTimeout(() => toast(tips[type], 3200), 900);
}

// ---------- 移动 ----------
let stepSide = 0, lastZone = null, faint = false;
function collide(x, z) {
  for (const o of world.obstaclesNear(x, z)) {
    if (o.box) { // 房子：转到房子自己的坐标里推出去
      const c = Math.cos(o.ry), sn = Math.sin(o.ry), dx = x - o.x, dz = z - o.z;
      let lx = dx * c - dz * sn, lz = dx * sn + dz * c; const hw = o.hw + 0.3, hd = o.hd + 0.3;
      if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
        if (hw - Math.abs(lx) < hd - Math.abs(lz)) lx = Math.sign(lx || 1) * hw; else lz = Math.sign(lz || 1) * hd;
        x = o.x + lx * c + lz * sn; z = o.z - lx * sn + lz * c;
      }
      continue;
    }
    if (!o.r) continue;
    const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), m = o.r + 0.3;
    if (d < m && d > 1e-4) { x = o.x + dx / d * m; z = o.z + dz / d * m; }
  }
  return [x, z];
}
function updatePlayer(dt) {
  const c = player.char;
  let moveDir = null, speed = 0;
  const run = keys.ShiftLeft || keys.ShiftRight;
  // 键盘：W/S 前后，A/D 转身（镜头一直在背后）
  const kf = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const kt = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
  if (sleeping) { player.speed = 0; c.update(dt, 0, false); return; }
  if (player.busy) {
    player.busy -= dt;
    nodes.shake(player.busyNode, performance.now() / 1000);
    if (c.action?.hitPulse && !player._hit) {
      sfx.chop(); player._hit = true; const bn = player.busyNode;
      const metal = bn.type === "铜" || bn.type === "铁" || bn.type === "玉石";
      puff(new THREE.Vector3(bn.x, bn.y + (bn.tree ? 1 : 0.4), bn.z), metal ? 0xfff0b0 : 0xc8a878, 8, 1.1, 1.0, metal ? 0.16 : 0.22, 0.6, metal);
      if (bn.tree || metal) { shakeT = Math.max(shakeT, 0.14); hitstopT = Math.max(hitstopT, 0.032); }
    }
    if (!c.action?.hitPulse) player._hit = false;
    if (player.busy <= 0) { player.busy = 0; finishGather(player.busyNode); }
  } else if (kf || kt) {
    if (!$("help").hidden) show("help", false);
    player.target = null; player.task = null; player.path = []; player.resting = false;
    player.h += kt * dt * 2.4;
    if (kf) { moveDir = fwd(player.h).multiplyScalar(kf); speed = kf > 0 ? (run ? 5.4 : 3.4) : 1.8; }
    cam.manual = Math.min(cam.manual, 0.3);
  } else if (joy.mag > 0) {
    // 摇杆：方向相对镜头。推上=往镜头前方走，左右=横着走（人转过去），松手就停；推满=跑
    if (!$("help").hidden) show("help", false);
    player.target = null; player.task = null; player.path = []; player.resting = false;
    const [mx, mz] = joyWorldDir(cam.yaw, joy.x, joy.y);
    player.h += angDiff(player.h, Math.atan2(mx, mz)) * Math.min(1, dt * 12);
    moveDir = new THREE.Vector3(mx, 0, mz); speed = joySpeed(joy.mag);
  } else {
    let goal = player.target;
    if (player.task?.node) {
      const n = player.task.node;
      if (!n.alive || n.cool) { player.task = null; player.path = []; }
      else {
        const d = Math.hypot(n.x - player.x, n.z - player.z);
        if (d < n.r + 0.75) { player.task = null; player.path = []; startGather(n); }
        else goal = { x: n.x, z: n.z, stop: n.r + 0.6 };
      }
    } else if (player.task?.site) {
      const name = player.task.site, sp = sitePos(name), d = Math.hypot(sp.x - player.x, sp.z - player.z);
      const stop = name === "木屋" ? 4.2 : name === "仙灯" ? 1.5 : 3;
      if (d < stop + 0.3) { player.task = null; player.path = []; player.h = Math.atan2(sp.x - player.x, sp.z - player.z); siteAction(name, false); }
      else goal = { x: sp.x, z: sp.z, stop };
    } else if (player.task?.camp) {
      const d = Math.hypot(world.camp.x - player.x, world.camp.z - player.z);
      if (d < 2.2) { player.task = null; player.path = []; player.h = Math.atan2(world.camp.x - player.x, world.camp.z - player.z); refreshActions(); campAction(false); }
      else goal = { x: world.camp.x, z: world.camp.z, stop: 2 };
    }
    // 按住地面一直走
    if (!joyEnabled && ptr.id !== null && !ptr.drag && cam.mode === "play" && performance.now() - ptr.t0 > 260 && !player.task) {
      ptr.hold = true; setNDC(ptr.lx, ptr.ly); const g = pickGround(); if (g && walkable(g.x, g.z)) { player.path = []; player.target = goal = { x: g.x, z: g.z }; }
    }
    if (goal) {
      // 若有 A* 航点，沿避障折线逐点推进
      while (player.path.length > 1 && Math.hypot(player.path[0].x - player.x, player.path[0].z - player.z) < 0.42) player.path.shift();
      const steer = player.path.length ? player.path[0] : goal;
      const finalD = Math.hypot(goal.x - player.x, goal.z - player.z);
      const stepD = Math.hypot(steer.x - player.x, steer.z - player.z);
      if (finalD < (goal.stop || 0.15)) {
        if (goal === player.target) player.target = null;
        player.path = [];
      } else if (player.path.length === 1 && stepD < 0.25) {
        player.path.shift();
      } else {
        const dx = steer.x - player.x, dz = steer.z - player.z;
        const want = Math.atan2(dx, dz);
        player.h += angDiff(player.h, want) * Math.min(1, dt * 10);
        const turnOk = Math.abs(angDiff(player.h, want)) < 1.2;
        moveDir = fwd(player.h); speed = turnOk ? Math.min(run || finalD > 12 ? 4.6 : 3.4, Math.max(1.2, finalD * 3)) : 0.6;
        player.resting = false;
      }
    }
  }
  // 涉水变慢（走在拱桥桥面上不涉水！）
  const onBridge = bridgeHeightAt(player.x, player.z) !== null;
  const gh = groundHeightAt(player.x, player.z);
  const wl = waterLevelAt(player.x, player.z);
  const wading = !onBridge && (gh < -0.08 || (wl !== null && wl - gh > 0.12));
  if (wading) speed *= 0.62;
  if (treasures.speedBoost > 0) speed *= 1.55;
  if (state.stats.stamina < 5 && treasures.noFatigue <= 0) speed *= 0.6;
  if (moveDir && speed > 0) {
    let nx = player.x + moveDir.x * speed * dt, nz = player.z + moveDir.z * speed * dt;
    [nx, nz] = collide(nx, nz);
    if (walkable(nx, nz)) { player.x = nx; player.z = nz; }
    else if (walkable(nx, player.z)) player.x = nx;
    else if (walkable(player.x, nz)) player.z = nz;
    else { speed = 0; player.target = null; player.path = []; }
  } else speed = 0;
  player.speed = speed;
  // 贴地（踩在地形、拱桥桥面或凉亭石台上；涉水时踩在水底；歇息时轻坐下）
  const gy = groundHeightAt(player.x, player.z);
  player.y += (gy - player.y) * Math.min(1, dt * 16);
  const wantDrop = player.resting && speed < 0.05 ? 0.24 : 0;
  player.restDrop += (wantDrop - player.restDrop) * Math.min(1, dt * 6);
  c.root.position.set(player.x, player.y - player.restDrop, player.z);
  c.root.rotation.y = player.h;
  const prevPhase = c.phase;
  c.update(dt, speed, wading);
  // 脚步声 + 脚印（每半个步伐）
  if (Math.floor(c.phase / Math.PI) !== Math.floor(prevPhase / Math.PI) && speed > 0.3) {
    stepSide ^= 1;
    const mix = surfaceMix(player.x, player.z);
    sfx.step(mix[0] > 0.5, wading);
    if (mix[0] > 0.6 && !wading) {
      const f = fwd(player.h), side = new THREE.Vector3(f.z, 0, -f.x).multiplyScalar(stepSide ? 0.1 : -0.1);
      const fx = player.x + side.x + f.x * 0.15, fz = player.z + side.z + f.z * 0.15;
      const fp = footprints[fpIdx++ % FP]; fp.m.position.set(fx, heightAt(fx, fz) + 0.02, fz); fp.m.rotation.y = player.h; fp.life = 14; fp.m.material.opacity = 0.32;
    }
    if (wading && Math.random() < 0.6) puff(new THREE.Vector3(player.x, (wl !== null ? wl : 0) + 0.05, player.z), 0xffffff, 3, 0.5, 0.8, 0.35, 0.6);
  }
  // 区域提示
  const zone = zoneAt(player.x, player.z);
  if (zone !== lastZone) { if (lastZone) { bigTag(zone, G.ZONES[zone].desc); sfx.click(); } lastZone = zone; $("zoneTag").textContent = zone; $("zoneTag").style.setProperty("--zc", ZONE_COLORS[zone]); }
}

// ---------- 小地图、大地图、目标 ----------
const mini = $("miniMap"), bigMap = $("bigMapCv");
let mapTarget = null; // {zone, x, z}
let miniT = 0, arrowRot = 0;
function setTarget(zone) {
  if (!zone || (mapTarget && mapTarget.zone === zone)) { mapTarget = null; beacon.visible = false; toast("取消了目标"); }
  else {
    const [x, z] = ZONE_POINTS[zone]; mapTarget = { zone, x, z };
    beacon.visible = true; beacon.position.set(x, heightAt(x, z) + 20, z);
    toast(`目标：${zone}。跟着金色光柱和箭头走`);
  }
  renderBigMap();
}
function renderBigMap() {
  if ($("bigmap").hidden) return;
  const S = bigMap.width, g = bigMap.getContext("2d");
  g.clearRect(0, 0, S, S); g.fillStyle = "#2b6f8f"; g.fillRect(0, 0, S, S); g.drawImage(islandImage(), 0, 0, S, S);
  const here = zoneAt(player.x, player.z);
  for (const z of zoneList(player.x, player.z, here)) {
    const [u, v] = worldToMap(z.x, z.z, S);
    g.fillStyle = mapTarget?.zone === z.zone ? "#ffd36a" : "rgba(27,20,16,.72)"; g.strokeStyle = "#f2d38a"; g.lineWidth = 2;
    const w = g.measureText ? 0 : 0;
    g.font = `bold ${Math.round(S * 0.042)}px "STKaiti","KaiTi","Kaiti SC",serif`; const tw = g.measureText(z.zone).width + 14;
    g.beginPath(); g.roundRect ? g.roundRect(u - tw / 2, v - S * 0.03, tw, S * 0.06, 8) : g.rect(u - tw / 2, v - S * 0.03, tw, S * 0.06); g.fill(); g.stroke();
    g.fillStyle = mapTarget?.zone === z.zone ? "#1b1410" : "#fff6e0"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(z.zone, u, v + 1);
  }
  const [pu, pv] = worldToMap(player.x, player.z, S);
  g.save(); g.translate(pu, pv); g.rotate(Math.PI - player.h); g.fillStyle = "#c8281e"; g.strokeStyle = "#fff"; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(0, -14); g.lineTo(9, 9); g.lineTo(0, 4); g.lineTo(-9, 9); g.closePath(); g.fill(); g.stroke(); g.restore();
  const list = $("bigMapList"); list.innerHTML = "";
  for (const z of zoneList(player.x, player.z, here)) {
    const b = document.createElement("button"); b.className = "zrow" + (z.here ? " here" : "") + (mapTarget?.zone === z.zone ? " on" : "");
    b.innerHTML = `<i style="background:${ZONE_COLORS[z.zone]}"></i><b>${z.zone}</b><span>${z.here ? "你在这儿" : z.dir + " · " + z.near}</span>`;
    b.onclick = () => { sfx.click(); setTarget(z.zone); };
    list.appendChild(b);
  }
}
function openBigMap() { show("bigmap", true); renderBigMap(); sfx.click(); }
$("miniWrap").onclick = () => { $("bigmap").hidden ? openBigMap() : show("bigmap", false); };
bigMap.addEventListener("click", (e) => {
  const r = bigMap.getBoundingClientRect(), u = (e.clientX - r.left) / r.width * bigMap.width, v = (e.clientY - r.top) / r.height * bigMap.height;
  let best = null, bd = bigMap.width * 0.09;
  for (const z of zoneList(player.x, player.z)) { const [zu, zv] = worldToMap(z.x, z.z, bigMap.width); const d = Math.hypot(zu - u, zv - v); if (d < bd) { bd = d; best = z.zone; } }
  if (best) { sfx.click(); setTarget(best); }
});
function updateMiniAndGoal(dt) {
  miniT -= dt;
  if (miniT <= 0) { miniT = 0.12; drawMini(mini, player, player.h, mapTarget, quest.getMarkers(state)); }
  // 目标箭头（屏幕上方，朝目标方向）
  const ar = $("targetArrow");
  if (mapTarget) {
    const d = Math.hypot(mapTarget.x - player.x, mapTarget.z - player.z);
    if (d < 8 || zoneAt(player.x, player.z) === mapTarget.zone) { toast("到了：" + mapTarget.zone); bigTag(mapTarget.zone, G.ZONES[mapTarget.zone].desc); mapTarget = null; beacon.visible = false; ar.hidden = true; }
    else {
      ar.hidden = false;
      const rel = Math.atan2(mapTarget.x - player.x, mapTarget.z - player.z) - cam.yaw; // 相对镜头前方
      arrowRot += angDiff(arrowRot, -rel) * Math.min(1, dt * 10);
      ar.querySelector("i").style.transform = `rotate(${arrowRot.toFixed(3)}rad)`;
      ar.querySelector("span").textContent = `${mapTarget.zone} · ${bearingWord(player.x, player.z, mapTarget.x, mapTarget.z)} ${Math.round(d)}米`;
    }
  } else ar.hidden = true;
  // 目标栏（主线：三满执剑战杨戬 → 救七仙 → 造仙舟 → 击溃 3 批海盗抵天庭）
  const goal = G.nextGoal(state), gEl = $("goal");
  let html;
  if (quest.sailing) {
    if (quest.pirateWave >= 4) {
      html = `<b>凯旋天庭 · 三批海盗全灭！</b><span><em class="ok">大仙舟直冲南天门</em></span><small>八仙过海，功德圆满！</small>`;
    } else {
      const w = Math.max(1, quest.pirateWave);
      html = `<b>前往天庭 · 迎战海盗（第 ${w}/3 批）</b><span><em>按 J 挥剑 / 按 F 放法宝击沉海盗船</em></span><small>打完 3 批海盗即可抵达天庭通关！</small>`;
    }
  } else if (goal.quest === "fill") {
    const s = state.stats;
    html = `<b>主线：执剑战二郎神 · 杨戬</b><span><em class="${s.hunger >= 98 ? "ok" : ""}">饱腹 ${Math.round(s.hunger)}/100</em><em class="${s.thirst >= 98 ? "ok" : ""}">水分 ${Math.round(s.thirst)}/100</em><em class="${s.stamina >= 98 ? "ok" : ""}">体力 ${Math.round(s.stamina)}/100</em></span><small>三项全满后，拿神剑去海滩东侧击败杨戬！</small>`;
  } else if (goal.quest === "boss") {
    html = `<b>主线：击败「二郎神 · 杨戬」</b><span><em class="ok">三元已满 · 神剑就绪</em></span><small>前往海滩东侧金光祭坛，按 J 挥砍 / F 放剑气！</small>`;
  } else if (goal.quest === "rescue") {
    html = `<b>主线：解救其余七位神仙（${(state.rescued || []).length}/7）</b><span><em>小地图青点为被困仙友</em></span><small>靠近封印阵按互动键或挥剑破阵解救！</small>`;
  } else if (goal.quest === "ship") {
    const rem = G.remainingCost(state, "仙舟");
    const parts = Object.entries(rem).filter(([, n]) => n > 0).map(([k, n]) => { const have = Math.min(n, state.inv[k] || 0); return `<em class="${have >= n ? "ok" : ""}">${k} ${have}/${n}</em>`; }).join("");
    const pct = Math.round(G.buildProgress(state, "仙舟") * 100);
    html = `<b>主线：南岸码头造「大仙舟」${pct ? " " + pct + "%" : ""}</b><span>${parts}</span><small>${goal.ready ? "材料够了！去南岸码头投料造船" : "去 " + goal.where + " 找 " + goal.lack[0].item}</small>`;
  } else if (goal.quest === "sail") {
    html = `<b>终章：大仙舟落成 · 扬帆过海！</b><span><em class="ok">八仙已齐聚码头</em></span><small>走到南岸码头点「扬帆过海！」</small>`;
  } else {
    html = `<b>八仙过海 · 圆满功成</b><span>按 J 挥砍 · 按 F 施展法宝，自由探索仙岛！</span>`;
  }
  if (gEl._h !== html) { gEl.innerHTML = html; gEl._h = html; }
}

// ---------- 主循环 ----------
const mood = { near: 45, far: 200, tk: 0, light: 1, tint: new THREE.Color(0xfff4dc) }, tmpC = new THREE.Color();
let last = performance.now(), saveTimer = 0, fpsAcc = 0, fpsN = 0, fpsT = 0, chirpT = 3;
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = Math.min(0.1, (now - last) / 1000); last = now;
  let dt = rawDt;
  if (hitstopT > 0) { hitstopT = Math.max(0, hitstopT - rawDt); dt = rawDt * 0.08; }
  const t = now / 1000;
  windUniforms.uTime.value = t;
  world.waterU.uTime.value = t;
  for (const u of world.updaters) u(dt, t);
  nodes.update(dt, t, camera);
  animals.update(dt, player, camera.position);
  atmosphere.update(rawDt, t, camera.position);
  treasures.update(dt, t, state, player);
  const qRes = cam.mode === "play" && state ? quest.update(rawDt, t, state, player) : { bossHud: null };
  const bb = $("bossBar");
  if (qRes.bossHud) {
    bb.hidden = false;
    $("bossName").textContent = qRes.bossHud.name;
    $("bossFill").style.width = Math.max(0, (qRes.bossHud.hp / qRes.bossHud.maxHp) * 100) + "%";
    $("bossHpTxt").textContent = `${Math.ceil(qRes.bossHud.hp)} / ${qRes.bossHud.maxHp}`;
  } else if (bb) bb.hidden = true;
  if (qRes.sailing) {
    player.path = []; player.restDrop = 0;
    quest.updateDeckMovement(rawDt, player, keys, joy);
    player.char.root.position.set(player.x, player.y, player.z);
    player.char.root.rotation.y = player.h;
    player.char.update(rawDt, player.speed);
    cam.dist = Math.max(cam.dist, 13.5);
  }
  if (cam.mode === "play" && state) {
    const unlocked = G.isTreasureUnlocked(state);
    const rb = $("btnRelic"), sb = $("btnSlash");
    rb.hidden = !unlocked;
    sb.hidden = !unlocked;
    if (unlocked) {
      const tr = G.treasureOf(state);
      if (tr) {
        if ($("relicGlyph").textContent !== tr.glyph) $("relicGlyph").textContent = tr.glyph;
        rb.style.borderColor = tr.color;
      }
      const onCd = treasures.cd > 0.05;
      rb.classList.toggle("cd", onCd);
      $("relicCd").textContent = onCd ? Math.ceil(treasures.cd) : "";
      sb.classList.toggle("cd", treasures.slashCd > 0.05);
    }
  } else {
    $("btnRelic").hidden = true;
    $("btnSlash").hidden = true;
  }
  campRing.visible = !world.camp.lit; campRing.material.opacity = 0.3 + Math.sin(t * 3) * 0.2;
  for (let i = burstRings.length - 1; i >= 0; i--) {
    const b = burstRings[i]; b.t += dt * 1.6; const k = b.t;
    b.m.scale.setScalar((0.3 + k * 2.2) * b.size); b.m.material.opacity = Math.max(0, 0.9 * (1 - k));
    if (k >= 1) { scene.remove(b.m); b.m.material.dispose(); burstRings.splice(i, 1); }
  }
  if (beacon.visible) { beacon.material.opacity = 0.2 + Math.sin(t * 3) * 0.08; beacon.rotation.y += dt; }
  if (clickMark.material.opacity > 0) { clickMark.material.opacity -= dt * 1.2; clickMark.scale.multiplyScalar(1 - dt * 0.8); }
  for (const fp of footprints) if (fp.life > 0) { fp.life -= dt; fp.m.material.opacity = Math.min(0.32, fp.life / 14 * 0.32); }
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i]; p.life -= dt; p.s.position.addScaledVector(p.v, dt); p.v.multiplyScalar(1 - dt * 2);
    const k = p.life / p.max; p.s.material.opacity = k * 0.8; p.s.scale.setScalar(p.size * (1.6 - k * 0.6));
    if (p.life <= 0) { scene.remove(p.s); p.s.material.dispose(); puffs.splice(i, 1); }
  }

  if (cam.mode === "select" && player.char) { player.char.update(dt, 0); player.char.root.rotation.y = player.h + Math.sin(t * 0.6) * 0.35; }
  if (cam.mode === "intro") updateIntro(dt);
  if (cam.mode === "play" && state) {
    if (!qRes.sailing) updatePlayer(dt);
    const sheltered = (!!state.built["简易棚"] && Math.hypot(player.x - SITES["简易棚"].x, player.z - SITES["简易棚"].z) < 2.8) || (atmosphere.nearestLandmark(player.x, player.z)?.id === "pavilion");
    const resting = player.resting && ((world.camp.lit && Math.hypot(player.x - world.camp.x, player.z - world.camp.z) < 3.4) || sheltered);
    const r = G.tick(state, dt * (resting ? 3 : 1), { moving: player.speed > 0.3, resting, sheltered });
    if (r.newDay) bigTag("第" + state.day + "天", "新的一天，物资又冒出来了");
    if (!faint && state.stats.stamina <= 0 && (state.stats.hunger <= 0 || state.stats.thirst <= 0)) doFaint();
    saveTimer += dt; if (saveTimer > 8) { saveTimer = 0; save(); }
    updateHUD(); refreshActions(); refreshUse(); updateMiniAndGoal(dt);
    // 标签：悬停的、或最近的一个
    const L = [];
    const near = nodes.nearest(player.x, player.z, 6);
    const pick = hovered && hovered !== "camp" && hovered.alive ? hovered : near;
    if (pick && !player.busy) L.push({ x: pick.x, y: pick.y + (pick.tree ? 2.8 : 1.5), z: pick.z, text: G.NODES[pick.type].verb + " " + pick.type });
    const dc = Math.hypot(player.x - world.camp.x, player.z - world.camp.z);
    if ((hovered === "camp" || dc < 9) && !world.camp.lit) L.push({ x: world.camp.x, y: heightAt(world.camp.x, world.camp.z) + 1.6, z: world.camp.z, text: "营地·篝火位", camp: true });
    for (const name of ["简易棚", "木屋", "仙灯"]) {
      if (!siteOpen(name)) continue;
      const sp = sitePos(name), d = Math.hypot(player.x - sp.x, player.z - sp.z);
      if (d < 16 || hovered === "site:" + name) L.push({ x: sp.x, y: heightAt(sp.x, sp.z) + (name === "木屋" ? 3.2 : 2.4), z: sp.z, text: (name === "仙灯" ? "点仙灯" : "盖" + name) + " " + Math.round(G.buildProgress(state, name) * 100) + "%", camp: true, cls: "site" });
    }
    const nearAn = animals.nearest(player.x, player.z, 7.5);
    if (nearAn) {
      const hearts = G.isTreasureUnlocked(state) ? " " + "●".repeat(Math.max(0, nearAn.hp)) : "";
      L.push({ x: nearAn.x, y: nearAn.y + nearAn.spec.height + 0.35, z: nearAn.z, text: nearAn.spec.name + hearts });
    }
    const nearLm = atmosphere.nearestLandmark(player.x, player.z);
    if (nearLm) L.push({ x: nearLm.x, y: heightAt(nearLm.x, nearLm.z) + 3.8, z: nearLm.z, text: nearLm.name, camp: true });
    setLabels(L);
    // 动态环境声 + 国风五声音阶背景乐
    setSeaLevel(Math.max(0, 1 - Math.max(0, inland(player.x, player.z)) / 42));
    const dStream = player.x > STREAM.x0 - 6 && player.x < STREAM.x1 + 6 ? Math.abs(player.z - streamZ(player.x)) : 99;
    setStreamLevel(Math.max(0, 1 - dStream / 18));
    setFireLevel(world.camp.lit ? Math.max(0, 1 - dc / 14) : 0);
    tickMusic(rawDt, zoneAt(player.x, player.z), G.isNight(state.time));
    chirpT -= dt; if (chirpT < 0) { chirpT = 2 + Math.random() * 5; if (inland(player.x, player.z) > 18 && !G.isNight(state.time)) sfx.chirp(); }
  } else setLabels([]);
  const timeOfDay = state && cam.mode === "play" ? state.time : 0.33;
  // 区域气氛慢慢过渡
  const mz = MOODS[cam.mode === "play" ? zoneAt(player.x, player.z) : "海滩"], km = 1 - Math.exp(-dt * 1.5);
  mood.near += (mz.near - mood.near) * km; mood.far += (mz.far - mood.far) * km; mood.tk += (mz.tk - mood.tk) * km; mood.light += (mz.light - mood.light) * km;
  mood.tint.lerp(tmpC.set(mz.tint), km);
  applyDaylight(world, scene, timeOfDay, new THREE.Vector3(player.x, player.y, player.z), mood);
  updateCamera(dt);
  world.cull(camera.position);
  if (postFX) postFX.render();
  else renderer.render(scene, camera);

  // 动态分辨率：手机卡了就降一点
  fpsAcc += dt; fpsN++; fpsT += dt;
  if (fpsT > 3) {
    const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; fpsT = 0;
    if (fps < 32 && pixelRatio > 0.7) { pixelRatio = Math.max(0.7, pixelRatio - 0.15); renderer.setPixelRatio(pixelRatio); resize(); }
    else if (fps > 56 && pixelRatio < Math.min(devicePixelRatio || 1, PR_CAP)) { pixelRatio = Math.min(Math.min(devicePixelRatio || 1, PR_CAP), pixelRatio + 0.1); renderer.setPixelRatio(pixelRatio); resize(); }
    window.__fps = fps; window.__pr = pixelRatio;
  }
}

function save() { if (state) { state.pos = { x: player.x, z: player.z, h: player.h }; state.built = { ...state.built }; storage.write(state); } }

function doFaint() {
  faint = true; player.target = null; player.task = null; player.path = [];
  const f = $("fade"); f.classList.add("dark", "on");
  setTimeout(() => {
    state.stats = { hunger: 45, thirst: 45, stamina: 60 }; state.day += 1; state.time = 0.27;
    player.x = world.camp.x + 1.5; player.z = world.camp.z + 1.5; player.y = heightAt(player.x, player.z);
    f.classList.remove("on"); setTimeout(() => f.classList.remove("dark"), 700);
    toast("你累晕了……醒来时躺在营地边。记得吃东西、喝水。", 4000); faint = false; save();
  }, 1400);
}

// ---------- 开场流程 ----------
const order = Object.keys(G.CHARACTERS);
let selName = "吕洞宾";
function buildCards() {
  const box = $("cards"); box.innerHTML = "";
  for (const name of order) {
    const c = G.CHARACTERS[name];
    const b = document.createElement("button"); b.className = "card" + (name === selName ? " on" : "");
    b.innerHTML = `<i class="dot" style="background:#${new THREE.Color(LOOKS[name].robe).getHexString()}"></i><b>${name}</b><span>${c.title}</span>`;
    b.onclick = () => { selName = name; sfx.click(); pickChar(name); buildCards(); };
    box.appendChild(b);
  }
}
function pickChar(name) {
  const c = G.CHARACTERS[name];
  $("selName").textContent = name; $("selTitle").textContent = c.title;
  $("selTrait").textContent = "特长：" + c.trait;
  const tr = G.TREASURES[name];
  $("selItem").textContent = `随身法器：${c.start_item}（点亮仙灯后觉醒为「${tr.name}」）`;
  setCharacter(name);
  player.x = SPAWN.x; player.z = SPAWN.z; player.h = 0; player.y = heightAt(player.x, player.z);
  player.char.root.position.set(player.x, player.y, player.z);
}
$("btnNew").onclick = () => { initAudio(); sfx.click(); show("title", false); show("select", true); cam.mode = "select"; buildCards(); pickChar(selName); };
$("btnCont").onclick = () => { initAudio(); sfx.click(); show("title", false); startPlay(true); };
document.querySelectorAll(".qbtn").forEach((b) => {
  b.classList.toggle("on", b.dataset.q === quality);
  b.onclick = () => { if (b.dataset.q === quality) return; storage.set(QKEY, b.dataset.q); location.reload(); };
});

const STORY = ["蟠桃宴散，八仙醉中误闯天规，神力被贬。", "一阵狂风，把" + "{name}" + "卷下云头……", "醒来时，脚下是一座没有人的荒岛。", "先生一堆篝火，再搭棚子，最后在海边盖一座小木屋吧！"];
let intro = null;
$("btnGo").onclick = () => {
  sfx.click(); show("select", false);
  state = G.newState(selName); state.seed = seed;
  storage.write(state);
  // 从天上落下
  player.x = SPAWN.x; player.z = SPAWN.z; player.h = SPAWN.h; player.y = heightAt(player.x, player.z) + 26;
  player.char.root.rotation.y = player.h;
  cam.mode = "intro"; cam.pos.set(player.x + 6, heightAt(player.x, player.z) + 4, player.z + 12);
  intro = { t: 0, line: -1, landed: false };
  show("story", true); nextLine();
};
function nextLine() {
  if (!intro) return;
  intro.line++;
  const p = $("storyText");
  if (intro.line >= STORY.length) { show("story", false); return; }
  p.style.opacity = 0;
  setTimeout(() => { p.textContent = STORY[intro.line].replace("{name}", state.character); p.style.opacity = 1; }, 250);
  intro.lineT = 0;
}
$("story").addEventListener("pointerdown", () => { if (intro && intro.line < STORY.length) nextLine(); });
function updateIntro(dt) {
  intro.t += dt; intro.lineT = (intro.lineT || 0) + dt;
  if (intro.lineT > 2.2 && intro.line < STORY.length) nextLine();
  const c = player.char;
  const gy = heightAt(player.x, player.z);
  if (!intro.landed) {
    const fall = Math.min(1, intro.t / 3.6);
    player.y = gy + 26 * Math.pow(1 - fall, 2.2);
    c.aura.material.opacity = 0.55;
    c.root.position.set(player.x, player.y, player.z);
    c.root.rotation.y = player.h + Math.sin(intro.t * 2) * 0.3;
    c.update(dt, 0);
    if (Math.random() < 0.6) puff(new THREE.Vector3(player.x, player.y + 1, player.z), 0xffe0a0, 1, 0.2, 0.3, 0.6, 0.9, true);
    if (fall >= 1) {
      intro.landed = true; intro.landT = 0; sfx.land(); c.play("land", 1.2);
      puff(new THREE.Vector3(player.x, gy + 0.2, player.z), 0xe6d3a3, 18, 2.2, 0.6, 0.9, 1.4);
      puff(new THREE.Vector3(player.x, gy + 1, player.z), 0xffe0a0, 16, 1.5, 1.2, 0.5, 1.2, true);
    }
  } else {
    intro.landT += dt;
    c.aura.material.opacity = Math.max(0, 0.55 - intro.landT * 0.35); // 神力散去
    c.root.position.set(player.x, gy, player.z); player.y = gy;
    c.root.rotation.y = player.h;
    c.update(dt, 0);
    if (intro.landT > 2.2 && (intro.line >= STORY.length || intro.landT > 4)) { show("story", false); intro = null; startPlay(false); }
  }
}

function startPlay(cont) {
  if (cont) {
    setCharacter(state.character);
    if (state.pos && walkable(state.pos.x, state.pos.z)) { player.x = state.pos.x; player.z = state.pos.z; player.h = state.pos.h || SPAWN.h; }
  }
  // 已经盖好的、盖了一半的
  for (const name of G.BUILD_ORDER) if (state.built[name]) world.setBuilt(name, false);
  for (const name in (state.progress || {})) world.setSiteProgress(name, G.buildProgress(state, name));
  player.y = heightAt(player.x, player.z);
  quest.initForState(state);
  cam.mode = "play"; cam.yaw = player.h; cam.manual = 0;
  show("hud", true); updateHUD(); showJoy(joyEnabled);
  lastZone = null;
  if (!cont) {
    bigTag("神剑在手 · 决战杨戬", "补满饱腹、水分、体力，去海滩东侧击败二郎神救出众仙！");
    setTimeout(() => show("help", true), 1200);
  } else toast(loadedSave.damaged ? "上次存档有损坏，已自动恢复备份进度 · 欢迎回来，" + state.character : "欢迎回来，" + state.character);
}

// ---------- 启动 ----------
if (state) $("btnCont").hidden = false;
setCharacter(state ? state.character : selName);
player.y = heightAt(player.x, player.z); player.char.root.position.set(player.x, player.y, player.z);
cam.pos.set(0, 8, 50); cam.look.set(0, 3, 0);
requestAnimationFrame((t) => { last = t; frame(t); });
setTimeout(() => { show("loading", false); show("title", true); }, 50);
window.__game = { state: () => state, player, cam, nodes, world, animals, treasures, quest, storage, nav, THREE, renderer, tapAt, moveTo, goGather, quality, joy, env: { status: env.status, missing: env.missing }, joyEnabled: () => joyEnabled,
  openBag, openBigMap, setTarget, siteAction, victory, save, castTreasure: () => treasures.cast(state, player, nodes, animals),
  skipIntro: () => { if (intro) { intro.t = 99; intro.line = STORY.length; if (intro.landed) intro.landT = 99; } } };
$("btnVicOk").onclick = () => { sfx.click(); quest.resetFromSailing(player); cam.dist = isTouch ? 5.6 : 5.2; const v = $("victory"); v.classList.remove("on"); setTimeout(() => (v.hidden = true), 400); bigTag("继续探索仙岛", "随时可以重游桃林、竹海、山洞与营地！"); };
addEventListener("visibilitychange", () => { if (document.hidden) save(); });
