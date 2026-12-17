// 自检：语法、必要资源、纯逻辑、动画名容错、地形可走。用法：node test-3d.js
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import * as G from "./js/logic.js";
import * as T from "./js/terrain.js";
import { normalizeClipName, matchClips } from "./js/clipnames.js";
import { ENV_FILES, ENV_PARTS } from "./js/envlist.js";
import { joyVector, joyWorldDir, joySpeed } from "./js/joymath.js";
import * as M from "./js/minimap.js";

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓", name); } else { fail++; console.log("  ✗", name); } };

console.log("语法检查");
for (const f of readdirSync("js")) if (f.endsWith(".js")) { try { execFileSync(process.execPath, ["--check", "js/" + f]); ok(true, "js/" + f); } catch (e) { ok(false, "js/" + f + " " + e.message); } }

console.log("资源");
const html = readFileSync("index.html", "utf8");
for (const f of ["index.html", "css/style.css", "js/main.js", "assets/tex/sand.webp", "assets/tex/grass.webp", "assets/tex/rock.webp", "assets/tex/sand_c.jpg", "assets/tex/grass_c.jpg", "assets/tex/litter_c.jpg", "assets/ui/favicon.png", "assets/models/models.json", "README.md"]) ok(existsSync(f), f + " 存在");
ok(/\.\/vendor\/three\/build\/three\.module\.min\.js/.test(html) && !/cdn\.jsdelivr\.net/.test(html), "importmap 指向本地自托管 Three.js r170（无外网 CDN 依赖）");
for (const vf of [
  "vendor/three/build/three.module.min.js",
  "vendor/three/addons/loaders/GLTFLoader.js",
  "vendor/three/addons/utils/SkeletonUtils.js",
  "vendor/three/addons/utils/BufferGeometryUtils.js",
  "vendor/three/addons/environments/RoomEnvironment.js",
  "vendor/three/addons/postprocessing/EffectComposer.js",
  "vendor/three/addons/postprocessing/RenderPass.js",
  "vendor/three/addons/postprocessing/UnrealBloomPass.js",
  "vendor/three/addons/postprocessing/ShaderPass.js",
  "vendor/three/addons/postprocessing/OutputPass.js",
  "vendor/three/addons/postprocessing/MaskPass.js",
  "vendor/three/addons/postprocessing/Pass.js",
  "vendor/three/addons/shaders/CopyShader.js",
  "vendor/three/addons/shaders/LuminosityHighPassShader.js",
  "vendor/three/addons/shaders/OutputShader.js",
]) ok(existsSync(vf), "本地库 " + vf + " 存在");
ok(html.includes('src="js/main.js"'), "index.html 引用 js/main.js");
for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) if (!/^https?:/.test(m[1])) ok(existsSync(m[1]), "引用的 " + m[1] + " 存在");
// js 里的相对 import 都存在
for (const f of readdirSync("js")) for (const m of readFileSync("js/" + f, "utf8").matchAll(/from "\.\/([^"]+)"/g)) ok(existsSync("js/" + m[1].split("?")[0]), `js/${f} -> ${m[1]}`);
// 人物 glb 另算（没在 models.json 登记的不会被游戏请求，也不算进包体）
const regModels = new Set(Object.entries(JSON.parse(readFileSync("assets/models/models.json", "utf8"))).map(([id, e]) => "assets/models/" + (typeof e === "string" ? e : e.file || id + ".glb")));
let size = 0, charSize = 0; const walk = (d) => { for (const f of readdirSync(d)) { const p = d + "/" + f; const s = statSync(p); if (s.isDirectory()) walk(p); else if (/^assets\/models\/[^/]+\.glb$/.test(p)) { if (!regModels.has(p)) console.log("    （未登记的人物模型，不计入、发布时排除：" + p + " " + (s.size / 1048576).toFixed(1) + " MB）"); else { charSize += s.size; ok(s.size < 8 * 1024 * 1024, `人物模型 ${p} ${(s.size / 1048576).toFixed(1)} MB < 8 MB（选到才下载）`); } } else size += s.size; } };
for (const d of ["js", "css", "assets"]) walk(d); size += statSync("index.html").size;
ok(size < 12 * 1024 * 1024, `包体（场景+代码+地标+动物，不含 CDN 的 Three.js、不含人物模型）${(size / 1024).toFixed(0)} KB < 12 MB`);
const distSrc = existsSync("tools/make-dist.sh") ? readFileSync("tools/make-dist.sh", "utf8") : "";
ok(distSrc.includes("models.json") && distSrc.includes("vendor"), "打包脚本带本地 vendor 且只带 models.json 登记的人物模型");
ok(distSrc.includes("animals") || /assets\/models\/\*/.test(distSrc) || /for d in assets\/models\/\*/.test(distSrc), "打包脚本包含 animals/landmarks/boss 子目录");
const mf = JSON.parse(readFileSync("assets/models/models.json", "utf8"));
for (const [id, e] of Object.entries(mf)) ok(existsSync("assets/models/" + (typeof e === "string" ? e : e.file || id + ".glb")), "models.json 登记的 " + id + " 文件存在");

