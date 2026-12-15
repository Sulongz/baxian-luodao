// 主线任务系统：
// 1. 三元圆满（饱腹/水分/体力全满）触发「二郎神 · 杨戬」BOSS 战
// 2. 击败杨戬后，在全岛 7 处封印阵解救其余 7 位八仙（加载真实 Q 版模型）
// 3. 八仙重聚南岸码头建造「大仙舟」，所有人登船扬帆起航前往天庭
// 4. 渡海途中迎战 3 批海盗（黑风先锋 → 赤焰海盗团 → 海盗王·覆海蛟），打完 3 批海盗抵达天庭通关！
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { CHARACTERS, isTripleFull, addItem, clampStats } from "./logic.js";
import { heightAt, streamZ } from "./terrain.js";

const loader = new GLTFLoader();

export const BOSS_POS = { x: 26, z: 14 };
export const SHIP_POS = { x: 4, z: 36 };

const RESCUE_SLOTS = [
  { x: 52, z: 16, zone: "海滩东岸" },
  { x: 10, z: -18, zone: "林缘松林" },
  { x: -16, z: streamZ(-16) + 5.5, zone: "溪谷桥畔" },
  { x: -86, z: -92, zone: "桃林亭前" },
  { x: -30, z: -96, zone: "密林深处" },
  { x: -42, z: -184, zone: "竹海幽径" },
  { x: 34, z: -72, zone: "山脚古道" },
];

const RESCUE_LINES = {
  "吕洞宾": "多谢道友破阵！纯阳剑意已归，共赴渡海大计！",
  "铁拐李": "哈哈，杨戬那厮的封印也困不住咱八仙！码头见！",
  "汉钟离": "痛快！待老夫回码头扇风助航，早日归位！",
  "张果老": "老夫这把老骨头差点散架，多亏道友拔剑相救！",
  "何仙姑": "多谢相救！清莲重开，我这就去海边码头等你！",
  "蓝采和": "终于自由啦！咱们凑齐八仙一起造船过海咯！",
  "韩湘子": "多谢道友！待仙舟落成，我为诸位吹笛助兴！",
  "曹国舅": "大恩不言谢！造船之事包在我身上，码头汇合！",
};

const PIRATE_WAVES = [
  {
    title: "第 1/3 批海盗 · 黑风先锋",
    ships: [
      { ox: -9.5, oz: 5.5, hp: 12, scale: 0.95, boss: false },
      { ox: 9.5, oz: 5.5, hp: 12, scale: 0.95, boss: false },
      { ox: 0.0, oz: 12.0, hp: 14, scale: 1.0, boss: false },
    ],
  },
  {
    title: "第 2/3 批海盗 · 东海赤焰团",
    ships: [
      { ox: -10.0, oz: 2.0, hp: 16, scale: 1.05, boss: false },
      { ox: 10.0, oz: 2.0, hp: 16, scale: 1.05, boss: false },
      { ox: -7.5, oz: 11.0, hp: 16, scale: 1.05, boss: false },
      { ox: 7.5, oz: 11.0, hp: 16, scale: 1.05, boss: false },
    ],
  },
  {
    title: "第 3/3 批海盗 · 南海海盗王 覆海蛟",
    ships: [
      { ox: -10.5, oz: 4.5, hp: 16, scale: 1.0, boss: false },
      { ox: 10.5, oz: 4.5, hp: 16, scale: 1.0, boss: false },
      { ox: 0.0, oz: 12.5, hp: 48, scale: 1.55, boss: true },
    ],
  },
];

