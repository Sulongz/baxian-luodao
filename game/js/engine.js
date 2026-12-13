/* 八仙落岛 · 纯逻辑引擎（浏览器与 Node 共用，无 DOM） */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BaxianEngine = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var PERIODS = ["清晨", "上午", "正午", "下午", "傍晚", "夜里"];
  var CATS = ["木材", "石材", "食物", "织物", "金属", "灵物"];
  var RAW_MEAT = { "鱼": 1, "蟹": 1, "禽肉": 1 };
  var HERBS = { "野菜": 1, "蘑菇": 1, "灵芝": 1 };
  var PLANTS = { "野果": 1, "野菜": 1 };
  var FISHES = { "鱼": 1, "蟹": 1 };
  var SAVE_KEY = "baxian-luodao-v1";
  var SAVE_VERSION = 2;
  var NODE_DAILY_LIMIT = 2;
  var STORAGE_CAP = 40;

  /* 整岛世界坐标 0–100。WORLD_SCALE 为相对一屏的倍数。 */
  var WORLD_SCALE = 6.5;
  var AREA_ORDER = ["海滩", "林缘", "溪谷", "密林", "山脚", "山洞", "山腰", "礁石岸"];

  var AREA_MAPS = {
    "海滩": {
      hasWater: true,
      start: { x: 28, y: 84 },
      walk: { x0: 10, y0: 74, x1: 48, y1: 91 },
      visual: { x: 0, y: 64, w: 58, h: 36 },
      water: { x: 0, y: 86, w: 42, h: 14 },
      buildings: {
        "篝火": { x: 34, y: 82, cls: "building-campfire" },
        "简易棚": { x: 40, y: 81, cls: "building-shelter" },
        "木屋": { x: 45, y: 80, cls: "building-cabin" }
      },
      nodes: [
        { id: "drift", item: "枯枝", kind: "wood" },
        { id: "pebbles", item: "碎石", kind: "stone" },
        { id: "berry", item: "野果", kind: "plant" },
        { id: "crab", item: "蟹", kind: "fish" },
        { id: "spring", item: "清泉", kind: "water" }
      ]
    },
    "林缘": {
      hasWater: false,
      start: { x: 30, y: 70 },
      walk: { x0: 12, y0: 62, x1: 52, y1: 78 },
      visual: { x: 0, y: 52, w: 62, h: 30 },
      buildings: {},
      nodes: [
        { id: "pine-l", item: "松木", kind: "wood" },
        { id: "pine-r", item: "松木", kind: "wood" },
        { id: "twig", item: "枯枝", kind: "wood" },
        { id: "greens", item: "野菜", kind: "plant" },
        { id: "mush-l", item: "蘑菇", kind: "plant" },
        { id: "hemp", item: "麻", kind: "fiber" },
        { id: "berry", item: "野果", kind: "plant" }
      ]
    },
    "溪谷": {
      hasWater: true,
      start: { x: 32, y: 58 },
      walk: { x0: 16, y0: 50, x1: 54, y1: 66 },
      visual: { x: 2, y: 40, w: 64, h: 32 },
      water: { x: 28, y: 54, w: 14, h: 10 },
      buildings: {},
      nodes: [
        { id: "spring", item: "清泉", kind: "water" },
        { id: "fish", item: "鱼", kind: "fish" },
        { id: "greens", item: "野菜", kind: "plant" }
      ]
    },
    "密林": {
      hasWater: false,
      start: { x: 32, y: 46 },
      walk: { x0: 12, y0: 36, x1: 54, y1: 54 },
      visual: { x: 0, y: 24, w: 66, h: 34 },
      buildings: {},
      nodes: [
        { id: "peach", item: "桃木", kind: "wood" },
        { id: "pine", item: "松木", kind: "wood" },
        { id: "mush", item: "蘑菇", kind: "plant" },
        { id: "bird", item: "禽肉", kind: "meat" },
        { id: "hide", item: "兽皮", kind: "fiber" },
        { id: "hemp", item: "麻", kind: "fiber" }
      ]
    },
    "山脚": {
      hasWater: false,
      start: { x: 40, y: 32 },
      walk: { x0: 24, y0: 20, x1: 58, y1: 40 },
      visual: { x: 12, y: 12, w: 58, h: 34 },
      buildings: {},
      nodes: [
        { id: "slate", item: "青石", kind: "stone" },
        { id: "copper", item: "铜", kind: "stone" },
        { id: "iron", item: "铁", kind: "stone" },
        { id: "jade", item: "玉石", kind: "stone" }
      ]
    },
    "山洞": {
      hasWater: false,
      start: { x: 64, y: 28 },
      walk: { x0: 52, y0: 18, x1: 80, y1: 34 },
      visual: { x: 42, y: 8, w: 52, h: 40 },
      buildings: {},
      nodes: [
        { id: "mush", item: "蘑菇", kind: "plant" },
        { id: "jade", item: "玉石", kind: "stone" },
        { id: "cinnabar", item: "丹砂", kind: "stone" }
      ]
    },
    "山腰": {
      hasWater: false,
      start: { x: 42, y: 16 },
      walk: { x0: 26, y0: 7, x1: 56, y1: 26 },
      visual: { x: 14, y: 0, w: 54, h: 32 },
      buildings: {},
      nodes: [
        { id: "copper", item: "铜", kind: "stone" },
        { id: "iron", item: "铁", kind: "stone" },
        { id: "thunder", item: "雷木", kind: "wood" }
      ]
    },
    "礁石岸": {
      hasWater: true,
      start: { x: 68, y: 78 },
      walk: { x0: 46, y0: 66, x1: 88, y1: 89 },
      visual: { x: 38, y: 50, w: 62, h: 50 },
      water: { x: 48, y: 84, w: 50, h: 16 },
      buildings: {},
      nodes: [
        { id: "fish", item: "鱼", kind: "fish" },
        { id: "crab", item: "蟹", kind: "fish" },
        { id: "slate", item: "青石", kind: "stone" },
        { id: "pebbles", item: "碎石", kind: "stone" },
        { id: "pool", item: "清泉", kind: "water" }
      ]
    }
  };

  function getAreaMap(area) {
    return AREA_MAPS[area] || null;
  }

  function pointInRect(x, y, r) {
    return !!r && x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
  }

  function inAnyWalk(x, y) {
    var name;
    for (name in AREA_MAPS) {
      if (pointInRect(x, y, AREA_MAPS[name].walk)) return true;
    }
    return false;
  }

  function clampToWalk(area, x, y) {
    var map = AREA_MAPS[area];
    if (!map || !map.walk) return clampToIsland(x, y);
    var w = map.walk;
    return { x: clamp(x, w.x0, w.x1), y: clamp(y, w.y0, w.y1) };
  }

  function clampToIsland(x, y) {
    if (inAnyWalk(x, y)) return { x: x, y: y };
    var best = null, bestD = Infinity, name, w, cx, cy, d;
    for (name in AREA_MAPS) {
      w = AREA_MAPS[name].walk;
      cx = clamp(x, w.x0, w.x1);
      cy = clamp(y, w.y0, w.y1);
      d = dist2(x, y, cx, cy);
      if (d < bestD) {
        bestD = d;
        best = { x: cx, y: cy };
      }
    }
    return best || { x: x, y: y };
  }

  function areaAt(x, y, current) {
    if (current && AREA_MAPS[current] && pointInRect(x, y, AREA_MAPS[current].walk)) return current;
    var name, w, cx, cy, d, best = null, bestD = Infinity;
    for (name in AREA_MAPS) {
      w = AREA_MAPS[name].walk;
      if (pointInRect(x, y, w)) {
        cx = (w.x0 + w.x1) / 2;
        cy = (w.y0 + w.y1) / 2;
        d = dist2(x, y, cx, cy);
        if (d < bestD) {
          bestD = d;
          best = name;
        }
      }
    }
    return best;
  }

  function setCharPos(state, x, y) {
    var p = clampToIsland(x, y);
    var loc = areaAt(p.x, p.y, state && state.location);
    var changed = !!(loc && loc !== state.location);
    if (loc) state.location = loc;
    state.charPos = p;
    return changed;
  }

  function rectsOverlap(a, b) {
    return a && b && a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  }

  function overlapCenter(a, b) {
    var x0 = Math.max(a.x0, b.x0), x1 = Math.min(a.x1, b.x1);
    var y0 = Math.max(a.y0, b.y0), y1 = Math.min(a.y1, b.y1);
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  }

  function pathClear(x0, y0, x1, y1) {
    var steps = 16, i, t;
    for (i = 1; i <= steps; i++) {
      t = i / steps;
      if (!inAnyWalk(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
    }
    return true;
  }

  function findPath(x0, y0, x1, y1) {
    var dest = clampToIsland(x1, y1);
    x1 = dest.x;
    y1 = dest.y;
    if (pathClear(x0, y0, x1, y1)) return [{ x: x1, y: y1 }];
    var startA = areaAt(x0, y0);
    var endA = areaAt(x1, y1);
    if (!startA || !endA) return [{ x: x1, y: y1 }];
    if (startA === endA) return [{ x: x1, y: y1 }];
    var adj = {}, i, j, a, b, names = AREA_ORDER.slice();
    for (i = 0; i < names.length; i++) {
      a = names[i];
      adj[a] = [];
      for (j = 0; j < names.length; j++) {
        b = names[j];
        if (a !== b && AREA_MAPS[a] && AREA_MAPS[b] && rectsOverlap(AREA_MAPS[a].walk, AREA_MAPS[b].walk)) {
          adj[a].push(b);
        }
      }
    }
    var q = [startA], prev = {}, seen = {};
    seen[startA] = true;
    var cur, n, qi = 0;
    while (qi < q.length) {
      cur = q[qi++];
      if (cur === endA) break;
      for (i = 0; i < (adj[cur] || []).length; i++) {
        n = adj[cur][i];
        if (!seen[n]) {
          seen[n] = true;
          prev[n] = cur;
          q.push(n);
        }
      }
    }
    if (startA !== endA && prev[endA] == null) return [{ x: x1, y: y1 }];
    var chain = [endA];
    while (chain[0] !== startA && prev[chain[0]]) chain.unshift(prev[chain[0]]);
    var pts = [];
    for (i = 0; i < chain.length - 1; i++) {
      pts.push(overlapCenter(AREA_MAPS[chain[i]].walk, AREA_MAPS[chain[i + 1]].walk));
    }
    pts.push({ x: x1, y: y1 });
    return pts;
  }

  function allAreaNames() {
    return AREA_ORDER.slice();
  }

  function migrateState(state, content) {
    if (!state) return state;
    if (!state.version || state.version < 2) {
      state.layouts = {};
      var loc = (state.location && AREA_MAPS[state.location]) ? state.location : "海滩";
      state.location = loc;
      var st = AREA_MAPS[loc].start;
      state.charPos = { x: st.x, y: st.y };
      state.version = SAVE_VERSION;
    }
    if (content && content.areas) {
      state.unlocked_areas = Object.keys(content.areas);
    } else {
      state.unlocked_areas = AREA_ORDER.slice();
    }
    if (!state.facing) state.facing = "back";
    return state;
  }

  function invalidateLayouts(state) {
    state.layouts = {};
  }

  function dist2(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return dx * dx + dy * dy;
  }

  function placeClear(x, y, placed, minDist) {
    var i, p, d;
    for (i = 0; i < placed.length; i++) {
      p = placed[i];
      d = p.r != null ? p.r : minDist;
      if (dist2(x, y, p.x, p.y) < d * d) return false;
    }
    return true;
  }

  /* 用一屏比例估算顶栏/底栏，给随机落点避开遮罩用（引擎无 DOM）。 */
  var LAYOUT_ACTOR_ASPECT = 680 / 270;
  var LAYOUT_UI_PAD = { top: 0.16, bottom: 0.18, left: 0.04, right: 0.06 };
  var LAYOUT_ASPECTS = [0.48, 0.66, 1.25, 1.7];

  function simulateLayoutCamera(map, charX, charY, aspect) {
    var scale = WORLD_SCALE;
    var vw = aspect, vh = 1;
    var worldW = vw * scale, worldH = vh * scale;
    var padTop = LAYOUT_UI_PAD.top * vh;
    var padBottom = LAYOUT_UI_PAD.bottom * vh;
    var padLeft = LAYOUT_UI_PAD.left * vw;
    var padRight = LAYOUT_UI_PAD.right * vw;
    var actorW = vw * 0.14;
    if (actorW < vw * 0.12) actorW = vw * 0.12;
    if (actorW > vw * 0.16) actorW = vw * 0.16;
    var actorH = actorW * LAYOUT_ACTOR_ASPECT;
    var visH = Math.max(0.2, vh - padTop - padBottom);
    var maxH = visH * 0.48;
    if (actorH > maxH) {
      actorH = maxH;
      actorW = actorH / LAYOUT_ACTOR_ASPECT;
    }
    var visTop = padTop + 0.008;
    var visBot = vh - padBottom - 0.03;
    if (visBot - visTop < actorH + 0.02) {
      visTop = padTop + 0.005;
      visBot = vh - padBottom - 0.01;
    }
    var visLeft = padLeft + actorW * 0.55;
    var visRight = vw - padRight - actorW * 0.55;
    var targetSX = (visLeft + visRight) / 2;
    var targetSY = visTop + (visBot - visTop) * 0.76;
    var wx = (charX / 100) * worldW;
    var wy = (charY / 100) * worldH;
    var tx = wx - targetSX;
    var ty = wy - targetSY;
    var maxX = Math.max(0, worldW - vw);
    var maxY = Math.max(0, worldH - vh);
    function clampCam(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
    tx = clampCam(tx, 0, maxX);
    ty = clampCam(ty, 0, maxY);
    var sx = wx - tx, sy = wy - ty;
    var head = sy - actorH;
    if (head < visTop) ty -= (visTop - head);
    if (sy > visBot) ty += (sy - visBot);
    sx = wx - tx;
    if (sx < visLeft) tx -= (visLeft - sx);
    if (sx > visRight) tx += (sx - visRight);
    tx = clampCam(tx, 0, maxX);
    ty = clampCam(ty, 0, maxY);
    return { x: tx, y: ty, worldW: worldW, worldH: worldH, vw: vw, vh: vh, maxX: maxX, maxY: maxY };
  }

  function layoutCameraYClamped(cam) {
    var e = 1e-4;
    return cam.y <= e || cam.y >= cam.maxY - e;
  }

  function nodeOverlapsHud(cam, x, y) {
    var sx = (x / 100) * cam.worldW - cam.x;
    var sy = (y / 100) * cam.worldH - cam.y;
    var iconH = 0.10 * cam.vh;
    var labH = 0.04 * cam.vh;
    var iconW = 0.09 * Math.min(cam.vw, cam.vh);
    var left = sx - iconW, right = sx + iconW;
    var top = sy - iconH, bot = sy + labH;
    if (right < 0 || left > cam.vw) return false;
    if (bot < 0 || top > cam.vh) return false;
    if (top < LAYOUT_UI_PAD.top * cam.vh) return true;
    if (bot > cam.vh - LAYOUT_UI_PAD.bottom * cam.vh) return true;
    return false;
  }

  function layoutViewpoints(map) {
    var w = map.walk;
    var s = map.start || { x: 50, y: 70 };
    var mx = (w.x0 + w.x1) / 2;
    return [s, { x: mx, y: w.y0 }, { x: mx, y: w.y1 }];
  }

  /* 开局镜头，或镜头被夹在地图上下边缘时，该点是否会落到顶栏/底栏遮罩里。 */
  function isLayoutPointSafe(area, x, y) {
    var map = AREA_MAPS[area];
    if (!map || !map.walk) return true;
    var vps = layoutViewpoints(map);
    var start = map.start || vps[0];
    var ai, pi, cam, isStart;
    for (ai = 0; ai < LAYOUT_ASPECTS.length; ai++) {
      for (pi = 0; pi < vps.length; pi++) {
        cam = simulateLayoutCamera(map, vps[pi].x, vps[pi].y, LAYOUT_ASPECTS[ai]);
        isStart = (vps[pi].x === start.x && vps[pi].y === start.y);
        if (!isStart && !layoutCameraYClamped(cam)) continue;
        if (nodeOverlapsHud(cam, x, y)) return false;
      }
    }
    return true;
  }

  function rollLayout(state, content, area) {
    var map = AREA_MAPS[area];
    if (!map) return { day: state.day, nodes: [] };
    var info = content && content.areas ? content.areas[area] : null;
    var allowed = info && info.resources ? info.resources : null;
    var walk = map.walk;
    var pad = 2.5;
    var dockWorld = (LAYOUT_UI_PAD.bottom / WORLD_SCALE) * 100;
    var x0 = walk.x0 + pad, x1 = walk.x1 - pad;
    var y0 = walk.y0 + pad, y1 = walk.y1 - pad - dockWorld;
    if (x1 <= x0) { x0 = walk.x0; x1 = walk.x1; }
    if (y1 <= y0) { y0 = walk.y0; y1 = walk.y1 - pad; }
    if (y1 <= y0) { y0 = walk.y0; y1 = walk.y1; }
    var placed = [];
    var start = map.start || { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    placed.push({ x: start.x, y: start.y, r: 8 });
    Object.keys(map.buildings || {}).forEach(function (name) {
      var b = map.buildings[name];
      placed.push({ x: b.x, y: b.y, r: 6.5 });
    });
    var nodes = [];
    var minDist = 6;
    function acceptPos(x, y, dist) {
      return placeClear(x, y, placed, dist) && isLayoutPointSafe(area, x, y);
    }
    (map.nodes || []).forEach(function (def) {
      if (allowed && allowed.indexOf(def.item) === -1) return;
      var pos = null, tries, x, y;
      for (tries = 0; tries < 90; tries++) {
        x = Math.round((x0 + nextRand(state) * (x1 - x0)) * 10) / 10;
        y = Math.round((y0 + nextRand(state) * (y1 - y0)) * 10) / 10;
        if (acceptPos(x, y, minDist)) {
          pos = { x: x, y: y };
          break;
        }
      }
      if (!pos) {
        var gx, gy, found = false, step, dist;
        for (step = 0; step < 2 && !found; step++) {
          dist = step === 0 ? minDist : minDist * 0.75;
          for (gy = y0; gy <= y1 + 0.01 && !found; gy += 2) {
            for (gx = x0; gx <= x1 + 0.01; gx += 2) {
              if (acceptPos(gx, gy, dist)) {
                pos = { x: Math.round(gx * 10) / 10, y: Math.round(gy * 10) / 10 };
                found = true;
                break;
              }
            }
          }
        }
        if (!pos) {
          var midY = (y0 + y1) / 2;
          var fx = Math.round(clamp(start.x + 8 + nodes.length * 4, x0, x1) * 10) / 10;
          var fy = Math.round(clamp(midY, y0, y1) * 10) / 10;
          if (acceptPos(fx, fy, minDist * 0.6)) pos = { x: fx, y: fy };
          else if (isLayoutPointSafe(area, fx, fy)) pos = { x: fx, y: fy };
          else pos = { x: fx, y: fy };
        }
      }
      nodes.push({ id: def.id, item: def.item, kind: def.kind, x: pos.x, y: pos.y, area: area });
      placed.push({ x: pos.x, y: pos.y, r: minDist });
    });
    return { day: state.day, nodes: nodes };
  }

  function ensureAreaLayout(state, content, area) {
    if (!AREA_MAPS[area]) return [];
    state.layouts = state.layouts || {};
    var cur = state.layouts[area];
    if (cur && cur.day === state.day && cur.nodes && cur.nodes.length) return cur.nodes;
    var layout = rollLayout(state, content, area);
    state.layouts[area] = layout;
    return layout.nodes;
  }

  function getAreaNodes(state, area) {
    var cur = state && state.layouts && state.layouts[area];
    return (cur && cur.nodes) || [];
  }

  function clamp(v, lo, hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
  }

  function clone(o) {
    return JSON.parse(JSON.stringify(o));
  }

  function nextRand(state) {
    var s = (state.seed >>> 0) || 1;
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    state.seed = s;
    return s / 4294967296;
  }

  function allItems(content) {
    var map = {};
    var k;
    for (k in content.items) map[k] = content.items[k];
    if (content.edible_extra) {
      for (k in content.edible_extra) map[k] = content.edible_extra[k];
    }
    return map;
  }

  function itemDef(content, name) {
    var items = allItems(content);
    return items[name] || { cat: "灵物", w: 1 };
  }

  function charBonus(content, character) {
    var c = content.characters[character];
    return (c && c.bonus) || {};
  }

  function traitMultiplier(content, character, itemName) {
    var bonus = charBonus(content, character);
    var def = itemDef(content, itemName);
    if (bonus.chop_wood && def.cat === "木材") return bonus.chop_wood;
    if (bonus.forage_herb && HERBS[itemName]) return bonus.forage_herb;
    if (bonus.forage_plant && PLANTS[itemName]) return bonus.forage_plant;
    if (bonus.fiber && def.cat === "织物") return bonus.fiber;
    if (bonus.fish && FISHES[itemName]) return bonus.fish;
    return 1;
  }

  function rollYield(content, character, itemName, rngFn) {
    var base = rngFn() < 0.5 ? 1 : 2;
    var m = traitMultiplier(content, character, itemName);
    if (m <= 1) return base;
    return Math.max(1, Math.round(base * m));
  }

  function inventoryWeight(inv, content) {
    var items = allItems(content);
    var w = 0, k, def;
    for (k in inv) {
      if (!Object.prototype.hasOwnProperty.call(inv, k)) continue;
      def = items[k] || { w: 1 };
      w += (def.w || 0) * inv[k];
    }
    return w;
  }

  function carryLimit(state, content) {
    var bonus = charBonus(content, state.character);
    var base = content.carry_base || 20;
    return Math.round(base * (bonus.carry || 1));
  }

  function spaceFor(state, content, itemName) {
    var def = itemDef(content, itemName);
    var room = carryLimit(state, content) - inventoryWeight(state.inventory, content);
    if (room < 0) room = 0;
    var unit = def.w || 0;
    if (unit <= 0) return 99;
    return Math.floor(room / unit);
  }

  function addItem(inv, name, n) {
    if (n <= 0) return;
    inv[name] = (inv[name] || 0) + n;
  }

  function takeItem(inv, name, n) {
    if (!inv[name] || inv[name] < n) return false;
    inv[name] -= n;
    if (inv[name] <= 0) delete inv[name];
    return true;
  }

  function hasBuilding(state, name) {
    return (state.buildings || []).indexOf(name) !== -1;
  }

  function hasShelter(state) {
    return hasBuilding(state, "简易棚") || hasBuilding(state, "木屋");
  }

  function isBuildRecipe(rec) {
    return !rec.result;
  }

  function recipeCost(content, character, recipeName) {
    var rec = content.recipes[recipeName];
    if (!rec) return null;
    var bonus = charBonus(content, character);
    var mul = bonus.build_cost || 1;
    var apply = isBuildRecipe(rec) && mul !== 1;
    var need = {}, k;
    for (k in rec.need) {
      need[k] = apply ? Math.max(1, Math.ceil(rec.need[k] * mul)) : rec.need[k];
    }
    return need;
  }

  function canAfford(inv, need) {
    var k;
    for (k in need) {
      if ((inv[k] || 0) < need[k]) return false;
    }
    return true;
  }

  function pay(inv, need) {
    var k;
    for (k in need) takeItem(inv, k, need[k]);
  }

  function isStormPeriod(period) {
    return period === "下午" || period === "傍晚" || period === "夜里";
  }

  function areaUnlocked(state, content, area) {
    if (!content || !content.areas) return !!(AREA_MAPS[area]);
    return !!content.areas[area];
  }

  function unlockCheck(state, content) {
    var name;
    state.unlocked_areas = [];
    if (content && content.areas) {
      for (name in content.areas) state.unlocked_areas.push(name);
    } else {
      state.unlocked_areas = AREA_ORDER.slice();
    }
  }

  function pushLog(state, line) {
    state.log = state.log || [];
    state.log.push(line);
    if (state.log.length > 24) state.log = state.log.slice(-24);
  }

  function maxStats(content) {
    return content.stats_max || { hunger: 100, thirst: 100, stamina: 100 };
  }

  function applyDecayOnce(state, content) {
    var max = maxStats(content);
    state.hunger = clamp(state.hunger - 4, 0, max.hunger);
    state.thirst = clamp(state.thirst - 6, 0, max.thirst);
    if (state.weather === "风暴") {
      var h = 3, t = 3, s = 5;
      if (!hasShelter(state)) {
        h *= 2;
        t *= 2;
        s *= 2;
      }
      state.hunger = clamp(state.hunger - h, 0, max.hunger);
      state.thirst = clamp(state.thirst - t, 0, max.thirst);
      state.stamina = clamp(state.stamina - s, 0, max.stamina);
    }
  }

  function rollWeatherForDay(state, rngFn) {
    state.stormToday = false;
    var last = state.lastStormDay || 0;
    var gap = state.day - last;
    if (state.day >= 4) {
      var p = 0;
      if (gap >= 6) p = 1;
      else if (gap >= 5) p = 0.5;
      else if (gap >= 4) p = 1 / 3;
      if (rngFn() < p) {
        state.stormToday = true;
        state.lastStormDay = state.day;
      }
    }
  }

  function syncWeather(state) {
    if (state.stormToday && isStormPeriod(state.period)) state.weather = "风暴";
    else state.weather = "晴";
  }

  function checkDeath(state) {
    if (state.status === "dead") return true;
    if (state.hunger <= 0 || state.thirst <= 0) {
      state.status = "dead";
      if (state.hunger <= 0 && state.thirst <= 0) pushLog(state, "你又饿又渴，走不动了。这局先到这里，再试一次会更好。");
      else if (state.hunger <= 0) pushLog(state, "你太饿了，走不动了。这局先到这里，吃饱再出发吧。");
      else pushLog(state, "你渴坏了，走不动了。这局先到这里，记得去采清泉哦。");
      return true;
    }
    return false;
  }

  function advanceTime(state, content, steps) {
    var notes = [];
    var i, idx;
    for (i = 0; i < steps; i++) {
      idx = PERIODS.indexOf(state.period);
      if (idx < 0) idx = 0;
      if (idx + 1 >= PERIODS.length) {
        state.day += 1;
        state.period = PERIODS[0];
        invalidateLayouts(state);
        rollWeatherForDay(state, function () { return nextRand(state); });
        notes.push("第" + state.day + "日黎明到了。");
      } else {
        state.period = PERIODS[idx + 1];
      }
      syncWeather(state);
      if (state.weather === "风暴" && (state.period === "下午")) {
        notes.push("海面骤暗，风暴来了。");
      }
      applyDecayOnce(state, content);
    }
    return notes;
  }

  function spendStamina(state, content, cost) {
    var max = maxStats(content);
    if (state.stamina < cost) return false;
    state.stamina = clamp(state.stamina - cost, 0, max.stamina);
    return true;
  }

  function moveCost(state, content, area) {
    var bonus = charBonus(content, state.character);
    var base = area === "密林" ? 12 : 8;
    var mul = bonus.move_stamina || 1;
    return Math.max(4, Math.round(base * mul));
  }

  function gatherCost(area, failed) {
    if (failed) return area === "密林" ? 18 : 15;
    return area === "密林" ? 14 : 10;
  }

  function cookCost(state, content) {
    var bonus = charBonus(content, state.character);
    return bonus.fire_craft ? 5 : 8;
  }

  function buildStaminaCost(rec, state, content) {
    if (rec.result) return cookCost(state, content) * (rec.time || 1);
    return 10 * (rec.time || 1);
  }

  function resultBase() {
    return {
      ok: false,
      reason: "",
      messages: [],
      gained: {},
      spent: {},
      flags: {},
    };
  }


  var MERCY_FOOD = ["烤鱼", "烤蟹", "野果", "蘑菇", "野菜", "灵芝"];
  var MERCY_DRINK = ["清泉", "仙露"];

  function consumeForMercy(state, content, list, kind) {
    var max = maxStats(content);
    var i, name, def;
    for (i = 0; i < list.length; i++) {
      name = list[i];
      if ((state.inventory[name] || 0) < 1) continue;
      def = itemDef(content, name);
      takeItem(state.inventory, name, 1);
      if (kind === "food") {
        state.hunger = clamp(state.hunger + (def.hunger || 0), 0, max.hunger);
        if (def.thirst) state.thirst = clamp(state.thirst + def.thirst, 0, max.thirst);
      } else {
        state.thirst = clamp(state.thirst + (def.thirst || 0), 0, max.thirst);
        if (def.stamina) state.stamina = clamp(state.stamina + def.stamina, 0, max.stamina);
      }
      return name;
    }
    return null;
  }

  function autoSustain(state, content) {
    var notes = [];
    var used;
    if (state.hunger <= 0) {
      used = consumeForMercy(state, content, MERCY_FOOD, "food");
      if (used) {
        notes.push("你差点儿饿得走不动，赶紧吃了一份" + used + "。");
        pushLog(state, "及时吃了" + used + "。");
      }
    }
    if (state.thirst <= 0) {
      used = consumeForMercy(state, content, MERCY_DRINK, "drink");
      if (used) {
        notes.push("你差点儿渴得走不动，赶紧喝了一份" + used + "。");
        pushLog(state, "及时喝了" + used + "。");
      }
    }
    return notes;
  }

  function finish(state, content, res) {
    var mercy = autoSustain(state, content);
    if (mercy && mercy.length) res.messages = (res.messages || []).concat(mercy);
    if (checkDeath(state)) {
      res.flags.death = true;
      res.messages.push(state.log[state.log.length - 1] || "你倒下了。");
    }
    var max = maxStats(content);
    if (!res.flags.death) {
      if (state.hunger <= 20) res.flags.warnHunger = true;
      if (state.thirst <= 20) res.flags.warnThirst = true;
      if (state.stamina <= 20) res.flags.warnStamina = true;
    }
    state.hunger = clamp(state.hunger, 0, max.hunger);
    state.thirst = clamp(state.thirst, 0, max.thirst);
    state.stamina = clamp(state.stamina, 0, max.stamina);
    return res;
  }

  function createNewGame(content, character, opts) {
    opts = opts || {};
    if (!content.characters[character]) {
      throw new Error("未知仙人：" + character);
    }
    var ch = content.characters[character];
    var seed = opts.seed != null ? opts.seed >>> 0 : ((Date.now() % 1000000000) ^ ((Math.random() * 1000000000) >>> 0)) >>> 0;
    if (!seed) seed = 1;
    var state = {
      version: SAVE_VERSION,
      status: "playing",
      story_flag: "八仙神力被贬，飘落荒岛",
      day: 1,
      period: "清晨",
      weather: "晴",
      stormToday: false,
      lastStormDay: 0,
      character: character,
      location: "海滩",
      hunger: 70,
      thirst: 55,
      stamina: 45,
      inventory: {},
      storage: {},
      buildings: [],
      unlocked_areas: AREA_ORDER.slice(),
      relic: ch.start_item || null,
      log: ["神力被贬，风浪将你掀上这座荒岛。法器还在，却暂时用不出来。"],
      nodeUses: {},
      victoryCabin: false,
      seed: seed,
      layouts: {},
      facing: "back",
      charPos: (AREA_MAPS["海滩"] && AREA_MAPS["海滩"].start)
        ? { x: AREA_MAPS["海滩"].start.x, y: AREA_MAPS["海滩"].start.y }
        : { x: 28, y: 84 },
    };
    if (content) state.unlocked_areas = Object.keys(content.areas);
    return state;
  }

  function nodeKey(area, nodeId) {
    return area + ":" + nodeId;
  }

  function nodeRemaining(state, area, nodeId, limit) {
    limit = limit == null ? NODE_DAILY_LIMIT : limit;
    var u = state.nodeUses && state.nodeUses[nodeKey(area, nodeId)];
    if (!u || u.day !== state.day) return limit;
    return Math.max(0, limit - u.uses);
  }

  function bumpNode(state, area, nodeId) {
    var k = nodeKey(area, nodeId);
    state.nodeUses = state.nodeUses || {};
    var u = state.nodeUses[k];
    if (!u || u.day !== state.day) state.nodeUses[k] = { day: state.day, uses: 1 };
    else u.uses += 1;
  }

  function areaHasResource(content, area, item) {
    var info = content.areas[area];
    return !!(info && info.resources && info.resources.indexOf(item) !== -1);
  }

  function doGather(state, content, area, item, nodeId) {
    var res = resultBase();
    if (state.status !== "playing") {
      res.reason = "这局已经结束了，点重新开始再玩一回。";
      return res;
    }
    if (area !== state.location) {
      res.reason = "要先走到这里才能采集。";
      return res;
    }
    if (!areaUnlocked(state, content, area)) {
      res.reason = (content.areas[area] && content.areas[area].need)
        ? "要先建成" + content.areas[area].need + "才能进入"
        : "尚未解锁";
      return res;
    }
    if (!areaHasResource(content, area, item)) {
      res.reason = "这里没有" + item;
      return res;
    }
    if (nodeId && nodeRemaining(state, area, nodeId) <= 0) {
      res.reason = "这里今天采过了，明天才会再长出来。";
      return res;
    }
    if (spaceFor(state, content, item) <= 0) {
      res.reason = "背包满了，负重已到，先丢掉一些或送回营地放好。";
      return res;
    }
    var failChance = 0;
    if (state.period === "夜里") failChance += 0.4;
    if (state.weather === "风暴") failChance += 0.4;
    if (state.stamina <= 15) failChance += 0.25;
    var failed = nextRand(state) < failChance;
    var cost = gatherCost(area, failed);
    if (state.stamina < (failed ? gatherCost(area, false) : cost)) {
      res.reason = "体力不够了，先去休息一下吧。";
      return res;
    }
    spendStamina(state, content, cost);
    var notes = advanceTime(state, content, 1);
    res.messages = res.messages.concat(notes);
    if (state.weather === "风暴") res.flags.storm = true;
    if (failed) {
      res.ok = true;
      res.reason = "fail";
      res.flags.fail = true;
      res.messages.push("这次没采到。换个地方，或者等天亮、等风暴过后再试。");
      pushLog(state, "这次没采到。");
      if (nodeId) bumpNode(state, area, nodeId);
      return finish(state, content, res);
    }
    var qty = rollYield(content, state.character, item, function () { return nextRand(state); });
    var fit = spaceFor(state, content, item);
    var got = Math.min(qty, fit);
    addItem(state.inventory, item, got);
    res.gained[item] = got;
    res.ok = true;
    res.flags.gather = true;
    if (itemDef(content, item).cat === "木材") res.flags.chop = true;
    if (got < qty) {
      res.messages.push("拿到" + item + "×" + got + "，剩下的背不动了。");
      pushLog(state, "获得" + item + "×" + got + "（负重将满）。");
    } else {
      res.messages.push("拿到" + item + "×" + got + "！");
      pushLog(state, "获得" + item + "×" + got + "。");
    }
    if (nodeId) bumpNode(state, area, nodeId);
    return finish(state, content, res);
  }

  function doMove(state, content, area) {
    var res = resultBase();
    if (state.status !== "playing") {
      res.reason = "本局已结束";
      return res;
    }
    if (area === state.location) {
      res.reason = "已经在" + area;
      return res;
    }
    if (!content.areas[area]) {
      res.reason = "没有这个地方";
      return res;
    }
    if (inventoryWeight(state.inventory, content) > carryLimit(state, content)) {
      res.reason = "东西太重，走不动。先丢掉一些，或送回营地。";
      return res;
    }
    var cost = moveCost(state, content, area);
    if (!spendStamina(state, content, cost)) {
      res.reason = "太累了，走不动。先休息一下吧。";
      return res;
    }
    state.location = area;
    if (AREA_MAPS[area] && AREA_MAPS[area].start) {
      state.charPos = { x: AREA_MAPS[area].start.x, y: AREA_MAPS[area].start.y };
    }
    var notes = advanceTime(state, content, 1);
    res.messages = res.messages.concat(notes);
    res.ok = true;
    res.flags.move = true;
    res.messages.push("走到" + area + "啦。");
    pushLog(state, "前往" + area + "。");
    return finish(state, content, res);
  }

  function doCraft(state, content, recipeName) {
    var res = resultBase();
    if (state.status !== "playing") {
      res.reason = "本局已结束";
      return res;
    }
    var rec = content.recipes[recipeName];
    if (!rec) {
      res.reason = "不会这个配方";
      return res;
    }
    if (state.location !== "海滩") {
      res.reason = "要先回到海滩营地，才能" + (rec.result ? "烹饪" : "建造");
      return res;
    }
    if (isBuildRecipe(rec) && hasBuilding(state, recipeName)) {
      res.reason = recipeName + "已经有一座了。";
      return res;
    }
    if (rec.req && !hasBuilding(state, rec.req)) {
      res.reason = "得先把" + rec.req + "建好。";
      return res;
    }
    var need = recipeCost(content, state.character, recipeName);
    if (!canAfford(state.inventory, need)) {
      res.reason = "材料不够";
      return res;
    }
    var cost = buildStaminaCost(rec, state, content);
    if (state.stamina < cost) {
      res.reason = "体力不够了，先去休息一下吧。";
      return res;
    }
    if (rec.result) {
      var outName, outQty, k;
      for (k in rec.result) {
        outName = k;
        outQty = rec.result[k];
      }
      if (outName && spaceFor(state, content, outName) < outQty) {
        res.reason = "背包没有空位了，先腾出地方再做。";
        return res;
      }
    }
    pay(state.inventory, need);
    res.spent = need;
    spendStamina(state, content, cost);
    var notes = advanceTime(state, content, rec.time || 1);
    res.messages = res.messages.concat(notes);
    if (rec.result) {
      var rName, rQty;
      for (rName in rec.result) {
        rQty = rec.result[rName];
        addItem(state.inventory, rName, rQty);
        res.gained[rName] = rQty;
        res.messages.push("烤好了" + rName + "×" + rQty + "，可以吃了！");
        pushLog(state, "制成" + rName + "×" + rQty + "。");
      }
      res.flags.cook = true;
    } else {
      state.buildings = state.buildings || [];
      state.buildings.push(recipeName);
      unlockCheck(state, content);
      res.messages.push(recipeName + "盖好啦！");
      pushLog(state, "建成" + recipeName + "。");
      res.flags.build = recipeName;
      if (recipeName === "木屋" && !state.victoryCabin) {
        state.victoryCabin = true;
        res.flags.victory = true;
        res.messages.push("木屋盖好啦！这座岛终于有了家。");
        pushLog(state, "木屋落成。");
      }
    }
    res.ok = true;
    return finish(state, content, res);
  }

  function doUse(state, content, itemName, from) {
    var res = resultBase();
    from = from || "inventory";
    if (state.status !== "playing") {
      res.reason = "本局已结束";
      return res;
    }
    var bag = from === "storage" ? state.storage : state.inventory;
    var def = itemDef(content, itemName);
    var usable = def.hunger || def.thirst || def.stamina;
    if (!usable) {
      res.reason = itemName + "不能直接用。";
      return res;
    }
    if (!takeItem(bag, itemName, 1)) {
      res.reason = "没有" + itemName;
      return res;
    }
    var max = maxStats(content);
    var hung = def.hunger || 0;
    var thirst = def.thirst || 0;
    var stam = def.stamina || 0;
    var sick = false;
    if (RAW_MEAT[itemName] && nextRand(state) < 0.5) {
      sick = true;
      hung = Math.floor(hung / 2);
      state.stamina = clamp(state.stamina - 10, 0, max.stamina);
      res.flags.sick = true;
    }
    state.hunger = clamp(state.hunger + hung, 0, max.hunger);
    state.thirst = clamp(state.thirst + thirst, 0, max.thirst);
    state.stamina = clamp(state.stamina + stam, 0, max.stamina);
    res.ok = true;
    res.spent[itemName] = 1;
    if (sick) {
      res.messages.push("生吃" + itemName + "有点不舒服，恢复变少，还觉得没力气。");
      pushLog(state, "生吃" + itemName + "不适。");
    } else {
      res.messages.push("用了" + itemName + "。");
      pushLog(state, "使用" + itemName + "。");
    }
    return finish(state, content, res);
  }

  function doDiscard(state, content, itemName, qty) {
    var res = resultBase();
    qty = qty || 1;
    if (!takeItem(state.inventory, itemName, qty)) {
      res.reason = "没有这么多" + itemName;
      return res;
    }
    res.ok = true;
    res.spent[itemName] = qty;
    res.messages.push("丢掉了" + itemName + "×" + qty + "。");
    pushLog(state, "丢掉" + itemName + "×" + qty + "。");
    return res;
  }

  function canUseStorage(state) {
    return state.location === "海滩" && hasShelter(state);
  }

  function storageWeight(state, content) {
    return inventoryWeight(state.storage || {}, content);
  }

  function doStore(state, content, itemName, qty) {
    var res = resultBase();
    qty = qty || 1;
    if (!canUseStorage(state)) {
      res.reason = "要先有棚或屋，并回到海滩营地，才能存放";
      return res;
    }
    if ((state.inventory[itemName] || 0) < qty) {
      res.reason = "没有这么多" + itemName;
      return res;
    }
    var def = itemDef(content, itemName);
    var room = STORAGE_CAP - storageWeight(state, content);
    var can = def.w <= 0 ? qty : Math.floor(Math.max(0, room) / def.w);
    var got = Math.min(qty, can);
    if (got <= 0) {
      res.reason = "存放处已经满了";
      return res;
    }
    takeItem(state.inventory, itemName, got);
    state.storage = state.storage || {};
    addItem(state.storage, itemName, got);
    res.ok = true;
    res.spent[itemName] = got;
    res.messages.push("把" + itemName + "×" + got + "放进存放处。");
    return res;
  }

  function doWithdraw(state, content, itemName, qty) {
    var res = resultBase();
    qty = qty || 1;
    if (!canUseStorage(state)) {
      res.reason = "要回到海滩营地才能取用存放的物资";
      return res;
    }
    if ((state.storage[itemName] || 0) < qty) {
      res.reason = "存放处没有这么多" + itemName;
      return res;
    }
    var fit = spaceFor(state, content, itemName);
    var got = Math.min(qty, fit);
    if (got <= 0) {
      res.reason = "身上背不动了";
      return res;
    }
    takeItem(state.storage, itemName, got);
    addItem(state.inventory, itemName, got);
    res.ok = true;
    res.gained[itemName] = got;
    res.messages.push("从存放处取出" + itemName + "×" + got + "。");
    return res;
  }

  function sleepPreview(state, content) {
    var inStorm = state.weather === "风暴" || (state.stormToday && isStormPeriod(state.period));
    var stamGain = hasBuilding(state, "木屋") ? 70 : 50;
    var hungLoss = 15;
    var thirstLoss = 20;
    var stamLoss = 0;
    if (!hasShelter(state)) {
      hungLoss += 10;
      stamLoss += 15;
      if (inStorm) {
        hungLoss += 10;
        stamLoss += 15;
      }
    }
    return {
      hunger: state.hunger - hungLoss,
      thirst: state.thirst - thirstLoss,
      stamina: state.stamina + stamGain - stamLoss,
      dangerous: (state.hunger - hungLoss) <= 0 || (state.thirst - thirstLoss) <= 0
    };
  }

  function doShortRest(state, content) {
    var res = resultBase();
    if (state.status !== "playing") {
      res.reason = "这局已经结束了，点重新开始再玩一回。";
      return res;
    }
    var max = maxStats(content);
    state.stamina = clamp(state.stamina + 20, 0, max.stamina);
    var notes = advanceTime(state, content, 1);
    res.messages = res.messages.concat(notes);
    res.ok = true;
    res.flags.shortRest = true;
    res.messages.push("歇了一会儿，精神好了一些。");
    pushLog(state, "坐下歇了一会儿。");
    return finish(state, content, res);
  }

  function doSleep(state, content) {

    var res = resultBase();
    if (state.status !== "playing") {
      res.reason = "本局已结束";
      return res;
    }
    var inStorm = state.weather === "风暴" || (state.stormToday && isStormPeriod(state.period));
    var max = maxStats(content);
    var stamGain = hasBuilding(state, "木屋") ? 70 : 50;
    var hungLoss = 15;
    var thirstLoss = 20;
    var stamLoss = 0;
    if (!hasShelter(state)) {
      hungLoss += 10;
      stamLoss += 15;
      if (inStorm) {
        hungLoss += 10;
        stamLoss += 15;
        res.flags.stormSleep = true;
      }
    }
    state.stamina = clamp(state.stamina + stamGain - stamLoss, 0, max.stamina);
    state.hunger = clamp(state.hunger - hungLoss, 0, max.hunger);
    state.thirst = clamp(state.thirst - thirstLoss, 0, max.thirst);
    state.day += 1;
    state.period = "清晨";
    invalidateLayouts(state);
    rollWeatherForDay(state, function () { return nextRand(state); });
    syncWeather(state);
    var where = hasBuilding(state, "木屋") ? "木屋里" : hasBuilding(state, "简易棚") ? "棚下" : "露天";
    res.ok = true;
    res.flags.sleep = true;
    var line = "你在" + where + "睡到了第" + state.day + "日清晨。";
    if (!hasShelter(state)) line += inStorm ? "风暴夜里又冷又湿，损耗加倍。" : "夜里露寒，损耗更重。";
    res.messages.push(line);
    pushLog(state, line);
    if (state.stormToday) {
      res.messages.push("今日天色不稳，午后可能有风暴。");
    }
    return finish(state, content, res);
  }

  function serialize(state) {
    var o = clone(state);
    return JSON.stringify(o);
  }

  function deserialize(text, content) {
    var state = typeof text === "string" ? JSON.parse(text) : text;
    if (!state || typeof state !== "object") return null;
    if (!state.character || !state.period) return null;
    state.inventory = state.inventory || {};
    state.storage = state.storage || {};
    state.buildings = state.buildings || [];
    state.log = state.log || [];
    state.nodeUses = state.nodeUses || {};
    state.layouts = state.layouts || {};
    if (typeof state.seed !== "number") state.seed = (Date.now() % 1000000000) || 1;
    migrateState(state, content);
    if (!state.charPos || typeof state.charPos.x !== "number") {
      var home = AREA_MAPS[state.location] || AREA_MAPS["海滩"];
      state.charPos = home && home.start ? { x: home.start.x, y: home.start.y } : { x: 28, y: 84 };
    }
    return state;
  }

  function toSaveJson(state) {
    return {
      status: state.status,
      story_flag: state.story_flag,
      day: state.day,
      period: state.period,
      weather: state.weather,
      character: state.character,
      location: state.location,
      hunger: state.hunger,
      thirst: state.thirst,
      stamina: state.stamina,
      inventory: state.inventory,
      storage: state.storage,
      buildings: state.buildings,
      unlocked_areas: state.unlocked_areas,
      relic: state.relic,
      log: state.log,
    };
  }

  return {
    PERIODS: PERIODS,
    CATS: CATS,
    SAVE_KEY: SAVE_KEY,
    NODE_DAILY_LIMIT: NODE_DAILY_LIMIT,
    STORAGE_CAP: STORAGE_CAP,
    allItems: allItems,
    itemDef: itemDef,
    charBonus: charBonus,
    traitMultiplier: traitMultiplier,
    rollYield: rollYield,
    inventoryWeight: inventoryWeight,
    carryLimit: carryLimit,
    spaceFor: spaceFor,
    recipeCost: recipeCost,
    canAfford: canAfford,
    hasBuilding: hasBuilding,
    hasShelter: hasShelter,
    areaUnlocked: areaUnlocked,
    checkDeath: checkDeath,
    createNewGame: createNewGame,
    AREA_MAPS: AREA_MAPS,
    WORLD_SCALE: WORLD_SCALE,
    AREA_ORDER: AREA_ORDER,
    getAreaMap: getAreaMap,
    clampToWalk: clampToWalk,
    clampToIsland: clampToIsland,
    inAnyWalk: inAnyWalk,
    pointInRect: pointInRect,
    areaAt: areaAt,
    setCharPos: setCharPos,
    findPath: findPath,
    pathClear: pathClear,
    allAreaNames: allAreaNames,
    migrateState: migrateState,
    invalidateLayouts: invalidateLayouts,
    ensureAreaLayout: ensureAreaLayout,
    getAreaNodes: getAreaNodes,
    isLayoutPointSafe: isLayoutPointSafe,
    LAYOUT_UI_PAD: LAYOUT_UI_PAD,
    nodeRemaining: nodeRemaining,
    doGather: doGather,
    doMove: doMove,
    doCraft: doCraft,
    doUse: doUse,
    doDiscard: doDiscard,
    doStore: doStore,
    doWithdraw: doWithdraw,
    canUseStorage: canUseStorage,
    storageWeight: storageWeight,
    doSleep: doSleep,
    doShortRest: doShortRest,
    sleepPreview: sleepPreview,
    advanceTime: advanceTime,
    serialize: serialize,
    deserialize: deserialize,
    toSaveJson: toSaveJson,
    nextRand: nextRand,
    isStormPeriod: isStormPeriod,
  };
});
