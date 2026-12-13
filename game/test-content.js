#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const content = require("./js/content.js");
const E = require("./js/engine.js");

const root = __dirname;
let n = 0;
function test(name, fn) { fn(); n++; console.log("  ok  " + name); }

test("content.js 与 content.json 一致", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(root, "content.json"), "utf8"));
  assert.deepStrictEqual(content, raw);
});

test("入口与必要文件存在", () => {
  ["index.html", "css/style.css", "js/app.js", "js/engine.js", "js/audio.js", "js/icons.js", "js/fly-icon.js", "README.md"].forEach((f) => {
    assert.ok(fs.existsSync(path.join(root, f)), f);
  });
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.ok(html.includes('width=device-width'));
  assert.ok(html.includes('viewport-fit=cover'));
  assert.ok(html.includes('apple-mobile-web-app-capable'));
  assert.ok(html.includes('user-scalable=no'));
  assert.ok(html.includes("八仙落岛"));
  assert.ok(html.includes("神力被贬"));
});

const PLAYABLE = ["海滩", "林缘", "溪谷", "密林", "山脚", "山洞", "山腰", "礁石岸"];

test("场景采集点覆盖 content.json 资源表（可玩八区）", () => {
  PLAYABLE.forEach((area) => {
    assert.ok(E.AREA_MAPS[area], "缺少地图 " + area);
    const items = (E.AREA_MAPS[area].nodes || []).map((n) => n.item);
    content.areas[area].resources.forEach((item) => {
      assert.ok(items.includes(item), area + " 缺节点 " + item);
    });
    const walk = E.AREA_MAPS[area].walk;
    assert.ok(walk && walk.x1 > walk.x0 && walk.y1 > walk.y0);
    assert.ok(E.WORLD_SCALE >= 5 && E.WORLD_SCALE <= 8);
  });
});

test("角色与建筑 WebP 素材齐全", () => {
  const files = {
    "吕洞宾": "assets/chars/lvdongbin.webp",
    "铁拐李": "assets/chars/tieguaili.webp",
    "汉钟离": "assets/chars/hanzhongli.webp",
    "张果老": "assets/chars/zhangguolao.webp",
    "何仙姑": "assets/chars/hexiangu.webp",
    "蓝采和": "assets/chars/lancaihe.webp",
    "韩湘子": "assets/chars/hanxiangzi.webp",
    "曹国舅": "assets/chars/caoguojiu.webp",
  };
  Object.keys(files).forEach((k) => {
    assert.ok(fs.existsSync(path.join(root, files[k])), files[k]);
  });
  ["beach", "forest-edge", "reef", "deep-forest", "opening-shore", "valley", "cave", "mountain-foot", "mountain-mid", "island"].forEach((b) => {
    assert.ok(fs.existsSync(path.join(root, "assets/bg/" + b + ".webp")), b);
  });
  const faces = ["lvdongbin", "tieguaili", "hanzhongli", "zhangguolao", "hexiangu", "lancaihe", "hanxiangzi", "caoguojiu"];
  faces.forEach((id) => {
    ["-back.webp", "-side.webp"].forEach((suf) => {
      const f = "assets/chars/" + id + suf;
      assert.ok(fs.existsSync(path.join(root, f)), f);
    });
  });
  ["campfire", "shelter", "cabin"].forEach((b) => {
    assert.ok(fs.existsSync(path.join(root, "assets/buildings/" + b + ".webp")), b);
  });
});

test("没有未使用的重复立绘目录", () => {
  assert.ok(!fs.existsSync(path.join(root, "assets/portraits")));
  assert.ok(!fs.existsSync(path.join(root, "assets/portraits-sheet")));
});

test("开局靠野果和清泉可以活过前两天", () => {
  const s = E.createNewGame(content, "吕洞宾", { seed: 20261113 });
  let nid = 0;
  function sip() {
    if (s.thirst <= 40 && s.inventory["清泉"]) E.doUse(s, content, "清泉");
    if (s.hunger <= 40 && s.inventory["野果"]) E.doUse(s, content, "野果");
  }
  while (s.day < 3 && s.status === "playing") {
    sip();
    if (s.stamina < 20) {
      if (s.thirst > 10) E.doShortRest(s, content);
      else break;
      sip();
      continue;
    }
    if ((s.inventory["清泉"] || 0) < 2) {
      E.doGather(s, content, "海滩", "清泉", "w" + (nid++));
    } else if ((s.inventory["野果"] || 0) < 2) {
      E.doGather(s, content, "海滩", "野果", "f" + (nid++));
    } else if (s.period === "夜里" || s.period === "傍晚") {
      E.doShortRest(s, content);
    } else {
      E.doGather(s, content, "海滩", "枯枝", "d" + (nid++));
    }
    sip();
  }
  assert.strictEqual(s.status, "playing", "前两天就失败了 " + (s.log || []).slice(-5).join(" | ") +
    JSON.stringify({d:s.day,h:s.hunger,t:s.thirst,s:s.stamina,inv:s.inventory}));
  assert.ok(s.day >= 3);
  assert.ok(s.hunger > 0 && s.thirst > 0);
});

test("备齐材料后可在营地建成木屋通关", () => {
  const s = E.createNewGame(content, "吕洞宾", { seed: 7 });
  s.stamina = 100;
  s.hunger = 90;
  s.thirst = 90;
  s.location = "海滩";
  s.inventory = { 枯枝: 12, 碎石: 2, 松木: 16, 麻: 6, 青石: 4 };
  let r = E.doCraft(s, content, "篝火");
  assert.ok(r.ok, r.reason);
  s.stamina = 100; s.hunger = 90; s.thirst = 90;
  r = E.doCraft(s, content, "简易棚");
  assert.ok(r.ok, r.reason);
  s.stamina = 100; s.hunger = 90; s.thirst = 90;
  r = E.doCraft(s, content, "木屋");
  assert.ok(r.ok, r.reason);
  assert.ok(r.flags.victory);
  s.inventory = { 松木: 1 };
  s.stamina = 80;
  const mv = E.doMove(s, content, "密林");
  assert.ok(mv.ok, mv.reason);
});

console.log("\n内容与通关检查通过：" + n + " 项");