function makePirateFlagTex(boss = false) {
  const c = document.createElement("canvas"); c.width = 128; c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = boss ? "#220a0c" : "#18181e";
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = boss ? "#f2b840" : "#c8382e";
  g.lineWidth = 8; g.strokeRect(8, 8, 112, 112);
  // 简化骷髅/海盗徽记
  g.fillStyle = boss ? "#ffd866" : "#f2ece0";
  g.beginPath(); g.arc(64, 52, 24, 0, Math.PI * 2); g.fill();
  g.fillRect(50, 68, 28, 16);
  g.fillStyle = "#18181e";
  g.beginPath(); g.arc(54, 50, 6, 0, Math.PI * 2); g.arc(74, 50, 6, 0, Math.PI * 2); g.fill();
  g.strokeStyle = boss ? "#ffd866" : "#f2ece0"; g.lineWidth = 7;
  g.beginPath(); g.moveTo(28, 102); g.lineTo(100, 82); g.moveTo(100, 102); g.lineTo(28, 82); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const pirateFlagStd = makePirateFlagTex(false);
const pirateFlagBoss = makePirateFlagTex(true);

function createPirateShipMesh(scale = 1, boss = false) {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: boss ? 0x2a1414 : 0x3a2618, roughness: 0.75 });
  const trimMat = new THREE.MeshStandardMaterial({ color: boss ? 0xd99b2e : 0xa82820, roughness: 0.45, metalness: boss ? 0.65 : 0.15 });
  const sailMat = new THREE.MeshStandardMaterial({ map: boss ? pirateFlagBoss : pirateFlagStd, roughness: 0.7, side: THREE.DoubleSide });
  const pirateMat = new THREE.MeshStandardMaterial({ color: boss ? 0xc8241e : 0x2c3442, roughness: 0.6 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xefc4a0, roughness: 0.65 });

  // 船体
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.9, 4.4), hullMat);
  hull.position.y = 0.4;
  const prow = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.8, 4), hullMat);
  prow.rotation.x = Math.PI / 2; prow.rotation.y = Math.PI / 4; prow.position.set(0, 0.55, 2.9);
  const railL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.4, 4.2), trimMat); railL.position.set(-1.0, 1.0, 0);
  const railR = railL.clone(); railR.position.x = 1.0;

  // 桅杆与黑骷髅风帆
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.2, 8), hullMat); mast.position.set(0, 2.5, 0.2);
  const sail = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.4), sailMat); sail.position.set(0, 2.8, 0.35);

  // 甲板海盗水手（红头巾 + 弯刀）
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.0, 8), pirateMat); body.position.set(0, 1.35, 1.2);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), headMat); head.position.set(0, 2.02, 1.2);
  const bandana = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.14, 10), trimMat); bandana.position.set(0, 2.12, 1.2);
  const sword = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.04), new THREE.MeshStandardMaterial({ color: 0xdce6f2, metalness: 0.8, roughness: 0.2 }));
  sword.position.set(0.45, 1.75, 1.45); sword.rotation.z = -0.35;

  g.add(hull, prow, railL, railR, mast, sail, body, head, bandana, sword);
  if (boss) {
    const glow = new THREE.PointLight(0xff5a28, 4.5, 16, 1.5);
    glow.position.set(0, 2.6, 1.0);
    g.add(glow);
  }
  g.scale.setScalar(scale);
  return g;
}

export class QuestSystem {
  constructor(scene, world, ctx) {
    this.scene = scene;
    this.world = world;
    this.ctx = ctx; // { puff, burstRing, sfx, toast, bigTag, floatDamage, setShake, hitstop, updateHUD, save, onVictory }
    this.boss = null;
    this.captives = [];
    this.ship = null;
    this.telegraphs = [];
    this.pirates = [];
    this.sailing = false;
    this.sailT = 0;
    this.pirateWave = 0; // 0=未开始, 1..3=当前海盗波次, 4=全灭冲向天庭
    this.waveDelay = 0;
    this.victoryT = 0;
    this.deckX = 0;
    this.deckZ = 1.6;
    this.playerChar = null;
    this._bossPromptCd = 0;
    this._victoryShown = false;
  }

  initForState(state) {
    if (!state) return;
    if (this.playerChar === state.character) {
      this._syncVisibility(state);
      return;
    }
    this.playerChar = state.character;
    this._buildBoss(state);
    this._buildCaptives(state);
    this._buildShip(state);
    this._syncVisibility(state);
  }

