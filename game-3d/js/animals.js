// 荒岛经典动物生态：用 Blender 制作的 6 种带骨骼动画动物（梅花鹿、灵狐、玉兔、丹顶仙鹤、大熊猫、大海龟）
// 各自在偏好的区域漫步、张望、受惊小跑或亲近玩家，可被神仙法宝吸引/互动。
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { heightAt, walkable, zoneAt, WALK, inland } from "./terrain.js";
import { mulberry32, ANIMAL_DROPS } from "./logic.js";

const loader = new GLTFLoader();
const ANIMAL_DIR = "assets/models/animals/";

export const ANIMAL_SPECIES = {
  deer:   { name: "梅花鹿", file: "deer.glb",   height: 1.55, speed: 2.2, fleeSpeed: 4.4, shy: 5.5, zones: ["桃林", "林缘", "密林"], count: 8 },
  fox:    { name: "灵狐",   file: "fox.glb",    height: 0.78, speed: 2.1, fleeSpeed: 4.6, shy: 4.5, zones: ["桃林", "密林", "山脚"], count: 6 },
  rabbit: { name: "玉兔",   file: "rabbit.glb", height: 0.56, speed: 1.7, fleeSpeed: 3.6, shy: 4.2, zones: ["海滩", "林缘", "桃林"], count: 9 },
  crane:  { name: "丹顶仙鹤", file: "crane.glb", height: 1.62, speed: 1.4, fleeSpeed: 2.8, shy: 3.0, zones: ["溪谷", "竹海", "桃林"], count: 6 },
  panda:  { name: "大熊猫", file: "panda.glb",  height: 1.18, speed: 1.1, fleeSpeed: 1.8, shy: 0.0, zones: ["竹海", "密林"], count: 5 },
  turtle: { name: "大海龟", file: "turtle.glb", height: 0.52, speed: 0.65, fleeSpeed: 1.0, shy: 0.0, zones: ["海滩", "礁石岸"], count: 6 },
};

function angDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class AnimalManager {
  constructor(scene, world, seed, { shadows = true } = {}) {
    this.scene = scene;
    this.world = world;
    this.rnd = mulberry32(seed ^ 0x51a7c3d1);
    this.shadows = shadows;
    this.animals = [];
    this.attractor = null; // { x, z, ttl } — 法宝召唤/吸引动物
    this._zoneCells = null;
    this._loadAll();
  }

  _cellsFor(zones) {
    if (!this._zoneCells) {
      const c = {};
      for (let x = WALK.minX + 4; x <= WALK.maxX - 4; x += 4) {
        for (let z = WALK.minZ + 4; z <= WALK.maxZ - 4; z += 4) {
          if (!walkable(x, z)) continue;
          const zn = zoneAt(x, z);
          (c[zn] ||= []).push([x, z]);
        }
      }
      this._zoneCells = c;
    }
    const pool = [];
    for (const z of zones) if (this._zoneCells[z]) pool.push(...this._zoneCells[z]);
    return pool;
  }

  _pickSpot(spec) {
    const pool = this._cellsFor(spec.zones);
    if (!pool.length) return [6, 16];
    for (let i = 0; i < 120; i++) {
      const [cx, cz] = pool[Math.floor(this.rnd() * pool.length)];
      const x = cx + (this.rnd() - 0.5) * 3;
      const z = cz + (this.rnd() - 0.5) * 3;
      if (!walkable(x, z)) continue;
      if (Math.hypot(x - 1, z - 22) < 6) continue; // 避开出生点
      if (Math.hypot(x - this.world.camp.x, z - this.world.camp.z) < 6) continue;
      if (spec.zones.includes("海滩") && spec.name === "大海龟" && inland(x, z) > 14) continue;
      if (this.animals.some((a) => Math.hypot(a.x - x, a.z - z) < 5)) continue;
      return [x, z];
    }
    const [fx, fz] = pool[Math.floor(this.rnd() * pool.length)];
    return [fx, fz];
  }

  _loadAll() {
    for (const [id, spec] of Object.entries(ANIMAL_SPECIES)) {
      loader.load(
        ANIMAL_DIR + spec.file,
        (gltf) => {
          for (let i = 0; i < spec.count; i++) {
            this._spawnOne(id, spec, gltf);
          }
        },
        undefined,
        (err) => console.warn("动物模型加载失败：", spec.file, err?.message || err)
      );
    }
  }

  _spawnOne(id, spec, gltf) {
    const [x, z] = this._pickSpot(spec);
    const model = cloneSkinned(gltf.scene);
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const h = box.max.y - box.min.y;
    if (h > 0.01) {
      const sc = (spec.height * (0.9 + this.rnd() * 0.22)) / h;
      model.scale.multiplyScalar(sc);
      model.updateMatrixWorld(true);
      box.setFromObject(model);
      const c = box.getCenter(new THREE.Vector3());
      model.position.x -= c.x;
      model.position.z -= c.z;
      model.position.y -= box.min.y;
    }
    model.traverse((o) => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.castShadow = this.shadows;
        o.receiveShadow = true;
        o.frustumCulled = false;
      }
    });

    const root = new THREE.Group();
    root.add(model);
    const y = heightAt(x, z);
    const heading = this.rnd() * Math.PI * 2;
    root.position.set(x, y, z);
    root.rotation.y = heading;
    this.scene.add(root);

    const mixer = new THREE.AnimationMixer(model);
    const actions = {};
    for (const clip of gltf.animations || []) {
      const n = clip.name.toLowerCase();
      if (n.includes("idle")) actions.idle = mixer.clipAction(clip);
      else if (n.includes("walk") || n.includes("run") || n.includes("hop")) actions.walk = mixer.clipAction(clip);
    }
    if (actions.idle) actions.idle.play();

    const drop = ANIMAL_DROPS[id] || { hp: 2 };
    this.animals.push({
      id,
      spec,
      root,
      mixer,
      actions,
      curAct: actions.idle ? "idle" : null,
      x,
      z,
      y,
      homeX: x,
      homeZ: z,
      h: heading,
      hp: drop.hp,
      maxHp: drop.hp,
      alive: true,
      respawn: 0,
      hurtT: 0,
      state: "idle", // idle | wander | flee | attract
      timer: 1 + this.rnd() * 4,
      target: null,
    });
  }

  _setAction(a, want, timeScale = 1) {
    if (!a.actions[want]) return;
    if (a.curAct !== want) {
      const next = a.actions[want];
      const prev = a.actions[a.curAct];
      next.reset();
      next.enabled = true;
      next.setEffectiveWeight(1);
      next.play();
      if (prev) prev.crossFadeTo(next, 0.25, false);
      a.curAct = want;
    }
    a.actions[want].timeScale = timeScale;
  }

  attract(x, z, duration = 12) {
    this.attractor = { x, z, ttl: duration };
  }

  nearest(px, pz, maxD = 8) {
    let best = null, bd = maxD;
    for (const a of this.animals) {
      if (!a.alive) continue;
      const d = Math.hypot(a.x - px, a.z - pz);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }

  // 法宝攻击范围内的动物，返回受击列表 [{ animal, killed, drops }]
  damageInArea(px, pz, radius, dmg = 1, dirFilter = null) {
    const hits = [];
    for (const a of this.animals) {
      if (!a.alive) continue;
      const dx = a.x - px, dz = a.z - pz, d = Math.hypot(dx, dz);
      if (d > radius) continue;
      if (dirFilter && !dirFilter(a, dx, dz, d)) continue;
      a.hp -= dmg;
      a.hurtT = 0.45;
      if (a.hp <= 0) {
        a.alive = false;
        a.root.visible = false;
        a.respawn = 45 + this.rnd() * 30;
        const dropDef = ANIMAL_DROPS[a.id] || {};
        const drops = [];
        if (dropDef.meat) drops.push(dropDef.meat);
        if (dropDef.fur) drops.push(dropDef.fur);
        hits.push({ animal: a, killed: true, drops });
      } else {
        // 受惊逃跑
        const L = d || 1;
        const tx = a.x + (dx / L) * 14, tz = a.z + (dz / L) * 14;
        if (walkable(tx, tz)) { a.state = "flee"; a.target = { x: tx, z: tz }; a.timer = 3.0; }
        hits.push({ animal: a, killed: false, drops: [] });
      }
    }
    return hits;
  }

  update(dt, playerPos, camPos) {
    if (this.attractor) {
      this.attractor.ttl -= dt;
      if (this.attractor.ttl <= 0) this.attractor = null;
    }
    for (const a of this.animals) {
      if (!a.alive) {
        a.respawn -= dt;
        if (a.respawn <= 0) {
          const [nx, nz] = this._pickSpot(a.spec);
          a.x = a.homeX = nx; a.z = a.homeZ = nz; a.y = heightAt(nx, nz);
          a.hp = a.maxHp; a.alive = true; a.state = "idle"; a.target = null; a.hurtT = 0;
          a.root.position.set(a.x, a.y, a.z);
          a.root.visible = true;
        }
        continue;
      }
      if (a.hurtT > 0) {
        a.hurtT = Math.max(0, a.hurtT - dt);
        const flash = a.hurtT > 0.22 ? 0.85 : 0;
        a.root.traverse((o) => {
          if ((o.isMesh || o.isSkinnedMesh) && o.material && o.material.emissive) {
            if (!o.userData._matCloned) { o.material = o.material.clone(); o.userData._matCloned = true; }
            o.material.emissive.setRGB(flash, flash * 0.25, flash * 0.2);
          }
        });
      }
      const dc = Math.hypot(a.x - camPos.x, a.z - camPos.z);
      a.root.visible = dc < 115;
      if (dc > 95) continue; // 远处暂停更新省性能

      const dp = Math.hypot(a.x - playerPos.x, a.z - playerPos.z);
      a.timer -= dt;

      // 1. 法宝吸引：附近动物欢快地聚过来
      if (this.attractor && Math.hypot(a.x - this.attractor.x, a.z - this.attractor.z) < 28) {
        const da = Math.hypot(a.x - this.attractor.x, a.z - this.attractor.z);
        if (da > 2.6) {
          a.state = "attract";
          a.target = { x: this.attractor.x, z: this.attractor.z };
        } else {
          a.state = "idle";
          a.target = null;
          const wantH = Math.atan2(this.attractor.x - a.x, this.attractor.z - a.z);
          a.h += angDiff(a.h, wantH) * Math.min(1, dt * 4);
        }
      }
      // 2. 胆小动物见玩家靠太近会轻快跑开一小段
      else if (a.spec.shy > 0 && dp < a.spec.shy) {
        const awayX = a.x - playerPos.x;
        const awayZ = a.z - playerPos.z;
        const L = Math.hypot(awayX, awayZ) || 1;
        const tx = a.x + (awayX / L) * 9;
        const tz = a.z + (awayZ / L) * 9;
        if (walkable(tx, tz)) {
          a.state = "flee";
          a.target = { x: tx, z: tz };
          a.timer = 2.4;
        }
      }
      // 3. 常规漫步与歇息切换
      else if (a.timer <= 0) {
        if (a.state === "idle") {
          const ang = this.rnd() * Math.PI * 2;
          const dist = 4 + this.rnd() * 10;
          const tx = a.homeX + Math.cos(ang) * dist;
          const tz = a.homeZ + Math.sin(ang) * dist;
          if (walkable(tx, tz)) {
            a.state = "wander";
            a.target = { x: tx, z: tz };
            a.timer = 4 + this.rnd() * 5;
          } else {
            a.timer = 1.5;
          }
        } else {
          a.state = "idle";
          a.target = null;
          a.timer = 2.5 + this.rnd() * 4.5;
        }
      }

      // 移动与动画
      let moving = false;
      let moveSpeed = 0;
      if (a.target && (a.state === "wander" || a.state === "flee" || a.state === "attract")) {
        const dx = a.target.x - a.x;
        const dz = a.target.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.7) {
          a.state = "idle";
          a.target = null;
          a.timer = 2 + this.rnd() * 3.5;
        } else {
          const wantH = Math.atan2(dx, dz);
          a.h += angDiff(a.h, wantH) * Math.min(1, dt * (a.state === "flee" ? 8 : 4.5));
          moveSpeed = a.state === "flee" ? a.spec.fleeSpeed : a.spec.speed * (a.state === "attract" ? 1.25 : 1);
          const nx = a.x + Math.sin(a.h) * moveSpeed * dt;
          const nz = a.z + Math.cos(a.h) * moveSpeed * dt;
          if (walkable(nx, nz)) {
            a.x = nx;
            a.z = nz;
            moving = true;
          } else {
            a.state = "idle";
            a.target = null;
            a.timer = 1.2;
          }
        }
      }

      const gy = heightAt(a.x, a.z);
      a.y += (gy - a.y) * Math.min(1, dt * 12);
      const hop = a.hurtT > 0 ? Math.sin((a.hurtT / 0.45) * Math.PI) * 0.45 : 0;
      a.root.position.set(a.x, a.y + hop, a.z);
      a.root.rotation.y = a.h;

      if (moving) {
        this._setAction(a, "walk", a.state === "flee" ? 1.7 : 1.0);
      } else {
        this._setAction(a, "idle", 1.0);
      }
      a.mixer.update(dt);
    }
  }
}
