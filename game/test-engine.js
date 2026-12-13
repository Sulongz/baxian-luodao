#!/usr/bin/env node
"use strict";
const assert = require("assert");
const path = require("path");
const content = require("./js/content.js");
const E = require("./js/engine.js");

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("  ok  " + name);
}

function fresh(ch, seed) {
  return E.createNewGame(content, ch || "吕洞宾", { seed: seed == null ? 12345 : seed });
}

test("开局状态", () => {
  const s = fresh();
  assert.strictEqual(s.character, "吕洞宾");
  assert.strictEqual(s.day, 1);
  assert.strictEqual(s.period, "清晨");
  assert.strictEqual(s.location, "海滩");
  assert.strictEqual(s.hunger, 70);
  assert.strictEqual(s.thirst, 55);
  assert.strictEqual(s.stamina, 45);
  assert.strictEqual(s.relic, "褪光的木剑");
  assert.ok(s.unlocked_areas.includes("海滩"));
  assert.ok(s.unlocked_areas.includes("密林"));
  assert.ok(s.unlocked_areas.includes("溪谷"));
  assert.ok(s.unlocked_areas.includes("山洞"));
  assert.ok(s.unlocked_areas.includes("山腰"));
  assert.ok(s.unlocked_areas.includes("山脚"));
});

test("时段推进与衰减", () => {
  const s = fresh();
  E.advanceTime(s, content, 1);
  assert.strictEqual(s.period, "上午");
  assert.strictEqual(s.hunger, 66);
  assert.strictEqual(s.thirst, 49);
  E.advanceTime(s, content, 5);
  assert.strictEqual(s.period, "清晨");
  assert.strictEqual(s.day, 2);
  assert.strictEqual(s.hunger, 66 - 4 * 5);
  assert.strictEqual(s.thirst, 49 - 6 * 5);
});

test("吕洞宾伐木产量 1.5 倍（1–2 变成 2–3）", () => {
  const lyu = "吕洞宾";
  const other = "何仙姑";
  assert.strictEqual(E.traitMultiplier(content, lyu, "松木"), 1.5);
  assert.strictEqual(E.traitMultiplier(content, other, "松木"), 1);
  const yieldsL = new Set();
  const yieldsO = new Set();
  const s = fresh(lyu, 1);
  for (let i = 0; i < 40; i++) {
    yieldsL.add(E.rollYield(content, lyu, "松木", () => E.nextRand(s)));
    yieldsO.add(E.rollYield(content, other, "松木", () => E.nextRand(s)));
  }
  assert.deepStrictEqual([...yieldsO].sort(), [1, 2]);
  assert.deepStrictEqual([...yieldsL].sort(), [2, 3]);
});

test("特长：韩湘子钓鱼、何仙姑采果、铁拐李采药、蓝采和织物", () => {
  assert.strictEqual(E.traitMultiplier(content, "韩湘子", "鱼"), 1.5);
  assert.strictEqual(E.traitMultiplier(content, "韩湘子", "蟹"), 1.5);
  assert.strictEqual(E.traitMultiplier(content, "何仙姑", "野果"), 1.5);
  assert.strictEqual(E.traitMultiplier(content, "铁拐李", "灵芝"), 1.5);
  assert.strictEqual(E.traitMultiplier(content, "蓝采和", "麻"), 1.5);
  assert.strictEqual(E.traitMultiplier(content, "吕洞宾", "鱼"), 1);
});

test("负重上限：默认 20，张果老 ×1.5 = 30", () => {
  const a = fresh("吕洞宾");
  const b = fresh("张果老");
  assert.strictEqual(E.carryLimit(a, content), 20);
  assert.strictEqual(E.carryLimit(b, content), 30);
  a.inventory = { 松木: 10 }; // w=2 → 20
  assert.strictEqual(E.inventoryWeight(a.inventory, content), 20);
  assert.strictEqual(E.spaceFor(a, content, "枯枝"), 0);
});

test("超重不能采集", () => {
  const s = fresh("吕洞宾", 99);
  s.inventory = { 松木: 10 };
  s.stamina = 80;
  const r = E.doGather(s, content, "海滩", "枯枝", "n1");
  assert.strictEqual(r.ok, false);
  assert.ok(/负重/.test(r.reason));
});

