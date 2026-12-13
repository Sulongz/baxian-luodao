/* 八仙落岛 · 界面、行走、特效与存档（无后端，2D Canvas + DOM） */
(function () {
  "use strict";

  var E = window.BaxianEngine;
  var CONTENT = window.GAME_CONTENT;
  var AudioFx = window.BaxianAudio;
  var Icons = window.BaxianIcons;

  var CHAR_FILE = {
    "吕洞宾": "lvdongbin",
    "铁拐李": "tieguaili",
    "汉钟离": "hanzhongli",
    "张果老": "zhangguolao",
    "何仙姑": "hexiangu",
    "蓝采和": "lancaihe",
    "韩湘子": "hanxiangzi",
    "曹国舅": "caoguojiu"
  };

  var AREA_BG = {
    "海滩": "assets/bg/beach.webp",
    "林缘": "assets/bg/forest-edge.webp",
    "礁石岸": "assets/bg/reef.webp",
    "密林": "assets/bg/deep-forest.webp",
    "溪谷": "assets/bg/valley.webp",
    "山洞": "assets/bg/cave.webp",
    "山脚": "assets/bg/mountain-foot.webp",
    "山腰": "assets/bg/mountain-mid.webp"
  };
  var ISLAND_BG = "assets/bg/island.webp";

  var BLD_FILE = {
    "篝火": "assets/buildings/campfire.webp",
    "简易棚": "assets/buildings/shelter.webp",
    "木屋": "assets/buildings/cabin.webp"
  };

  var MAPS = E.AREA_MAPS;

  var PERIOD_FX = {
    "清晨": { overlay: "rgba(255,186,140,0.22)", filter: "saturate(1.05) brightness(0.98)", storm: "rgba(40,50,70,0)" },
    "上午": { overlay: "rgba(180,210,255,0.06)", filter: "none", storm: "rgba(40,50,70,0)" },
    "正午": { overlay: "rgba(255,245,200,0.16)", filter: "brightness(1.08) saturate(1.05)", storm: "rgba(40,50,70,0)" },
    "下午": { overlay: "rgba(255,176,80,0.22)", filter: "sepia(0.12) brightness(1.02)", storm: "rgba(30,38,55,0.28)" },
    "傍晚": { overlay: "rgba(220,70,30,0.36)", filter: "saturate(1.15) brightness(0.82)", storm: "rgba(20,24,40,0.38)" },
    "夜里": { overlay: "rgba(6,10,32,0.68)", filter: "saturate(0.55) brightness(0.45)", storm: "rgba(4,6,16,0.35)" }
  };

  var QUALITY_KEY = "baxian-luodao-quality";
  var quality = "high";
  var selectedChar = "吕洞宾";
  var state = null;
  var walking = false;
  var busy = false;
  var currentSheet = null;
  var bagTab = "bag";
  var modalCb = null;
  var modalCancelCb = null;
  var fx = { clouds: [], rain: [], sparks: [], chips: [], sparkles: [] };
  var lastTs = 0;
  var fps = 0;
  var frames = 0;
  var fpsT = 0;
  var canvas, ctx, dpr = 1;
  var firePos = null;
  var debug = /[?&]debug=1\b/.test(location.search);
  var warned = { hunger: false, thirst: false, stamina: false };
  var cam = { x: 0, y: 0, tx: 0, ty: 0, worldW: 1, worldH: 1, vw: 360, vh: 500, actorW: 64, actorH: 160, snap: true };
  var keyHeld = Object.create(null);
  var walkToken = 0;
  var lastLoc = null;
  var ACTOR_ASPECT = 680 / 270;
  var hintTimer = 0;
  var resizeTimer = 0;
  var STAGE_MAX_W = 1600;

  function $(id) { return document.getElementById(id); }
  function qs(sel, el) { return (el || document).querySelector(sel); }
  function qsa(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }

  function vibrate(ms) {
    if (quality === "low") return;
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
  }

  function bindPress(el) {
    if (!el || el._pressBound) return;
    el._pressBound = true;
    el.addEventListener("pointerdown", function () { el.classList.add("pressed"); vibrate(10); });
    function off() { el.classList.remove("pressed"); }
    el.addEventListener("pointerup", off);
    el.addEventListener("pointercancel", off);
    el.addEventListener("pointerleave", off);
  }

  function toast(msg) {
    if (!msg) return;
    var wrap = $("toasts");
    if (!wrap) return;
    var el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    el.setAttribute("role", "status");
    wrap.appendChild(el);
    var hideTimer = setTimeout(fade, 5000);
    function fade() {
      clearTimeout(hideTimer);
      if (!el.parentNode) return;
      el.style.opacity = "0";
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 280);
    }
    el.addEventListener("click", fade);
  }

  function toastAll(arr) {
    (arr || []).forEach(function (m, i) {
      setTimeout(function () { toast(m); }, i * 320);
    });
  }

  function detectQuality() {
    try {
      var saved = localStorage.getItem(QUALITY_KEY);
      if (saved === "high" || saved === "mid" || saved === "low") return saved;
    } catch (e) {}
    return "high";
  }

  function applyQuality(q) {
    quality = q;
    try { localStorage.setItem(QUALITY_KEY, q); } catch (e) {}
    var appEl = document.getElementById("app");
    appEl.classList.toggle("quality-low", q === "low");
    appEl.classList.toggle("quality-high", q === "high");
    appEl.classList.toggle("quality-mid", q === "mid");
    seedClouds();
    layoutStage();
  }

  function qualityLabel() {
    return quality === "high" ? "精细" : quality === "low" ? "省电" : "均衡";
  }

  function loadSave() {
    try {
      var raw = localStorage.getItem(E.SAVE_KEY);
      if (!raw) return null;
      return E.deserialize(raw, CONTENT);
    } catch (e) { return null; }
  }

  function save() {
    if (!state) return;
    try { localStorage.setItem(E.SAVE_KEY, E.serialize(state)); } catch (e) {}
  }

  function hasContinue() {
    var s = loadSave();
    return !!(s && s.status === "playing" && s.character);
  }

  function showScreen(id) {
    qsa(".screen").forEach(function (s) {
      s.classList.toggle("hidden", s.id !== id);
    });
  }

  function setSoundUi() {
    var on = AudioFx.isEnabled();
    var t = $("title-sound");
    var g = $("game-sound");
    if (t) {
      t.textContent = on ? "音 开" : "音 关";
      t.classList.toggle("off", !on);
    }
    if (g) g.textContent = on ? "音开" : "音关";
  }

  function toggleSound() {
    var on = AudioFx.setEnabled(!AudioFx.isEnabled());
    if (on) AudioFx.unlock();
    setSoundUi();
    syncAmbient();
    toast(on ? "音效已打开。" : "音效已关闭。");
  }

  function syncAmbient() {
    if (!state || !AudioFx.isEnabled()) {
      AudioFx.setAmbient({});
      return;
    }
    var loc = state.location;
    AudioFx.setAmbient({
      sea: loc === "海滩" || loc === "礁石岸",
      forest: loc === "林缘" || loc === "密林",
      fire: E.hasBuilding(state, "篝火") && loc === "海滩",
      storm: state.weather === "风暴",
      wind: state.weather === "风暴"
    });
  }

  function charSrc(name) {
    return "assets/chars/" + (CHAR_FILE[name] || "lvdongbin") + ".webp";
  }

  function charPlaySrc(name, facing) {
    var base = CHAR_FILE[name] || "lvdongbin";
    if (facing === "front") return "assets/chars/" + base + ".webp";
    if (facing === "back") return "assets/chars/" + base + "-back.webp";
    return "assets/chars/" + base + "-side.webp";
  }

  function facingFromDelta(dx, dy) {
    if (Math.abs(dx) < 0.04 && Math.abs(dy) < 0.04) return (state && state.facing) || "back";
    if (Math.abs(dx) > Math.abs(dy) * 1.15) return dx < 0 ? "left" : "right";
    if (dy > 0.12) return "front";
    return "back";
  }

  function applyActorFacing(facing) {
    var actor = $("actor");
    var img = $("actor-img");
    if (!actor || !img || !state) return;
    facing = facing || state.facing || "back";
    state.facing = facing;
    actor.classList.remove("face-back", "face-front", "face-left", "face-right");
    actor.classList.add("face-" + facing);
    var src = charPlaySrc(state.character, facing);
    if (img.getAttribute("src") !== src) img.src = src;
  }

  function noteLocation() {
    var locChip = $("hud-loc");
    if (locChip && state) locChip.textContent = state.location;
  }

  function ensureWorldLayouts() {
    if (!state) return;
    (E.AREA_ORDER || Object.keys(E.AREA_MAPS)).forEach(function (a) {
      E.ensureAreaLayout(state, CONTENT, a);
    });
  }

  function setWaypoint(x, y, area) {
    if (!state) return;
    state.waypoint = { x: x, y: y, area: area || E.areaAt(x, y) };
    var flag = $("way-flag");
    if (flag) {
      flag.hidden = false;
      flag.style.left = x + "%";
      flag.style.top = y + "%";
    }
  }

  function clearWaypoint() {
    if (state) state.waypoint = null;
    var flag = $("way-flag");
    if (flag) flag.hidden = true;
  }

  /* ---------- 标题 / 选人 ---------- */
  function refreshTitle() {
    var btn = $("btn-continue");
    if (btn) btn.hidden = !hasContinue();
    setSoundUi();
  }

  function renderSelect() {
    var grid = $("select-grid");
    grid.innerHTML = "";
    Object.keys(CONTENT.characters).forEach(function (name) {
      var info = CONTENT.characters[name];
      var card = document.createElement("button");
      card.type = "button";
      card.className = "char-card" + (name === selectedChar ? " selected" : "");
      card.innerHTML =
        '<img alt="' + name + '" src="' + charSrc(name) + '">' +
        '<div class="nm">' + name + "</div>" +
        '<div class="tt">' + info.title + "</div>" +
        '<div class="tr">' + info.trait + "</div>";
      card.addEventListener("click", function () {
        selectedChar = name;
        AudioFx.play("click");
        vibrate(10);
        renderSelect();
      });
      bindPress(card);
      grid.appendChild(card);
    });
  }

  function startNew(character) {
    state = E.createNewGame(CONTENT, character);
    warned = { hunger: false, thirst: false, stamina: false };
    var sc = MAPS[state.location];
    state.charPos = { x: sc.start.x, y: sc.start.y };
    state.facing = "back";
    cam.snap = true;
    lastLoc = null;
    ensureWorldLayouts();
    save();
    enterGame(true);
  }

  function continueGame() {
    state = loadSave();
    if (!state) {
      showScreen("screen-select");
      renderSelect();
      return;
    }
    enterGame(false);
  }

  function enterGame(isNew) {
    closeSheet();
    showScreen("screen-game");
    applyActorFacing(state.facing || "back");
    clearFlyIcons();
    clearWaypoint();
    ensureWorldLayouts();
    renderAll();
    seedClouds();
    layoutStage();
    syncAmbient();
    AudioFx.unlock();
    cam.snap = true;
    lastLoc = state.location;
    showKbdHint();
    if (isNew) {
      showModal(
        "飘落到岛上",
        "神力被贬，风浪把" + state.character + "送到了这座荒岛。法器还在身上，可暂时用不了。先点岛上发光的树、石头、果子和螃蟹来采集，吃饱喝足，再盖一座能过夜的房子吧。如果用电脑玩，也可以用方向键或 W A S D 走路，再用鼠标去点采集点。",
        "开始吧",
        null
      );
    }
  }

  /* ---------- 渲染 ---------- */
  function renderAll() {
    if (!state) return;
    renderHud();
    renderScene();
    if (currentSheet) renderSheet(currentSheet);
    if (debug) renderDebug();
  }

  function renderHud() {
    $("hud-day").textContent = "第" + state.day + "日";
    $("hud-period").textContent = state.period;
    var w = $("hud-weather");
    w.textContent = state.weather;
    w.classList.toggle("storm", state.weather === "风暴");
    $("hud-char").textContent = state.character;
    var locChip = $("hud-loc");
    if (locChip) locChip.textContent = state.location;
    setBar("hunger", state.hunger);
    setBar("thirst", state.thirst);
    setBar("stamina", state.stamina);
    setSoundUi();
  }

  function setBar(id, val) {
    var fill = $("bar-" + id);
    var num = $("num-" + id);
    var row = $("row-" + id);
    fill.style.width = val + "%";
    num.textContent = Math.round(val);
    fill.classList.remove("lvl-good", "lvl-mid", "lvl-low");
    if (val >= 50) fill.classList.add("lvl-good");
    else if (val >= 25) fill.classList.add("lvl-mid");
    else fill.classList.add("lvl-low");
    row.classList.toggle("warn", val < 25 && val > 10);
    row.classList.toggle("danger", val <= 10);
  }

  function currentMap() {
    return (state && MAPS[state.location]) || MAPS["海滩"];
  }

  function uiPads() {
    var scene = $("scene");
    var fallback = { top: 80, bottom: 70, left: 10, right: 10, vw: 360, vh: 520 };
    if (!scene) return fallback;
    var sr = scene.getBoundingClientRect();
    if (!sr.width || !sr.height) return fallback;
    var pads = { top: 10, bottom: 10, left: 10, right: 10, vw: sr.width, vh: sr.height };
    var hud = $("hud");
    if (hud) {
      var hr = hud.getBoundingClientRect();
      if (hr.width && hr.bottom > sr.top && hr.top < sr.bottom) {
        if (hr.width >= sr.width * 0.55 && hr.top <= sr.top + 8) {
          pads.top = Math.max(pads.top, Math.round(hr.bottom - sr.top));
        }
      }
    }
    var dock = document.querySelector(".dock");
    if (dock) {
      var dr = dock.getBoundingClientRect();
      var oy = Math.min(dr.bottom, sr.bottom) - Math.max(dr.top, sr.top);
      var ox = Math.min(dr.right, sr.right) - Math.max(dr.left, sr.left);
      if (oy > 0 && ox > 0) {
        if (dr.top > sr.top + sr.height * 0.45 && ox > sr.width * 0.4) {
          pads.bottom = Math.max(pads.bottom, Math.round(sr.bottom - dr.top));
        } else if (dr.left > sr.left + sr.width * 0.5) {
          pads.right = Math.max(pads.right, Math.round(sr.right - dr.left));
        }
      }
    }
    return pads;
  }

  function actorMetrics(pads) {
    var vw = pads.vw, vh = pads.vh;
    var visH = Math.max(160, vh - pads.top - pads.bottom);
    var wWant = vw * 0.14;
    if (wWant < vw * 0.12) wWant = vw * 0.12;
    if (wWant > vw * 0.16) wWant = vw * 0.16;
    var hWant = wWant * ACTOR_ASPECT;
    var maxH = visH * 0.48;
    if (hWant > maxH) {
      hWant = maxH;
      wWant = hWant / ACTOR_ASPECT;
    }
    if (wWant < 52) {
      wWant = 52;
      hWant = wWant * ACTOR_ASPECT;
    }
    return { w: wWant, h: hWant };
  }

  function worldToScreen(wx, wy) {
    return {
      x: (wx / 100) * cam.worldW - cam.x,
      y: (wy / 100) * cam.worldH - cam.y
    };
  }

  function computeCameraTarget(charX, charY, snap) {
    var scale = E.WORLD_SCALE || 6.5;
    var pads = uiPads();
    var actor = actorMetrics(pads);
    var vw = pads.vw, vh = pads.vh;
    var worldW = vw * scale;
    var worldH = vh * scale;
    var visTop = pads.top + 6;
    var visBot = vh - pads.bottom - 24;
    if (visBot - visTop < actor.h + 16) {
      visTop = pads.top + 4;
      visBot = vh - pads.bottom - 8;
    }
    var visLeft = pads.left + actor.w * 0.55;
    var visRight = vw - pads.right - actor.w * 0.55;
    var facing = (state && state.facing) || "back";
    var midY = 0.76;
    var biasX = 0;
    if (facing === "back") midY = 0.78;
    else if (facing === "front") midY = 0.58;
    else midY = 0.70;
    if (facing === "left") biasX = -vw * 0.10;
    else if (facing === "right") biasX = vw * 0.10;
    var targetSX = (visLeft + visRight) / 2 + biasX;
    var targetSY = visTop + (visBot - visTop) * midY;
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
    var head = sy - actor.h;
    if (head < visTop) ty -= (visTop - head);
    if (sy > visBot) ty += (sy - visBot);
    sx = wx - tx;
    if (sx < visLeft) tx -= (visLeft - sx);
    if (sx > visRight) tx += (sx - visRight);
    tx = clampCam(tx, 0, maxX);
    ty = clampCam(ty, 0, maxY);
    cam.tx = tx;
    cam.ty = ty;
    cam.worldW = worldW;
    cam.worldH = worldH;
    cam.actorW = actor.w;
    cam.actorH = actor.h;
    cam.vw = vw;
    cam.vh = vh;
    if (snap) {
      cam.x = tx;
      cam.y = ty;
      cam.snap = false;
    }
  }

  function applyWorldTransform() {
    var world = $("world");
    var actorEl = $("actor");
    var scene = $("scene");
    if (!world || !scene) return;
    scene.style.setProperty("--view-w", cam.vw + "px");
    world.style.width = cam.worldW + "px";
    world.style.height = cam.worldH + "px";
    world.style.transform = "translate3d(" + (-cam.x) + "px," + (-cam.y) + "px,0)";
    if (actorEl) actorEl.style.width = Math.round(cam.actorW) + "px";
    var bg = $("island-bg");
    if (bg) bg.style.transform = "";
  }

  function tickCamera(dt) {
    if (!state) return;
    if (cam.snap) {
      cam.x = cam.tx;
      cam.y = cam.ty;
      cam.snap = false;
    } else {
      var follow = quality === "low" ? 16 : 9;
      var k = Math.min(1, dt * follow);
      cam.x += (cam.tx - cam.x) * k;
      cam.y += (cam.ty - cam.y) * k;
      if (Math.abs(cam.tx - cam.x) < 0.35 && Math.abs(cam.ty - cam.y) < 0.35) {
        cam.x = cam.tx;
        cam.y = cam.ty;
      }
    }
    applyWorldTransform();
  }

  function placeWater(el, shimmer, water) {
    if (!water) return;
    if (el) {
      el.style.left = water.x + "%";
      el.style.top = water.y + "%";
      el.style.width = water.w + "%";
      el.style.height = water.h + "%";
    }
    if (shimmer) {
      shimmer.style.inset = "auto";
      shimmer.style.left = water.x + "%";
      shimmer.style.top = water.y + "%";
      shimmer.style.width = water.w + "%";
      shimmer.style.height = water.h + "%";
    }
  }

  function renderScene() {
    var loc = state.location;
    var sc = MAPS[loc] || MAPS["海滩"];
    var scene = $("scene");
    var bg = $("island-bg");
    if (bg && bg.getAttribute("src") !== ISLAND_BG) bg.src = ISLAND_BG;
    scene.className = "scene has-water period-" + state.period;
    if (quality === "low") $("app").classList.add("quality-low");
    if (lastLoc && lastLoc !== loc) clearFlyIcons();

    var fxInfo = PERIOD_FX[state.period] || PERIOD_FX["上午"];
    $("time-overlay").style.background = fxInfo.overlay;
    if (bg) bg.style.filter = fxInfo.filter;
    var stormDim = (state.weather === "风暴") ? fxInfo.storm : "rgba(0,0,0,0)";
    $("storm-dim").style.background = stormDim;

    placeWater($("waves"), $("water-shimmer"), MAPS["海滩"] && MAPS["海滩"].water);
    placeWater($("waves-2"), $("water-shimmer-2"), MAPS["礁石岸"] && MAPS["礁石岸"].water);

    var ents = $("entities");
    ents.innerHTML = "";
    var labs = $("node-labs");
    if (labs) labs.innerHTML = "";
    firePos = null;

    ensureWorldLayouts();
    var layers = [];
    var beach = MAPS["海滩"] || {};
    Object.keys(beach.buildings || {}).forEach(function (name) {
      if (!E.hasBuilding(state, name)) return;
      var b = beach.buildings[name];
      layers.push({ y: b.y, html: buildingHtml(name, b), x: b.x, kind: "b" });
      if (name === "篝火") firePos = b;
    });
    (E.AREA_ORDER || Object.keys(MAPS)).forEach(function (area) {
      E.getAreaNodes(state, area).forEach(function (n) {
        var node = { id: n.id, item: n.item, kind: n.kind, x: n.x, y: n.y, area: n.area || area };
        layers.push({ y: node.y, node: node, kind: "n" });
      });
    });
    layers.sort(function (a, b) { return a.y - b.y; });
    layers.forEach(function (L) {
      if (L.kind === "b") {
        ents.insertAdjacentHTML("beforeend", L.html);
      } else {
        ents.appendChild(nodeEl(L.node, L.node.area));
        if (labs) labs.appendChild(nodeLab(L.node, L.node.area));
      }
    });

    var pos = state.charPos || sc.start;
    E.setCharPos(state, pos.x, pos.y);
    pos = state.charPos;
    applyActorFacing(state.facing || "back");
    if (state.waypoint) setWaypoint(state.waypoint.x, state.waypoint.y, state.waypoint.area);
    var snap = cam.snap;
    lastLoc = loc;
    placeActor(pos.x, pos.y, snap);
  }

  function buildingHtml(name, b) {
    var glow = name === "篝火" ? '<div class="fire-glow"></div>' : "";
    return '<div class="entity ' + b.cls + '" style="left:' + b.x + "%;top:" + b.y + "%;z-index:" + (100 + Math.round(b.y)) + '">' +
      glow + '<img alt="' + name + '" src="' + BLD_FILE[name] + '"></div>';
  }

  function nodeEl(n, loc) {
    var left = E.nodeRemaining(state, loc, n.id);
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "node kind-" + n.kind + (left <= 0 ? " depleted" : "");
    btn.style.left = n.x + "%";
    btn.style.top = n.y + "%";
    btn.style.zIndex = String(100 + Math.round(n.y));
    btn.setAttribute("aria-label", left <= 0 ? n.item + "（明日）" : n.item);
    btn.innerHTML = '<span class="pulse">' + Icons.svg(n.item, 30) + "</span>";
    btn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      onNode(n);
    });
    return btn;
  }

  function nodeLab(n, loc) {
    var left = E.nodeRemaining(state, loc, n.id);
    var el = document.createElement("div");
    el.className = "nlab" + (left <= 0 ? " depleted" : "");
    el.style.left = n.x + "%";
    el.style.top = n.y + "%";
    el.textContent = left <= 0 ? n.item + "（明日）" : n.item;
    return el;
  }

  function placeActor(x, y, snapCam) {
    var actor = $("actor");
    if (!actor) return;
    actor.style.left = x + "%";
    actor.style.top = y + "%";
    actor.style.zIndex = String(100 + Math.round(y));
    computeCameraTarget(x, y, !!snapCam);
    if (snapCam) applyWorldTransform();
    else {
      var world = $("world");
      if (world) {
        world.style.width = cam.worldW + "px";
        world.style.height = cam.worldH + "px";
      }
      actor.style.width = Math.round(cam.actorW) + "px";
    }
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function cancelWalk() {
    walkToken += 1;
    walking = false;
    var actor = $("actor");
    if (actor) actor.classList.remove("walk");
  }

  function walkTo(x, y, cb) {
    var dest = E.clampToIsland(x, y);
    x = dest.x;
    y = dest.y;
    var from = state.charPos || (currentMap() && currentMap().start) || { x: 28, y: 84 };
    var dx = x - from.x, dy = y - from.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var actor = $("actor");
    applyActorFacing(facingFromDelta(dx, dy));
    if (dist < 1.6) {
      E.setCharPos(state, x, y);
      noteLocation();
      placeActor(state.charPos.x, state.charPos.y, false);
      if (cb) cb();
      return;
    }
    var token = ++walkToken;
    walking = true;
    if (actor) actor.classList.add("walk");
    var dur = Math.min(2600, Math.max(380, dist * 28));
    if (quality === "low") dur *= 0.7;
    var t0 = performance.now();
    function step(now) {
      if (token !== walkToken) return;
      var t = Math.min(1, (now - t0) / dur);
      var e = easeInOutCubic(t);
      var nx = from.x + dx * e, ny = from.y + dy * e;
      var changed = E.setCharPos(state, nx, ny);
      if (changed) noteLocation();
      placeActor(state.charPos.x, state.charPos.y, false);
      if (t < 1) requestAnimationFrame(step);
      else {
        if (token !== walkToken) return;
        walking = false;
        if (actor) actor.classList.remove("walk");
        E.setCharPos(state, x, y);
        noteLocation();
        placeActor(state.charPos.x, state.charPos.y, false);
        save();
        if (cb) cb();
      }
    }
    requestAnimationFrame(step);
  }

  function walkPath(points, cb) {
    if (!points || !points.length) {
      if (cb) cb();
      return;
    }
    var i = 0;
    function next() {
      if (i >= points.length) {
        if (cb) cb();
        return;
      }
      var p = points[i++];
      walkTo(p.x, p.y, next);
    }
    next();
  }

  function gameKeysActive() {
    if (!state || state.status !== "playing") return false;
    var g = $("screen-game");
    if (!g || g.classList.contains("hidden")) return false;
    var modal = $("modal-back");
    if (modal && modal.classList.contains("show")) return false;
    if (currentSheet) return false;
    return true;
  }

  function keyDown(names) {
    var i;
    for (i = 0; i < names.length; i++) if (keyHeld[names[i]]) return true;
    return false;
  }

  function tickWalk(dt) {
    if (!gameKeysActive() || busy) {
      if (!walking) {
        var idle = $("actor");
        if (idle) idle.classList.remove("walk");
      }
      return;
    }
    var dx = 0, dy = 0;
    if (keyDown(["ArrowLeft", "a", "A"])) dx -= 1;
    if (keyDown(["ArrowRight", "d", "D"])) dx += 1;
    if (keyDown(["ArrowUp", "w", "W"])) dy -= 1;
    if (keyDown(["ArrowDown", "s", "S"])) dy += 1;
    var actor = $("actor");
    if (!dx && !dy) return;
    if (walking) cancelWalk();
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    dx /= len;
    dy /= len;
    var speed = 12;
    var pos = state.charPos || currentMap().start;
    var changed = E.setCharPos(state, pos.x + dx * speed * dt, pos.y + dy * speed * dt);
    applyActorFacing(facingFromDelta(dx, dy));
    if (actor) actor.classList.add("walk");
    if (changed) noteLocation();
    placeActor(state.charPos.x, state.charPos.y, false);
  }

  function onGroundClick(ev) {
    if (!state || state.status !== "playing" || busy) return;
    if (currentSheet) return;
    if (ev.target.closest && ev.target.closest(".node, .hud, .dock, .sheet, .modal, button")) return;
    var world = $("world");
    if (!world) return;
    var wr = world.getBoundingClientRect();
    if (!wr.width || !wr.height) return;
    var x = (ev.clientX - wr.left) / wr.width * 100;
    var y = (ev.clientY - wr.top) / wr.height * 100;
    var p = E.clampToIsland(x, y);
    var from = state.charPos || p;
    walkPath(E.findPath(from.x, from.y, p.x, p.y));
  }

  function showKbdHint() {
    var el = $("kbd-hint");
    if (!el) return;
    var fine = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!fine) {
      el.classList.add("hide");
      return;
    }
    el.classList.remove("hide");
    if (hintTimer) clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { el.classList.add("hide"); }, 8000);
  }

  /* ---------- 行动 ---------- */
  function afterAction(res, extra) {
    extra = extra || {};
    if (res.messages && res.messages.length) toastAll(res.messages);
    else if (!res.ok && res.reason) toast(res.reason);
    if (res.flags) {
      if (res.flags.chop) {
        shake();
        spawnChips();
        AudioFx.play("chop");
        vibrate(18);
      } else if (res.flags.gather && !res.flags.fail) {
        AudioFx.play("pickup");
        vibrate(12);
      }
      if (res.flags.build) AudioFx.play("build");
      if (res.flags.cook) AudioFx.play("pickup");
      if (res.flags.sleep) AudioFx.play("sleep");
      if (res.flags.warnHunger && !warned.hunger) {
        warned.hunger = true;
        toast("肚子有点饿了，找点吃的吧。");
        AudioFx.play("warn");
      }
      if (res.flags.warnThirst && !warned.thirst) {
        warned.thirst = true;
        toast("口很渴，去采一点清泉吧。");
        AudioFx.play("warn");
      }
      if (res.flags.warnStamina && !warned.stamina) {
        warned.stamina = true;
        toast("有点累了，可以去休息。");
      }
      if (state.hunger > 25) warned.hunger = false;
      if (state.thirst > 25) warned.thirst = false;
      if (state.stamina > 25) warned.stamina = false;
      if (res.flags.victory) {
        AudioFx.play("victory");
        showModal("木屋盖好啦", "这座岛终于有了家！夜里睡在木屋里会更暖和，体力恢复也更多。", "继续探索", null);
      }
      if (res.flags.death) {
        AudioFx.play("death");
        var why = state.hunger <= 0 && state.thirst <= 0
          ? "又饿又渴，走不动了。"
          : state.hunger <= 0
            ? "太饿了，走不动了。"
            : "渴坏了，走不动了。";
        showModal(
          "这局先到这里",
          why + "没关系，再试一次就会更熟悉。记得多采野果和清泉，晚上尽量有棚或屋子再睡。",
          "再试一次",
          function () { startNew(state.character); }
        );
      }
    }
    save();
    renderAll();
    syncAmbient();
    if (res.gained && extra.origin) flyLoot(res.gained, extra.origin);
  }

  function onNode(n) {
    if (busy || walking || !state || state.status !== "playing") return;
    if (currentSheet) closeSheet();
    var origin = { x: n.x, y: n.y };
    var area = n.area || state.location;
    var from = state.charPos || { x: n.x, y: n.y };
    walkPath(E.findPath(from.x, from.y, n.x, n.y), function () {
      busy = true;
      if (area) state.location = area;
      noteLocation();
      var res = E.doGather(state, CONTENT, area, n.item, n.id);
      busy = false;
      afterAction(res, { origin: origin });
    });
  }

  function shake() {
    if (quality === "low") return;
    var scene = $("scene");
    scene.classList.remove("shake");
    void scene.offsetWidth;
    scene.classList.add("shake");
    setTimeout(function () { scene.classList.remove("shake"); }, 360);
  }

  function clearFlyIcons() {
    var scene = $("scene");
    if (window.BaxianFlyIcon && scene) window.BaxianFlyIcon.clearAll(scene);
    else if (scene) {
      qsa(".fly-icon", scene).forEach(function (el) {
        if (el.parentNode) el.parentNode.removeChild(el);
      });
    }
  }

  function flyLoot(gained, origin) {
    var bag = $("btn-bag");
    var scene = $("scene");
    var Fly = window.BaxianFlyIcon;
    if (!bag || !scene || !gained || !origin) return;
    var names = Object.keys(gained);
    names.forEach(function (name, i) {
      var el = document.createElement("div");
      el.className = "fly-icon";
      el.innerHTML = Icons.svg(name, 26);
      var scr = worldToScreen(origin.x, origin.y);
      el.style.left = scr.x + "px";
      el.style.top = (scr.y - 20) + "px";
      scene.appendChild(el);
      setTimeout(function () {
        if (el._flyRemoved || !el.parentNode) return;
        var sr2 = scene.getBoundingClientRect();
        var br2 = bag.getBoundingClientRect();
        el.style.left = (br2.left + br2.width / 2 - sr2.left) + "px";
        el.style.top = (br2.top + br2.height / 2 - sr2.top) + "px";
        el.style.opacity = "0";
        el.style.transform = "translate(-50%,-50%) scale(0.4)";
      }, 30 + i * 80);
      if (Fly) Fly.watch(el, { timeout: 1600 + i * 80 });
      else setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1600 + i * 80);
    });
  }

  function missingText(need, inv) {
    var parts = [];
    Object.keys(need).forEach(function (k) {
      var have = inv[k] || 0;
      if (have < need[k]) parts.push(k + "还差" + (need[k] - have) + "个");
    });
    return parts.length ? "还不够：" + parts.join("，") + "。" : "";
  }

  /* ---------- 面板 ---------- */
  function openSheet(name) {
    if (!state) return;
    clearFlyIcons();
    closeSheet(true);
    currentSheet = name;
    $("sheet-back").classList.add("show");
    $("sheet-" + name).classList.add("open");
    qsa(".dock-btn").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-sheet") === name);
    });
    renderSheet(name);
    AudioFx.play("click");
  }

  function closeSheet(silent) {
    clearFlyIcons();
    $("sheet-back").classList.remove("show");
    qsa(".sheet").forEach(function (s) { s.classList.remove("open"); });
    qsa(".dock-btn").forEach(function (b) { b.classList.remove("active"); });
    currentSheet = null;
    if (!silent) AudioFx.play("click");
  }

  function renderSheet(name) {
    if (name === "bag") renderBag();
    else if (name === "build") renderBuild();
    else if (name === "rest") renderRest();
    else if (name === "place") renderPlaces();
  }

  function renderBag() {
    var body = $("bag-body");
    var w = E.inventoryWeight(state.inventory, CONTENT);
    var cap = E.carryLimit(state, CONTENT);
    var heavy = w >= cap;
    var html = '<div class="carry-line' + (heavy ? " heavy" : "") + '">负重 ' + w + " / " + cap +
      (heavy ? "　背包满了，采不了新东西。" : "") + "</div>";
    if (E.canUseStorage(state)) {
      html += '<div class="tabs">' +
        '<button type="button" data-tab="bag" class="' + (bagTab === "bag" ? "on" : "") + '">身上</button>' +
        '<button type="button" data-tab="store" class="' + (bagTab === "store" ? "on" : "") + '">存放处</button></div>';
    } else {
      bagTab = "bag";
    }
    var pack = bagTab === "store" ? (state.storage || {}) : state.inventory;
    var items = E.allItems(CONTENT);
    var any = false;
    E.CATS.forEach(function (cat) {
      var rows = [];
      Object.keys(pack).forEach(function (name) {
        var def = items[name] || {};
        if (def.cat !== cat) return;
        rows.push({ name: name, qty: pack[name], def: def });
      });
      if (!rows.length) return;
      any = true;
      html += '<div class="cat-block"><div class="cat-h">' + cat + "</div>";
      rows.forEach(function (r) {
        var usable = r.def.hunger || r.def.thirst || r.def.stamina;
        var sub = [];
        if (r.def.hunger) sub.push("饱食+" + r.def.hunger);
        if (r.def.thirst) sub.push((r.def.thirst > 0 ? "解渴+" : "口渴") + r.def.thirst);
        if (r.def.stamina) sub.push("体力+" + r.def.stamina);
        if (r.def.w) sub.push("重量" + r.def.w);
        html += '<div class="item-row" data-item="' + r.name + '">' +
          '<div class="item-ico">' + Icons.svg(r.name, 28) + "</div>" +
          '<div><div class="item-name">' + r.name + " ×" + r.qty + "</div>" +
          '<div class="item-sub">' + (sub.join(" · ") || "") + "</div></div>" +
          '<div class="item-actions">';
        if (bagTab === "bag") {
          if (usable) html += '<button type="button" class="mini-btn use" data-act="use">用</button>';
          if (E.canUseStorage(state)) html += '<button type="button" class="mini-btn" data-act="store">存</button>';
          html += '<button type="button" class="mini-btn" data-act="drop">丢</button>';
        } else {
          html += '<button type="button" class="mini-btn use" data-act="take">取</button>';
        }
        html += "</div></div>";
      });
      html += "</div>";
    });
    if (!any) {
      html += '<div class="empty-hint">' +
        (bagTab === "store" ? "存放处还是空的。把用不到的东西存起来，背包会轻松些。" : "背包还是空的。点岛上发光的采集点，就能拿到物资。") +
        "</div>";
    }
    if (state.relic) {
      html += '<div class="cat-block"><div class="cat-h">纪念</div><div class="item-sub" style="padding:4px 6px">' +
        state.relic + "（神力被贬，暂时用不了，就放在身边作个纪念。）</div></div>";
    }
    body.innerHTML = html;
    qsa("[data-tab]", body).forEach(function (b) {
      b.addEventListener("click", function () { bagTab = b.getAttribute("data-tab"); renderBag(); });
    });
    qsa(".item-row", body).forEach(function (row) {
      var item = row.getAttribute("data-item");
      qsa("button", row).forEach(function (btn) {
        bindPress(btn);
        btn.addEventListener("click", function () {
          var act = btn.getAttribute("data-act");
          var res;
          if (act === "use") res = E.doUse(state, CONTENT, item);
          else if (act === "drop") res = E.doDiscard(state, CONTENT, item, 1);
          else if (act === "store") res = E.doStore(state, CONTENT, item, 1);
          else if (act === "take") res = E.doWithdraw(state, CONTENT, item, 1);
          if (res) afterAction(res);
        });
      });
    });
  }

  function renderBuild() {
    var body = $("build-body");
    var atCamp = state.location === "海滩";
    var html = atCamp
      ? '<p class="rest-note">在海滩营地可以生火、盖房子、烤肉。材料够了，就会<span class="nowrap">亮起按钮</span>。</p>'
      : '<p class="rest-note">建造和烹饪要回到海滩营地才能做。请走回南边的海滩再试。</p>';
    Object.keys(CONTENT.recipes).forEach(function (name) {
      var rec = CONTENT.recipes[name];
      var need = E.recipeCost(CONTENT, state.character, name);
      var isBuild = !rec.result;
      var have = isBuild && E.hasBuilding(state, name);
      var reqOk = !rec.req || E.hasBuilding(state, rec.req);
      var afford = E.canAfford(state.inventory, need);
      var disabled = have || !reqOk || !afford || !atCamp;
      var needHtml = Object.keys(need).map(function (k) {
        var ok = (state.inventory[k] || 0) >= need[k];
        return '<span class="need-item ' + (ok ? "ok" : "miss") + '">' + k + "×" + need[k] +
          "（有" + (state.inventory[k] || 0) + "）</span>";
      }).join("");
      var why = "";
      if (have) why = "已经有一座了。";
      else if (!atCamp) why = "要先回到海滩营地。";
      else if (!reqOk) why = "得先把" + rec.req + "建好。";
      else if (!afford) why = missingText(need, state.inventory);
      html += '<div class="recipe' + (disabled ? " disabled" : "") + '">' +
        "<h3>" + name + (rec.result ? "（烹饪）" : "") + "</h3>" +
        '<div class="need need-list"><span>需要：</span>' + needHtml +
        (rec.time ? '<span class="need-time">用时' + rec.time + "个时段</span>" : "") + "</div>" +
        (why ? '<div class="need">' + why + "</div>" : "") +
        '<button type="button" class="btn ' + (disabled ? "btn-ghost" : "btn-main") +
        '" data-craft="' + name + '" ' + (disabled ? "disabled" : "") + ">" +
        (rec.result ? "开始烹饪" : "开始建造") + "</button></div>";
    });
    body.innerHTML = html;
    qsa("[data-craft]", body).forEach(function (btn) {
      bindPress(btn);
      btn.addEventListener("click", function () {
        if (btn.disabled) return;
        var name = btn.getAttribute("data-craft");
        var res = E.doCraft(state, CONTENT, name);
        if (!res.ok && res.reason === "材料不够") {
          var need = E.recipeCost(CONTENT, state.character, name);
          res.reason = missingText(need, state.inventory) || res.reason;
        }
        afterAction(res);
      });
    });
  }

  function renderRest() {
    var body = $("rest-body");
    var house = E.hasBuilding(state, "木屋");
    var shed = E.hasBuilding(state, "简易棚");
    var note;
    if (house) note = "今晚可以睡在木屋里。一觉睡到明天清晨，体力大约恢复 70，也会消耗一些饱食和水分。";
    else if (shed) note = "今晚可以睡在简易棚里。一觉睡到明天清晨，体力大约恢复 50。棚子能挡住夜里的寒气。";
    else note = "还没有棚或屋子。露天睡觉会更冷，饱食和体力掉得更多。有风暴时会更难受，尽量先把简易棚盖起来。";
    if (state.weather === "风暴") note += " 现在正在刮风暴，早点休息更安全。";
    var prev = E.sleepPreview(state, CONTENT);
    var danger = prev.dangerous
      ? '<p class="rest-note" style="color:#8e241c">现在肚子或水分不太够，直接睡到明天可能会起不来。先去采点野果、清泉，或先歇一会儿再睡。</p>'
      : "";
    body.innerHTML =
      '<p class="rest-note">' + note + "</p>" + danger +
      '<button type="button" class="btn btn-ghost rest-btn" id="do-nap" style="width:100%;letter-spacing:0.16em;margin-bottom:8px">歇一会儿（恢复一点体力）</button>' +
      '<button type="button" class="btn btn-main rest-btn" id="do-sleep" style="width:100%;letter-spacing:0.16em">睡到明天清晨</button>' +
      '<p class="rest-note" style="margin-top:12px">电脑上可用方向键或 W A S D 走路，鼠标点发光点采集；手机上点发光点就会走过去。</p>' +
      '<p class="rest-note" style="margin-top:16px">画面质量（手机发烫或卡顿时，可改成「省电」）</p>' +
      '<div class="tabs" id="q-tabs">' +
        '<button type="button" data-q="high"' + (quality === "high" ? ' class="on"' : "") + ">精细</button>" +
        '<button type="button" data-q="mid"' + (quality === "mid" ? ' class="on"' : "") + ">均衡</button>" +
        '<button type="button" data-q="low"' + (quality === "low" ? ' class="on"' : "") + ">省电</button></div>" +
      '<p class="rest-note">最近发生的事：</p>' +
      '<div class="item-sub">' + (state.log || []).slice(-6).map(function (l) { return "· " + l; }).join("<br>") + "</div>";
    var napBtn = $("do-nap");
    bindPress(napBtn);
    napBtn.addEventListener("click", function () {
      var res = E.doShortRest(state, CONTENT);
      closeSheet();
      afterAction(res);
    });
    var sleepBtn = $("do-sleep");
    bindPress(sleepBtn);
    sleepBtn.addEventListener("click", function () {
      var prev2 = E.sleepPreview(state, CONTENT);
      if (prev2.dangerous) {
        showModal(
          "现在睡可能不太好",
          "你现在有点饿或有点渴，一觉睡到明天可能会起不来。可以先采点野果和清泉，或者先歇一会儿。真的要睡吗？",
          "还是要睡",
          function () {
            var res = E.doSleep(state, CONTENT);
            closeSheet();
            afterAction(res);
          },
          "先不去",
          null
        );
        return;
      }
      var res = E.doSleep(state, CONTENT);
      closeSheet();
      afterAction(res);
    });
    qsa("#q-tabs button").forEach(function (b) {
      b.addEventListener("click", function () {
        applyQuality(b.getAttribute("data-q"));
        toast("画面改为「" + qualityLabel() + "」。");
        renderRest();
      });
    });
  }

  function goToArea(area) {
    var map = MAPS[area];
    if (!map || !map.start) return;
    var dest = map.start;
    setWaypoint(dest.x, dest.y, area);
    closeSheet();
    var from = state.charPos || dest;
    toast("往" + area + "走。");
    walkPath(E.findPath(from.x, from.y, dest.x, dest.y), function () {
      clearWaypoint();
      noteLocation();
      save();
    });
  }

  function renderPlaces() {
    var body = $("place-body");
    var pos = state.charPos || (MAPS["海滩"] && MAPS["海滩"].start) || { x: 28, y: 84 };
    var info = CONTENT.areas[state.location] || {};
    var html = '<p class="rest-note">你现在在' + state.location + '。点地图上的地方，只会标出方向，人还是要走过去，不会一下子飞过去。</p>';
    html += '<div class="minimap" id="minimap"><svg viewBox="0 0 100 100" class="minimap-svg" id="minimap-svg">';
    html += '<rect class="mm-sea" x="0" y="0" width="100" height="100"></rect>';
    (E.AREA_ORDER || Object.keys(MAPS)).forEach(function (name) {
      var map = MAPS[name];
      if (!map || !map.walk) return;
      var w = map.walk;
      var here = state.location === name;
      html += '<rect class="mm-area' + (here ? " here" : "") + '" data-area="' + name + '" x="' + w.x0 +
        '" y="' + w.y0 + '" width="' + (w.x1 - w.x0) + '" height="' + (w.y1 - w.y0) + '" rx="1.4"></rect>';
      html += '<text class="mm-label" x="' + ((w.x0 + w.x1) / 2) + '" y="' + ((w.y0 + w.y1) / 2 + 1.1) + '">' + name + "</text>";
    });
    if (state.waypoint) {
      html += '<circle class="mm-way" cx="' + state.waypoint.x + '" cy="' + state.waypoint.y + '" r="2.2"></circle>';
    }
    html += '<circle class="mm-player" cx="' + pos.x + '" cy="' + pos.y + '" r="2.4"></circle>';
    html += "</svg></div>";
    html += '<div class="mm-now">' + state.location + "：" + (info.desc || "") + "</div>";
    body.innerHTML = html;
    qsa("[data-area]", body).forEach(function (el) {
      el.addEventListener("click", function (ev) {
        ev.stopPropagation();
        var area = el.getAttribute("data-area");
        if (area === state.location) {
          toast("已经在" + area + "了。");
          return;
        }
        goToArea(area);
      });
    });
  }

  /* ---------- 弹窗 ---------- */
  function showModal(title, text, ok, cb, cancel, cancelCb) {
    $("modal-title").textContent = title;
    $("modal-text").textContent = text;
    $("modal-ok").textContent = ok || "好的";
    var c = $("modal-cancel");
    c.hidden = !cancel;
    c.textContent = cancel || "取消";
    modalCb = cb || null;
    modalCancelCb = cancelCb || null;
    $("modal-back").classList.add("show");
  }
  function hideModal() { $("modal-back").classList.remove("show"); }

  /* ---------- 特效（程序绘制，不堆贴图） ---------- */
  function resizeCanvas() {
    canvas = $("fx-canvas");
    if (!canvas) return;
    var scene = $("scene");
    var w = scene.clientWidth || 360;
    var h = scene.clientHeight || 400;
    dpr = Math.min(window.devicePixelRatio || 1, quality === "high" ? 1.75 : quality === "mid" ? 1.25 : 1);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function applyAppSize() {
    var app = document.getElementById("app");
    if (!app) return;
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    if (window.visualViewport) {
      vw = window.visualViewport.width;
      vh = window.visualViewport.height;
    }
    if (vw > STAGE_MAX_W) {
      app.style.width = STAGE_MAX_W + "px";
      app.style.maxWidth = STAGE_MAX_W + "px";
    } else {
      app.style.width = "100%";
      app.style.maxWidth = "100%";
    }
    app.style.marginLeft = "auto";
    app.style.marginRight = "auto";
    app.style.height = Math.round(vh) + "px";
  }

  function layoutStage() {
    applyAppSize();
    resizeCanvas();
    if (state && $("screen-game") && !$("screen-game").classList.contains("hidden")) {
      var pos = state.charPos || currentMap().start;
      placeActor(pos.x, pos.y, true);
    }
  }

  function seedClouds() {
    fx.clouds = [];
    if (quality === "low") return;
    var n = quality === "high" ? 6 : 3;
    for (var i = 0; i < n; i++) {
      fx.clouds.push({
        x: Math.random() * 520,
        y: 10 + Math.random() * 90,
        w: 120 + Math.random() * 180,
        h: 38 + Math.random() * 44,
        spd: 7 + Math.random() * 16,
        a: 0.14 + Math.random() * 0.18
      });
    }
  }

  function spawnChips() {
    if (quality === "low") return;
    var p = state.charPos || { x: 50, y: 70 };
    var scr = worldToScreen(p.x, p.y);
    var n = quality === "high" ? 16 : 7;
    for (var i = 0; i < n; i++) {
      fx.chips.push({
        x: scr.x,
        y: scr.y - 30,
        vx: (Math.random() - 0.5) * 140,
        vy: -80 - Math.random() * 90,
        life: 0.45 + Math.random() * 0.3,
        t: 0,
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 8,
        col: Math.random() < 0.5 ? "#8a5a32" : "#c4a574"
      });
    }
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    frames++;
    fpsT += dt;
    if (fpsT >= 0.5) { fps = frames / fpsT; frames = 0; fpsT = 0; }
    if (state && $("screen-game") && !$("screen-game").classList.contains("hidden")) {
      tickWalk(dt);
      tickCamera(dt);
    }
    if (debug) renderDebug();
    drawFx(dt);
    requestAnimationFrame(loop);
  }

  function drawFx(dt) {
    if (!ctx || !canvas) return;
    var w = canvas.clientWidth, h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    if (!state) return;

    var loc = state.location;
    var inForest = loc === "林缘" || loc === "密林";
    var showClouds = quality !== "low" && loc !== "密林";
    var camShiftX = quality === "low" ? 0 : cam.x * (quality === "high" ? 0.12 : 0.07);
    var camShiftY = quality === "low" ? 0 : cam.y * (quality === "high" ? 0.08 : 0.04);
    if (showClouds) {
      fx.clouds.forEach(function (c) {
        c.x += c.spd * dt;
        if (c.x - c.w - camShiftX > w) c.x = -c.w + camShiftX;
        drawCloud(c, camShiftX, camShiftY);
      });
    }
    if (inForest && quality !== "low") {
      var sway = Math.sin(performance.now() / 900) * (quality === "high" ? 8 : 6);
      ctx.save();
      ctx.globalAlpha = quality === "high" ? 0.12 : 0.08;
      ctx.fillStyle = "#1e3a24";
      ctx.beginPath();
      ctx.ellipse(w * 0.2 + sway - camShiftX * 0.15, 10, 130, 54, 0, 0, Math.PI * 2);
      ctx.ellipse(w * 0.55 - sway * 0.6 - camShiftX * 0.1, -4, 160, 58, 0, 0, Math.PI * 2);
      ctx.ellipse(w * 0.85 + sway * 0.4 - camShiftX * 0.2, 8, 120, 52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (quality === "high") drawMotes(dt, w, h, loc);

    if (state.weather === "风暴" && quality !== "low") drawRain(dt, w, h);

    if (firePos && loc === "海滩" && E.hasBuilding(state, "篝火") && quality !== "low") {
      drawFire(dt, w, h);
    }

    // chips
    for (var i = fx.chips.length - 1; i >= 0; i--) {
      var p = fx.chips[i];
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 280 * dt;
      p.rot += p.vr * dt;
      var a = 1 - p.t / p.life;
      if (a <= 0) { fx.chips.splice(i, 1); continue; }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = p.col;
      ctx.fillRect(-3, -2, 6, 4);
      ctx.restore();
    }

    if ((loc === "海滩" || loc === "礁石岸") && quality === "high") {
      drawSparkles(dt, w, h, loc);
    }
  }

  function drawCloud(c, shiftX, shiftY) {
    ctx.save();
    shiftX = shiftX || 0;
    shiftY = shiftY || 0;
    var night = state && state.period === "夜里" ? 0.4 : 1;
    var storm = state && state.weather === "风暴";
    var cr = storm ? 186 : 255;
    var cg = storm ? 196 : 252;
    var cb = storm ? 210 : 248;
    ctx.globalAlpha = c.a * night;
    if (quality === "high") ctx.filter = "blur(8px)";
    else if (quality === "mid") ctx.filter = "blur(3px)";
    function puff(ox, oy, rx, ry, core) {
      var x = c.x + ox - shiftX;
      var y = c.y + oy - shiftY * 0.45;
      var grd = ctx.createRadialGradient(x, y, Math.max(2, rx * 0.1), x, y, rx);
      grd.addColorStop(0, "rgba(" + cr + "," + cg + "," + cb + "," + core + ")");
      grd.addColorStop(0.42, "rgba(" + cr + "," + cg + "," + cb + "," + (core * 0.42) + ")");
      grd.addColorStop(1, "rgba(" + cr + "," + cg + "," + cb + ",0)");
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    puff(0, 0, c.w * 0.36, c.h * 0.62, 0.4);
    puff(c.w * 0.26, -c.h * 0.16, c.w * 0.44, c.h * 0.68, 0.36);
    puff(c.w * 0.54, c.h * 0.02, c.w * 0.34, c.h * 0.52, 0.32);
    puff(c.w * 0.16, c.h * 0.14, c.w * 0.3, c.h * 0.44, 0.26);
    ctx.filter = "none";
    ctx.restore();
  }

  function drawRain(dt, w, h) {
    var max = quality === "high" ? 120 : 50;
    while (fx.rain.length < max) {
      fx.rain.push({
        x: Math.random() * (w + 40) - 20,
        y: Math.random() * h,
        len: 10 + Math.random() * 12,
        spd: 380 + Math.random() * 260,
        a: 0.25 + Math.random() * 0.35
      });
    }
    ctx.strokeStyle = "rgba(210,224,240,0.75)";
    ctx.lineWidth = 1.2;
    fx.rain.forEach(function (r) {
      r.y += r.spd * dt;
      r.x -= 80 * dt;
      if (r.y > h) { r.y = -10; r.x = Math.random() * (w + 40) - 20; }
      ctx.globalAlpha = r.a;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - 4, r.y + r.len);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    // 偶尔闪电
    if (quality === "high" && Math.random() < 0.004) {
      ctx.fillStyle = "rgba(230,240,255,0.22)";
      ctx.fillRect(0, 0, w, h);
    }
  }

  function drawFire(dt, w, h) {
    var scr = worldToScreen(firePos.x, firePos.y);
    var x = scr.x;
    var y = scr.y - 18;
    var max = quality === "high" ? 40 : 14;
    while (fx.sparks.length < max) {
      fx.sparks.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y,
        vx: (Math.random() - 0.5) * 16,
        vy: -20 - Math.random() * 40,
        t: 0,
        life: 0.5 + Math.random() * 0.6,
        r: 1.5 + Math.random() * 2.4,
        col: Math.random() < 0.3 ? "#ffd27a" : "#ff8a3a"
      });
    }
    // 光晕
    var glow = ctx.createRadialGradient(x, y, 2, x, y, 48);
    var night = state.period === "夜里" || state.weather === "风暴";
    glow.addColorStop(0, night ? "rgba(255,160,50,0.55)" : "rgba(255,160,50,0.28)");
    glow.addColorStop(1, "rgba(255,80,0,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 48, 0, Math.PI * 2);
    ctx.fill();
    for (var i = fx.sparks.length - 1; i >= 0; i--) {
      var p = fx.sparks[i];
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.t > p.life) { fx.sparks.splice(i, 1); continue; }
      ctx.globalAlpha = 1 - p.t / p.life;
      ctx.fillStyle = p.col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawSparkles(dt, w, h, loc) {
    var rate = quality === "high" ? 0.28 : 0.15;
    if (Math.random() < rate) {
      var map = MAPS[loc] || {};
      var wr = map.water;
      var sx, sy;
      if (wr) {
        var a = worldToScreen(wr.x + Math.random() * wr.w, wr.y + Math.random() * wr.h);
        sx = a.x;
        sy = a.y;
      } else {
        sx = (loc === "海滩" ? Math.random() * 0.42 : Math.random() * 0.5) * w;
        sy = (0.42 + Math.random() * 0.28) * h;
      }
      fx.sparkles.push({
        x: sx,
        y: sy,
        t: 0,
        life: 0.6 + Math.random() * 0.6
      });
    }
    for (var i = fx.sparkles.length - 1; i >= 0; i--) {
      var p = fx.sparkles[i];
      p.t += dt;
      if (p.t > p.life) { fx.sparkles.splice(i, 1); continue; }
      ctx.globalAlpha = Math.sin((p.t / p.life) * Math.PI) * 0.55;
      ctx.fillStyle = "#e8f6ff";
      ctx.fillRect(p.x, p.y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawMotes(dt, w, h, loc) {
    fx.motes = fx.motes || [];
    var max = loc === "密林" || loc === "林缘" ? 28 : 16;
    if (fx.motes.length < max && Math.random() < 0.35) {
      fx.motes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 16,
        vy: -8 - Math.random() * 14,
        t: 0,
        life: 1.4 + Math.random() * 1.6,
        r: 1 + Math.random() * 1.6
      });
    }
    var col = (loc === "海滩" || loc === "礁石岸") ? "rgba(230,245,255,0.7)" : "rgba(220,255,200,0.55)";
    for (var i = fx.motes.length - 1; i >= 0; i--) {
      var p = fx.motes[i];
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.t > p.life) { fx.motes.splice(i, 1); continue; }
      ctx.globalAlpha = Math.sin((p.t / p.life) * Math.PI) * 0.55;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function renderDebug() {
    var pad = $("debug-pad");
    if (!pad) return;
    var w = state ? E.inventoryWeight(state.inventory, CONTENT) : 0;
    var cap = state ? E.carryLimit(state, CONTENT) : 0;
    pad.textContent = "fps " + fps.toFixed(0) + "  q=" + quality +
      (state ? ("  D" + state.day + state.period + " " + state.weather +
        "  " + state.location + "  w=" + w + "/" + cap +
        "  pos=" + Math.round((state.charPos||{}).x||0) + "," + Math.round((state.charPos||{}).y||0)) : "");
  }

  function preload() {
    var urls = ["assets/bg/opening-shore.webp", ISLAND_BG];
    Object.keys(AREA_BG).forEach(function (k) { urls.push(AREA_BG[k]); });
    Object.keys(CHAR_FILE).forEach(function (k) {
      urls.push(charSrc(k));
      urls.push(charPlaySrc(k, "back"));
      urls.push(charPlaySrc(k, "left"));
    });
    Object.keys(BLD_FILE).forEach(function (k) { urls.push(BLD_FILE[k]); });
    urls.forEach(function (u) { var im = new Image(); im.src = u; });
  }

  /* ---------- 初始化 ---------- */
  function init() {
    quality = detectQuality();
    applyQuality(quality);
    if (debug) document.body.classList.add("debug");
    selectedChar = "吕洞宾";
    preload();
    refreshTitle();
    renderSelect();

    $("btn-start").addEventListener("click", function () {
      AudioFx.play("click");
      if (hasContinue()) {
        showModal(
          "要重新开始吗？",
          "重新开始会丢掉现在的存档进度。如果想接着玩，请点取消，再选「继续求生」。",
          "重新开始",
          function () {
            showScreen("screen-select");
            renderSelect();
          },
          "取消",
          null
        );
      } else {
        showScreen("screen-select");
        renderSelect();
      }
    });
    $("btn-continue").addEventListener("click", function () {
      AudioFx.play("click");
      continueGame();
    });
    $("btn-select-back").addEventListener("click", function () {
      AudioFx.play("click");
      showScreen("screen-title");
      refreshTitle();
    });
    $("btn-select-go").addEventListener("click", function () {
      AudioFx.play("click");
      startNew(selectedChar);
    });
    $("title-sound").addEventListener("click", toggleSound);
    $("game-sound").addEventListener("click", toggleSound);

    qsa(".dock-btn").forEach(function (b) {
      bindPress(b);
      b.addEventListener("click", function () {
        var name = b.getAttribute("data-sheet");
        if (currentSheet === name) closeSheet();
        else openSheet(name);
      });
    });
    $("sheet-back").addEventListener("click", function () { closeSheet(); });
    qsa("[data-close]").forEach(function (b) {
      b.addEventListener("click", function () { closeSheet(); });
    });

    $("modal-ok").addEventListener("click", function () {
      AudioFx.play("click");
      hideModal();
      var fn = modalCb;
      modalCb = null;
      if (fn) fn();
    });
    $("modal-cancel").addEventListener("click", function () {
      AudioFx.play("click");
      hideModal();
      var fn = modalCancelCb;
      modalCancelCb = null;
      if (fn) fn();
    });

    qsa(".btn, .dock-btn, .sound-fab, .hud-sound, .char-card").forEach(bindPress);

    function refitView() {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        resizeTimer = 0;
        layoutStage();
        requestAnimationFrame(function () { layoutStage(); });
      }, 80);
    }
    layoutStage();
    window.addEventListener("resize", refitView);
    window.addEventListener("orientationchange", function () { setTimeout(refitView, 250); });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", refitView);
    }

    $("scene").addEventListener("click", onGroundClick);

    window.addEventListener("keydown", function (e) {
      var k = e.key;
      if (k === "Escape") {
        if (currentSheet) {
          closeSheet();
          e.preventDefault();
        }
        return;
      }
      if (!gameKeysActive()) return;
      if (k === "ArrowUp" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowRight" ||
          k === "w" || k === "a" || k === "s" || k === "d" ||
          k === "W" || k === "A" || k === "S" || k === "D") {
        e.preventDefault();
        keyHeld[k] = true;
      }
    });
    window.addEventListener("keyup", function (e) {
      if (keyHeld[e.key]) {
        keyHeld[e.key] = false;
        var actor = $("actor");
        if (actor && !walking && !keyDown(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","w","a","s","d","W","A","S","D"])) {
          actor.classList.remove("walk");
        }
        if (state) save();
      }
    });
    window.addEventListener("blur", function () {
      keyHeld = Object.create(null);
      if ($("actor") && !walking) $("actor").classList.remove("walk");
    });

    // 禁止双击缩放残留
    document.addEventListener("dblclick", function (e) { e.preventDefault(); }, { passive: false });

    requestAnimationFrame(loop);
    setSoundUi();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
