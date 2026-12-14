// 八仙觉醒法宝（3D 随身悬浮模型 + 施法特效与玩法效果）
// 只要点亮木屋前的「仙灯」彩蛋，吕洞宾的纯阳神剑以及其余七位神仙的法宝全部解锁可用！
import * as THREE from "three";
import { TREASURES, isTreasureUnlocked, addItem, clampStats } from "./logic.js";

function std(c, extra = {}) {
  return new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.45, ...extra });
}

// 为每种法宝构建精致的 3D 发光仙器模型
function buildTreasureMesh(id) {
  const g = new THREE.Group();
  const gold = std(0xf2cf6a, { metalness: 0.75, roughness: 0.25, emissive: 0x6a4810, emissiveIntensity: 0.4 });
  if (id === "sword") {
    // 吕洞宾 · 纯阳神剑（青金流光飞剑）
    const bladeMat = std(0xa8f4ff, { metalness: 0.85, roughness: 0.15, emissive: 0x2cb8e8, emissiveIntensity: 0.9 });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.065, 1.05, 0.018), bladeMat);
    blade.position.y = 0.56;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.22, 4), bladeMat);
    tip.position.y = 1.19; tip.rotation.y = Math.PI / 4;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.045, 0.06), gold);
    guard.position.y = 0.04;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.24, 8), std(0x8e2420, { roughness: 0.5 }));
    hilt.position.y = -0.10;
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), gold);
    pommel.position.y = -0.23;
    g.add(blade, tip, guard, hilt, pommel);
    g.rotation.z = -0.25;
  } else if (id === "gourd") {
    // 铁拐李 · 紫金宝葫芦
    const gm = std(0xe8a838, { metalness: 0.5, roughness: 0.28, emissive: 0x804208, emissiveIntensity: 0.65 });
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), gm); b1.position.y = -0.12;
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), gm); b2.position.y = 0.16;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.12, 10), gold); neck.position.y = 0.30;
    const cord = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 16), std(0xd8342a, { emissive: 0x601010, emissiveIntensity: 0.5 }));
    cord.rotation.x = Math.PI / 2; cord.position.y = 0.04;
    g.add(b1, b2, neck, cord);
  } else if (id === "fan") {
    // 汉钟离 · 芭蕉神扇
    const fm = std(0x4fd482, { roughness: 0.35, side: THREE.DoubleSide, emissive: 0x1a7a42, emissiveIntensity: 0.7 });
    const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.38, 18), fm); leaf.scale.set(0.85, 1.25, 1); leaf.position.y = 0.32;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.02, 6, 20), gold); rim.scale.set(0.85, 1.25, 1); rim.position.y = 0.32;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.42, 8), gold); stem.position.y = -0.18;
    g.add(leaf, rim, stem);
  } else if (id === "drum") {
    // 张果老 · 灵驴渔鼓
    const dm = std(0xc8843a, { roughness: 0.4, emissive: 0x6a3a10, emissiveIntensity: 0.5 });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.78, 14), dm);
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 6, 16), gold); r1.rotation.x = Math.PI / 2; r1.position.y = 0.35;
    const r2 = r1.clone(); r2.position.y = -0.35;
    g.add(tube, r1, r2);
    g.rotation.z = 0.35;
  } else if (id === "lotus") {
    // 何仙姑 · 青莲仙荷
    const pm = std(0xffa4c0, { roughness: 0.3, emissive: 0xc03a68, emissiveIntensity: 0.65 });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), gold);
    g.add(core);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), pm);
      p.position.set(Math.cos(a) * 0.14, 0.06, Math.sin(a) * 0.14);
      p.rotation.set(Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75);
      g.add(p);
    }
  } else if (id === "basket") {
    // 蓝采和 · 百花仙篮
    const bm = std(0xdca84c, { roughness: 0.45, side: THREE.DoubleSide, emissive: 0x6a4410, emissiveIntensity: 0.4 });
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.24, 14, 1, true), bm);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 18, Math.PI), gold); handle.position.y = 0.12;
    g.add(cup, handle);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), std([0xff88a8, 0xffe066, 0x88f0c0][k % 3], { emissive: 0x553322, emissiveIntensity: 0.6 }));
      fl.position.set(Math.cos(a) * 0.12, 0.14, Math.sin(a) * 0.12);
      g.add(fl);
    }
  } else if (id === "flute") {
    // 韩湘子 · 碧玉仙笛
    const jm = std(0x64f0c2, { roughness: 0.2, metalness: 0.2, emissive: 0x1ea87c, emissiveIntensity: 0.8 });
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.92, 10), jm);
    const tas = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.2, 6), std(0xd83a30, { emissive: 0x701010, emissiveIntensity: 0.5 }));
    tas.position.set(0, -0.5, 0); tas.rotation.x = Math.PI;
    g.add(pipe, tas);
    g.rotation.z = 0.6;
  } else {
    // 曹国舅 · 阴阳玉板
    const jm = std(0x88f6cc, { roughness: 0.2, metalness: 0.15, emissive: 0x26a876, emissiveIntensity: 0.75 });
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 0.026), jm); p1.position.set(-0.05, 0, 0); p1.rotation.z = 0.16;
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 0.026), jm); p2.position.set(0.05, 0, 0.02); p2.rotation.z = -0.16;
    g.add(p1, p2);
  }
  const light = new THREE.PointLight(0xffe6a0, 1.8, 7, 1.6);
  g.add(light);
  g.userData.light = light;
  return g;
}

