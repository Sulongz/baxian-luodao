// 纯逻辑：人物、物资、背包、状态条、配方。不依赖 Three.js，可在 Node 里测试。
export const CHARACTERS = {
  "吕洞宾": { id: "lvdongbin", title: "剑仙", trait: "伐木更快，同样时间多得木材", bonus: { chop_wood: 1.5 }, start_item: "褪光的木剑" },
  "铁拐李": { id: "tieguaili", title: "拐仙", trait: "采药更丰，野菜蘑菇更好采", bonus: { forage_herb: 1.5 }, start_item: "空瘪的葫芦" },
  "汉钟离": { id: "hanzhongli", title: "扇仙", trait: "生火更省材料，篝火烤食双份产出", bonus: { fire_craft: 1.5 }, start_item: "无风的蒲扇" },
  "张果老": { id: "zhangguolao", title: "驴仙", trait: "负重更高，走得远不那么累", bonus: { carry: 1.5, move_stamina: 0.7 }, start_item: "纸驴残片" },
  "何仙姑": { id: "hexiangu", title: "花仙", trait: "采果种植更丰", bonus: { forage_plant: 1.5 }, start_item: "枯萎的莲花" },
  "蓝采和": { id: "lancaihe", title: "歌仙", trait: "收织物、拆用破布更顺手", bonus: { fiber: 1.5 }, start_item: "空花篮" },
  "韩湘子": { id: "hanxiangzi", title: "笛仙", trait: "钓鱼更稳，鱼蟹更易上钩", bonus: { fish: 1.5 }, start_item: "无声的笛子" },
  "曹国舅": { id: "caoguojiu", title: "官仙", trait: "建造更省材料", bonus: { build_cost: 0.7 }, start_item: "哑了的玉板" },
};

export const TREASURES = {
  "吕洞宾": { id: "sword",  name: "纯阳神剑", glyph: "剑", color: "#58d8ff", cooldown: 4.5, desc: "御剑斩出青金剑气，瞬间收拢前方 14 米内各类物资" },
  "铁拐李": { id: "gourd",  name: "紫金宝葫芦", glyph: "葫", color: "#f2b84b", cooldown: 6.0, desc: "倾洒仙露甘霖，立即恢复饱食、解渴与大量体力" },
  "汉钟离": { id: "fan",    name: "芭蕉神扇", glyph: "扇", color: "#52d68a", cooldown: 6.0, desc: "扇动仙风，疾行加速 8 秒并卷来附近枯枝与野果" },
  "张果老": { id: "drum",   name: "灵驴渔鼓", glyph: "鼓", color: "#e69a50", cooldown: 6.0, desc: "敲响仙鼓凌波，回满体力并获得 10 秒轻身疾走" },
  "何仙姑": { id: "lotus",  name: "青莲仙荷", glyph: "莲", color: "#f598b4", cooldown: 6.0, desc: "青莲盛放，催生附近物资并引来岛上灵兽相伴" },
  "蓝采和": { id: "basket", name: "百花仙篮", glyph: "篮", color: "#f0c85a", cooldown: 5.0, desc: "天女散花，收拢周围草木果蔬并吸引动物聚拢" },
  "韩湘子": { id: "flute",  name: "碧玉仙笛", glyph: "笛", color: "#5be0b8", cooldown: 5.5, desc: "吹奏仙音引灵，呼唤附近动物围拢并收获鱼蟹" },
  "曹国舅": { id: "tablet", name: "阴阳玉板", glyph: "板", color: "#7ce8b0", cooldown: 5.0, desc: "击响玉板清音，震采附近石矿玉石并散发出仙光" },
};

export function isTreasureUnlocked(state) {
  return !!state; // 开局即拥有神剑与专属法宝，无需等到后期彩蛋
}
export function isTripleFull(state) {
  if (!state || !state.stats) return false;
  return state.stats.hunger >= 98 && state.stats.thirst >= 98 && state.stats.stamina >= 98;
}
export function treasureOf(state) {
  return state ? TREASURES[state.character] || null : null;
}