test("曹国舅建造耗材七折向上取整至少 1", () => {
  const cao = E.recipeCost(content, "曹国舅", "篝火"); // 枯枝4 碎石2 → 3, 2? 4*0.7=2.8→3, 2*0.7=1.4→2
  assert.deepStrictEqual(cao, { 枯枝: 3, 碎石: 2 });
  const lean = E.recipeCost(content, "曹国舅", "简易棚"); // 8→6, 4→3, 2→2? 8*0.7=5.6→6, 4*0.7=2.8→3, 2*0.7=1.4→2
  assert.deepStrictEqual(lean, { 枯枝: 6, 松木: 3, 麻: 2 });
  const house = E.recipeCost(content, "曹国舅", "木屋"); // 12→9, 4→3, 4→3
  assert.deepStrictEqual(house, { 松木: 9, 青石: 3, 麻: 3 });
  const normal = E.recipeCost(content, "吕洞宾", "篝火");
  assert.deepStrictEqual(normal, { 枯枝: 4, 碎石: 2 });
  const cook = E.recipeCost(content, "曹国舅", "烤鱼");
  assert.deepStrictEqual(cook, { 鱼: 1 }); // 烹饪不打折
});

test("采集成功推进时段并扣体力", () => {
  const s = fresh("吕洞宾", 7);
  s.stamina = 80;
  const r = E.doGather(s, content, "海滩", "枯枝", "wood1");
  assert.ok(r.ok, r.reason);
  assert.strictEqual(s.period, "上午");
  assert.ok(s.stamina <= 70);
  if (!r.flags.fail) {
    assert.ok((s.inventory["枯枝"] || 0) >= 1);
  }
});

test("海滩采不到桃木；八处开局都可到达且无需解锁", () => {
  const s = fresh();
  s.stamina = 80;
  const r1 = E.doGather(s, content, "海滩", "桃木", "x");
  assert.ok(!r1.ok);
  ["林缘", "溪谷", "密林", "山脚", "山洞", "山腰", "礁石岸"].forEach((area) => {
    const t = fresh();
    t.stamina = 80;
    const mv = E.doMove(t, content, area);
    assert.ok(mv.ok, area + " " + mv.reason);
    assert.strictEqual(t.location, area);
    assert.ok(E.areaUnlocked(t, content, area));
  });
});

test("建成木屋后可通关，密林本来就能走", () => {
  const s = fresh("曹国舅", 3);
  s.stamina = 100;
  s.inventory = { 枯枝: 20, 碎石: 10, 松木: 20, 麻: 10, 青石: 10 };
  s.location = "海滩";
  const f = E.doCraft(s, content, "篝火");
  assert.ok(f.ok, f.reason);
  s.stamina = 100;
  const sh = E.doCraft(s, content, "简易棚");
  assert.ok(sh.ok, sh.reason);
  s.stamina = 100;
  const h = E.doCraft(s, content, "木屋");
  assert.ok(h.ok, h.reason);
  assert.ok(h.flags.victory);
  assert.ok(s.buildings.includes("木屋"));
  s.inventory = { 松木: 2 };
  s.stamina = 80;
  const mv = E.doMove(s, content, "密林");
  assert.ok(mv.ok, mv.reason);
  assert.strictEqual(s.location, "密林");
});

test("无前置不能建木屋；材料不足不能建", () => {
  const s = fresh();
  s.stamina = 100;
  s.inventory = { 松木: 20, 青石: 8, 麻: 8 };
  const r = E.doCraft(s, content, "木屋");
  assert.ok(!r.ok);
  assert.ok(/简易棚/.test(r.reason));
  s.buildings = ["简易棚"];
  s.inventory = { 松木: 1 };
  const r2 = E.doCraft(s, content, "木屋");
  assert.ok(!r2.ok);
  assert.ok(/材料/.test(r2.reason));
});

test("不在海滩不能建造", () => {
  const s = fresh();
  s.location = "林缘";
  s.stamina = 100;
  s.inventory = { 枯枝: 8, 碎石: 4 };
  const r = E.doCraft(s, content, "篝火");
  assert.ok(!r.ok);
  assert.ok(/营地/.test(r.reason));
});

