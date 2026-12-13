// 换模型的口子：按角色 id 加载 assets/models/<id>.glb。
// 有文件就替换占位人物（占位骨架仍在后台跑，用来算步点、动作时机）；没有或加载失败就继续用占位。
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { matchClips } from "./clipnames.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";

const loader = new GLTFLoader();
const cache = new Map(); // id -> Promise<gltf|null>
export const MODEL_DIR = "assets/models/";

// assets/models/models.json 登记有哪些模型（免得没有文件时浏览器报 404）。
// 格式：{ "lvdongbin": { "file": "lvdongbin.glb", "v": 2, "rotateY": 0 } }；登记表缺失时直接试 <id>.glb。
let manifestP = null;
function manifest() {
  if (!manifestP) manifestP = fetch(MODEL_DIR + "models.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return manifestP;
}
function loadGLB(id) {
  if (cache.has(id)) return cache.get(id);
  const p = manifest().then((mf) => {
    let entry = null;
    if (mf) { entry = mf[id]; if (!entry) return null; if (typeof entry === "string") entry = { file: entry }; }
    // v：模型版本号。换了模型就把 models.json 里的 v 加一，玩家浏览器就不会继续用缓存里的旧模型。
    const url = MODEL_DIR + (entry?.file || id + ".glb") + (entry?.v ? "?v=" + encodeURIComponent(entry.v) : "");
    return new Promise((res) => loader.load(url, (g) => { g.userData.rotateY = entry?.rotateY || 0; res(g); }, undefined, (e) => { console.warn("模型加载失败，用占位：", url, e?.message || e); res(null); }));
  }).catch(() => null);
  cache.set(id, p);
  return p;
}

export function attachModel(character, id, targetHeight) {
  return loadGLB(id).then((gltf) => {
    if (!gltf || character.disposed) return false;
    const model = cloneSkinned(gltf.scene); // 每个角色实例各用一份（缓存的原件不动）
    // 统一身高、脚贴地、居中
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const h = box.max.y - box.min.y;
    if (!(h > 0.01)) return false;
    const s = targetHeight / h;
    model.scale.multiplyScalar(s);
    model.updateMatrixWorld(true);
    box.setFromObject(model);
    const c = box.getCenter(new THREE.Vector3());
    model.position.x -= c.x; model.position.z -= c.z; model.position.y -= box.min.y;
    model.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.castShadow = character.shadows;
        o.frustumCulled = false;
        // 动漫写实阳光边缘光（Rim Light），让角色轮廓在树林和阳光下更立体通透
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const mt of mats) {
          if (!mt || mt.userData._rim) continue;
          mt.userData._rim = true;
          mt.onBeforeCompile = (sh) => {
            sh.fragmentShader = sh.fragmentShader.replace(
              "#include <dithering_fragment>",
              `{
                vec3 N = normalize(vNormal);
                vec3 V = normalize(vViewPosition);
                float rim = pow(1.0 - max(dot(N, V), 0.0), 3.2);
                gl_FragColor.rgb += vec3(1.0, 0.93, 0.78) * rim * 0.22;
              }
              #include <dithering_fragment>`
            );
          };
        }
      }
    });
    const holder = new THREE.Group(); holder.add(model);
    holder.rotation.y = gltf.userData.rotateY || 0; // 模型默认应面朝 +Z（glTF 惯例），不是的话在 models.json 里写 rotateY
    character.root.add(holder);
    character.body.visible = false; // 占位隐藏，但骨架照算
    const mixer = new THREE.AnimationMixer(model);
    const clips = matchClips(gltf.animations || []);
    const actions = {};
    for (const [k, clip] of Object.entries(clips)) {
      const a = mixer.clipAction(clip);
      if (k === "jump" || k === "pick" || k === "chop") { a.setLoop(k === "chop" ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = true; }
      actions[k] = a;
    }
    character.model = { holder, mixer, actions, current: null, baseRotateY: holder.rotation.y };
    if (actions.idle) { actions.idle.play(); character.model.current = "idle"; }
    return true;
  });
}

// 每帧：按速度/动作切 idle/walk/run，crossFade
export function updateModel(character, dt, speed) {
  const m = character.model; if (!m) return;
  const A = m.actions;
  let want = "idle";
  const act = character.action?.type;
  if ((act === "chop" || act === "slash") && A.chop) want = "chop";
  else if ((act === "pick" || act === "reach") && A.pick) want = "pick";
  else if (act === "land" && A.jump) want = "jump";
  else if (speed > 3.9 && (A.run || A.walk)) want = A.run ? "run" : "walk";
  else if (speed > 0.15 && (A.walk || A.run)) want = A.walk ? "walk" : "run";
  if (!A[want]) want = A.idle ? "idle" : m.current;
  if (want && want !== m.current) {
    const next = A[want], prev = A[m.current];
    next.reset(); next.enabled = true; next.setEffectiveWeight(1); next.play();
    if (prev) prev.crossFadeTo(next, act === "slash" ? 0.08 : 0.25, false);
    m.current = want;
  }
  if (A.chop && m.current === "chop") A.chop.timeScale = act === "slash" ? 2.5 : 1.0;
  if (A.walk && m.current === "walk") A.walk.timeScale = THREE.MathUtils.clamp(speed / 3.0, 0.5, 1.6);
  if (A.run && m.current === "run") A.run.timeScale = THREE.MathUtils.clamp(speed / 5.0, 0.6, 1.4);
  // 挥砍时的蓄力扭身 → 疾速横斩 → 踏步收招（叠加在 Q 版模型上，打击感更干脆）
  if (act === "slash" && character.action) {
    const k = Math.min(1, character.action.t / character.action.dur);
    let twist = 0, lean = 0, lunge = 0;
    if (k < 0.22) {
      const u = k / 0.22;
      twist = -0.62 * u; lean = -0.1 * u; lunge = -0.06 * u;
    } else if (k < 0.58) {
      const u = (k - 0.22) / 0.36;
      const e = 1 - Math.pow(1 - u, 3);
      twist = THREE.MathUtils.lerp(-0.62, 0.78, e);
      lean = THREE.MathUtils.lerp(-0.1, 0.22, e);
      lunge = Math.sin(u * Math.PI) * 0.28;
    } else {
      const u = (k - 0.58) / 0.42;
      twist = THREE.MathUtils.lerp(0.78, 0, u);
      lean = THREE.MathUtils.lerp(0.22, 0, u);
      lunge = 0;
    }
    m.holder.rotation.y = m.baseRotateY + twist;
    m.holder.rotation.x = lean;
    m.holder.position.z = lunge;
  } else {
    const k = Math.min(1, dt * 14);
    m.holder.rotation.y += (m.baseRotateY - m.holder.rotation.y) * k;
    m.holder.rotation.x *= 1 - k;
    m.holder.position.z *= 1 - k;
  }
  m.mixer.update(dt);
}