export const ITEMS = {
  "枯枝": { cat: "木材", w: 1, glyph: "枝", color: "#8a5a32" },
  "松木": { cat: "木材", w: 2, glyph: "松", color: "#6b4a2a" },
  "碎石": { cat: "石材", w: 2, glyph: "石", color: "#7d7f86" },
  "青石": { cat: "石材", w: 2, glyph: "青", color: "#4f6f7a" },
  "玉石": { cat: "石材", w: 1, glyph: "玉", color: "#3f9a76" },
  "野果": { cat: "食物", w: 1, hunger: 15, thirst: 5, glyph: "果", color: "#c8402f" },
  "野菜": { cat: "食物", w: 1, hunger: 10, glyph: "菜", color: "#4f9a3c" },
  "蘑菇": { cat: "食物", w: 1, hunger: 12, glyph: "菇", color: "#b0683a" },
  "鱼": { cat: "食物", w: 1, hunger: 16, cook: true, glyph: "鱼", color: "#4b86b0" },
  "烤鱼": { cat: "食物", w: 1, hunger: 32, glyph: "炙", color: "#b2702c" },
  "蟹": { cat: "食物", w: 1, hunger: 18, cook: true, glyph: "蟹", color: "#d0582c" },
  "烤蟹": { cat: "食物", w: 1, hunger: 30, glyph: "烤", color: "#a8361c" },
  "麻": { cat: "织物", w: 1, glyph: "麻", color: "#b9a46a" },
  "兽皮": { cat: "织物", w: 1, glyph: "皮", color: "#a87442", desc: "柔软保暖的动物皮毛，凑够 4 张兽皮和 2 份麻可制皮毛大衣" },
  "兔肉": { cat: "食物", w: 1, hunger: 10, cook: true, glyph: "兔", color: "#d6847c" },
  "烤兔肉": { cat: "食物", w: 1, hunger: 22, glyph: "炙", color: "#b85c38" },
  "狐肉": { cat: "食物", w: 1, hunger: 12, cook: true, glyph: "狐", color: "#cf6e58" },
  "烤狐肉": { cat: "食物", w: 1, hunger: 26, glyph: "炙", color: "#a84c2c" },
  "鹤肉": { cat: "食物", w: 1, hunger: 14, cook: true, glyph: "鹤", color: "#e09a82" },
  "烤鹤肉": { cat: "食物", w: 1, hunger: 30, glyph: "炙", color: "#c26834" },
  "龟肉": { cat: "食物", w: 1, hunger: 16, cook: true, glyph: "龟", color: "#8ca068" },
  "烤龟肉": { cat: "食物", w: 1, hunger: 36, glyph: "炙", color: "#8c682c" },
  "鹿肉": { cat: "食物", w: 1, hunger: 20, cook: true, glyph: "鹿", color: "#b85046" },
  "烤鹿肉": { cat: "食物", w: 1, hunger: 44, glyph: "炙", color: "#8e3422" },
  "山珍肉": { cat: "食物", w: 1, hunger: 24, cook: true, glyph: "珍", color: "#a8443a" },
  "烤山珍肉": { cat: "食物", w: 1, hunger: 52, glyph: "炙", color: "#7a281c" },
  "铜": { cat: "金属", w: 2, glyph: "铜", color: "#b8743a" },
  "铁": { cat: "金属", w: 2, glyph: "铁", color: "#5a5f66" },
  "清泉": { cat: "灵物", w: 1, thirst: 30, glyph: "泉", color: "#3a8fc0" },
  "丹砂": { cat: "灵物", w: 1, glyph: "丹", color: "#c0282a" },
  "雷木": { cat: "灵物", w: 2, glyph: "雷", color: "#5b4a8a" },
};
export const CATS = ["木材", "石材", "食物", "织物", "金属", "灵物"];