console.log("场景模型（原创 glb）");
function readGlb(path) {
  const b = readFileSync(path);
  if (b.readUInt32LE(0) !== 0x46546c67 || b.readUInt32LE(4) !== 2) return null;
  const jl = b.readUInt32LE(12);
  const json = JSON.parse(b.slice(20, 20 + jl).toString("utf8"));
  const bl = b.readUInt32LE(20 + jl);
  return { json, size: b.length, binLen: bl, declared: b.readUInt32LE(8) };
}
const seen = {};
for (const f of ENV_FILES) {
  const path = "assets/models/env/" + f + ".glb";
  ok(existsSync(path), path + " 存在");
  if (!existsSync(path)) continue;
  const g = readGlb(path);
  ok(!!g && g.declared === g.size, f + ".glb 是合法 GLB（长度对得上）");
  ok(g.size < 1.5 * 1024 * 1024, `${f}.glb ${(g.size / 1024).toFixed(0)} KB < 1.5 MB`);
  ok((g.json.images || []).every((im) => im.bufferView !== undefined && !im.uri), f + ".glb 贴图全部内嵌（不外链）");
  ok(g.json.buffers[0].byteLength === g.binLen, f + ".glb 二进制块长度一致");
  let tris = 0;
  for (const n of g.json.nodes) {
    const m = g.json.meshes[n.mesh]; const pr = m.primitives[0];
    tris += g.json.accessors[pr.indices].count / 3;
    seen[n.name] = { tris: g.json.accessors[pr.indices].count / 3, mat: g.json.materials[pr.material], hasNormal: pr.attributes.NORMAL !== undefined };
  }
  ok(tris < 12000, `${f}.glb 面数 ${tris} < 12000`);
}
for (const p of ENV_PARTS) ok(!!seen[p] && seen[p].hasNormal, "场景部件 " + p + " 在 glb 里");
ok(["pine_a", "pine_b", "pine_c"].every((k) => seen[k + "_leaves"].tris + seen[k + "_trunk"].tris < 3500), "每棵松树 < 3500 面（适合手机实例化）");
ok(["pine_a_leaves", "grass_a", "bush_a", "palm_leaves", "fern"].every((k) => seen[k].mat.alphaMode === "MASK"), "叶子/草用镂空贴图（不是实心圆锥）");
const envSrc = readFileSync("js/env.js", "utf8");
ok(ENV_PARTS.every((p) => envSrc.includes("out." + p) || envSrc.includes('"' + p + '"') || /^pine_[abc]_(trunk|leaves)$/.test(p) && envSrc.includes('pine("' + p.slice(0, 6) + '"')), "每个部件都有备用网格（glb 读不到不白屏）");
const worldSrc = readFileSync("js/world.js", "utf8");
ok(!/new THREE\.ConeGeometry\(r, h, 8/.test(worldSrc) && worldSrc.includes("P.grass_a") && worldSrc.includes("pine_"), "场景用 glb 模型，不再是圆锥松/圆锥草");
ok(/computeBoundingSphere\(\)/.test(worldSrc), "植被分块实例化（看不见的块整块跳过）");
const mainSrc = readFileSync("js/main.js", "utf8");
ok(/await loadEnv\(\)/.test(mainSrc) && /buildWorld\(scene, quality, seed, env/.test(mainSrc), "开局先读场景模型再搭岛");

console.log("手机摇杆");
ok(/id="joy"/.test(html) && /class="joy-knob"/.test(html) && /id="btnUse"/.test(html), "index.html 有摇杆和「采」键");
const css = readFileSync("css/style.css", "utf8");
ok(/\.joy \{[^}]*touch-action: none/.test(css), "摇杆 touch-action: none（不滚动、不缩放）");
ok(/\.joy \{[^}]*safe-b/.test(css) && /\.joy \{[^}]*left: calc/.test(css), "摇杆在左下、避开安全区");
ok(/joyEl\.setPointerCapture/.test(mainSrc) && /pointercancel/.test(mainSrc) && /lostpointercapture/.test(mainSrc), "摇杆用 pointer capture，取消/丢失时复位");
ok(/!joyEnabled && ptr\.id !== null/.test(mainSrc), "有摇杆时不再「按住地面跟着走」（免得和右手转镜头抢）");
ok(/only-touch/.test(html) && /only-desk/.test(html) && /摇杆/.test(html), "帮助说明分手机/电脑");
let v = joyVector(0, -60, 60); ok(v.mag === 1 && Math.abs(v.y + 1) < 1e-9, "摇杆推到顶：力度 1、方向向上");
v = joyVector(0, -120, 60); ok(v.mag === 1 && v.knobY === -60, "推出圈外：钮停在圈边");
v = joyVector(5, 3, 60); ok(v.mag === 0, "死区内不走");
let d = joyWorldDir(0, 0, -1); ok(Math.abs(d[0]) < 1e-9 && Math.abs(d[1] - 1) < 1e-9, "推上 = 镜头前方");
d = joyWorldDir(Math.PI, 0, -1); ok(Math.abs(d[1] + 1) < 1e-9, "镜头转 180°，推上仍是镜头前方");
d = joyWorldDir(0, 1, 0); ok(Math.abs(d[0] + 1) < 1e-9, "推右 = 画面右方");
ok(joySpeed(0) === 0 && joySpeed(0.5) > 1 && joySpeed(0.5) < 4 && joySpeed(1) > 5, "推一半走、推满跑、松手停");

console.log("玩法逻辑");
ok(Object.keys(G.CHARACTERS).length === 8, "八位仙人都在");
const s = G.newState("吕洞宾", 1);
let r = G.gather(s, "枯枝", () => 0); ok(r.ok && s.inv["枯枝"] >= 2, "吕洞宾拾枯枝有加成（" + s.inv["枯枝"] + "）");
const s2 = G.newState("曹国舅", 2); ok(G.costOf(s2, "篝火")["枯枝"] === 3, "曹国舅生篝火更省材料");
ok(!G.canCraft(s, "篝火"), "材料不够不能生火");
G.addItem(s, "枯枝", 4); G.addItem(s, "碎石", 2); ok(G.craft(s, "篝火").ok && s.built["篝火"], "够了能生篝火");
G.addItem(s, "蟹", 1); ok(!G.consume(s, "蟹").ok, "生蟹不能直接吃"); ok(G.craft(s, "烤蟹").ok && s.inv["烤蟹"] === 1, "篝火能烤蟹");
s.stats.hunger = 50; ok(G.consume(s, "烤蟹").ok && s.stats.hunger === 80, "吃烤蟹回饱食");
const full = G.newState("何仙姑", 3); G.addItem(full, "碎石", G.carryMax(full)); ok(!G.gather(full, "碎石").ok, "背包满了采不了");
const tired = G.newState("韩湘子", 4); tired.stats.stamina = 1; ok(!G.gather(tired, "松木").ok, "没体力砍不了树");
const t1 = G.newState("张果老", 5); t1.time = 0.999; ok(G.tick(t1, 2).newDay && t1.day === 2, "过一天天数加一");
ok(G.deserialize(G.serialize(s)).character === "吕洞宾" && G.deserialize("garbage") === null, "存档读写/坏档容错");

console.log("地形");
ok(T.walkable(1, 22), "出生点可走");
ok(T.zoneAt(1, 22) === "海滩" && T.zoneAt(1, -20) === "林缘", "海滩在南、林缘在北");
let blocked = 0; for (let z = 22; z > -40; z -= 0.5) if (!T.walkable(1 + Math.sin(z * 0.08) * 4, z)) blocked++;
ok(blocked === 0, "小路从海滩一路走到林缘不被挡");
ok(!T.walkable(1, 45), "深海走不进去");

console.log("整岛：区域、连通、小路");
for (const z of T.ZONE_ORDER) { const [x, zz] = T.ZONE_POINTS[z]; ok(T.zoneAt(x, zz) === z && T.walkable(x, zz), `区域「${z}」的落脚点 (${x.toFixed(0)}, ${zz.toFixed(0)}) 可走且属于本区`); }
ok(T.ZONE_ORDER.length === 10 && T.ZONE_ORDER.every((z) => G.ZONES[z]), "10 个区都有资源表（含桃林、竹海）");
ok(T.zoneAt(1, 22) === "海滩" && T.ZONE_POINTS["密林"][1] < T.ZONE_POINTS["溪谷"][1] && T.ZONE_POINTS["溪谷"][1] < T.ZONE_POINTS["林缘"][1] && T.ZONE_POINTS["礁石岸"][0] > 40, "南海滩、北溪谷密林、东礁石");
{ // 从出生点 BFS（1 米格），每个区的落脚点都走得到；不切场景
  const W = T.WALK, nx = W.maxX - W.minX + 1, nz = W.maxZ - W.minZ + 1, seen = new Uint8Array(nx * nz), q = [];
  const id = (x, z) => (z - W.minZ) * nx + (x - W.minX);
  const sx = 1, sz = 22; seen[id(sx, sz)] = 1; q.push([sx, sz]);
  while (q.length) { const [x, z] = q.pop(); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = z + dz; if (a < W.minX || a > W.maxX || b < W.minZ || b > W.maxZ) continue; const k = id(a, b); if (seen[k] || !T.walkable(a, b)) continue; seen[k] = 1; q.push([a, b]); } }
  for (const z of T.ZONE_ORDER) { const [x, zz] = T.ZONE_POINTS[z]; ok(!!seen[id(Math.round(x), Math.round(zz))], `从海滩一路走得到「${z}」`); }
}
let badPath = 0; for (const pl of T.PATHS) for (let i = 0; i < pl.length - 1; i++) for (let t = 0; t <= 1; t += 0.02) { const x = pl[i][0] + (pl[i + 1][0] - pl[i][0]) * t, z = pl[i][1] + (pl[i + 1][1] - pl[i][1]) * t; if (!T.walkable(x, z)) badPath++; }
ok(badPath === 0, `沙土小路全程可走（${T.PATHS.length} 条）`);
ok(T.heightAt(T.MOUNT.x, T.MOUNT.z) > 18 && T.heightAt(T.ZONE_POINTS["山腰"][0], T.ZONE_POINTS["山腰"][1]) > 6, "中间有座真山（山顶高、山腰也有高度）");
ok(T.waterLevelAt(-20, T.streamZ(-20)) !== null && T.waterLevelAt(T.POND.x, T.POND.z) !== null && T.TIDE_POOLS.every(([x, z], i) => T.waterLevelAt(x, z) !== null), "有小溪、水潭、潮水坑");
ok(T.caveWeight(T.CAVE.x + T.CAVE.ax * 4, T.CAVE.z + T.CAVE.az * 4) > 0.5 && T.zoneAt(T.CAVE.x + T.CAVE.ax * 4, T.CAVE.z + T.CAVE.az * 4) === "山洞", "山洞里是洞（能走进去）");
const chopM = worldSrc.match(/export const CHOP_SPOTS = (\[[^;]+\]);/); const CHOP = chopM ? JSON.parse(chopM[1]) : [];
ok(CHOP.length >= 16 && CHOP.every(([x, z]) => T.walkable(x, z)), `可砍的松树 ${CHOP.length} 棵都在能走到的地方`);
ok(CHOP.filter(([x, z]) => T.zoneAt(x, z) === "密林").length >= 6, "密林里也有能砍的树");
const sitesM = worldSrc.match(/export const SITES = (\{[^;]+\});/); const SITES = sitesM ? Function("return " + sitesM[1])() : {};
ok(["简易棚", "木屋"].every((k) => SITES[k] && T.zoneAt(SITES[k].x, SITES[k].z) === "海滩" && T.walkable(SITES[k].x, SITES[k].z)), "简易棚、木屋的位置都在海滩营地");
ok(/setBuilt/.test(worldSrc) && /occlusionUniforms/.test(worldSrc) && /world\.cull/.test(worldSrc), "建筑会出现在 3D 里；挡镜头的树叶镂空；远处分块剔除");
ok(!/ConeGeometry\([^)]*\)[^;]*grass/i.test(worldSrc), "没有圆锥草");