  _buildBoss(state) {
    if (this.boss) return;
    const x = BOSS_POS.x, z = BOSS_POS.z, y = heightAt(x, z);
    const root = new THREE.Group();
    root.position.set(x, y, z);
    this.scene.add(root);

    const arenaRing = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 4.7, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffc845, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    arenaRing.position.set(x, y + 0.08, z);
    this.scene.add(arenaRing);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 1.35, 34, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    beam.position.set(x, y + 17, z);
    this.scene.add(beam);

    const barrier = new THREE.Mesh(
      new THREE.SphereGeometry(2.4, 24, 18),
      new THREE.MeshBasicMaterial({ color: 0xffd66a, transparent: true, opacity: 0.22, wireframe: true, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    barrier.position.y = 1.6;
    root.add(barrier);

    const auraLight = new THREE.PointLight(0xffbe48, 4.5, 18, 1.5);
    auraLight.position.y = 2.6;
    root.add(auraLight);

    const fallback = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.45, 1.4, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0xd8e0ee, metalness: 0.6, roughness: 0.3 })
    );
    fallback.position.y = 1.3;
    root.add(fallback);

    const boss = {
      root, arenaRing, beam, barrier, auraLight,
      model: fallback, weaponParts: [], meshes: [],
      x, z, y, homeX: x, homeZ: z, h: 0,
      hp: 60, maxHp: 60,
      alive: !state.bossDefeated,
      active: !!state.bossUnlocked && !state.bossDefeated,
      atkCd: 1.8, hitFlash: 0, swingT: 0,
    };
    this.boss = boss;

    loader.load("assets/models/boss/yangjian.glb", (gltf) => {
      const m = gltf.scene;
      m.scale.setScalar(1.22);
      m.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true; o.receiveShadow = true;
          o.material = o.material.clone();
          boss.meshes.push(o);
        }
        if (o.name === "WeaponShaft" || o.name === "WeaponBlade") boss.weaponParts.push(o);
      });
      root.add(m);
      fallback.visible = false;
      boss.model = m;
    });
  }

  _buildCaptives(state) {
    if (this.captives.length) return;
    const others = Object.keys(CHARACTERS).filter((name) => name !== state.character);
    const rescuedSet = new Set(state.rescued || []);

    others.forEach((name, idx) => {
      const slot = RESCUE_SLOTS[idx % RESCUE_SLOTS.length];
      const ch = CHARACTERS[name];
      const y = heightAt(slot.x, slot.z);
      const group = new THREE.Group();
      group.position.set(slot.x, y, slot.z);
      this.scene.add(group);

      const cage = new THREE.Group();
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.05, 3.2, 14, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xb678ff, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
      );
      pillar.position.y = 1.6;
      const tallBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.55, 28, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x7ef5d2, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
      );
      tallBeam.position.y = 14;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.15, 0.055, 8, 28).rotateX(Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xffd66a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      ring.position.y = 0.22;
      cage.add(pillar, tallBeam, ring);
      group.add(cage);

      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.28, 0.7, 6, 10),
        new THREE.MeshStandardMaterial({ color: 0x7be0c4, roughness: 0.5 })
      );
      body.position.y = 0.7;
      group.add(body);

      const cap = {
        name, id: ch.id, zone: slot.zone,
        x: slot.x, z: slot.z, y,
        group, cage, ring, model: body,
        rescued: rescuedSet.has(name),
        dockIdx: idx,
      };
      this.captives.push(cap);

      if (cap.rescued) this._placeAtDock(cap);

      loader.load(`assets/models/${ch.id}.glb?v=3`, (gltf) => {
        const m = gltf.scene;
        const box = new THREE.Box3().setFromObject(m);
        const h = box.max.y - box.min.y || 1.6;
        const sc = 1.55 / h;
        m.scale.setScalar(sc);
        m.position.y = -box.min.y * sc;
        m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        group.add(m);
        body.visible = false;
        cap.model = m;
      });
    });
  }

  _placeAtDock(cap) {
    const a = -0.9 + (cap.dockIdx / 6) * 1.8;
    const dx = SHIP_POS.x + Math.sin(a) * 5.2;
    const dz = SHIP_POS.z - 8.2 - Math.abs(Math.cos(a)) * 1.2;
    cap.x = dx; cap.z = dz; cap.y = heightAt(dx, dz);
    this.scene.add(cap.group);
    cap.group.position.set(dx, cap.y, dz);
    cap.group.rotation.y = Math.atan2(SHIP_POS.x - dx, SHIP_POS.z - dz);
    cap.cage.visible = false;
  }

  _placeAllOnShip() {
    if (!this.ship) return;
    const deckPts = [
      [-1.05, 2.2], [1.05, 2.2], [-1.15, 0.4], [1.15, 0.4],
      [-1.0, -1.2], [1.0, -1.2], [0, 3.3],
    ];
    this.captives.forEach((cap, idx) => {
      const [lx, lz] = deckPts[idx % deckPts.length];
      cap.cage.visible = false;
      this.ship.model.add(cap.group);
      cap.group.position.set(lx, 1.28, lz);
      cap.group.rotation.y = 0;
    });
  }

  _buildShip(state) {
    if (this.ship) return;
    const x = SHIP_POS.x, z = SHIP_POS.z;
    const y = -0.15;
    const group = new THREE.Group();
    group.position.set(x, y, z);
    this.scene.add(group);

    // 登船 / 造船码头光环（放在岸边干燥沙滩上 z = 28.5，方便玩家轻松走近）
    const dockZ = z - 7.5;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.4, 4.0, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x6ef2d6, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    ring.position.set(x, Math.max(0.15, heightAt(x, dockZ) + 0.12), dockZ);
    this.scene.add(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.9, 26, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x64f2d8, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    beam.position.set(x, 13, dockZ);
    this.scene.add(beam);

    const modelWrap = new THREE.Group();
    group.add(modelWrap);

    const ghostMat = new THREE.MeshBasicMaterial({ color: 0x7ef5d8, transparent: true, opacity: 0.28, wireframe: true, depthWrite: false });
    const ghostWrap = new THREE.Group();
    group.add(ghostWrap);

    this.ship = {
      group, model: modelWrap, ghost: ghostWrap, ring, beam,
      x, z, y, dockZ,
      built: !!state.built["仙舟"],
      baseZ: z,
    };

    loader.load("assets/models/landmarks/ship.glb", (gltf) => {
      const m = gltf.scene;
      m.rotation.y = 0;
      m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      modelWrap.add(m);

      const g = m.clone();
      g.traverse((o) => { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; o.receiveShadow = false; } });
      ghostWrap.add(g);

      if (this.ship.built) {
        modelWrap.visible = true;
        ghostWrap.visible = false;
        this._placeAllOnShip();
      } else {
        modelWrap.visible = false;
        ghostWrap.visible = true;
      }
    });
  }

  _syncVisibility(state) {
    if (this.boss) {
      this.boss.alive = !state.bossDefeated;
      this.boss.active = !!state.bossUnlocked && !state.bossDefeated;
      this.boss.root.visible = this.boss.alive;
      this.boss.arenaRing.visible = this.boss.alive;
      this.boss.beam.visible = this.boss.alive;
      this.boss.barrier.visible = this.boss.alive && !this.boss.active;
    }
    const showCaptives = !!state.bossDefeated;
    for (const c of this.captives) {
      c.group.visible = showCaptives;
      c.cage.visible = showCaptives && !c.rescued;
    }
    if (this.ship) {
      const allRescued = (state.rescued || []).length >= 7;
      const built = !!state.built["仙舟"];
      this.ship.built = built;
      this.ship.group.visible = allRescued || built;
      this.ship.model.visible = built;
      this.ship.ghost.visible = allRescued && !built;
      this.ship.ring.visible = (allRescued || built) && !this.sailing;
      this.ship.beam.visible = (allRescued || built) && !this.sailing;
    }
  }

  _clearPirates() {
    for (const p of this.pirates) {
      this.scene.remove(p.mesh);
    }
    this.pirates = [];
  }

  _spawnPirateWave(waveNum) {
    this._clearPirates();
    const def = PIRATE_WAVES[waveNum - 1];
    if (!def || !this.ship) return;
    this.pirateWave = waveNum;
    def.ships.forEach((sp, idx) => {
      const mesh = createPirateShipMesh(sp.scale, sp.boss);
      const x = this.ship.x + sp.ox * 2.2;
      const z = this.ship.z + sp.oz + 16;
      mesh.position.set(x, -0.2, z);
      this.scene.add(mesh);
      const meshes = [];
      mesh.traverse((o) => {
        if (o.isMesh) {
          o.material = o.material.clone();
          meshes.push(o);
        }
      });
      this.pirates.push({
        mesh, meshes,
        ox: sp.ox, oz: sp.oz,
        x, z,
        hp: sp.hp, maxHp: sp.hp,
        boss: sp.boss,
        alive: true, sinking: 0, hitFlash: 0,
        atkCd: 2.0 + idx * 0.9,
        phase: idx * 1.7,
      });
    });
    this.ctx.sfx.awaken();
    this.ctx.setShake(0.35);
    this.ctx.bigTag(def.title, "在船上按 J 挥剑 / F 施放法宝击退海盗！");
    this.ctx.toast(`${def.title} 来袭！快挥动神剑与法宝将海盗船击沉！`);
  }

  // 玩家挥砍 / 施放法宝时回调：伤害杨戬 / 斩破七仙封印 / 击沉海上 3 批海盗
  onPlayerAttack(state, px, pz, radius, dmg, isFinisher) {
    let hitAny = false;

    // 0. 渡海途中攻击海盗船（甲板剑气射程延展至 18~26 米，方便在船上畅快斩杀海盗！）
    if (this.sailing && this.pirates.length) {
      const seaRad = radius >= 10 ? 26 : (isFinisher ? 19 : 16);
      const seaDmg = radius >= 10 ? 14 : (isFinisher ? 9 : 5);
      for (const p of this.pirates) {
        if (!p.alive) continue;
        const d = Math.hypot(p.x - px, p.z - pz);
        if (d <= seaRad) {
          hitAny = true;
          p.hp = Math.max(0, p.hp - seaDmg);
          p.hitFlash = 0.24;
          this.ctx.sfx.hit(isFinisher || p.hp <= 0);
          if (this.ctx.hitstop) this.ctx.hitstop(isFinisher ? 0.055 : 0.03);
          this.ctx.setShake(isFinisher || p.hp <= 0 ? 0.28 : 0.14);
          if (this.ctx.floatDamage) this.ctx.floatDamage(p.x, 2.6, p.z, p.hp <= 0 ? `击沉! -${seaDmg}` : `-${seaDmg}`, isFinisher || p.hp <= 0);
          this.ctx.puff(new THREE.Vector3(p.x, 1.6, p.z), p.hp <= 0 ? 0xffaa40 : 0x7ceeff, p.hp <= 0 ? 28 : 12, 2.2, 1.8, 0.45, 0.9, true);
          this.ctx.burstRing(p.x, 0.2, p.z, p.hp <= 0 ? 0xff7838 : 0x7ceeff, p.hp <= 0 ? 3.2 : 1.8);
          if (p.hp <= 0) {
            p.alive = false;
            p.sinking = 1.0;
          }
        }
      }
      if (hitAny && this.pirates.every((p) => !p.alive)) {
        if (this.pirateWave < 3) {
          this.waveDelay = 2.2;
          this.ctx.sfx.awaken();
          this.ctx.bigTag(`第 ${this.pirateWave}/3 批海盗已击溃！`, "大仙舟全速前进，准备迎战下一批海盗！");
        } else {
          this.pirateWave = 4;
          this.victoryT = 0;
          this.ctx.sfx.awaken();
          this.ctx.setShake(0.45);
          this.ctx.bigTag("三批海盗全数伏诛！", "南天门金光大开，大仙舟直抵天庭！");
        }
      }
      return hitAny;
    }

    // 1. 攻击二郎神 · 杨戬
    if (this.boss && this.boss.alive) {
      const b = this.boss;
      const d = Math.hypot(b.x - px, b.z - pz);
      if (d <= radius + 1.4) {
        if (!b.active) {
          if (isTripleFull(state)) {
            this._unlockBoss(state);
          } else {
            this.ctx.toast("二郎神金光护体！先将饱腹、水分、体力全部补满再挑战！");
            this.ctx.sfx.deny();
            this.ctx.burstRing(b.x, b.y, b.z, 0xffd66a, 2.2);
            return false;
          }
        }
        hitAny = true;
        b.hp = Math.max(0, b.hp - dmg);
        b.hitFlash = 0.24;
        const nx = (b.x - px) / (d || 1), nz = (b.z - pz) / (d || 1);
        b.x += nx * (isFinisher ? 1.1 : 0.45);
        b.z += nz * (isFinisher ? 1.1 : 0.45);
        this.ctx.sfx.hit(isFinisher);
        if (this.ctx.hitstop) this.ctx.hitstop(isFinisher ? 0.065 : 0.038);
        this.ctx.setShake(isFinisher ? 0.32 : 0.16);
        if (this.ctx.floatDamage) this.ctx.floatDamage(b.x, b.y + 2.4, b.z, isFinisher ? `破甲 -${dmg}` : `-${dmg}`, isFinisher);
        this.ctx.puff(new THREE.Vector3(b.x, b.y + 1.5, b.z), isFinisher ? 0xffe066 : 0x7ceeff, isFinisher ? 22 : 12, 1.8, 1.5, 0.38, 0.85, true);
        this.ctx.burstRing(b.x, b.y, b.z, 0xffd25a, isFinisher ? 2.4 : 1.5);
        if (b.hp <= 0) {
          this._defeatBoss(state);
        }
      }
    }

    // 2. 剑气也可直接斩破七仙封印阵
    if (state.bossDefeated) {
      for (const c of this.captives) {
        if (c.rescued) continue;
        if (Math.hypot(c.x - px, c.z - pz) <= radius + 1.0) {
          this.rescueCaptive(state, c);
          hitAny = true;
        }
      }
    }
    return hitAny;
  }

  _unlockBoss(state) {
    if (state.bossUnlocked) return;
    state.bossUnlocked = true;
    if (this.boss) {
      this.boss.active = true;
      this.boss.barrier.visible = false;
      this.ctx.burstRing(this.boss.x, this.boss.y, this.boss.z, 0xffd45a, 4.5);
      this.ctx.puff(new THREE.Vector3(this.boss.x, this.boss.y + 1.8, this.boss.z), 0xffe27a, 34, 3.0, 2.5, 0.55, 1.4, true);
    }
    this.ctx.sfx.awaken();
    this.ctx.setShake(0.42);
    this.ctx.bigTag("三元圆满！二郎神 · 杨戬降临海滩，执神剑决战！");
    this.ctx.updateHUD();
    this.ctx.save();
  }

  _defeatBoss(state) {
    const b = this.boss;
    b.alive = false;
    b.active = false;
    state.bossDefeated = true;
    this.ctx.sfx.awaken();
    this.ctx.setShake(0.6);
    this.ctx.burstRing(b.x, b.y, b.z, 0xffe27a, 5.5);
    this.ctx.puff(new THREE.Vector3(b.x, b.y + 1.8, b.z), 0xffe27a, 48, 4.0, 3.2, 0.65, 1.6, true);
    this._syncVisibility(state);
    this.ctx.bigTag("二郎神 · 杨戬已败！速去全岛破阵，解救其余 7 位神仙！");
    this.ctx.toast("杨戬拱手离去：「好剑法！八仙气数未尽，去救出众仙造船过海吧！」");
    this.ctx.updateHUD();
    this.ctx.save();
  }

  rescueCaptive(state, cap) {
    if (!cap || cap.rescued) return false;
    cap.rescued = true;
    state.rescued = state.rescued || [];
    if (!state.rescued.includes(cap.name)) state.rescued.push(cap.name);
    this.ctx.sfx.awaken();
    this.ctx.burstRing(cap.x, cap.y, cap.z, 0x7ef5d2, 3.2);
    this.ctx.puff(new THREE.Vector3(cap.x, cap.y + 1.2, cap.z), 0xffd86a, 28, 2.2, 2.0, 0.45, 1.2, true);
    this.ctx.toast(`${cap.name}：「${RESCUE_LINES[cap.name] || "多谢道友相救，码头汇合！"}」`);
    this._placeAtDock(cap);

    const n = state.rescued.length;
    if (n >= 7) {
      addItem(state, "松木", 4);
      addItem(state, "麻", 2);
      this.ctx.bigTag("八仙重聚！众仙赠松木与麻，速回南岸码头造船过海！");
    } else {
      this.ctx.bigTag(`已解救 ${cap.name}（${n}/7）`);
    }
    this._syncVisibility(state);
    this.ctx.updateHUD();
    this.ctx.save();
    return true;
  }

  onShipBuilt(state) {
    if (!this.ship) return;
    state.built["仙舟"] = true;
    this.ship.built = true;
    this.ship.model.visible = true;
    this.ship.ghost.visible = false;
    this._placeAllOnShip();
    this._syncVisibility(state);
    this.ctx.sfx.awaken();
    this.ctx.setShake(0.4);
    this.ctx.burstRing(this.ship.x, 0.3, this.ship.z, 0xffe27a, 5.0);
    this.ctx.bigTag("大仙舟落成！八仙已登船，点「扬帆前往天庭！」立即出发！");
    this.ctx.updateHUD();
    this.ctx.save();
  }

  startSailing(state, player) {
    if (this.sailing || !this.ship || !state.built["仙舟"]) return false;
    this.ship.built = true;
    this.ship.model.visible = true;
    this.ship.ghost.visible = false;
    this._placeAllOnShip();
    this.sailing = true;
    this.sailT = 0;
    this.pirateWave = 0;
    this.waveDelay = 2.0; // 起航 2 秒后遭遇第 1 批海盗
    this.victoryT = 0;
    this._victoryShown = false;
    this.deckX = 0;
    this.deckZ = 1.6;
    this.ship.z = this.ship.baseZ;
    this.ship.ring.visible = false;
    this.ship.beam.visible = false;
    player.target = null;
    player.task = null;
    player.busy = 0;
    player.resting = false;
    player.x = this.ship.x + this.deckX;
    player.z = this.ship.z + this.deckZ;
    player.y = this.ship.y + 1.25;
    player.h = 0;
    this.ctx.sfx.awaken();
    this.ctx.bigTag("扬帆起航 · 前往天庭！", "前方海域有 3 批海盗拦截，准备执剑迎战！");
    this.ctx.updateHUD();
    this.ctx.save();
    return true;
  }

  resetFromSailing(player) {
    this._clearPirates();
    if (!this.sailing) return;
    this.sailing = false;
    this.sailT = 0;
    this.pirateWave = 0;
    this._victoryShown = false;
    if (this.ship) {
      this.ship.z = this.ship.baseZ;
      this.ship.group.position.set(this.ship.x, this.ship.y, this.ship.z);
      this.ship.ring.visible = true;
      this.ship.beam.visible = true;
    }
    player.x = 1; player.z = 22;
    player.y = heightAt(1, 22);
  }

  nearestInteract(state, px, pz) {
    if (!state || this.sailing) return null;
    if (state.bossDefeated) {
      for (const c of this.captives) {
        if (c.rescued) continue;
        const d = Math.hypot(c.x - px, c.z - pz);
        if (d < 4.8) return { kind: "rescue", cap: c, label: `解救 ${c.name}`, d };
      }
    }
    if (((state.rescued || []).length >= 7 || state.built["仙舟"]) && this.ship) {
      const d = Math.hypot(this.ship.x - px, this.ship.dockZ - pz);
      if (d < 10.5) {
        if (!state.built["仙舟"]) return { kind: "build_ship", label: "造大仙舟", d };
        return { kind: "sail", label: "扬帆前往天庭！", d };
      }
    }
    return null;
  }

  getMarkers(state) {
    const out = [];
    if (!state) return out;
    if (this.boss && this.boss.alive) {
      out.push({ x: this.boss.x, z: this.boss.z, color: this.boss.active ? "#ff4a3a" : "#ffd25a", label: "杨戬", r: 5.5 });
    }
    if (state.bossDefeated) {
      for (const c of this.captives) {
        if (!c.rescued) out.push({ x: c.x, z: c.z, color: "#68f5d4", label: c.name[0], r: 4.5 });
      }
    }
    if (((state.rescued || []).length >= 7 || state.built["仙舟"]) && this.ship && !this.sailing) {
      out.push({ x: this.ship.x, z: this.ship.dockZ, color: "#ffe066", label: "舟", r: 5.5 });
    }
    return out;
  }

  _spawnTelegraph(x, z, r, delay, dmgStam, dmgHung, label, followShip = false) {
    const y = followShip ? 1.32 : heightAt(x, z) + 0.1;
    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff3b28, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide })
    );
    fill.position.set(x, y, z);
    const edge = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.18, r, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffd25a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    edge.position.set(x, y + 0.03, z);
    this.scene.add(fill, edge);
    this.telegraphs.push({
      fill, edge, x, z, y, r, t: 0, delay, dmgStam, dmgHung, label, followShip,
      relX: followShip && this.ship ? x - this.ship.x : 0,
      relZ: followShip && this.ship ? z - this.ship.z : 0,
    });
  }

  // 航行时在甲板上自由走动、转身与挥剑
  updateDeckMovement(dt, player, keys, joy) {
    const kf = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const kt = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
    let moving = false;
    if (kt) player.h += kt * dt * 2.8;
    if (kf) {
      this.deckX += Math.sin(player.h) * kf * 3.0 * dt;
      this.deckZ += Math.cos(player.h) * kf * 3.0 * dt;
      moving = true;
    } else if (joy && joy.mag > 0.1) {
      this.deckX += joy.x * 3.0 * dt;
      this.deckZ += joy.y * 3.0 * dt;
      player.h = Math.atan2(joy.x, joy.y);
      moving = true;
    }
    this.deckX = Math.max(-1.45, Math.min(1.45, this.deckX));
    this.deckZ = Math.max(-1.6, Math.min(3.5, this.deckZ));
    player.speed = moving ? 3.0 : 0;
  }

  update(dt, t, state, player) {
    if (!state) return { bossHud: null, sailing: false };

    // 自动检测「三元圆满」触发杨戬破阵
    if (!state.bossDefeated && !state.bossUnlocked && isTripleFull(state)) {
      this._unlockBoss(state);
    }

    // 1. 扬帆前往天庭 + 3 批海盗海战
    if (this.sailing && this.ship) {
      this.sailT += dt;
      const spd = this.pirateWave === 4 ? 8.5 : (this.pirates.some((p) => p.alive) ? 2.4 : 6.2);
      this.ship.z = Math.min(205, this.ship.z + dt * spd);
      const bob = Math.sin(t * 2.2) * 0.16;
      this.ship.group.position.set(this.ship.x, this.ship.y + bob, this.ship.z);
      this.ship.group.rotation.z = Math.sin(t * 1.6) * 0.03;

      // 玩家稳稳站在移动的甲板上
      player.x = this.ship.x + this.deckX;
      player.z = this.ship.z + this.deckZ;
      player.y = this.ship.y + bob + 1.25;

      // 船尾浪花
      if (Math.random() < dt * 10) {
        this.ctx.puff(new THREE.Vector3(this.ship.x + (Math.random() - 0.5) * 2.6, 0.25, this.ship.z - 5.0), 0xd8faff, 4, 1.3, 0.5, 0.4, 0.85, true);
      }

      // 依次刷出 3 批海盗
      if (this.waveDelay > 0) {
        this.waveDelay -= dt;
        if (this.waveDelay <= 0 && this.pirateWave < 3) {
          this._spawnPirateWave(this.pirateWave + 1);
        }
      }

      // 更新海盗船位置、攻击与沉没
      let totalHp = 0, totalMax = 0, aliveCount = 0;
      for (const p of this.pirates) {
        totalMax += p.maxHp;
        if (p.alive) {
          aliveCount++;
          totalHp += p.hp;
          const tx = this.ship.x + p.ox + Math.sin(t * 1.1 + p.phase) * 1.4;
          const tz = this.ship.z + p.oz + Math.cos(t * 0.9 + p.phase) * 1.2;
          p.x += (tx - p.x) * Math.min(1, dt * 2.2);
          p.z += (tz - p.z) * Math.min(1, dt * 2.2);
          p.mesh.position.set(p.x, -0.15 + Math.sin(t * 2.6 + p.phase) * 0.15, p.z);
          p.mesh.rotation.y = Math.atan2(this.ship.x - p.x, this.ship.z - p.z);
          if (p.hitFlash > 0) {
            p.hitFlash = Math.max(0, p.hitFlash - dt);
            for (const m of p.meshes) {
              if (m.material.emissive) {
                m.material.emissive.setHex(p.hitFlash > 0 ? 0xffaa44 : 0x000000);
                m.material.emissiveIntensity = p.hitFlash > 0 ? 1.5 : 0;
              }
            }
          }
          // 海盗炮击预警（打在仙舟甲板上）
          p.atkCd -= dt;
          if (p.atkCd <= 0) {
            p.atkCd = p.boss ? 2.6 : 4.2;
            this._spawnTelegraph(player.x, player.z, p.boss ? 1.85 : 1.35, 1.1, p.boss ? 10 : 6, 3, p.boss ? "海盗王火炮" : "海盗流矢", true);
          }
        } else if (p.sinking > 0) {
          p.sinking = Math.max(0, p.sinking - dt * 0.8);
          p.mesh.position.y -= dt * 2.8;
          p.mesh.rotation.z += dt * 1.1;
          if (p.sinking <= 0) p.mesh.visible = false;
        }
      }

      // 更新预警圈（跟随大船移动）
      this._updateTelegraphs(dt, state, player);

      // 3 批海盗全灭后冲向天庭并弹出通关画面
      if (this.pirateWave === 4) {
        this.victoryT += dt;
        if (Math.random() < dt * 12) {
          this.ctx.puff(new THREE.Vector3(this.ship.x + (Math.random() - 0.5) * 6, 3 + Math.random() * 4, this.ship.z + 6), 0xffe47a, 6, 2.0, 1.2, 0.5, 1.1, true);
        }
        if (this.victoryT > 2.8 && !this._victoryShown) {
          this._victoryShown = true;
          state.sailed = true;
          this.ctx.save();
          if (this.ctx.onVictory) this.ctx.onVictory();
        }
      }

      const waveDef = PIRATE_WAVES[this.pirateWave - 1];
      const bossHud = (aliveCount > 0 && waveDef)
        ? { name: `${waveDef.title}（余 ${aliveCount} 艘）`, hp: totalHp, maxHp: totalMax, phase2: this.pirateWave === 3 }
        : null;
      return { bossHud, sailing: true, wave: this.pirateWave, aliveCount };
    }

    // 2. 杨戬 BOSS AI & 动画
    let bossHud = null;
    if (this.boss && this.boss.alive) {
      const b = this.boss;
      b.arenaRing.rotation.z = t * 0.4;
      b.barrier.rotation.y = t * 0.6;
      const dist = Math.hypot(player.x - b.x, player.z - b.z);

      if (!b.active) {
        b.root.position.y = b.y + Math.sin(t * 2.0) * 0.18;
        if (this._bossPromptCd > 0) this._bossPromptCd -= dt;
        if (dist < 8.5 && this._bossPromptCd <= 0) {
          this._bossPromptCd = 6.0;
          this.ctx.toast("二郎神·杨戬：「凡胎未圆，岂敢向吾亮剑？先将饱腹、水分、体力尽数补满再来！」");
        }
      } else {
        const phase2 = b.hp <= b.maxHp * 0.5;
        b.h = Math.atan2(player.x - b.x, player.z - b.z);
        b.root.rotation.y = b.h;

        if (dist < 34) {
          bossHud = { name: phase2 ? "二郎神 · 杨戬（天眼觉醒）" : "二郎神 · 杨戬", hp: b.hp, maxHp: b.maxHp, phase2 };
          if (dist > 3.6) {
            const spd = phase2 ? 4.4 : 3.2;
            const nx = (player.x - b.x) / dist, nz = (player.z - b.z) / dist;
            const candX = b.x + nx * spd * dt, candZ = b.z + nz * spd * dt;
            if (Math.hypot(candX - b.homeX, candZ - b.homeZ) < 28) {
              b.x = candX; b.z = candZ;
            }
          }
          b.atkCd -= dt;
          if (b.atkCd <= 0) {
            b.atkCd = phase2 ? 2.4 : 3.4;
            b.swingT = 0.55;
            if (dist < 6.5) {
              this._spawnTelegraph(b.x, b.z, 5.2, 0.85, phase2 ? 14 : 10, 5, "三尖横扫", false);
            } else {
              this._spawnTelegraph(player.x, player.z, 3.6, 0.95, phase2 ? 16 : 11, 6, "天眼金光", false);
            }
          }
        } else {
          const hd = Math.hypot(b.homeX - b.x, b.homeZ - b.z);
          if (hd > 1) {
            b.x += ((b.homeX - b.x) / hd) * 3 * dt;
            b.z += ((b.homeZ - b.z) / hd) * 3 * dt;
          }
        }

        b.y = heightAt(b.x, b.z);
        b.root.position.set(b.x, b.y + Math.sin(t * 3.0) * 0.08, b.z);
        if (b.swingT > 0) {
          b.swingT = Math.max(0, b.swingT - dt);
          for (const wp of b.weaponParts) wp.rotation.x = Math.sin((1 - b.swingT / 0.55) * Math.PI) * 1.4;
        }
        if (b.hitFlash > 0) {
          b.hitFlash = Math.max(0, b.hitFlash - dt);
          for (const m of b.meshes) {
            if (m.material.emissive) m.material.emissiveIntensity = b.hitFlash > 0 ? 1.8 : 0.3;
          }
        }
      }
    }

    this._updateTelegraphs(dt, state, player);

    for (const c of this.captives) {
      if (!c.rescued && c.group.visible) {
        c.ring.rotation.z = t * 1.4;
        c.ring.position.y = 0.25 + Math.sin(t * 2.5 + c.dockIdx) * 0.12;
      }
    }
    if (this.ship && this.ship.group.visible) {
      this.ship.group.position.y = this.ship.y + Math.sin(t * 1.8) * 0.14;
      this.ship.ring.rotation.z = t * 0.5;
    }

    return { bossHud, sailing: false };
  }

  _updateTelegraphs(dt, state, player) {
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      tg.t += dt;
      if (tg.followShip && this.ship) {
        tg.x = this.ship.x + tg.relX;
        tg.z = this.ship.z + tg.relZ;
        tg.fill.position.set(tg.x, tg.y, tg.z);
        tg.edge.position.set(tg.x, tg.y + 0.03, tg.z);
      }
      const frac = Math.min(1, tg.t / tg.delay);
      tg.fill.scale.setScalar(0.15 + 0.85 * frac);
      tg.fill.material.opacity = 0.18 + 0.38 * frac;
      if (tg.t >= tg.delay) {
        this.scene.remove(tg.fill, tg.edge);
        tg.fill.geometry.dispose(); tg.fill.material.dispose();
        tg.edge.geometry.dispose(); tg.edge.material.dispose();
        this.telegraphs.splice(i, 1);

        this.ctx.burstRing(tg.x, tg.y, tg.z, 0xff5a38, tg.r * 0.55);
        this.ctx.puff(new THREE.Vector3(tg.x, tg.y + 0.9, tg.z), 0xffaa44, 16, 2.0, 1.8, 0.4, 0.8, true);
        this.ctx.sfx.hit(true);
        const pd = Math.hypot(player.x - tg.x, player.z - tg.z);
        if (pd <= tg.r) {
          state.stats.stamina = Math.max(0, state.stats.stamina - tg.dmgStam);
          state.stats.hunger = Math.max(5, state.stats.hunger - tg.dmgHung);
          clampStats(state);
          this.ctx.setShake(0.32);
          if (this.ctx.floatDamage) this.ctx.floatDamage(player.x, player.y + 1.8, player.z, `${tg.label} -${tg.dmgStam}`, true);
          this.ctx.toast(`被「${tg.label}」击中！注意躲避红圈！`);
          this.ctx.updateHUD();
        }
      }
    }
  }
}