// 采集点：每种的动作、耗体力、产量、所属特长
export const NODES = {
  "枯枝": { verb: "拾", action: "pick", time: 0.9, stamina: 2, yield: [1, 2], skill: "chop_wood" },
  "松木": { verb: "砍", action: "chop", time: 2.2, stamina: 8, yield: [2, 3], skill: "chop_wood" },
  "碎石": { verb: "捡", action: "pick", time: 1.1, stamina: 4, yield: [1, 2] },
  "青石": { verb: "撬", action: "pick", time: 1.4, stamina: 5, yield: [1, 2] },
  "玉石": { verb: "凿", action: "chop", time: 1.8, stamina: 6, yield: [1, 1] },
  "野果": { verb: "摘", action: "reach", time: 0.9, stamina: 2, yield: [2, 3], skill: "forage_plant" },
  "野菜": { verb: "采", action: "pick", time: 0.9, stamina: 2, yield: [1, 2], skill: "forage_herb" },
  "蘑菇": { verb: "采", action: "pick", time: 0.9, stamina: 2, yield: [1, 2], skill: "forage_herb" },
  "鱼": { verb: "捞", action: "pick", time: 1.4, stamina: 4, yield: [1, 1], skill: "fish" },
  "蟹": { verb: "捉", action: "pick", time: 1.2, stamina: 4, yield: [1, 1], skill: "fish" },
  "麻": { verb: "割", action: "pick", time: 1.3, stamina: 3, yield: [1, 2], skill: "fiber" },
  "铜": { verb: "敲", action: "chop", time: 2.0, stamina: 7, yield: [1, 2] },
  "铁": { verb: "敲", action: "chop", time: 2.0, stamina: 7, yield: [1, 2] },
  "清泉": { verb: "舀", action: "pick", time: 1.0, stamina: 1, yield: [1, 1], infinite: true },
  "丹砂": { verb: "取", action: "pick", time: 1.4, stamina: 4, yield: [1, 1] },
  "雷木": { verb: "劈", action: "chop", time: 2.0, stamina: 7, yield: [1, 1], skill: "chop_wood" },
};

// 区域（整座岛连在一起，走路就能到）。resources = 这一区同时在场的采集点数
export const ZONES = {
  "海滩": { resources: { "枯枝": 5, "碎石": 4, "野果": 3, "蟹": 4 }, desc: "风浪刚歇的南岸沙滩，有残骸、枯枝和浅滩蟹。营地就在这里。" },
  "林缘": { resources: { "枯枝": 4, "野菜": 4, "蘑菇": 3, "麻": 4, "野果": 2 }, desc: "海滩北面的疏林，能砍松木，也能找野菜和麻。" },
  "溪谷": { resources: { "鱼": 5, "野菜": 4, "青石": 4, "麻": 2, "枯枝": 2 }, desc: "一条小溪流过谷底，水清见鱼。溪边有青石，泉水能喝。" },
  "密林": { resources: { "枯枝": 5, "蘑菇": 6, "野果": 3, "麻": 4 }, desc: "大树遮天，林子又深又静。松木多，蘑菇也多。" },
  "桃林": { resources: { "野果": 6, "野菜": 4, "枯枝": 3, "蘑菇": 3 }, desc: "西坡一片烂漫桃林，花瓣飘落，常有仙鹿与灵狐出没。" },
  "竹海": { resources: { "枯枝": 5, "蘑菇": 5, "麻": 5, "青石": 3 }, desc: "北境幽深翠竹林海，竹影摇曳，偶见熊猫与仙鹤栖息。" },
  "礁石岸": { resources: { "蟹": 6, "鱼": 3, "碎石": 4, "青石": 4, "枯枝": 2 }, desc: "东边的黑礁石海岸，潮水坑里有鱼有蟹，还能见到大海龟。" },
  "山脚": { resources: { "碎石": 5, "青石": 4, "枯枝": 3, "野菜": 3, "麻": 2 }, desc: "岛中间的大山脚下，坡缓石多。西南边的石岗里有个山洞。" },
  "山洞": { resources: { "蘑菇": 3, "玉石": 4, "丹砂": 3 }, desc: "洞里凉凉的，玉石发着微光，石缝里有红红的丹砂。" },
  "山腰": { resources: { "铜": 5, "铁": 5, "雷木": 4, "碎石": 2 }, desc: "再往上爬到山腰，岩石里藏着铜和铁，还有被雷劈过的雷木。" },
};