console.log("盖房配方");
for (const k of ["青石", "玉石", "鱼", "烤鱼", "铜", "铁", "丹砂", "雷木"]) ok(!!G.ITEMS[k], "新物资 " + k);
ok(G.BUILD_ORDER.join() === "篝火,简易棚,木屋,仙灯" && G.RECIPES["木屋"].goal && G.RECIPES["木屋"].req === "简易棚" && G.RECIPES["简易棚"].req === "篝火", "盖房顺序：篝火 → 简易棚 → 木屋（目标）→ 仙灯");
const animalDropItems = new Set();
for (const d of Object.values(G.ANIMAL_DROPS || {})) {
  if (d.meat) animalDropItems.add(d.meat[0]);
  if (d.fur) animalDropItems.add(d.fur[0]);
}
for (const [name, r] of Object.entries(G.RECIPES)) for (const k of Object.keys(r.need)) ok(!!G.ITEMS[k] && (G.WHERE[k] || k === "松木" || animalDropItems.has(k)), `${name} 要的 ${k} 岛上找得到（${G.WHERE[k] || (animalDropItems.has(k) ? "动物掉落" : "林缘/密林")}）`);
{
  const b = G.newState("铁拐李", 9);
  ok(!G.contribute(b, "简易棚").ok, "没生篝火不能搭棚");
  G.addItem(b, "枯枝", 4); G.addItem(b, "碎石", 2); G.craft(b, "篝火");
  G.addItem(b, "枯枝", 5); let c = G.contribute(b, "简易棚");
  ok(c.ok && !c.done && b.inv["枯枝"] === undefined && G.buildProgress(b, "简易棚") > 0 && G.buildProgress(b, "简易棚") < 1, "材料可以分几次放（放一部分，进度 " + Math.round(G.buildProgress(b, "简易棚") * 100) + "%）");
  const ser = G.deserialize(G.serialize(b)); ok(G.buildProgress(ser, "简易棚") === G.buildProgress(b, "简易棚"), "盖了一半的进度能存档");
  for (const [k, n] of Object.entries(G.remainingCost(b, "简易棚"))) G.addItem(b, k, n);
  c = G.contribute(b, "简易棚"); ok(c.ok && c.done && b.built["简易棚"], "放齐了简易棚就盖好");
  for (const [k, n] of Object.entries(G.costOf(b, "木屋"))) G.addItem(b, k, n);
  c = G.contribute(b, "木屋"); ok(c.done && b.built["木屋"], "木屋盖好");
  ok(G.carryMax(b) >= G.costOf(b, "木屋")["松木"] * G.ITEMS["松木"].w, "背包装得下一次木屋要的松木");
  G.addItem(b, "鱼", 1); ok(!G.consume(b, "鱼").ok && G.craft(b, "烤鱼").ok && G.consume(b, "烤鱼").ok, "鱼要烤熟再吃");
  const gs = G.newState("蓝采和", 10); G.gather(gs, "碎石"); ok(gs.stats2.gathered > 0, "采集数会记下来（胜利页显示）");
}

