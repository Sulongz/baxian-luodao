/* 物资与 UI 用的原创 SVG 图标（无外网依赖） */
(function (root) {
  "use strict";

  var PAL = {
    wood: "#8a5a32",
    wood2: "#c4a574",
    pine: "#3d6b4f",
    peach: "#d4787a",
    stone: "#7a756c",
    slate: "#5b6d73",
    jade: "#4f8f6a",
    spirit: "#7ec8d4",
    fruit: "#c4452f",
    leaf: "#5a8f4e",
    mush: "#d9a066",
    fish: "#4a86a8",
    crab: "#c45a3c",
    meat: "#a84a4a",
    hemp: "#cbb88a",
    hide: "#8b5a3a",
    silk: "#e8d9c4",
    brocade: "#9a3b3b",
    copper: "#b87333",
    iron: "#6a6e73",
    silver: "#c5cdd3",
    gold: "#c9a227",
    water: "#5b8fa8",
    dew: "#9fd6e0",
    cinnabar: "#b83a2e",
    cloud: "#e8eef2",
    ink: "#2a261f",
    cream: "#f3e6c8",
    cook: "#b56a2b",
  };

  function svg(inner, size) {
    size = size || 32;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="' + size + '" height="' + size + '" aria-hidden="true">' + inner + "</svg>";
  }

  var PATHS = {
    枯枝:
      '<path d="M14 48 L28 28 L26 18" fill="none" stroke="'+PAL.wood+'" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M28 32 L40 24 L46 16" fill="none" stroke="'+PAL.wood+'" stroke-width="3.2" stroke-linecap="round"/>' +
      '<path d="M24 40 L38 42 L50 36" fill="none" stroke="'+PAL.wood2+'" stroke-width="3" stroke-linecap="round"/>',
    松木:
      '<rect x="18" y="28" width="28" height="18" rx="6" fill="'+PAL.wood+'"/><rect x="18" y="32" width="28" height="4" fill="'+PAL.wood2+'" opacity=".45"/>' +
      '<path d="M32 12 L38 24 H26 Z" fill="'+PAL.pine+'"/><path d="M32 18 L40 30 H24 Z" fill="'+PAL.pine+'"/>',
    桃木:
      '<rect x="18" y="30" width="28" height="16" rx="6" fill="#9a5a48"/><circle cx="24" cy="20" r="5" fill="'+PAL.peach+'"/><circle cx="32" cy="16" r="5.5" fill="#e89aa0"/><circle cx="38" cy="22" r="4.5" fill="'+PAL.peach+'"/>',
    楠木:
      '<rect x="16" y="26" width="32" height="20" rx="5" fill="#5c3a22"/><rect x="16" y="32" width="32" height="3" fill="#c4a574" opacity=".35"/><rect x="16" y="38" width="32" height="3" fill="#c4a574" opacity=".25"/>',
    沉香:
      '<rect x="20" y="30" width="24" height="16" rx="4" fill="#3a2a1c"/><path d="M28 28 Q32 16 40 18" fill="none" stroke="#c9a227" stroke-width="2" opacity=".8"/><path d="M34 30 Q38 20 46 22" fill="none" stroke="#e0c36a" stroke-width="1.6" opacity=".7"/>',
    碎石:
      '<polygon points="16,42 22,30 34,34 30,46" fill="'+PAL.stone+'"/><polygon points="32,40 40,26 54,38 46,48" fill="#9a9488"/><polygon points="22,50 30,42 42,50 28,56" fill="#6e6a62"/>',
    青石:
      '<polygon points="14,44 20,22 46,18 54,36 40,52 18,50" fill="'+PAL.slate+'"/><polygon points="22,36 28,24 44,24 40,38" fill="#7f9399"/>',
    玉石:
      '<ellipse cx="32" cy="34" rx="16" ry="14" fill="'+PAL.jade+'"/><ellipse cx="28" cy="30" rx="6" ry="4" fill="#cfe8d4" opacity=".7"/>',
    灵石:
      '<polygon points="32,10 44,26 38,50 26,50 20,26" fill="'+PAL.spirit+'"/><polygon points="32,16 38,28 32,44 26,28" fill="#e8fbff" opacity=".7"/>',
    野果:
      '<circle cx="24" cy="30" r="8" fill="'+PAL.fruit+'"/><circle cx="36" cy="26" r="8" fill="#d4563c"/><circle cx="34" cy="38" r="7.5" fill="#a83228"/><path d="M28 20 Q32 12 38 16" fill="none" stroke="'+PAL.leaf+'" stroke-width="3"/>',
    野菜:
      '<path d="M32 54 C18 40 16 24 26 16 C28 28 30 36 32 54 Z" fill="'+PAL.leaf+'"/><path d="M32 54 C46 40 48 22 38 14 C36 28 34 36 32 54 Z" fill="#6e9a4e"/><path d="M32 54 C32 36 24 22 32 12 C40 22 32 36 32 54" fill="#8fbf62"/>',
    蘑菇:
      '<path d="M16 30 Q32 8 48 30 Z" fill="'+PAL.fruit+'"/><ellipse cx="32" cy="30" rx="16" ry="5" fill="'+PAL.fruit+'"/><rect x="26" y="30" width="12" height="18" rx="4" fill="'+PAL.cream+'"/><circle cx="24" cy="24" r="3" fill="'+PAL.cream+'"/><circle cx="36" cy="20" r="2.6" fill="'+PAL.cream+'"/>',
    鱼:
      '<ellipse cx="30" cy="32" rx="16" ry="10" fill="'+PAL.fish+'"/><polygon points="44,32 56,22 56,42" fill="'+PAL.fish+'"/><circle cx="22" cy="30" r="2" fill="#1c1a16"/><path d="M18 32 Q30 24 44 32" fill="none" stroke="#d5e8f0" stroke-width="1.5" opacity=".6"/>',
    蟹:
      '<ellipse cx="32" cy="38" rx="13" ry="9" fill="'+PAL.crab+'"/><ellipse cx="32" cy="36" rx="8" ry="5" fill="#e38968"/><path d="M20 34 C12 30 8 24 11 18 C16 22 20 28 22 34 Z" fill="'+PAL.crab+'"/><path d="M20 34 C11 36 7 42 12 46 C16 40 20 36 22 34 Z" fill="#a84430"/><path d="M44 34 C52 30 56 24 53 18 C48 22 44 28 42 34 Z" fill="'+PAL.crab+'"/><path d="M44 34 C53 36 57 42 52 46 C48 40 44 36 42 34 Z" fill="#a84430"/><path d="M22 42 L14 50 M23 46 L16 56 M24 48 L20 58 M42 42 L50 50 M41 46 L48 56 M40 48 L44 58" stroke="'+PAL.crab+'" stroke-width="2.8" fill="none" stroke-linecap="round"/><circle cx="26" cy="35" r="2" fill="#1c1a16"/><circle cx="38" cy="35" r="2" fill="#1c1a16"/>',
    禽肉:
      '<path d="M22 40 Q16 24 30 16 Q46 14 48 30 Q50 48 32 52 Q22 52 22 40 Z" fill="'+PAL.meat+'"/><path d="M46 22 Q54 14 58 20" fill="none" stroke="'+PAL.wood2+'" stroke-width="3" stroke-linecap="round"/>',
    灵芝:
      '<path d="M18 30 Q32 8 50 24 Q40 34 28 32 Z" fill="#c4452f"/><path d="M22 28 Q32 16 44 26" fill="none" stroke="#e8c48a" stroke-width="2"/><rect x="28" y="32" width="6" height="16" rx="2" fill="#c4a574"/>',
    麻:
      '<path d="M22 16 C18 32 20 50 24 54 M32 14 C30 32 30 50 32 56 M42 16 C44 32 42 50 40 54" fill="none" stroke="'+PAL.hemp+'" stroke-width="4" stroke-linecap="round"/><ellipse cx="32" cy="20" rx="16" ry="5" fill="#a89468"/>',
    兽皮:
      '<path d="M16 28 Q18 16 32 18 Q48 16 50 28 Q54 42 40 50 Q32 54 24 50 Q12 42 16 28 Z" fill="'+PAL.hide+'"/><path d="M24 30 Q32 26 40 32" fill="none" stroke="#d2b08a" stroke-width="2"/>',
    丝:
      '<circle cx="32" cy="34" r="14" fill="none" stroke="'+PAL.silk+'" stroke-width="6"/><circle cx="32" cy="34" r="6" fill="none" stroke="#d4c0a0" stroke-width="4"/><path d="M32 20 C40 10 54 18 50 26" fill="none" stroke="'+PAL.silk+'" stroke-width="3"/>',
    云锦:
      '<rect x="12" y="16" width="40" height="32" rx="3" fill="'+PAL.brocade+'"/><path d="M20 32 Q32 20 44 32 Q32 44 20 32 Z" fill="'+PAL.gold+'"/><rect x="12" y="16" width="40" height="6" fill="#e0c36a"/>',
    铜: '<rect x="14" y="24" width="36" height="20" rx="3" fill="'+PAL.copper+'"/><rect x="14" y="24" width="36" height="6" fill="#e0a050"/>',
    铁: '<rect x="14" y="24" width="36" height="20" rx="3" fill="'+PAL.iron+'"/><rect x="14" y="24" width="36" height="6" fill="#9aa0a6"/>',
    银: '<rect x="14" y="24" width="36" height="20" rx="3" fill="'+PAL.silver+'"/><rect x="14" y="24" width="36" height="6" fill="#f4f7f8"/>',
    金: '<rect x="14" y="24" width="36" height="20" rx="3" fill="'+PAL.gold+'"/><rect x="14" y="24" width="36" height="6" fill="#f0dc8a"/>',
    清泉:
      '<path d="M32 12 C32 12 16 32 16 42 C16 52 23 58 32 58 C41 58 48 52 48 42 C48 32 32 12 32 12 Z" fill="'+PAL.water+'"/><ellipse cx="26" cy="40" rx="5" ry="8" fill="#d5eef6" opacity=".5"/>',
    仙露:
      '<path d="M32 12 C32 12 16 32 16 42 C16 52 23 58 32 58 C41 58 48 52 48 42 C48 32 32 12 32 12 Z" fill="'+PAL.dew+'"/><circle cx="32" cy="36" r="6" fill="#fff" opacity=".6"/>',
    丹砂:
      '<ellipse cx="32" cy="42" rx="18" ry="10" fill="'+PAL.cinnabar+'"/><ellipse cx="26" cy="36" rx="8" ry="6" fill="#d4563c"/><ellipse cx="38" cy="38" rx="7" ry="5" fill="#8e241c"/>',
    云气:
      '<ellipse cx="26" cy="36" rx="12" ry="8" fill="'+PAL.cloud+'"/><ellipse cx="38" cy="34" rx="14" ry="9" fill="#f7fafc"/><ellipse cx="32" cy="28" rx="10" ry="7" fill="#fff"/>',
    雷木:
      '<rect x="22" y="28" width="20" height="18" rx="4" fill="#3a2a1c"/><polygon points="34,12 28,28 36,28 30,44 46,24 36,24 42,12" fill="#e0c36a"/>',
    烤鱼:
      '<ellipse cx="30" cy="32" rx="16" ry="10" fill="'+PAL.cook+'"/><polygon points="44,32 56,22 56,42" fill="'+PAL.cook+'"/><circle cx="22" cy="30" r="2" fill="#1c1a16"/><path d="M24 28 L28 34 M30 26 L34 36" stroke="#5c3a22" stroke-width="1.4"/>',
    烤蟹:
      '<ellipse cx="32" cy="38" rx="13" ry="9" fill="'+PAL.cook+'"/><ellipse cx="32" cy="36" rx="8" ry="5" fill="#d4a06a"/><path d="M20 34 C12 30 8 24 11 18 C16 22 20 28 22 34 Z" fill="'+PAL.cook+'"/><path d="M20 34 C11 36 7 42 12 46 C16 40 20 36 22 34 Z" fill="#8a4a20"/><path d="M44 34 C52 30 56 24 53 18 C48 22 44 28 42 34 Z" fill="'+PAL.cook+'"/><path d="M44 34 C53 36 57 42 52 46 C48 40 44 36 42 34 Z" fill="#8a4a20"/><path d="M22 42 L14 50 M23 46 L16 56 M24 48 L20 58 M42 42 L50 50 M41 46 L48 56 M40 48 L44 58" stroke="'+PAL.cook+'" stroke-width="2.8" fill="none" stroke-linecap="round"/><circle cx="26" cy="35" r="2" fill="#1c1a16"/><circle cx="38" cy="35" r="2" fill="#1c1a16"/>',
  };

  function icon(name, size) {
    var inner = PATHS[name] || ('<circle cx="32" cy="32" r="16" fill="'+PAL.cream+'" stroke="'+PAL.ink+'" stroke-width="2"/><text x="32" y="38" text-anchor="middle" font-size="14" fill="'+PAL.ink+'">?</text>');
    return svg(inner, size);
  }

  var CAT_COLOR = {
    "木材": PAL.wood,
    "石材": PAL.slate,
    "食物": PAL.fruit,
    "织物": PAL.hemp,
    "金属": PAL.gold,
    "灵物": PAL.water,
  };

  root.BaxianIcons = { svg: icon, paths: PATHS, catColor: CAT_COLOR, pal: PAL };
  if (typeof module === "object" && module.exports) module.exports = root.BaxianIcons;
})(typeof self !== "undefined" ? self : this);