// 建造：营地 → 木屋（阶段目标：活下来并盖上房子）
export const RECIPES = {
  "篝火": { need: { "枯枝": 4, "碎石": 2 }, skill: "fire_craft", build: true, desc: "照亮营地，能烤鱼烤蟹，坐在火边歇得快。" },
  "简易棚": { need: { "枯枝": 8, "松木": 4, "麻": 2 }, req: "篝火", build: true, desc: "挡风遮雨的小棚子，在棚里歇着体力回得更快。" },
  "木屋": { need: { "松木": 10, "青石": 4, "麻": 4, "铁": 2 }, req: "简易棚", build: true, goal: true, desc: "真正的家！盖好就算在岛上活下来了。" },
  "仙灯": { need: { "玉石": 2, "丹砂": 1, "雷木": 1, "铜": 1 }, req: "木屋", build: true, desc: "用岛上的灵物点一盏神灯，照亮仙岛灵气。" },
  "仙舟": { need: { "松木": 8, "麻": 4, "雷木": 1 }, build: true, goal: true, desc: "解救七位仙友后合力打造的渡海大仙舟，建成即可扬帆过海！" },
  "烤蟹": { need: { "蟹": 1 }, req: "篝火", result: { "烤蟹": 1 } },
  "烤鱼": { need: { "鱼": 1 }, req: "篝火", result: { "烤鱼": 1 } },
  "烤兔肉": { need: { "兔肉": 1 }, req: "篝火", result: { "烤兔肉": 1 } },
  "烤狐肉": { need: { "狐肉": 1 }, req: "篝火", result: { "烤狐肉": 1 } },
  "烤鹤肉": { need: { "鹤肉": 1 }, req: "篝火", result: { "烤鹤肉": 1 } },
  "烤龟肉": { need: { "龟肉": 1 }, req: "篝火", result: { "烤龟肉": 1 } },
  "烤鹿肉": { need: { "鹿肉": 1 }, req: "篝火", result: { "烤鹿肉": 1 } },
  "烤山珍肉": { need: { "山珍肉": 1 }, req: "篝火", result: { "烤山珍肉": 1 } },
  "皮毛大衣": { need: { "兽皮": 4, "麻": 2 }, req: "篝火", build: true, gear: true, desc: "用动物皮毛缝制的保暖大衣，穿上后饱食与体力消耗大幅减缓！" },
};
export const RAW_MEATS = ["山珍肉", "鹿肉", "龟肉", "鹤肉", "狐肉", "兔肉", "鱼", "蟹"];
export const ANIMAL_DROPS = {
  rabbit: { hp: 1, meat: ["兔肉", 1], fur: ["兽皮", 1] },
  fox:    { hp: 2, meat: ["狐肉", 1], fur: ["兽皮", 2] },
  crane:  { hp: 2, meat: ["鹤肉", 1], fur: ["兽皮", 1] },
  turtle: { hp: 2, meat: ["龟肉", 2], fur: null },
  deer:   { hp: 3, meat: ["鹿肉", 2], fur: ["兽皮", 2] },
  panda:  { hp: 3, meat: ["山珍肉", 2], fur: ["兽皮", 3] },
};
export const BUILD_ORDER = ["篝火", "简易棚", "木屋", "仙灯"];

export const STATS_MAX = 100;
export const CARRY_BASE = 30;
export const DAY_SECONDS = 360; // 一天 6 分钟