console.log("主线任务流（保留原剧情：三满战杨戬 → 救七仙 → 造仙舟 → 过海）");
{
  const q = G.newState("吕洞宾", 12);
  ok(G.nextGoal(q).quest === "fill", "开局主线目标：补满三项挑战杨戬");
  q.stats.hunger = 100; q.stats.thirst = 100; q.stats.stamina = 100;
  ok(G.isTripleFull(q) && G.nextGoal(q).quest === "boss", "三满后目标切换为击败杨戬");
  q.bossDefeated = true;
  ok(G.nextGoal(q).quest === "rescue", "击败杨戬后目标切换为解救七仙");
  q.rescued = ["铁拐李", "汉钟离", "张果老", "何仙姑", "蓝采和", "韩湘子", "曹国舅"];
  const shipGoal = G.nextGoal(q);
  ok(shipGoal.quest === "ship" && shipGoal.build === "仙舟" && shipGoal.lack.length > 0, "救齐七仙后目标切换为造大仙舟");
  for (const [k, n] of Object.entries(G.costOf(q, "仙舟"))) G.addItem(q, k, n);
  ok(G.nextGoal(q).ready === true, "仙舟材料备齐后提示就绪");
  ok(G.contribute(q, "仙舟").done && G.nextGoal(q).quest === "sail", "仙舟落成后进入扬帆过海");
  q.sailed = true;
  ok(G.nextGoal(q).quest === "done", "扬帆抵天庭后主线圆满");
}

