// 人物：程序生成的分部件骨架（髋-腿-膝、脊-肩-肘、头），袍子前后片随腿摆动，宽袖随手臂滞后摆动。
// 原创造型：瘦高、棱角分明的动漫向写实比例（约 7.5 头身），衣装整洁。
import * as THREE from "three";
import { CHARACTERS } from "./logic.js";
import { attachModel, updateModel } from "./avatar.js";

// 八仙外观：袍色、里衬/领、腰带、发色、肤色、配件、体型
export const LOOKS = {
  "吕洞宾": { robe: 0x3d6f9e, inner: 0xf1ede2, sash: 0x1f3550, trim: 0xd9b45a, hair: 0x15161a, skin: 0xe9c6a5, hat: "jin", acc: ["sword"], beard: "short" },
  "铁拐李": { robe: 0x5b5a3c, inner: 0xe8e1cc, sash: 0x3a2a1c, trim: 0xb89048, hair: 0x2a2622, skin: 0xd9ae86, hat: "band", acc: ["crutch", "gourd"], beard: "full" },
  "汉钟离": { robe: 0xb5452e, inner: 0xf3e6cf, sash: 0x6e2a1c, trim: 0xe0b85a, hair: 0x1b1a1a, skin: 0xe3bb94, hat: "twin", acc: ["fan"], beard: "long" },
  "张果老": { robe: 0x7c7f86, inner: 0xeeeae0, sash: 0x3f4250, trim: 0xc9a75a, hair: 0xe9e7e2, skin: 0xe0b994, hat: "cap", acc: ["drum"], beard: "white", height: 0.97 },
  "何仙姑": { robe: 0xd98aa0, inner: 0xfbf1ee, sash: 0x9a4462, trim: 0xe9c46a, hair: 0x18141a, skin: 0xf1d0b6, hat: "lotus", acc: ["lotus"], female: true, height: 0.96 },
  "蓝采和": { robe: 0x4b8fc4, inner: 0xf0f4f2, sash: 0x2a5d7e, trim: 0xe6c060, hair: 0x1d1a18, skin: 0xefcaa8, hat: "bandYoung", acc: ["basket"], height: 0.97 },
  "韩湘子": { robe: 0x3f8a6a, inner: 0xf2f0e4, sash: 0x1f4a3a, trim: 0xd9b45a, hair: 0x141414, skin: 0xedc8a6, hat: "bun", acc: ["flute"], height: 0.98 },
  "曹国舅": { robe: 0x8e2a2e, inner: 0xf2e6cf, sash: 0x3a1a1c, trim: 0xe6c060, hair: 0x161616, skin: 0xe6c09c, hat: "official", acc: ["tablet"], beard: "short", plump: true },
};

// 国潮祥云纹边（程序画）
let trimTexCache = {};
function trimTexture(base, gold) {
  const key = base + "_" + gold;
  if (trimTexCache[key]) return trimTexCache[key];
  const c = document.createElement("canvas"); c.width = 128; c.height = 32;
  const g = c.getContext("2d");
  g.fillStyle = "#" + new THREE.Color(base).getHexString(); g.fillRect(0, 0, 128, 32);
  g.strokeStyle = "#" + new THREE.Color(gold).getHexString(); g.lineWidth = 2.2; g.lineCap = "round";
  g.beginPath(); g.moveTo(0, 3); g.lineTo(128, 3); g.moveTo(0, 29); g.lineTo(128, 29); g.stroke();
  for (let i = 0; i < 4; i++) {
    const cx = 16 + i * 32;
    g.beginPath(); g.arc(cx, 16, 7, Math.PI * 0.9, Math.PI * 2.6); g.stroke();
    g.beginPath(); g.arc(cx, 16, 3, Math.PI * 1.2, Math.PI * 2.4); g.stroke();
    g.beginPath(); g.moveTo(cx + 7, 16); g.quadraticCurveTo(cx + 12, 8, cx + 16, 16); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(6, 1);
  trimTexCache[key] = t; return t;
}

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...extra });

function lathe(profile, seg = 16, phiStart = 0, phiLen = Math.PI * 2) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg, phiStart, phiLen);
}
function limb(r0, r1, len, mat, seg = 8) {
  const g = new THREE.CylinderGeometry(r1, r0, len, seg); g.translate(0, -len / 2, 0);
  return new THREE.Mesh(g, mat);
}