// 可复现的随机数
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newState(character, seed = (Date.now() & 0xffffffff)) {
  if (!CHARACTERS[character]) throw new Error("未知人物 " + character);
  return {
    v: 1, character, seed,
    stats: { hunger: 85, thirst: 80, stamina: 100 },
    inv: {}, built: {}, progress: {}, day: 1, time: 0.33, // 0..1，0.25 日出 0.75 日落
    pos: null, log: [], stats2: { gathered: 0 },
    bossUnlocked: false, bossDefeated: false, rescued: [], sailed: false,
  };
}

export function bonusOf(state, key) {
  const b = CHARACTERS[state.character].bonus;
  return b[key] || 1;
}

export function carryMax(state) { return Math.round(CARRY_BASE * bonusOf(state, "carry")); }
export function carryNow(state) {
  let s = 0;
  for (const [k, n] of Object.entries(state.inv)) s += (ITEMS[k]?.w || 1) * n;
  return s;
}

export function addItem(state, name, n) {
  state.inv[name] = (state.inv[name] || 0) + n;
}
export function removeItem(state, name, n) {
  if ((state.inv[name] || 0) < n) return false;
  state.inv[name] -= n;
  if (state.inv[name] <= 0) delete state.inv[name];
  return true;
}

export function clampStats(state) {
  for (const k of ["hunger", "thirst", "stamina"]) state.stats[k] = Math.max(0, Math.min(STATS_MAX, state.stats[k]));
}

// 采集：返回 {ok, got, reason}
export function gather(state, type, rnd = Math.random) {
  const node = NODES[type];
  if (!node) return { ok: false, reason: "这里没什么可采" };
  if (state.stats.stamina < node.stamina) return { ok: false, reason: "太累了，先歇一歇或吃点东西" };
  let n = node.yield[0] + Math.floor(rnd() * (node.yield[1] - node.yield[0] + 1));
  if (node.skill) n = Math.max(n, Math.round(n * bonusOf(state, node.skill)));
  const room = carryMax(state) - carryNow(state);
  const w = ITEMS[type].w;
  const fit = Math.min(n, Math.floor(room / w));
  if (fit <= 0) return { ok: false, reason: "背包满了，先吃掉或用掉一些" };
  state.stats.stamina -= node.stamina;
  addItem(state, type, fit);
  if (state.stats2) state.stats2.gathered = (state.stats2.gathered || 0) + fit;
  clampStats(state);
  return { ok: true, got: fit, full: fit < n };
}

export function consume(state, name) {
  const it = ITEMS[name];
  if (!it || !(it.hunger || it.thirst)) return { ok: false, reason: "这个不能吃" };
  if (it.cook && !state.built["篝火"]) return { ok: false, reason: "生的，先生篝火烤熟" };
  if (it.cook) return { ok: false, reason: "生的，到营地篝火边烤熟再吃" };
  if (!removeItem(state, name, 1)) return { ok: false, reason: "没有了" };
  state.stats.hunger += it.hunger || 0;
  state.stats.thirst += it.thirst || 0;
  state.stats.stamina += 6;
  clampStats(state);
  return { ok: true };
}