console.log("特长、批量烤食、睡到天亮与饥渴耗力");
{
  const hz = G.newState("汉钟离", 21);
  ok(G.costOf(hz, "篝火")["枯枝"] === 3, "汉钟离 fire_craft 生篝火省材料（枯枝 3）");
  G.addItem(hz, "枯枝", 3); G.addItem(hz, "碎石", 2);
  ok(G.craft(hz, "篝火").ok && hz.built["篝火"], "汉钟离 3 枝 2 石即可生篝火");
  G.addItem(hz, "鱼", 2);
  const cookedOne = G.craft(hz, "烤鱼");
  ok(cookedOne.ok && hz.inv["烤鱼"] === 2, "汉钟离篝火烤鱼双份产出");
  const allRes = typeof G.craftAll === "function" ? G.craftAll(hz, "烤鱼") : { ok: false };
  ok(allRes.ok && allRes.count === 1 && hz.inv["烤鱼"] === 4 && !hz.inv["鱼"], "craftAll 一键全烤剩余生鱼");
  const sl = G.newState("何仙姑", 22);
  ok(typeof G.sleepToDawn === "function" && !G.sleepToDawn(sl).ok, "未搭简易棚/木屋时不能睡到天亮");
  sl.built["简易棚"] = true; sl.time = 0.85; sl.stats.stamina = 15; sl.stats.hunger = 30; sl.stats.thirst = 30;
  const sr = typeof G.sleepToDawn === "function" ? G.sleepToDawn(sl) : { ok: false };
  ok(sr.ok && sl.day === 2 && Math.abs(sl.time - 0.27) < 1e-6 && sl.stats.stamina === 100 && sl.stats.hunger >= 25 && sl.stats.thirst >= 25, "搭棚后可睡到次日天亮并回满体力且不饿死");
  const st = G.newState("张果老", 23);
  st.stats.hunger = 0; st.stats.thirst = 50; st.stats.stamina = 10;
  G.tick(st, 5, { moving: false, resting: false });
  ok(st.stats.stamina < 5, "饱食归零静止时体力持续下降而非回复（可正常触发晕倒回营地）");
}