test("睡觉：无棚额外损耗；有木屋体力+70", () => {
  const a = fresh("吕洞宾", 11);
  a.hunger = 80;
  a.thirst = 80;
  a.stamina = 20;
  a.period = "夜里";
  const r1 = E.doSleep(a, content);
  assert.ok(r1.ok);
  assert.strictEqual(a.day, 2);
  assert.strictEqual(a.period, "清晨");
  assert.strictEqual(a.stamina, 20 + 50 - 15); // 无棚
  assert.strictEqual(a.hunger, 80 - 15 - 10);
  assert.strictEqual(a.thirst, 80 - 20);

  const b = fresh("吕洞宾", 11);
  b.hunger = 80;
  b.thirst = 80;
  b.stamina = 20;
  b.buildings = ["木屋"];
  const r2 = E.doSleep(b, content);
  assert.ok(r2.ok);
  assert.strictEqual(b.stamina, 20 + 70);
  assert.strictEqual(b.hunger, 80 - 15);
  assert.strictEqual(b.thirst, 80 - 20);
});

test("饱食或口渴到 0 则失败", () => {
  const s = fresh("吕洞宾", 2);
  s.hunger = 3;
  s.thirst = 50;
  s.stamina = 80;
  // 一次时段 -4 饥饿 → 0? 3-4=0
  const r = E.doMove(s, content, "林缘");
  assert.ok(r.flags.death);
  assert.strictEqual(s.status, "dead");
  assert.strictEqual(s.hunger, 0);
  const r2 = E.doGather(s, content, "林缘", "松木", "t");
  assert.ok(!r2.ok);
});

test("口渴归零也会失败", () => {
  const s = fresh("吕洞宾", 2);
  s.hunger = 80;
  s.thirst = 5;
  s.stamina = 80;
  const r = E.doMove(s, content, "林缘"); // thirst -6
  assert.ok(r.flags.death);
  assert.strictEqual(s.thirst, 0);
});

test("使用食物与清泉；生吃鱼可能不适", () => {
  const s = fresh("吕洞宾", 1);
  s.hunger = 40;
  s.thirst = 40;
  s.stamina = 40;
  s.inventory = { 野果: 1, 清泉: 1, 鱼: 2 };
  const a = E.doUse(s, content, "野果");
  assert.ok(a.ok);
  assert.strictEqual(s.hunger, 55);
  assert.strictEqual(s.thirst, 45);
  const b = E.doUse(s, content, "清泉");
  assert.ok(b.ok);
  assert.strictEqual(s.thirst, 75);
  // 生吃两条，至少验证不崩，并可能不适
  const c1 = E.doUse(s, content, "鱼");
  const c2 = E.doUse(s, content, "鱼");
  assert.ok(c1.ok && c2.ok);
});

test("烹饪需要篝火并消耗鱼", () => {
  const s = fresh("吕洞宾", 8);
  s.stamina = 80;
  s.inventory = { 鱼: 1 };
  const no = E.doCraft(s, content, "烤鱼");
  assert.ok(!no.ok);
  s.buildings = ["篝火"];
  const yes = E.doCraft(s, content, "烤鱼");
  assert.ok(yes.ok, yes.reason);
  assert.strictEqual(s.inventory["鱼"], undefined);
  assert.strictEqual(s.inventory["烤鱼"], 1);
});

test("风暴在第 4–6 日窗口出现，无棚伤害加倍", () => {
  const s = fresh("吕洞宾", 42);
  s.day = 6;
  s.lastStormDay = 0;
  s.period = "夜里";
  s.hunger = 80;
  s.thirst = 80;
  s.stamina = 80;
  // 推进 1 时段到次日清晨，gap=7>=6 必风暴日，但清晨不是风暴时段
  E.advanceTime(s, content, 1);
  assert.strictEqual(s.day, 7);
  assert.strictEqual(s.period, "清晨");
  // 若 roll 必中（gap from 0 is 7），stormToday true
  assert.strictEqual(s.stormToday, true);
  assert.strictEqual(s.weather, "晴");
  E.advanceTime(s, content, 3); // 上午 正午 下午
  assert.strictEqual(s.period, "下午");
  assert.strictEqual(s.weather, "风暴");
  // 从 清晨衰减三次到下午：三次普通 + 下午一次风暴加倍
  // 我们从清晨（刚醒来已不衰减）推进 3 次：上午、正午无风暴(-4/-6)，下午风暴无棚(-4-6, -6-6, 体力-10)
  // 进入此块前：刚到清晨时已经 applyDecayOnce（无风暴）
  // 为了干净，另测风暴伤害数值
  const t = fresh("吕洞宾", 1);
  t.weather = "风暴";
  t.stormToday = true;
  t.period = "下午";
  t.hunger = 80;
  t.thirst = 80;
  t.stamina = 80;
  E.advanceTime(t, content, 1); // 傍晚，仍风暴
  assert.strictEqual(t.weather, "风暴");
  // -4-6 hunger, -6-6 thirst, -10 stamina
  assert.strictEqual(t.hunger, 70);
  assert.strictEqual(t.thirst, 68);
  assert.strictEqual(t.stamina, 70);

  const u = fresh("吕洞宾", 1);
  u.weather = "风暴";
  u.stormToday = true;
  u.period = "下午";
  u.buildings = ["简易棚"];
  u.hunger = 80;
  u.thirst = 80;
  u.stamina = 80;
  E.advanceTime(u, content, 1);
  assert.strictEqual(u.hunger, 73); // -4-3
  assert.strictEqual(u.thirst, 71); // -6-3
  assert.strictEqual(u.stamina, 75); // -5
});