export function canCraft(state, name) {
  const r = RECIPES[name];
  if (!r) return false;
  if (r.req && !state.built[r.req]) return false;
  if (!r.result && state.built[name]) return false;
  const have = remainingCost(state, name);
  return Object.entries(have).every(([k, n]) => (state.inv[k] || 0) >= n);
}
export function costOf(state, name) {
  const r = RECIPES[name];
  const fireDisc = !r.result && r.skill === "fire_craft" && bonusOf(state, "fire_craft") > 1 ? 1 / bonusOf(state, "fire_craft") : 1;
  const mult = r.result ? 1 : bonusOf(state, "build_cost") * fireDisc;
  const out = {};
  for (const [k, n] of Object.entries(r.need)) out[k] = Math.max(1, Math.ceil(n * mult));
  return out;
}
// 建造可以分几次把材料放到工地上（背包装不下也能慢慢盖）
export function remainingCost(state, name) {
  const cost = costOf(state, name), got = (state.progress && state.progress[name]) || {};
  const out = {};
  for (const [k, n] of Object.entries(cost)) out[k] = Math.max(0, n - (got[k] || 0));
  return out;
}
export function buildProgress(state, name) {
  const cost = costOf(state, name), got = (state.progress && state.progress[name]) || {};
  let need = 0, have = 0;
  for (const [k, n] of Object.entries(cost)) { need += n; have += Math.min(n, got[k] || 0); }
  return state.built[name] ? 1 : need ? have / need : 0;
}
// 把背包里能用上的材料放到工地；放齐了就盖好。返回 {ok, put:{}, done, reason}
export function contribute(state, name) {
  const r = RECIPES[name];
  if (!r || r.result) return { ok: false, reason: "这个不用盖" };
  if (state.built[name]) return { ok: false, reason: "已经盖好了" };
  if (r.req && !state.built[r.req]) return { ok: false, reason: "要先有" + r.req };
  state.progress = state.progress || {};
  const got = state.progress[name] = state.progress[name] || {};
  const rem = remainingCost(state, name), put = {};
  for (const [k, n] of Object.entries(rem)) {
    const m = Math.min(n, state.inv[k] || 0);
    if (m > 0) { removeItem(state, k, m); got[k] = (got[k] || 0) + m; put[k] = m; }
  }
  const done = Object.values(remainingCost(state, name)).every((n) => n === 0);
  if (done) { state.built[name] = true; delete state.progress[name]; }
  if (!Object.keys(put).length && !done) return { ok: false, put, done, reason: "背包里没有用得上的材料" };
  return { ok: true, put, done };
}
export function craft(state, name) {
  if (!canCraft(state, name)) return { ok: false, reason: "材料不够" };
  const r = RECIPES[name];
  if (!r.result) return contribute(state, name);
  for (const [k, n] of Object.entries(costOf(state, name))) removeItem(state, k, n);
  const mult = r.req === "篝火" && bonusOf(state, "fire_craft") > 1 ? 2 : 1;
  const got = {};
  for (const [k, n] of Object.entries(r.result)) { addItem(state, k, n * mult); got[k] = n * mult; }
  return { ok: true, got };
}
export function craftAll(state, name) {
  const r = RECIPES[name];
  if (!r || !r.result) return { ok: false, count: 0, got: {}, reason: "不能批量制作" };
  let count = 0; const got = {};
  while (canCraft(state, name)) {
    const res = craft(state, name);
    if (!res.ok) break;
    count++;
    for (const [k, n] of Object.entries(res.got || r.result)) got[k] = (got[k] || 0) + n;
  }
  return count ? { ok: true, count, got } : { ok: false, count: 0, got, reason: "材料不够" };
}
export function sleepToDawn(state) {
  if (!state || (!state.built["简易棚"] && !state.built["木屋"])) return { ok: false, reason: "先搭好简易棚或木屋才能安心睡到天亮" };
  if (state.time >= 0.27) state.day += 1;
  state.time = 0.27;
  state.stats.stamina = STATS_MAX;
  state.stats.hunger = Math.max(25, Math.min(state.stats.hunger, state.stats.hunger - 10));
  state.stats.thirst = Math.max(25, Math.min(state.stats.thirst, state.stats.thirst - 12));
  clampStats(state);
  return { ok: true, day: state.day };
}
// 下一步该做什么（主线：三满执剑战杨戬 → 解救七仙 → 造船过海）
export function nextGoal(state) {
  if (!state.bossDefeated) {
    if (!state.bossUnlocked && !isTripleFull(state)) {
      return { quest: "fill", text: "补满饱腹、水分与体力，执神剑挑战「二郎神 · 杨戬」", where: "海滩、溪谷" };
    }
    return { quest: "boss", text: "三元圆满！执神剑前往海岸祭坛击败「二郎神 · 杨戬」", where: "海滩东侧" };
  }
  const resN = (state.rescued || []).length;
  if (resN < 7) {
    return { quest: "rescue", text: `杨戬已败！前往全岛各区解救其余七位神仙（${resN}/7）`, where: "全岛各区" };
  }
  if (!state.built["仙舟"]) {
    const rem = remainingCost(state, "仙舟");
    const lack = Object.entries(rem).filter(([k, n]) => n > (state.inv[k] || 0)).map(([k, n]) => ({ item: k, have: state.inv[k] || 0, need: n }));
    return { quest: "ship", build: "仙舟", lack, ready: lack.length === 0, where: lack.length ? (WHERE[lack[0].item] || "密林、山腰") : "海滩码头" };
  }
  if (!state.sailed) {
    return { quest: "sail", text: "仙舟已成！八仙齐聚码头，登船启航过海！", where: "海滩码头" };
  }
  return { quest: "done", build: null, lack: [], ready: false, where: "", text: "八仙过海圆满功成！可继续自由探索仙岛" };
}
// 物资去哪儿找（提示用）
export const WHERE = {};
for (const [zone, def] of Object.entries(ZONES)) for (const k of Object.keys(def.resources)) if (!WHERE[k]) WHERE[k] = zone;
WHERE["松木"] = "林缘、密林"; WHERE["清泉"] = "海滩、溪谷";