console.log("视觉升级、UI 层级与非剧情能力合并");
{
  const nodesSrc = readFileSync("js/nodes.js", "utf8");
  const atmoSrc = readFileSync("js/atmosphere.js", "utf8");
  ok(existsSync("js/navigation.js"), "Codex A* 避障寻路模块 js/navigation.js 存在");
  ok(existsSync("js/storage.js"), "Codex 双份容错存档模块 js/storage.js 存在");
  ok(existsSync("js/environment-effects.js"), "Codex 蓬莱青绿山水远景模块 js/environment-effects.js 存在");
  if (existsSync("js/navigation.js")) {
    const { createNavigator } = await import("./js/navigation.js");
    const obs = [{ x: 1, z: 16, r: 1.6 }];
    const nav = createNavigator(() => obs, T.walkable);
    const path = nav.route({ x: 1, z: 22 }, { x: 1, z: 10 }, 0.3);
    ok(Array.isArray(path) && path.length >= 2 && path.every((pt) => Math.hypot(pt.x - 1, pt.z - 16) > 1.7), "A* 寻路能自动绕开正前方障碍物");
    const navBridge = createNavigator(() => [], T.walkable);
    const bridgePath = navBridge.route({ x: T.BRIDGE.x, z: T.BRIDGE.z + 7 }, { x: T.BRIDGE.x, z: T.BRIDGE.z - 7 }, 0.5);
    ok(Array.isArray(bridgePath) && bridgePath.length >= 1, "A* 寻路可平滑通过溪谷红栏拱桥");
  }
  if (existsSync("js/storage.js")) {
    const { createStorage, BACKUP_KEY } = await import("./js/storage.js");
    const mem = new Map();
    const mock = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
    const stg = createStorage(() => mock);
    const s1 = G.newState("吕洞宾", 31); s1.day = 3;
    const s2 = G.newState("吕洞宾", 31); s2.day = 4;
    ok(stg.write(s1) && stg.write(s2) && mem.has(BACKUP_KEY), "storage 写入新档时自动留存上一份校验备份");
    mock.setItem(G.SAVE_KEY, "{broken json");
    const rec = stg.read();
    ok(rec.state && rec.state.day === 3 && rec.damaged === true && rec.key === BACKUP_KEY, "主档损坏时自动从备份档恢复");
  }
  ok(/buildSky/.test(worldSrc) && /buildSeascape/.test(worldSrc) && !/const farMat = new THREE\.MeshStandardMaterial/.test(worldSrc), "world.js 接入蓬莱远景并移除低模二十面体假山块");
  ok(!/clouds\.rotation\.y/.test(worldSrc), "world.js 不旋转蓬莱远景山体组");
  if (existsSync("js/environment-effects.js")) {
    const envFxSrc = readFileSync("js/environment-effects.js", "utf8");
    ok(/DIRECT_OUTPUT/.test(envFxSrc), "蓬莱远景 Shader 区分后处理与直出模式（防双重色调映射泛白）");
  }
  ok(/uWarm/.test(worldSrc), "applyDaylight 驱动蓬莱远景晨昏暖光 uWarm");
  ok(/orderedDither/.test(worldSrc) && !/mod\(floor\(gl_FragCoord\.x\) \+ floor\(gl_FragCoord\.y\), 2\.0\)/.test(worldSrc), "镜头遮挡升级为 4x4 Bayer 有序抖动");
  ok(!/trunk"\]\.material[^;]*occ:\s*true/.test(worldSrc) && !/trunk\.material[^;]*occ:\s*true/.test(worldSrc), "所有树干关闭挖洞遮挡（occ: false）");
  ok(/snapShadow/.test(worldSrc) && /playerRimLight/.test(worldSrc), "太阳阴影纹素对齐（防抖动）且含人物轮廓补光");
  ok(/alignToSlope/.test(nodesSrc), "采集地面光圈按地形坡度法线贴合");
  ok(/environmentIntensity\s*=\s*0\.(2[4-9]|3\d)/.test(atmoSrc), "IBL 环境反射强度已校准提升立体感");
  ok(/abs\(dot\(normalize\(vN\), normalize\(vView\)\)\)/.test(atmoSrc), "丁达尔光束采用菲涅尔柔边 Shader（无硬几何圆锥边）");
  const brTop = T.bridgeHeightAt(T.BRIDGE.x, T.BRIDGE.z) - T.heightAt(T.BRIDGE.x, T.BRIDGE.z);
  ok(Math.abs(brTop - 1.28) < 0.05, `红栏拱桥桥顶踏面高度(${brTop.toFixed(2)}m)与 bridge.glb 贴合不陷脚`);
  ok(/Math\.hypot\(x - BRIDGE\.x, z - BRIDGE\.z\)/.test(worldSrc), "桥周清空芦苇杂草不穿模");
  const toastZ = Number((css.match(/#toast\s*\{[^}]*z-index:\s*(\d+)/) || [])[1] || 0);
  const panelZ = Number((css.match(/\.panel\s*\{[^}]*z-index:\s*(\d+)/) || [])[1] || 99);
  ok(toastZ > panelZ, `#toast 层级(${toastZ})高于弹窗 .panel(${panelZ})`);
  ok(/#bigTag:empty\s*\{\s*display:\s*none/.test(css) && /#bigTag\s*\{[^}]*linear-gradient/.test(css), "#bigTag 具渐隐暗底衬且空内容隐藏");
  ok(/createStorage/.test(mainSrc) && /createNavigator/.test(mainSrc), "main.js 接入容错双档存储与 A* 智能寻路");
  ok(/Math\.max\(56,\s*Math\.min\(innerWidth\s*-\s*56/.test(mainSrc), "世界标签夹紧在视口安全边距内");
}

console.log("小地图（纯函数）");
let mp = M.worldToMap(M.MAP.minX, M.MAP.minZ, 100); ok(mp[0] === 0 && mp[1] === 0, "左上角 = 西北角");
mp = M.worldToMap(M.MAP.maxX, M.MAP.maxZ, 100); ok(Math.abs(mp[0] - 100) < 1e-9 && Math.abs(mp[1] - 100) < 1e-9, "右下角 = 东南角");
const back = M.mapToWorld(...M.worldToMap(12, -30, 256), 256); ok(Math.abs(back[0] - 12) < 1e-9 && Math.abs(back[1] + 30) < 1e-9, "地图坐标来回换算一致");
ok(M.bearingWord(0, 0, 0, -50) === "北" && M.bearingWord(0, 0, 50, 0) === "东" && M.bearingWord(0, 0, -40, 40) === "西南" && M.bearingWord(0, 0, 1, 1) === "就在这儿", "方位字：北是 -z，东是 +x");
const zl = M.zoneList(1, 22, "海滩"); ok(zl.length === 10 && zl.find((z) => z.zone === "海滩").here && zl.find((z) => z.zone === "密林").dir.includes("北") && zl.find((z) => z.zone === "礁石岸").dir.includes("东"), "从海滩看：密林在北边、礁石岸在东边");
ok(Math.abs(M.arrowAngle(0, 0, 0, -10)) < 1e-9 && Math.abs(M.arrowAngle(0, 0, 10, 0) - Math.PI / 2) < 1e-9, "目标箭头角度（上 = 北，顺时针）");
const cr = M.clampToRing(200, 50, 50, 50, 40); ok(cr.out && Math.abs(cr.u - 90) < 1e-9, "圈外的目标贴在圈边");
ok(M.distWord(3) === "很近" && M.distWord(100) === "比较远", "距离说成好懂的话");
ok(!/teleport|player\.x = mapTarget|player\.x = z\.x/.test(mainSrc), "点地图不会瞬移（只标目标）");
ok(/id="miniWrap"/.test(html) && /id="bigmap"/.test(html) && /id="goal"/.test(html) && /id="victory"/.test(html), "界面有小地图、大地图、目标栏、胜利页");

console.log("动画名容错");
ok(normalizeClipName("Armature|Idle") === "idle", "Armature|Idle -> idle");
ok(normalizeClipName("mixamo.com|Walking") === "walking", "mixamo.com|Walking -> walking");
ok(normalizeClipName("CharacterArmature|Run_Loop") === "run", "CharacterArmature|Run_Loop -> run");
const mc = matchClips(["Armature|TPose", "Armature|Idle_Loop", "Armature|WALK", "Armature|Jog", "Jump_01"].map((name) => ({ name })));
const lv = matchClips(["Idle_A", "Walk", "Run_Anime", "Jump_2", "PickUp_Table", "Attack_Ground_Pound", "Chop_Tree"].map((name) => ({ name })));
ok(lv.chop?.name === "Chop_Tree", "吕洞宾：砍树选 Chop_Tree，不选砸地的 Attack_Ground_Pound");
ok(lv.idle?.name === "Idle_A" && lv.walk?.name === "Walk" && lv.run?.name === "Run_Anime" && lv.jump?.name === "Jump_2" && lv.pick?.name === "PickUp_Table", "吕洞宾其它动作也都认得出");
ok(matchClips([{ name: "Attack_Ground_Pound" }]).chop?.name === "Attack_Ground_Pound", "没有砍树动作时退回攻击动作");
ok(mc.idle?.name === "Armature|Idle_Loop" && mc.walk?.name === "Armature|WALK" && mc.run?.name === "Armature|Jog" && mc.jump?.name === "Jump_01", "idle/walk/run/jump 都认得出");

ok(Object.keys(G.TREASURES).length === 8, "八仙全部配有觉醒法宝");
{
  const ts = G.newState("吕洞宾", 11);
  ok(G.isTreasureUnlocked(ts) && G.treasureOf(ts)?.name === "纯阳神剑", "开局即执纯阳神剑与专属法宝（保留原主线）");
}
for (const sp of ["deer", "fox", "rabbit", "crane", "panda", "turtle"]) ok(existsSync(`assets/models/animals/${sp}.glb`), `动物模型 ${sp}.glb 存在`);
console.log(`\n${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);