export class TreasureSystem {
  constructor(scene, ctx) {
    this.scene = scene;
    this.ctx = ctx; // { puff, burstRing, sfx, toast, bigTag, flyItem, updateHUD, save, setShake }
    this.holder = new THREE.Group();
    this.holder.visible = false;
    scene.add(this.holder);
    this.mesh = null;
    this.charName = null;
    this.cd = 0;
    this.maxCd = 5;
    this.slashCd = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.castAnim = 0;
    this.slashAnim = 0;
    this.slashDir = 1;
    this.speedBoost = 0;
    this.noFatigue = 0;
    this.beams = []; // 剑气 / 仙光飞行物
    this.slashes = []; // 近身月牙挥砍刀光
  }

  syncCharacter(charName, unlocked) {
    if (this.charName !== charName) {
      if (this.mesh) { this.holder.remove(this.mesh); this.mesh = null; }
      this.charName = charName;
      const tr = TREASURES[charName];
      if (tr) {
        this.mesh = buildTreasureMesh(tr.id);
        this.mesh.userData.light.color.set(tr.color);
        this.holder.add(this.mesh);
      }
    }
    this.holder.visible = !!unlocked && !!this.mesh;
  }

  canCast(state) {
    return isTreasureUnlocked(state) && this.cd <= 0;
  }

  _spawnSlashArc(player, color, scale = 1.0, fullSpin = false) {
    const span = fullSpin ? Math.PI * 1.65 : Math.PI * 0.95;
    const geo = new THREE.RingGeometry(0.88 * scale, 1.92 * scale, 32, 1, -span * 0.5, span);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(player.x, player.y + 1.08, player.z);
    m.rotation.order = "YXZ";
    m.rotation.y = player.h - Math.PI / 2;
    m.rotation.x = Math.PI / 2 + (fullSpin ? 0.05 : 0.24 * this.slashDir);
    m.rotation.z = -0.65 * this.slashDir;
    this.scene.add(m);
    this.slashes.push({ mesh: m, dir: this.slashDir, life: fullSpin ? 0.36 : 0.26, max: fullSpin ? 0.36 : 0.26, fullSpin });
  }