test("存档序列化往返", () => {
  const s = fresh("韩湘子", 77);
  s.inventory = { 鱼: 2 };
  const text = E.serialize(s);
  const b = E.deserialize(text, content);
  assert.strictEqual(b.character, "韩湘子");
  assert.strictEqual(b.inventory["鱼"], 2);
  const snap = E.toSaveJson(s);
  assert.strictEqual(snap.character, "韩湘子");
  assert.ok(Array.isArray(snap.buildings));
});

test("张果老赶路少扣体力", () => {
  const a = fresh("吕洞宾", 5);
  const b = fresh("张果老", 5);
  a.stamina = 80;
  b.stamina = 80;
  E.doMove(a, content, "林缘");
  E.doMove(b, content, "林缘");
  // 吕 80-8，张 80-round(8*0.7)=80-6，再加同时段衰减？赶路不扣风暴。衰减不扣体力（非风暴）
  assert.strictEqual(a.stamina, 72);
  assert.strictEqual(b.stamina, 74);
});


test("短憩恢复体力并推进时段", () => {
  const s = fresh("吕洞宾", 3);
  s.stamina = 10;
  s.hunger = 80;
  s.thirst = 80;
  const r = E.doShortRest(s, content);
  assert.ok(r.ok);
  assert.strictEqual(s.period, "上午");
  assert.strictEqual(s.stamina, 30);
  assert.strictEqual(s.hunger, 76);
  assert.strictEqual(s.thirst, 74);
});

test("睡觉预估：无棚且又饿又渴时会提示危险", () => {
  const s = fresh("吕洞宾", 3);
  s.hunger = 20;
  s.thirst = 15;
  const p = E.sleepPreview(s, content);
  assert.ok(p.dangerous);
  assert.ok(p.hunger <= 0 || p.thirst <= 0);
  s.buildings = ["简易棚"];
  s.hunger = 80; s.thirst = 80;
  const p2 = E.sleepPreview(s, content);
  assert.ok(!p2.dangerous);
});


test("危急时若背包有食物会先吃一口，不会立刻失败", () => {
  const s = fresh("吕洞宾", 2);
  s.hunger = 3;
  s.thirst = 80;
  s.stamina = 80;
  s.inventory = { 野果: 1 };
  const r = E.doMove(s, content, "林缘"); // hunger 3-4 = -1, mercy eats 野果 +15
  assert.ok(!r.flags.death);
  assert.strictEqual(s.status, "playing");
  assert.ok(s.hunger > 0);
  assert.ok(!s.inventory["野果"]);
  assert.ok(r.messages.some((m) => /赶紧吃/.test(m)));
});


