/* 由 content.json 同步，游戏逻辑以 content.json 为准 */
(function (root) {
  var CONTENT = {
  "title": "八仙落岛",
  "characters": {
    "吕洞宾": {
      "title": "剑仙",
      "trait": "伐木更快，同样时间多得木材",
      "bonus": {
        "chop_wood": 1.5
      },
      "start_item": "褪光的木剑"
    },
    "铁拐李": {
      "title": "拐仙",
      "trait": "采药更丰，野菜蘑菇更好采",
      "bonus": {
        "forage_herb": 1.5
      },
      "start_item": "空瘪的葫芦"
    },
    "汉钟离": {
      "title": "扇仙",
      "trait": "生火和熔炼更快更稳",
      "bonus": {
        "fire_craft": 1.5
      },
      "start_item": "无风的蒲扇"
    },
    "张果老": {
      "title": "驴仙",
      "trait": "负重更高，走得远不那么累",
      "bonus": {
        "carry": 1.5,
        "move_stamina": 0.7
      },
      "start_item": "纸驴残片"
    },
    "何仙姑": {
      "title": "花仙",
      "trait": "采果种植更丰",
      "bonus": {
        "forage_plant": 1.5
      },
      "start_item": "枯萎的莲花"
    },
    "蓝采和": {
      "title": "歌仙",
      "trait": "收织物、拆用破布更顺手",
      "bonus": {
        "fiber": 1.5
      },
      "start_item": "空花篮"
    },
    "韩湘子": {
      "title": "笛仙",
      "trait": "钓鱼更稳，鱼蟹更易上钩",
      "bonus": {
        "fish": 1.5
      },
      "start_item": "无声的笛子"
    },
    "曹国舅": {
      "title": "官仙",
      "trait": "建造更省材料",
      "bonus": {
        "build_cost": 0.7
      },
      "start_item": "哑了的玉板"
    }
  },
  "areas": {
    "海滩": {
      "desc": "风浪刚歇的南岸沙滩，有残骸、枯枝和浅滩蟹。营地就在这里。",
      "unlocked": true,
      "resources": [
        "枯枝",
        "碎石",
        "野果",
        "蟹",
        "清泉"
      ]
    },
    "林缘": {
      "desc": "紧挨海滩北面的疏林，能砍到松木，也能找到野菜蘑菇。",
      "unlocked": true,
      "resources": [
        "枯枝",
        "松木",
        "野菜",
        "蘑菇",
        "麻",
        "野果"
      ]
    },
    "溪谷": {
      "desc": "林缘和密林之间的溪谷，有清泉、小鱼和野菜。",
      "unlocked": true,
      "resources": [
        "清泉",
        "鱼",
        "野菜"
      ]
    },
    "密林": {
      "desc": "更深的林子，树木更好，走起来更费力。",
      "unlocked": true,
      "resources": [
        "松木",
        "桃木",
        "禽肉",
        "兽皮",
        "麻",
        "蘑菇"
      ]
    },
    "山脚": {
      "desc": "岛中央的石山脚下，有矿苗和青石。",
      "unlocked": true,
      "resources": [
        "青石",
        "铜",
        "铁",
        "玉石"
      ]
    },
    "山洞": {
      "desc": "山脚东侧的洞穴，潮湿阴凉，有蘑菇、玉石和丹砂。",
      "unlocked": true,
      "resources": [
        "蘑菇",
        "玉石",
        "丹砂"
      ]
    },
    "山腰": {
      "desc": "再往上的山路，能找到铜、铁，还有被雷劈过的雷木。",
      "unlocked": true,
      "resources": [
        "铜",
        "铁",
        "雷木"
      ]
    },
    "礁石岸": {
      "desc": "向东的礁石带，适合钓鱼，也能撬青石。",
      "unlocked": true,
      "resources": [
        "鱼",
        "蟹",
        "青石",
        "碎石",
        "清泉"
      ]
    }
  },
  "items": {
    "枯枝": {
      "cat": "木材",
      "w": 1
    },
    "松木": {
      "cat": "木材",
      "w": 2
    },
    "桃木": {
      "cat": "木材",
      "w": 2
    },
    "楠木": {
      "cat": "木材",
      "w": 3
    },
    "沉香": {
      "cat": "木材",
      "w": 2
    },
    "碎石": {
      "cat": "石材",
      "w": 2
    },
    "青石": {
      "cat": "石材",
      "w": 3
    },
    "玉石": {
      "cat": "石材",
      "w": 2
    },
    "灵石": {
      "cat": "石材",
      "w": 2
    },
    "野果": {
      "cat": "食物",
      "w": 1,
      "hunger": 15,
      "thirst": 5
    },
    "野菜": {
      "cat": "食物",
      "w": 1,
      "hunger": 10
    },
    "蘑菇": {
      "cat": "食物",
      "w": 1,
      "hunger": 12
    },
    "鱼": {
      "cat": "食物",
      "w": 2,
      "hunger": 25,
      "cook": true
    },
    "蟹": {
      "cat": "食物",
      "w": 1,
      "hunger": 18,
      "cook": true
    },
    "禽肉": {
      "cat": "食物",
      "w": 2,
      "hunger": 28,
      "cook": true
    },
    "灵芝": {
      "cat": "食物",
      "w": 1,
      "hunger": 10,
      "stamina": 20
    },
    "麻": {
      "cat": "织物",
      "w": 1
    },
    "兽皮": {
      "cat": "织物",
      "w": 2
    },
    "丝": {
      "cat": "织物",
      "w": 1
    },
    "云锦": {
      "cat": "织物",
      "w": 1
    },
    "铜": {
      "cat": "金属",
      "w": 2
    },
    "铁": {
      "cat": "金属",
      "w": 3
    },
    "银": {
      "cat": "金属",
      "w": 2
    },
    "金": {
      "cat": "金属",
      "w": 2
    },
    "清泉": {
      "cat": "灵物",
      "w": 1,
      "thirst": 30
    },
    "仙露": {
      "cat": "灵物",
      "w": 1,
      "thirst": 40,
      "stamina": 20
    },
    "丹砂": {
      "cat": "灵物",
      "w": 1
    },
    "云气": {
      "cat": "灵物",
      "w": 0
    },
    "雷木": {
      "cat": "灵物",
      "w": 2
    }
  },
  "recipes": {
    "篝火": {
      "need": {
        "枯枝": 4,
        "碎石": 2
      },
      "stage": "营地",
      "time": 1
    },
    "简易棚": {
      "need": {
        "枯枝": 8,
        "松木": 4,
        "麻": 2
      },
      "stage": "营地",
      "time": 2
    },
    "木屋": {
      "need": {
        "松木": 12,
        "青石": 4,
        "麻": 4
      },
      "stage": "木屋",
      "req": "简易棚",
      "time": 3
    },
    "烤鱼": {
      "need": {
        "鱼": 1
      },
      "req": "篝火",
      "time": 1,
      "result": {
        "烤鱼": 1
      }
    },
    "烤蟹": {
      "need": {
        "蟹": 1
      },
      "req": "篝火",
      "time": 1,
      "result": {
        "烤蟹": 1
      }
    }
  },
  "edible_extra": {
    "烤鱼": {
      "cat": "食物",
      "w": 2,
      "hunger": 40,
      "thirst": -5
    },
    "烤蟹": {
      "cat": "食物",
      "w": 1,
      "hunger": 30
    }
  },
  "carry_base": 20,
  "stats_max": {
    "hunger": 100,
    "thirst": 100,
    "stamina": 100
  }
};
  if (typeof module === "object" && module.exports) module.exports = CONTENT;
  else root.GAME_CONTENT = CONTENT;
})(typeof self !== "undefined" ? self : this);