  // 三连击近身挥砍（快捷键 J 或右下角「斩」键：一段右斩 → 二段左斩 → 三段旋风重斩！）
  slash(state, player, animals) {
    if (!isTreasureUnlocked(state)) {
      this.ctx.toast("点亮木屋前的「仙灯」彩蛋觉醒法宝后，即可挥砍！");
      this.ctx.sfx.deny();
      return false;
    }
    if (this.slashCd > 0) return false;
    const tr = TREASURES[state.character];
    if (!tr) return false;
    this.combo = this.comboTimer > 0 ? (this.combo % 3) + 1 : 1;
    this.comboTimer = 1.5;
    const isFinisher = this.combo === 3;
    this.slashCd = isFinisher ? 0.65 : 0.42;
    this.slashAnim = 1.0;
    this.slashDir = -this.slashDir;

    player.char.play("slash", isFinisher ? 0.55 : 0.44);
    this.ctx.sfx.slash(this.combo);
    const col = new THREE.Color(isFinisher ? 0xffe484 : tr.color);
    this._spawnSlashArc(player, col, (tr.id === "sword" ? 1.25 : 1.05) * (isFinisher ? 1.35 : 1.0), isFinisher);

    const fx = Math.sin(player.h), fz = Math.cos(player.h);
    this.ctx.puff(new THREE.Vector3(player.x + fx * 1.4, player.y + 1.05, player.z + fz * 1.4), col, isFinisher ? 18 : 8, isFinisher ? 1.5 : 0.9, 0.8, 0.28, 0.5, true);
    if (isFinisher) this.ctx.burstRing(player.x, player.y, player.z, 0xffe084, 2.4);

    // 对杨戬 BOSS 或封印阵造成近战剑气伤害
    const slashDmg = (tr.id === "sword" ? 3 : 2) + (isFinisher ? 2 : 0);
    if (this.ctx.onCombatHit) {
      this.ctx.onCombatHit(player.x, player.z, isFinisher ? 6.8 : 5.4, slashDmg, isFinisher, { fx, fz });
    }

    if (animals) {
      const baseDmg = tr.id === "sword" ? 2 : 1;
      const dmg = baseDmg + (isFinisher ? 1 : 0);
      const rad = isFinisher ? 6.5 : 5.2;
      const hits = animals.damageInArea(player.x, player.z, rad, dmg, isFinisher ? null : (a, dx, dz, d) => (dx * fx + dz * fz) / (d || 1) > -0.1);
      if (hits.length) {
        this.ctx.sfx.hit(isFinisher);
        if (this.ctx.hitstop) this.ctx.hitstop(isFinisher ? 0.065 : 0.042);
        this.ctx.setShake(isFinisher ? 0.28 : 0.16);
        const loot = [];
        for (const h of hits) {
          const a = h.animal;
          if (this.ctx.floatDamage) this.ctx.floatDamage(a.x, a.y + 1.15, a.z, isFinisher ? `重斩 -${dmg}` : `-${dmg}`, isFinisher);
          this.ctx.puff(new THREE.Vector3(a.x, a.y + 0.6, a.z), h.killed ? 0xffd080 : 0xff6a5a, h.killed ? 20 : 12, 1.5, 1.3, 0.36, 0.85, true);
          this.ctx.burstRing(a.x, a.y, a.z, h.killed ? 0xffc860 : 0xff5a4a, isFinisher ? 2.0 : 1.4);
          if (h.killed) {
            for (const [itemName, qty] of h.drops) {
              addItem(state, itemName, qty);
              if (state.stats2) state.stats2.gathered = (state.stats2.gathered || 0) + qty;
              this.ctx.flyItem({ x: a.x, y: a.y, z: a.z }, itemName, qty);
              loot.push(`${itemName}×${qty}`);
            }
          }
        }
        if (loot.length) { this.ctx.toast(`${isFinisher ? "三段重斩" : "挥砍"}击败灵兽，获得：${loot.join("、")}！`); this.ctx.updateHUD(); this.ctx.save(); }
      }
    }
    return true;
  }

