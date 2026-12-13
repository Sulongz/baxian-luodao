// 动画名匹配（纯函数，Node 可测）
// 动画名容错：去掉 "Armature|"、"mixamo.com|"、"Rig|"、"CharacterArmature|"、"anim_" 之类前缀，大小写不敏感
export function normalizeClipName(name) {
  let n = String(name || "").toLowerCase();
  n = n.split(/[|:]/).pop();
  n = n.replace(/^(armature|rig|root|mixamo\.com|mixamorig|character|characterarmature|anim|animation|action|clip|take)[_\-\s.]*/g, "");
  n = n.replace(/[_\-\s.]*(loop|anim|inplace|in_place|cycle|\d+)$/g, "");
  return n.trim();
}
const ALIASES = {
  idle: ["idle", "stand", "breathing", "breath", "wait", "rest", "tpose_idle"],
  walk: ["walk", "walking", "walkforward", "walk_forward", "stroll"],
  run: ["run", "running", "jog", "jogging", "sprint", "runforward"],
  jump: ["jump", "jumping", "hop", "leap"],
  pick: ["pick", "pickup", "pick_up", "gather", "collect", "interact", "crouch", "kneel"],
  // 按优先级排：先找砍树（Chop_Tree），没有才退到挥砍/攻击类（Attack_Ground_Pound 之类砸地动作排最后）
  chop: ["chop_tree", "chop", "axe", "swing", "slash", "hit", "punch", "attack"],
  slash: ["slash", "sword_slash", "swing", "chop_tree", "chop"],
};
export function matchClips(clips) {
  const out = {};
  const norm = clips.map((c) => [normalizeClipName(c.name), c]);
  for (const [key, words] of Object.entries(ALIASES)) {
    // 先整名相同，再按词的优先级逐个找（前缀优先于包含）
    let hit = norm.find(([n]) => words.includes(n));
    for (const w of words) { if (hit) break; hit = norm.find(([n]) => n.startsWith(w)) || norm.find(([n]) => n.includes(w)); }
    if (hit) out[key] = hit[1];
  }
  if (!out.idle && clips.length) out.idle = clips[0];
  return out;
}