// 时间流逝：dt 秒；moving 是否在走；resting 是否在篝火旁
export function tick(state, dt, { moving = false, resting = false, sheltered = false } = {}) {
  state.time += dt / DAY_SECONDS;
  let newDay = false;
  if (state.time >= 1) { state.time -= 1; state.day += 1; newDay = true; }
  const coat = state.built && state.built["皮毛大衣"];
  state.stats.hunger -= dt * (coat ? 0.075 : 0.12);
  state.stats.thirst -= dt * 0.16;
  const starving = state.stats.hunger <= 0 || state.stats.thirst <= 0;
  if (starving) {
    state.stats.stamina -= dt * (moving ? 1.8 : resting ? 0.2 : 1.6);
  } else if (moving) {
    state.stats.stamina -= dt * (coat ? 0.14 : 0.25) * bonusOf(state, "move_stamina");
  } else {
    state.stats.stamina += dt * (resting ? (sheltered ? 3.4 : 2.4) : 0.6) * (state.stats.hunger > 10 && state.stats.thirst > 10 ? 1 : 0.2);
  }
  clampStats(state);
  return { newDay };
}

export function isNight(t) { return t < 0.22 || t > 0.8; }
export function clockText(t) {
  const m = Math.floor(t * 24 * 60);
  const h = Math.floor(m / 60), mm = m % 60;
  return String(h).padStart(2, "0") + ":" + String(mm).padStart(2, "0");
}

export const SAVE_KEY = "baxian-luodao-3d-v1";
export const LEGACY_SAVE_KEY = "baxian-luodao-3d-v0";
export function serialize(state) { return JSON.stringify(state); }
export function deserialize(str) {
  try {
    const s = JSON.parse(str);
    if (!s || s.v !== 1 || !CHARACTERS[s.character]) return null;
    s.inv = s.inv || {}; s.built = s.built || {}; s.progress = s.progress || {}; s.stats2 = s.stats2 || { gathered: 0 }; s.stats = s.stats || { hunger: 80, thirst: 80, stamina: 100 };
    s.bossUnlocked = !!s.bossUnlocked;
    s.bossDefeated = !!s.bossDefeated;
    s.rescued = Array.isArray(s.rescued) ? s.rescued : [];
    s.sailed = !!s.sailed;
    clampStats(s);
    return s;
  } catch { return null; }
}