test("物资随机刷新：种类属于该地点、同日位置稳定、跨日重随", () => {
  const s = fresh("吕洞宾", 20261114);
  const nodes1 = E.ensureAreaLayout(s, content, "海滩");
  assert.ok(nodes1.length >= 5);
  const allowed = content.areas["海滩"].resources;
  const seen = new Set();
  const walk = E.AREA_MAPS["海滩"].walk;
  const start = E.AREA_MAPS["海滩"].start;
  nodes1.forEach((n) => {
    assert.ok(allowed.includes(n.item), "海滩不该出现 " + n.item);
    assert.ok(n.x >= walk.x0 && n.x <= walk.x1, "x 超出可行走范围 " + n.x);
    assert.ok(n.y >= walk.y0 && n.y <= walk.y1, "y 超出可行走范围 " + n.y);
    const d = Math.hypot(n.x - start.x, n.y - start.y);
    assert.ok(d >= 6, "节点太靠近出生点 " + n.item + " d=" + d);
    seen.add(n.item);
  });
  allowed.forEach((item) => assert.ok(seen.has(item), "海滩缺 " + item));

  // 同日再取，位置不变；走动或采集也不该重随
  const again = E.ensureAreaLayout(s, content, "海滩");
  assert.deepStrictEqual(again, nodes1);
  s.stamina = 80;
  E.doGather(s, content, "海滩", "蟹", "crab");
  assert.deepStrictEqual(E.getAreaNodes(s, "海滩"), nodes1);

  // 第一次进入林缘：当天生成，再进一次不改
  assert.strictEqual(E.getAreaNodes(s, "林缘").length, 0);
  const forest1 = E.ensureAreaLayout(s, content, "林缘");
  assert.ok(forest1.length >= 6);
  forest1.forEach((n) => assert.ok(content.areas["林缘"].resources.includes(n.item)));
  E.ensureAreaLayout(s, content, "林缘");
  assert.deepStrictEqual(E.getAreaNodes(s, "林缘"), forest1);

  // 睡觉进入新的一天后会重新随机
  s.hunger = 90;
  s.thirst = 90;
  s.stamina = 80;
  const r = E.doSleep(s, content);
  assert.ok(r.ok);
  assert.strictEqual(s.day, 2);
  assert.deepStrictEqual(s.layouts, {});
  const nodes2 = E.ensureAreaLayout(s, content, "海滩");
  assert.strictEqual(nodes2.length, nodes1.length);
  const moved = nodes2.some((n, i) => !nodes1[i] || n.x !== nodes1[i].x || n.y !== nodes1[i].y || n.id !== nodes1[i].id);
  // ids stay, positions should change
  const posChanged = nodes2.some((n) => {
    const old = nodes1.find((o) => o.id === n.id);
    return !old || old.x !== n.x || old.y !== n.y;
  });
  assert.ok(posChanged, "跨日后位置应当重新随机");
  nodes2.forEach((n) => assert.ok(allowed.includes(n.item)));

  // 存档保留布局；旧存档没有布局时会补一份
  const packed = E.deserialize(E.serialize(s), content);
  assert.deepStrictEqual(E.getAreaNodes(packed, "海滩"), nodes2);
  const legacy = fresh("韩湘子", 88);
  delete legacy.layouts;
  const revived = E.deserialize(E.serialize(legacy), content);
  assert.ok(revived.layouts);
  const generated = E.ensureAreaLayout(revived, content, "海滩");
  assert.ok(generated.length >= 5);
  generated.forEach((n) => assert.ok(content.areas["海滩"].resources.includes(n.item)));
});

test("同一天同一地点不会因推进时段而重随，可行走范围会夹紧", () => {
  const s = fresh("吕洞宾", 4242);
  const a = E.ensureAreaLayout(s, content, "海滩").map((n) => ({ id: n.id, x: n.x, y: n.y }));
  s.stamina = 90;
  s.hunger = 90;
  s.thirst = 90;
  E.advanceTime(s, content, 2);
  assert.strictEqual(s.day, 1);
  const b = E.ensureAreaLayout(s, content, "海滩").map((n) => ({ id: n.id, x: n.x, y: n.y }));
  assert.deepStrictEqual(b, a);
  const walk = E.AREA_MAPS["海滩"].walk;
  const c = E.clampToWalk("海滩", -10, 200);
  assert.strictEqual(c.x, walk.x0);
  assert.strictEqual(c.y, walk.y1);
});

test("存档含随机布局可往返", () => {
  const s = fresh("韩湘子", 77);
  E.ensureAreaLayout(s, content, "海滩");
  const text = E.serialize(s);
  const b = E.deserialize(text, content);
  assert.deepStrictEqual(b.layouts["海滩"], s.layouts["海滩"]);
});