  cast(state, player, nodes, animals) {
    if (!isTreasureUnlocked(state)) {
      this.ctx.toast("先在木屋前点亮「仙灯」彩蛋，才能觉醒神剑与法宝！");
      this.ctx.sfx.deny();
      return false;
    }
    if (this.cd > 0) {
      this.ctx.toast(`法宝蓄力中（${Math.ceil(this.cd)}秒）`);
      return false;
    }
    const tr = TREASURES[state.character];
    if (!tr) return false;
    this.cd = this.maxCd = tr.cooldown;
    this.castAnim = 1.0;

    const fx = Math.sin(player.h), fz = Math.cos(player.h);
    const col = new THREE.Color(tr.color);
    const origin = new THREE.Vector3(player.x, player.y + 1.15, player.z);

    // 播放挥砍动作与音效
    this.slashAnim = 1.0;
    this.slashDir = -this.slashDir;
    player.char.play("slash", 0.56);
    this._spawnSlashArc(player, col, tr.id === "sword" ? 1.45 : 1.15);
    if (tr.id === "sword") this.ctx.sfx.sword();
    else if (tr.id === "flute") this.ctx.sfx.flute();
    else if (tr.id === "drum") this.ctx.sfx.drum();
    else this.ctx.sfx.magic();

    this.ctx.burstRing(player.x, player.y, player.z, col, 3.2);
    this.ctx.puff(origin, col, 22, 1.8, 1.5, 0.42, 1.1, true);
    this.ctx.setShake(0.22);

    // 法宝技能对杨戬 BOSS 造成强力范围/剑气伤害
    if (this.ctx.onCombatHit) {
      this.ctx.onCombatHit(player.x, player.z, tr.id === "sword" ? 14 : 11, tr.id === "sword" ? 8 : 6, true, { fx, fz });
    }

    // 收集周围物资的通用辅助
    const harvestNearby = (radius, filterFn, maxCount = 6) => {
      let gotTotal = 0;
      const picked = [];
      for (const n of nodes.nodes) {
        if (!n.alive || n.cool) continue;
        const d = Math.hypot(n.x - player.x, n.z - player.z);
        if (d > radius) continue;
        if (filterFn && !filterFn(n, d)) continue;
        picked.push(n);
        if (picked.length >= maxCount) break;
      }
      for (const n of picked) {
        const amt = n.type === "松木" ? 2 : 1;
        addItem(state, n.type, amt);
        if (state.stats2) state.stats2.gathered = (state.stats2.gathered || 0) + amt;
        nodes.harvest(n);
        this.ctx.flyItem(n, n.type, amt);
        this.ctx.burstRing(n.x, n.y, n.z, col, 1.6);
        gotTotal += amt;
      }
      return gotTotal;
    };

    // 拥有宝物后可伤害附近小动物，掉落皮毛与专属肉类
    const strikeAnimals = (radius, dmg, dirFilter = null) => {
      if (!animals) return "";
      const hits = animals.damageInArea(player.x, player.z, radius, dmg, dirFilter);
      if (!hits.length) return "";
      const lootSummary = [];
      let wounded = 0;
      for (const h of hits) {
        const a = h.animal;
        this.ctx.puff(new THREE.Vector3(a.x, a.y + 0.6, a.z), h.killed ? 0xffd080 : 0xff6a5a, h.killed ? 18 : 10, 1.4, 1.3, 0.36, 0.9, true);
        this.ctx.burstRing(a.x, a.y, a.z, h.killed ? 0xffc860 : 0xff5a4a, 1.5);
        if (h.killed) {
          for (const [itemName, qty] of h.drops) {
            addItem(state, itemName, qty);
            if (state.stats2) state.stats2.gathered = (state.stats2.gathered || 0) + qty;
            this.ctx.flyItem({ x: a.x, y: a.y, z: a.z }, itemName, qty);
            lootSummary.push(`${itemName}×${qty}`);
          }
        } else {
          wounded++;
        }
      }
      if (lootSummary.length) return `击败灵兽获得：${lootSummary.join("、")}！`;
      if (wounded) return `法宝击中 ${wounded} 只小动物！`;
      return "";
    };

    // 各仙人专属法宝效果
    if (tr.id === "sword") {
      // 吕洞宾 · 纯阳神剑：向前斩出巨大青金剑气弧光 + 收拢前方 14 米物资 + 高额剑气伤害动物
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(1.5, 0.14, 8, 24, Math.PI * 0.9),
        new THREE.MeshBasicMaterial({ color: 0x7ceeff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      arc.position.set(player.x + fx * 1.4, player.y + 1.1, player.z + fz * 1.4);
      arc.rotation.set(Math.PI / 2, 0, -player.h + Math.PI * 0.05);
      this.scene.add(arc);
      this.beams.push({ mesh: arc, vx: fx * 18, vz: fz * 18, life: 0.85, max: 0.85, grow: 1.6 });

      const inFront = (dx, dz, d) => (dx * fx + dz * fz) / (d || 1) > -0.15;
      const huntMsg = strikeAnimals(14, 2, (a, dx, dz, d) => inFront(dx, dz, d));
      const got = harvestNearby(14, (n) => {
        const dx = n.x - player.x, dz = n.z - player.z;
        return inFront(dx, dz, Math.hypot(dx, dz));
      }, 8);
      this.ctx.toast(huntMsg || (got > 0 ? `纯阳神剑斩出剑气，收入 ${got} 件物资！` : "纯阳神剑·青锋剑气破空而出！"));
    } else if (tr.id === "gourd") {
      state.stats.hunger += 35; state.stats.thirst += 35; state.stats.stamina += 50;
      clampStats(state);
      const huntMsg = strikeAnimals(10, 1);
      this.ctx.toast(huntMsg || "紫金宝葫芦倾洒仙露，精力与饱食大增！");
    } else if (tr.id === "fan") {
      this.speedBoost = 8.0;
      const huntMsg = strikeAnimals(13, 2);
      const got = harvestNearby(13, (n) => ["枯枝", "野果", "野菜", "蘑菇", "麻"].includes(n.type), 6);
      this.ctx.toast(huntMsg || (got > 0 ? `芭蕉神扇御风疾行，卷来 ${got} 件物资！` : "芭蕉神扇唤起仙风，步履如飞 8 秒！"));
    } else if (tr.id === "drum") {
      state.stats.stamina = 100; clampStats(state);
      this.speedBoost = 10.0; this.noFatigue = 10.0;
      const huntMsg = strikeAnimals(12, 2);
      this.ctx.toast(huntMsg || "灵驴渔鼓敲响仙音，体力全满、轻身疾行 10 秒！");
    } else if (tr.id === "lotus") {
      let revived = 0;
      for (const n of nodes.nodes) {
        if (!n.alive && Math.hypot(n.x - player.x, n.z - player.z) < 22) { n.respawn = 0.1; revived++; }
      }
      const huntMsg = strikeAnimals(9, 1);
      if (animals) animals.attract(player.x, player.z, 12);
      this.ctx.toast(huntMsg || (revived > 0 ? `青莲仙荷盛放，催生 ${revived} 处物资并引来灵兽！` : "青莲仙荷盛放，灵兽闻香而来！"));
    } else if (tr.id === "basket") {
      state.stats.stamina += 22; clampStats(state);
      const huntMsg = strikeAnimals(11, 1);
      if (animals) animals.attract(player.x, player.z, 10);
      const got = harvestNearby(14, (n) => ["野果", "野菜", "蘑菇", "麻", "枯枝"].includes(n.type), 7);
      this.ctx.toast(huntMsg || (got > 0 ? `百花仙篮天女散花，采得 ${got} 件草木珍果！` : "百花仙篮漫天飞花，引来岛上生灵！"));
    } else if (tr.id === "flute") {
      const huntMsg = strikeAnimals(11, 1);
      if (animals) animals.attract(player.x, player.z, 15);
      const got = harvestNearby(16, (n) => ["鱼", "蟹", "清泉"].includes(n.type), 6);
      this.ctx.toast(huntMsg || (got > 0 ? `碧玉仙笛奏响仙音，引来灵兽并得 ${got} 件水产！` : "碧玉仙笛仙音袅袅，岛上动物纷纷围拢过来！"));
    } else if (tr.id === "tablet") {
      const huntMsg = strikeAnimals(13, 2);
      const got = harvestNearby(15, (n) => ["碎石", "青石", "玉石", "丹砂", "铜", "铁"].includes(n.type), 7);
      this.ctx.toast(huntMsg || (got > 0 ? `阴阳玉板清音震石，收入 ${got} 件矿石玉材！` : "阴阳玉板击出仙光清音，照彻四方！"));
    }

    this.ctx.updateHUD();
    this.ctx.save();
    return true;
  }

  update(dt, t, state, player) {
    if (this.cd > 0) this.cd = Math.max(0, this.cd - dt);
    if (this.slashCd > 0) this.slashCd = Math.max(0, this.slashCd - dt);
    if (this.comboTimer > 0) { this.comboTimer = Math.max(0, this.comboTimer - dt); if (this.comboTimer === 0) this.combo = 0; }
    if (this.speedBoost > 0) this.speedBoost = Math.max(0, this.speedBoost - dt);
    if (this.noFatigue > 0) this.noFatigue = Math.max(0, this.noFatigue - dt);
    if (this.castAnim > 0) this.castAnim = Math.max(0, this.castAnim - dt * 1.8);
    if (this.slashAnim > 0) this.slashAnim = Math.max(0, this.slashAnim - dt * 2.2);

    const unlocked = isTreasureUnlocked(state);
    this.syncCharacter(state?.character, unlocked);

    if (this.holder.visible && this.mesh) {
      const fx = Math.sin(player.h), fz = Math.cos(player.h);
      const rx = fz, rz = -fx; // 人物右侧
      if (this.slashAnim > 0) {
        // 武器沿前方 150° 月牙轨迹疾速横扫挥砍
        const k = 1 - this.slashAnim;
        const sweep = THREE.MathUtils.lerp(-1.35 * this.slashDir, 1.35 * this.slashDir, Math.min(1, k * 1.35));
        const reach = 1.25 * Math.sin(Math.min(1, k * 1.2) * Math.PI);
        const a = player.h + sweep;
        this.holder.position.set(
          player.x + Math.sin(a) * (0.85 + reach * 0.55),
          player.y + 1.12 + Math.sin(k * Math.PI) * 0.15,
          player.z + Math.cos(a) * (0.85 + reach * 0.55)
        );
        this.holder.rotation.set(0, a, 0);
        this.mesh.rotation.set(Math.PI / 2, 0, -0.35 * this.slashDir);
        this.mesh.userData.light.intensity = 4.2;
      } else {
        const lunge = Math.sin(this.castAnim * Math.PI) * 1.1;
        this.holder.position.set(
          player.x + rx * (0.68 - lunge * 0.35) + fx * (0.15 + lunge),
          player.y + 1.38 + Math.sin(t * 2.8) * 0.1 + lunge * 0.15,
          player.z + rz * (0.68 - lunge * 0.35) + fz * (0.15 + lunge)
        );
        this.holder.rotation.set(0, player.h + t * 0.9, 0);
        this.mesh.rotation.set(Math.sin(t * 2.1) * 0.12, 0, 0);
        this.mesh.userData.light.intensity = 1.6 + Math.sin(t * 4) * 0.4;
      }
    }

    // 更新近身月牙刀光
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.life -= dt;
      const k = 1 - Math.max(0, s.life / s.max);
      s.mesh.rotation.z = (-0.65 + k * (s.fullSpin ? 3.8 : 2.3)) * s.dir;
      s.mesh.scale.setScalar(0.85 + k * 0.55);
      s.mesh.material.opacity = Math.max(0, (1 - k) * 0.95);
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mesh.material.dispose();
        this.slashes.splice(i, 1);
      }
    }

    // 更新飞行剑气/法光
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.z += b.vz * dt;
      const k = 1 - Math.max(0, b.life / b.max);
      b.mesh.scale.setScalar(1 + k * b.grow);
      b.mesh.material.opacity = Math.max(0, (1 - k) * 0.95);
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
        this.beams.splice(i, 1);
      }
    }
  }
}