export class Character {
  constructor(name, { shadows = true } = {}) {
    this.name = name;
    const L = LOOKS[name];
    this.look = L;
    const root = new THREE.Group();
    this.root = root;
    const H = L.height || 1;
    const fem = !!L.female, plump = !!L.plump;
    const wScale = plump ? 1.14 : fem ? 0.9 : 1;

    const mRobe = std(L.robe, { roughness: 0.82 });
    const mInner = std(L.inner, { roughness: 0.85 });
    const mSash = std(L.sash, { roughness: 0.8 });
    const mTrim = new THREE.MeshStandardMaterial({ map: trimTexture(L.robe, L.trim), roughness: 0.6, metalness: 0.15 });
    const mSkin = std(L.skin, { roughness: 0.6 });
    const mHair = std(L.hair, { roughness: 0.55 });
    const mShoe = std(0x1d1c1f, { roughness: 0.9 });
    const mSole = std(0xf2efe6);
    const mDark = std(0x141014, { roughness: 0.4 });
    const mGold = std(L.trim, { roughness: 0.35, metalness: 0.6 });
    this.mats = [mRobe, mInner, mSash, mTrim, mSkin, mHair];

    const body = new THREE.Group(); body.scale.set(1, H, 1); root.add(body);
    this.body = body;
    // ---- 髋 ----
    const hips = new THREE.Group(); hips.position.y = 0.98; body.add(hips); this.hips = hips;
    this.hipY = 0.98;
    // 腿
    const mkLeg = (side) => {
      const thigh = new THREE.Group(); thigh.position.set(0.095 * side * wScale, 0, 0); hips.add(thigh);
      const tm = limb(0.078, 0.062, 0.46, mInner); thigh.add(tm);
      const knee = new THREE.Group(); knee.position.y = -0.46; thigh.add(knee);
      const sm = limb(0.06, 0.045, 0.44, mInner); knee.add(sm);
      // 绑腿（干净的布条）
      const wrap = limb(0.052, 0.05, 0.16, mSash); wrap.position.y = -0.27; knee.add(wrap);
      const ankle = new THREE.Group(); ankle.position.y = -0.44; knee.add(ankle);
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.24), mShoe); shoe.position.set(0, -0.035, 0.05); ankle.add(shoe);
      const toe = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.06), mShoe); toe.position.set(0, -0.02, 0.18); toe.rotation.x = -0.4; ankle.add(toe);
      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.02, 0.25), mSole); sole.position.set(0, -0.075, 0.055); ankle.add(sole);
      return { thigh, knee, ankle };
    };
    this.legL = mkLeg(1); this.legR = mkLeg(-1);

    // 袍下摆：前后两片，挂在腰上
    const skirtProf = [[0.15 * wScale, 0], [0.19 * wScale, -0.2], [0.25 * wScale, -0.5], [0.3 * wScale, -0.72]];
    const mkPanel = (phi0) => {
      const g = new THREE.Group(); hips.add(g); g.position.y = 0.06;
      const m = new THREE.Mesh(lathe(skirtProf, 12, phi0, Math.PI), mRobe); m.material.side = THREE.DoubleSide; g.add(m);
      const hem = new THREE.Mesh(lathe([[0.296 * wScale, -0.66], [0.305 * wScale, -0.74]], 12, phi0, Math.PI), mTrim); hem.material = mTrim.clone(); hem.material.side = THREE.DoubleSide; g.add(hem);
      g.scale.z = 0.82;
      return g;
    };
    // Lathe：phi 从 +z 起算，正面朝 +z
    this.skirtF = mkPanel(-Math.PI / 2);
    this.skirtB = mkPanel(Math.PI / 2);

    // ---- 脊/上身 ----
    const spine = new THREE.Group(); spine.position.y = 0.04; hips.add(spine); this.spine = spine;
    const chestG = new THREE.Group(); spine.add(chestG); this.chest = chestG;
    const torsoProf = [[0.0, 0.0], [0.15 * wScale, 0.0], [0.155 * wScale * (plump ? 1.1 : 1), 0.16], [0.175 * wScale, 0.34], [0.2 * wScale * (fem ? 0.92 : 1), 0.47], [0.12, 0.54], [0.0, 0.55]];
    const torso = new THREE.Mesh(lathe(torsoProf, 16), mRobe); torso.scale.z = 0.66; chestG.add(torso);
    // 交领：内衬 V 领 + 外领边
    const collarL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.3, 0.02), mTrim); collarL.position.set(0.05, 0.4, 0.118); collarL.rotation.z = 0.5; chestG.add(collarL);
    const collarR = collarL.clone(); collarR.position.x = -0.05; collarR.rotation.z = -0.5; chestG.add(collarR);
    const innerV = new THREE.Mesh(new THREE.CircleGeometry(0.07, 3), mInner); innerV.position.set(0, 0.47, 0.121); innerV.rotation.z = Math.PI / 2 * 3; chestG.add(innerV);
    const backCollar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 6, 14, Math.PI), mTrim); backCollar.position.set(0, 0.53, -0.02); backCollar.rotation.x = Math.PI / 2 + 0.3; backCollar.rotation.z = Math.PI; chestG.add(backCollar);
    // 腰带 + 背后垂下的带子（背影可见）
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.158 * wScale, 0.158 * wScale, 0.08, 16), mSash); belt.scale.z = 0.7; belt.position.y = 0.03; chestG.add(belt);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), mSash); knot.position.set(0, 0.03, -0.11); chestG.add(knot);
    this.tails = [];
    for (const s of [-1, 1]) {
      const tg = new THREE.Group(); tg.position.set(0.03 * s, 0.01, -0.115); chestG.add(tg);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.38, 0.01), mSash); tail.position.y = -0.19; tg.add(tail);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.047, 0.05, 0.012), mGold); tip.position.y = -0.37; tg.add(tip);
      this.tails.push(tg);
    }
    // 脖子 + 头
    const neck = limb(0.048, 0.045, 0.12, mSkin); neck.position.y = 0.64; chestG.add(neck);
    const head = new THREE.Group(); head.position.y = 0.63; chestG.add(head); this.head = head;
    const hg = new THREE.SphereGeometry(0.105, 20, 16);
    { // 削出棱角的下颌和尖下巴
      const p = hg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        if (y < 0) { const k = 1 + y * (fem ? 2.6 : 2.3); x *= k; z *= (1 + y * 1.2); if (z > 0) z *= 1.04; y *= 1.22; }
        x *= 0.88;
        p.setXYZ(i, x, y, z);
      }
      hg.computeVertexNormals();
    }
    const headM = new THREE.Mesh(hg, mSkin); headM.position.y = 0.11; head.add(headM);
    // 五官（正面，选人时看得到）
    const eyeG = new THREE.SphereGeometry(0.016, 8, 6); eyeG.scale(1.5, 0.75, 0.5);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(eyeG, mDark); e.position.set(0.034 * s, 0.118, 0.099); e.rotation.z = -0.18 * s; head.add(e);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 5, 4), std(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.6 })); hl.position.set(0.03 * s, 0.121, 0.106); head.add(hl);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.007, 0.008), mHair); brow.position.set(0.036 * s, 0.142, 0.1); brow.rotation.z = -0.22 * s; head.add(brow);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), mSkin); ear.scale.set(0.5, 1.2, 0.9); ear.position.set(0.092 * s, 0.105, 0); head.add(ear);
    }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.04, 4), mSkin); nose.position.set(0, 0.095, 0.108); nose.rotation.x = 0.35; head.add(nose);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.004, 0.004), std(0x9a4b42)); mouth.position.set(0, 0.058, 0.098); head.add(mouth);
    // 头发：后脑罩 + 鬓角
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.112, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), mHair);
    hairCap.position.set(0, 0.12, -0.008); hairCap.rotation.x = -0.35; hairCap.scale.set(0.9, 1, 1.02); head.add(hairCap);
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10, Math.PI * 0.6, Math.PI * 0.8, Math.PI * 0.3, Math.PI * 0.45), mHair);
    backHair.position.set(0, 0.1, -0.012); backHair.rotation.y = Math.PI; backHair.scale.set(0.95, 1.05, 1.02); head.add(backHair);
    for (const s of [-1, 1]) { const sb = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.07, 0.03), mHair); sb.position.set(0.084 * s, 0.1, 0.04); head.add(sb); }
    this._hair(L, head, mHair, mGold, mRobe, mInner, mSash);
    // 胡须
    if (L.beard) {
      const bc = L.beard === "white" ? 0xeeeeea : L.hair;
      const bm = std(bc, { roughness: 0.6 });
      const len = L.beard === "short" ? 0.06 : L.beard === "full" ? 0.09 : 0.14;
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.035, len, 6), bm); b.rotation.x = Math.PI; b.position.set(0, 0.03 - len / 2, 0.075); head.add(b);
      const mu = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.008, 0.01), bm); mu.position.set(0, 0.065, 0.1); head.add(mu);
    }

    // ---- 手臂 ----
    const mkArm = (side) => {
      const sh = new THREE.Group(); sh.position.set(0.19 * side * wScale * (fem ? 0.95 : 1), 0.49, 0); chestG.add(sh);
      const shoulderPad = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), mRobe); shoulderPad.scale.set(1, 0.8, 0.85); sh.add(shoulderPad);
      const up = limb(0.07, 0.064, 0.3, mRobe); sh.add(up);
      const elbow = new THREE.Group(); elbow.position.y = -0.3; sh.add(elbow);
      const fore = limb(0.05, 0.038, 0.26, mInner); elbow.add(fore);
      // 宽袖：从肘部向外张开，单独一个组，动起来滞后
      const sleeve = new THREE.Group(); elbow.add(sleeve);
      const sl = new THREE.Mesh(lathe([[0.068, 0.02], [0.1, -0.12], [0.13, -0.26], [0.125, -0.3]], 12), mRobe); sl.material = mRobe; sleeve.add(sl);
      sl.scale.z = 0.8;
      const cuff = new THREE.Mesh(lathe([[0.126, -0.27], [0.13, -0.31]], 12), mTrim); cuff.scale.z = 0.8; sleeve.add(cuff);
      const wrist = new THREE.Group(); wrist.position.y = -0.27; elbow.add(wrist);
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.03), mSkin); hand.position.y = -0.045; wrist.add(hand);
      const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.045, 0.02), mSkin); thumb.position.set(-0.03 * side, -0.03, 0.02); thumb.rotation.z = 0.4 * side; wrist.add(thumb);
      const grip = new THREE.Group(); grip.position.set(0, -0.07, 0.01); wrist.add(grip);
      return { sh, elbow, wrist, sleeve, grip };
    };
    this.armL = mkArm(1); this.armR = mkArm(-1);
    this._accessories(L, mGold, mDark, mSash, mRobe);

    // 阴影
    root.traverse((o) => { if (o.isMesh) { o.castShadow = shadows; o.receiveShadow = false; } });
    // 选中光环（神力残光，开场用）
    const aura = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    aura.position.y = 1; aura.scale.set(0.6, 1.1, 0.6); root.add(aura); aura.castShadow = false; this.aura = aura;

    this.phase = 0; this.t = Math.random() * 10; this.speed = 0;
    this.action = null; // {type, t, dur}
    this.sleeveLag = [0, 0];
    this.height = 1.85 * H;
    this.shadows = shadows;
    this.model = null;
    // 有 assets/models/<id>.glb 就换上（失败自动回退占位）
    this.modelReady = attachModel(this, CHARACTERS[name].id, this.height);
  }

  _hair(L, head, mHair, mGold, mRobe, mInner, mSash) {
    const add = (m, x, y, z) => { m.position.set(x, y, z); head.add(m); return m; };
    switch (L.hat) {
      case "jin": { // 纯阳巾：方顶帽，后垂两带
        const hat = add(new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.18), mSash), 0, 0.235, -0.01); hat.rotation.x = -0.15;
        const top = add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.14), mSash), 0, 0.29, -0.02); top.rotation.x = -0.15;
        const jade = add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.01), mGold), 0, 0.235, 0.085);
        for (const s of [-1, 1]) { const r = add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.26, 0.008), mSash), 0.04 * s, 0.09, -0.11); r.rotation.x = 0.2; }
        const tail = add(new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.32, 8), mHair), 0, -0.02, -0.09); tail.rotation.x = Math.PI + 0.25;
        break;
      }
      case "band": { // 铁拐李：金箍 + 披发（梳整齐）
        const band = add(new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 20), mGold), 0, 0.165, 0); band.rotation.x = Math.PI / 2 + 0.15; band.scale.set(0.9, 1.05, 1);
        const back = add(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.22, 0.05), mHair), 0, 0.02, -0.075); back.rotation.x = 0.15;
        break;
      }
      case "twin": { // 汉钟离：双髻
        for (const s of [-1, 1]) { add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), mHair), 0.06 * s, 0.24, -0.01); add(new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 5, 12), mGold), 0.06 * s, 0.215, -0.01).rotation.x = Math.PI / 2; }
        break;
      }
      case "cap": { // 张果老：软帽
        const cap = add(new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mRobe), 0, 0.15, -0.01); cap.scale.y = 1.25;
        add(new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.012, 6, 20), mSash), 0, 0.155, -0.01).rotation.x = Math.PI / 2;
        break;
      }
      case "lotus": { // 何仙姑：高髻 + 莲花簪 + 长发
        add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), mHair), 0, 0.25, -0.03).scale.set(1, 1.3, 1);
        const fl = new THREE.Group(); fl.position.set(0.05, 0.24, 0.02); head.add(fl);
        for (let k = 0; k < 5; k++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), std(0xf3a0b8)); p.position.set(Math.cos(k * 1.256) * 0.018, Math.sin(k * 1.256) * 0.018, 0); p.scale.z = 0.4; fl.add(p); }
        const long = add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.04), mHair), 0, -0.1, -0.085); long.rotation.x = 0.12;
        this.longHair = long;
        break;
      }
      case "bandYoung": { // 蓝采和：束发 + 发带
        add(new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), mHair), 0, 0.22, -0.06);
        add(new THREE.Mesh(new THREE.TorusGeometry(0.103, 0.01, 6, 20), mSash), 0, 0.17, 0).rotation.x = Math.PI / 2 + 0.1;
        for (const s of [-1, 1]) { const r = add(new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.2, 0.006), mSash), 0.03 * s, 0.07, -0.11); r.rotation.z = 0.1 * s; }
        break;
      }
      case "bun": { // 韩湘子：单髻 + 簪
        add(new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), mHair), 0, 0.245, -0.02);
        const pin = add(new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.16, 5), mGold), 0, 0.25, -0.02); pin.rotation.z = Math.PI / 2;
        break;
      }
      case "official": { // 曹国舅：官帽，两侧帽翅（背影一眼认出）
        const crown = add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.105, 0.14, 14), mHair), 0, 0.23, -0.01);
        add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mHair), 0, 0.29, -0.035);
        for (const s of [-1, 1]) { const w = add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.008), mHair), 0.18 * s, 0.25, -0.07); w.rotation.z = 0.05 * s; }
        add(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.01), mGold), 0, 0.22, 0.095);
        break;
      }
    }
  }

  _accessories(L, mGold, mDark, mSash, mRobe) {
    const wood = std(0x7a5232, { roughness: 0.8 });
    for (const a of L.acc) {
      if (a === "sword") { // 背剑（木剑，剑柄露在右肩后）
        const g = new THREE.Group(); g.position.set(0, 0.32, -0.13); g.rotation.z = 0.55; this.chest.add(g);
        const sc = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.75, 0.025), std(0x2a2624)); g.add(sc);
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.04), mGold); guard.position.y = 0.38; g.add(guard);
        const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 6), std(0x6b2a22)); hilt.position.y = 0.47; g.add(hilt);
        const tas = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.1, 6), std(0xc23b2a)); tas.position.y = 0.56; tas.rotation.x = Math.PI; g.add(tas);
      }
      if (a === "crutch") { // 铁拐：右手拄着
        const g = new THREE.Group(); this.armR.grip.add(g); this.crutch = g;
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.15, 6), std(0x4a4a4f, { metalness: 0.6, roughness: 0.4 })); rod.position.y = -0.45; g.add(rod);
        const top = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.035), std(0x4a4a4f, { metalness: 0.6, roughness: 0.4 })); top.position.y = 0.12; g.add(top);
        rod.position.y = -0.45 + 0.12;
      }
      if (a === "gourd") {
        const g = new THREE.Group(); g.position.set(0.17, -0.02, -0.03); this.chest.add(g);
        const m = std(0xc89b3a, { roughness: 0.45 });
        const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), m); b1.position.y = -0.1; g.add(b1);
        const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), m); b2.position.y = -0.02; g.add(b2);
        const cord = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 4, 10), std(0xc23b2a)); cord.position.y = 0.0; g.add(cord);
        this.gourd = g;
      }
      if (a === "fan") { // 蒲扇插在腰后
        const g = new THREE.Group(); g.position.set(-0.08, 0.12, -0.13); g.rotation.set(0.2, 0, -0.4); this.chest.add(g);
        const fan = new THREE.Mesh(new THREE.CircleGeometry(0.15, 14), std(0xd7b878, { side: THREE.DoubleSide })); fan.position.y = 0.17; g.add(fan);
        const h = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.16, 5), wood); g.add(h);
      }
      if (a === "drum") { // 道情筒背在背后
        const g = new THREE.Group(); g.position.set(0.05, 0.3, -0.15); g.rotation.z = -0.5; this.chest.add(g);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 10), std(0x9a7444)); g.add(tube);
        for (const y of [-0.28, 0.28]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.054, 0.03, 10), mGold); r.position.y = y; g.add(r); }
      }
      if (a === "lotus") { // 手持莲花
        const g = new THREE.Group(); this.armL.grip.add(g); g.rotation.x = -1.2;
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 4), std(0x4f8a3a)); st.position.y = 0.12; g.add(st);
        for (let k = 0; k < 7; k++) { const p = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 5), std(0xf3a0b8)); p.position.set(Math.cos(k * 0.9) * 0.03, 0.29, Math.sin(k * 0.9) * 0.03); p.rotation.set(Math.sin(k * 0.9) * 0.5, 0, -Math.cos(k * 0.9) * 0.5); g.add(p); }
      }
      if (a === "basket") { // 花篮背在背后
        const g = new THREE.Group(); g.position.set(0, 0.26, -0.19); this.chest.add(g);
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.09, 0.16, 12, 1, true), std(0xc9a464, { side: THREE.DoubleSide })); g.add(b);
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.01, 5, 16, Math.PI), std(0xa88448)); handle.position.y = 0.07; g.add(handle);
        for (let k = 0; k < 4; k++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), std([0xe96b6b, 0xf2d15c, 0xffffff, 0xe6a0d0][k])); f.position.set(Math.cos(k * 1.6) * 0.07, 0.07, Math.sin(k * 1.6) * 0.06); g.add(f); }
      }
      if (a === "flute") { // 笛子插在腰带上
        const g = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.45, 6), std(0x6a8a3a)); g.position.set(0.12, 0.05, -0.08); g.rotation.set(0.3, 0, 1.2); this.chest.add(g);
        const tas = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.1, 6), std(0xc23b2a)); tas.position.set(0.24, 0.0, -0.1); this.chest.add(tas);
      }
      if (a === "tablet") { // 玉板（笏）挂在腰侧
        const g = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.012), std(0xd8e6d0, { roughness: 0.3 })); g.position.set(-0.17, -0.05, 0); g.rotation.z = 0.1; this.chest.add(g);
      }
    }
  }

  // 动作：pick 弯腰采、chop 挥砍、reach 抬手摘
  play(type, dur) { this.action = { type, t: 0, dur }; }

  update(dt, speed, wading = false) {
    this.t += dt;
    const sp = THREE.MathUtils.lerp(this.speed, speed, Math.min(1, dt * 10)); this.speed = sp;
    const w = Math.min(1, sp / 3.2);
    this.phase += dt * (2.0 + sp * 1.7) * (sp > 0.05 ? 1 : 0);
    const p = this.phase, t = this.t;
    const s = Math.sin(p), c = Math.cos(p);
    const A = 0.62 * w * (wading ? 0.8 : 1);

    // 待机：呼吸、重心轻移、看看四周
    const idle = 1 - w;
    const breath = Math.sin(t * 1.7);
    const look = Math.sin(t * 0.35) * 0.35 + Math.sin(t * 0.13) * 0.2;

    let thL = -s * A, thR = s * A;
    let knL = w * (0.12 + Math.max(0, c) * 0.85 * A / 0.62), knR = w * (0.12 + Math.max(0, -c) * 0.85 * A / 0.62);
    let shL = s * 0.45 * w + idle * 0.04, shR = -s * 0.45 * w + idle * 0.04;
    let elL = -0.22 - w * (0.15 + Math.max(0, -s) * 0.3), elR = -0.22 - w * (0.15 + Math.max(0, s) * 0.3);
    let spineX = 0.06 * w + idle * 0.0, spineY = s * 0.09 * w, hipY = this.hipY - Math.abs(c) * 0.035 * w + 0.012 * w;
    let headX = -0.04 * w, headY = idle * look * 0.8;
    let shZL = 0.08 + idle * 0.02 * breath, shZR = -0.08 - idle * 0.02 * breath;
    let hipsRotZ = c * 0.035 * w + idle * Math.sin(t * 0.5) * 0.015;

    // 动作覆盖
    if (this.action) {
      const a = this.action; a.t += dt;
      const k = Math.min(1, a.t / a.dur);
      const env = Math.min(1, k * 5, (1 - k) * 5);
      if (a.type === "pick") {
        const bend = env;
        hipY = THREE.MathUtils.lerp(hipY, this.hipY - 0.32, bend);
        thL = THREE.MathUtils.lerp(thL, -1.25, bend); thR = THREE.MathUtils.lerp(thR, -0.55, bend);
        knL = THREE.MathUtils.lerp(knL, 1.6, bend); knR = THREE.MathUtils.lerp(knR, 1.35, bend);
        spineX = THREE.MathUtils.lerp(spineX, 0.55, bend);
        shR = THREE.MathUtils.lerp(shR, -0.9 + Math.sin(a.t * 10) * 0.15, bend); elR = THREE.MathUtils.lerp(elR, -0.3, bend);
        shL = THREE.MathUtils.lerp(shL, -0.5, bend); elL = THREE.MathUtils.lerp(elL, -0.6, bend);
        headX = THREE.MathUtils.lerp(headX, 0.35, bend);
      } else if (a.type === "chop") {
        const cyc = (a.t * 1.6) % 1; // 每 0.62 秒砍一下
        const raise = cyc < 0.6 ? cyc / 0.6 : 1 - (cyc - 0.6) / 0.4 * 1.2;
        const r = Math.max(-0.2, raise);
        shL = THREE.MathUtils.lerp(shL, -0.6 - r * 1.9, env); shR = THREE.MathUtils.lerp(shR, -0.6 - r * 1.9, env);
        elL = THREE.MathUtils.lerp(elL, -0.5, env); elR = THREE.MathUtils.lerp(elR, -0.5, env);
        spineY = THREE.MathUtils.lerp(spineY, 0.35 - r * 0.5, env); spineX = THREE.MathUtils.lerp(spineX, 0.2 - r * 0.15, env);
        thL = THREE.MathUtils.lerp(thL, -0.35, env); knL = THREE.MathUtils.lerp(knL, 0.35, env);
        thR = THREE.MathUtils.lerp(thR, 0.25, env); knR = THREE.MathUtils.lerp(knR, 0.25, env);
        hipY = THREE.MathUtils.lerp(hipY, this.hipY - 0.05, env);
        a.hitPulse = cyc > 0.6 && cyc < 0.7;
      } else if (a.type === "reach") {
        shR = THREE.MathUtils.lerp(shR, -2.4, env); elR = THREE.MathUtils.lerp(elR, -0.2, env);
        shL = THREE.MathUtils.lerp(shL, -1.5, env); elL = THREE.MathUtils.lerp(elL, -0.5, env);
        headX = THREE.MathUtils.lerp(headX, -0.35, env); spineX = THREE.MathUtils.lerp(spineX, -0.08, env);
      } else if (a.type === "land") { // 落地缓冲
        const bend = Math.sin(k * Math.PI);
        hipY = this.hipY - 0.3 * bend; thL = -0.9 * bend; thR = -0.9 * bend; knL = 1.5 * bend; knR = 1.5 * bend; spineX = 0.3 * bend;
        shL = shR = -0.3 * bend; shZL = 0.5 * bend; shZR = -0.5 * bend;
      } else if (a.type === "slash") { // 蓄力 → 横向/斜向疾速挥砍 → 收招
        let twist, armX, armZ, lean, lunge;
        if (k < 0.22) {
          const u = k / 0.22;
          twist = -0.68 * u; armX = -2.2 * u; armZ = -0.75 * u; lean = -0.1 * u; lunge = 0;
        } else if (k < 0.58) {
          const u = (k - 0.22) / 0.36;
          const e = 1 - Math.pow(1 - u, 3);
          twist = THREE.MathUtils.lerp(-0.68, 0.85, e);
          armX = THREE.MathUtils.lerp(-2.2, -0.35, e);
          armZ = THREE.MathUtils.lerp(-0.75, 0.72, e);
          lean = THREE.MathUtils.lerp(-0.1, 0.26, e);
          lunge = Math.sin(u * Math.PI) * 0.08;
        } else {
          const u = (k - 0.58) / 0.42;
          twist = THREE.MathUtils.lerp(0.85, 0, u);
          armX = THREE.MathUtils.lerp(-0.35, 0, u);
          armZ = THREE.MathUtils.lerp(0.72, 0, u);
          lean = THREE.MathUtils.lerp(0.26, 0, u);
          lunge = 0;
        }
        spineY = THREE.MathUtils.lerp(spineY, twist, env);
        spineX = THREE.MathUtils.lerp(spineX, lean, env);
        shR = THREE.MathUtils.lerp(shR, armX, env);
        shZR = THREE.MathUtils.lerp(shZR, armZ, env);
        elR = THREE.MathUtils.lerp(elR, -0.15, env);
        shL = THREE.MathUtils.lerp(shL, -0.5, env);
        hipY = THREE.MathUtils.lerp(hipY, this.hipY - lunge, env);
        a.hitPulse = k >= 0.25 && k <= 0.48;
      } else if (a.type === "cheer") {
        const bend = env;
        shR = THREE.MathUtils.lerp(shR, -2.8, bend); elR = THREE.MathUtils.lerp(elR, -0.1, bend);
      }
      if (a.t >= a.dur) this.action = null;
    }

    this.hips.position.y = hipY;
    this.hips.rotation.z = hipsRotZ;
    this.legL.thigh.rotation.x = thL; this.legR.thigh.rotation.x = thR;
    this.legL.knee.rotation.x = knL; this.legR.knee.rotation.x = knR;
    // 脚掌保持贴地
    this.legL.ankle.rotation.x = -(thL + knL) * 0.7; this.legR.ankle.rotation.x = -(thR + knR) * 0.7;
    this.spine.rotation.set(spineX, spineY, -hipsRotZ * 0.6);
    this.chest.scale.set(1 + idle * breath * 0.008, 1 + idle * breath * 0.01, 1 + idle * breath * 0.012);
    this.head.rotation.set(headX, headY - spineY * 0.7, 0);
    this.armL.sh.rotation.set(shL, 0, shZL); this.armR.sh.rotation.set(shR, 0, shZR);
    this.armL.elbow.rotation.x = elL; this.armR.elbow.rotation.x = elR;
    // 袍前后片：跟着最靠前/最靠后的腿
    const fwd = Math.min(thL, thR, 0), back = Math.max(thL, thR, 0);
    this.skirtF.rotation.x = fwd * 0.85; this.skirtB.rotation.x = back * 0.85 + spineX * 0.3;
    // 宽袖滞后摆
    for (const [i, arm, sh] of [[0, this.armL, shL], [1, this.armR, shR]]) {
      const target = -(sh + (i ? elR : elL)) * 0.55;
      this.sleeveLag[i] = THREE.MathUtils.lerp(this.sleeveLag[i], target, Math.min(1, dt * 6));
      arm.sleeve.rotation.x = this.sleeveLag[i] + Math.sin(t * 2.1 + i) * 0.03;
    }
    // 腰带尾巴
    this.tails.forEach((tg, i) => { tg.rotation.x = 0.1 + w * (0.35 + Math.sin(p * 2 + i) * 0.12) + Math.sin(t * 1.9 + i) * 0.04; });
    if (this.longHair) this.longHair.rotation.x = 0.12 + w * 0.18 + Math.sin(p * 2) * 0.03 * w;
    if (this.crutch) this.crutch.rotation.x = -(shR + elR) * 0.9;
    if (this.gourd) this.gourd.rotation.x = Math.sin(p * 2) * 0.25 * w;
    if (this.model) updateModel(this, dt, sp);
  }

  dispose() {
    this.disposed = true;
    if (this.model) this.model.mixer.stopAllAction();
    this.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } });
  }
}