test("物资落点避开出生点和开局/夹边镜头下的顶栏底栏", () => {
  const areas = Object.keys(E.AREA_MAPS);
  for (let seed = 1; seed <= 40; seed++) {
    const s = fresh("吕洞宾", 1000 + seed * 17);
    areas.forEach((area) => {
      const nodes = E.ensureAreaLayout(s, content, area);
      const map = E.AREA_MAPS[area];
      const walk = map.walk;
      const start = map.start;
      const expected = map.nodes.length;
      assert.strictEqual(nodes.length, expected, area + " seed=" + seed + " 节点数量不对");
      nodes.forEach((n) => {
        assert.ok(n.x >= walk.x0 && n.x <= walk.x1, area + " x 超出行走范围 " + n.x);
        assert.ok(n.y >= walk.y0 && n.y <= walk.y1, area + " y 超出行走范围 " + n.y);
        const d = Math.hypot(n.x - start.x, n.y - start.y);
        assert.ok(d >= 6, area + " 太靠近出生点 " + n.item + " d=" + d);
        assert.ok(
          E.isLayoutPointSafe(area, n.x, n.y),
          area + " seed=" + seed + " " + n.item + " @ " + n.x + "," + n.y + " 会落到顶栏或底栏上"
        );
        // 走到区底部再留出约一截底栏高度，开局时不应贴着可行走区底边
        const dockWorld = (E.LAYOUT_UI_PAD.bottom / E.WORLD_SCALE) * 100;
        assert.ok(
          n.y <= walk.y1 - dockWorld + 1.5,
          area + " " + n.item + " 太靠下 y=" + n.y + " 底边安全线约 " + (walk.y1 - dockWorld).toFixed(1)
        );
      });
    });
  }
  // 一个已知会把蟹刷得很靠下的种子，修完后也应安全（开局镜头）
  const demo = fresh("吕洞宾", 20261114);
  const beach = E.ensureAreaLayout(demo, content, "海滩");
  beach.forEach((n) => {
    assert.ok(E.isLayoutPointSafe("海滩", n.x, n.y), n.item + " @ " + n.x + "," + n.y);
  });
});


test("世界连通：从海滩能一路走到山腰和礁石岸", () => {
  const path1 = E.findPath(28, 84, 42, 16);
  assert.ok(path1.length >= 1);
  let x = 28, y = 84;
  path1.forEach((p) => {
    assert.ok(E.pathClear(x, y, p.x, p.y) || E.inAnyWalk(p.x, p.y), "路不通 " + x + "," + y + " -> " + p.x + "," + p.y);
    x = p.x; y = p.y;
  });
  assert.strictEqual(E.areaAt(42, 16), "山腰");
  const path2 = E.findPath(28, 84, 68, 78);
  assert.ok(path2.length >= 1);
  assert.strictEqual(E.areaAt(68, 78), "礁石岸");
  assert.ok(E.inAnyWalk(28, 84));
  assert.ok(!E.inAnyWalk(5, 95), "海里不该能走");
  const clamped = E.clampToIsland(5, 95);
  assert.ok(E.inAnyWalk(clamped.x, clamped.y));
});

test("跨区域走路会改当前地点", () => {
  const s = fresh();
  assert.strictEqual(s.location, "海滩");
  const changed = E.setCharPos(s, 30, 70);
  assert.ok(changed);
  assert.strictEqual(s.location, "林缘");
  E.setCharPos(s, 32, 58);
  assert.strictEqual(s.location, "溪谷");
  E.setCharPos(s, 32, 46);
  assert.strictEqual(s.location, "密林");
  E.setCharPos(s, 40, 32);
  assert.strictEqual(s.location, "山脚");
  E.setCharPos(s, 64, 28);
  assert.strictEqual(s.location, "山洞");
  E.setCharPos(s, 42, 16);
  assert.strictEqual(s.location, "山腰");
  E.setCharPos(s, 68, 78);
  assert.strictEqual(s.location, "礁石岸");
});

test("旧存档第一次加载能走到全部区域并丢掉旧布局", () => {
  const legacy = {
    version: 1,
    status: "playing",
    character: "吕洞宾",
    period: "清晨",
    day: 1,
    location: "林缘",
    hunger: 70,
    thirst: 55,
    stamina: 45,
    inventory: {},
    storage: {},
    buildings: [],
    unlocked_areas: ["海滩", "林缘", "礁石岸"],
    charPos: { x: 48, y: 78 },
    layouts: { "海滩": { day: 1, nodes: [{ id: "old", item: "枯枝", x: 10, y: 10 }] } },
    seed: 9,
  };
  const s = E.deserialize(JSON.stringify(legacy), content);
  assert.strictEqual(s.version, 2);
  assert.ok(s.unlocked_areas.includes("密林"));
  assert.ok(s.unlocked_areas.includes("山腰"));
  assert.deepStrictEqual(s.layouts, {});
  assert.strictEqual(s.location, "林缘");
  assert.strictEqual(s.charPos.x, E.AREA_MAPS["林缘"].start.x);
  assert.strictEqual(s.facing, "back");
  const mv = E.doMove(s, content, "山腰");
  assert.ok(mv.ok, mv.reason);
});


console.log("\n全部通过：" + passed + " 项");
