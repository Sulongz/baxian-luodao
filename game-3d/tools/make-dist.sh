#!/usr/bin/env bash
# 打发布包：把 game-3d 拷到 dist/（或第一个参数），只带 models.json 登记过的人物模型。
# 没登记的人物 glb（比如 20MB 的旧文件 lv-dongbin.glb）不带；自带本地 vendor/three。
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-dist}"
rm -rf "$OUT"; mkdir -p "$OUT/assets/models"
cp index.html "$OUT/"; cp -r js css vendor "$OUT/"
for d in assets/*; do [ "$d" = assets/models ] || cp -r "$d" "$OUT/assets/"; done
for d in assets/models/*; do [ -d "$d" ] && cp -r "$d" "$OUT/assets/models/"; done
cp assets/models/models.json "$OUT/assets/models/"
node -e '
const m = require("./assets/models/models.json");
for (const [id, e] of Object.entries(m)) console.log(typeof e === "string" ? e : (e.file || id + ".glb"));
' | while read -r f; do [ -f "assets/models/$f" ] && cp "assets/models/$f" "$OUT/assets/models/"; done
du -sh "$OUT"; ls "$OUT/assets/models"
