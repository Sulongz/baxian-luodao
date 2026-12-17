#!/usr/bin/env bash
# 把立体版发布到 https://66.huiting.cc
# 用法：在任何目录运行  DEPLOY_KEY='C:\Users\Administrator\.ssh\baxian_deploy' bash <项目>/tools/deploy.sh
# （Windows 上需用 WSL 或 Git Bash + rsync 运行）
# 做了什么：用 game-3d/tools/make-dist.sh 打包（只带登记过的模型），再 rsync 到受限发布账号（服务器自动锁到游戏目录）。
# 换了人物模型记得先把 game-3d/assets/models/models.json 里对应的 v 加一。
set -euo pipefail
cd "$(dirname "$0")/.."
SERVER="${DEPLOY_SERVER:-baxian-deploy@154.12.60.227}"
if [ -n "${DEPLOY_KEY:-}" ]; then
  KEY="$DEPLOY_KEY"
elif [ -f "$HOME/.ssh/baxian_deploy" ]; then
  KEY="$HOME/.ssh/baxian_deploy"
else
  KEY="$HOME/.ssh/huiting_ed25519"
fi
SSH="ssh -i $KEY -o IdentitiesOnly=yes -o BatchMode=yes"
(cd game-3d && node test-3d.js | tail -1)
bash game-3d/tools/make-dist.sh dist >/dev/null
rsync -rlptz --delete --chmod=Da+rx,Fa+r -e "$SSH" game-3d/dist/ "$SERVER:"
code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 15 https://66.huiting.cc/)
echo "已发布：https://66.huiting.cc/ （HTTP ${code}）"
