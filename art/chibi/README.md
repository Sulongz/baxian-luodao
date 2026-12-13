# 卡通风仙人模型（2026-11-23 起的正式方向）

## 为什么改成卡通风
- 原来用 AI 生成的写实模型（art/models-src、吕洞宾 Mesh2Motion 版）贴图碎成几千块、颜色发灰、脸是糊的，
  而且和卡通风的小岛不搭。用户看了说“太丑”，决定八位仙人全部用 Blender 从零重做成卡通小人。
- 好处：纯色无贴图、文件约 1.3MB、手机跑得动；骨架和身体一起设计，衣服不会被扯坏；改颜色只改几个数。

## 怎么生成
在项目根目录 `baxian-luodao` 下：

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/build_chibi.py -- lvdongbin art/chibi/lvdongbin.glb
cp art/chibi/lvdongbin.glb game-3d/assets/models/lvdongbin.glb
```

然后把 `game-3d/assets/models/models.json` 里这个角色的 `v` 加一（让玩家浏览器换掉缓存的旧模型）。

检查效果：
- `tools/blender/preview_turntable.py -- <glb> <png> [动作名] [0-1]`：四个角度的静态图。
- `tools/blender/preview_anims.py -- <glb> <png>`：每个动作 5 帧的总览。

## 关键约定
- 骨架和动作来自 `art/skeleton-src/lvdongbin-mesh2motion.glb`（原始写实版，66 根骨头）。
  **脚本只从这里读骨架**，不要改成读游戏里的成品，否则骨架会被重复缩放。
- 约 2.5 头身，T 字站姿，面朝 -Y（导出后朝 +Z）。比例常数在 `build_chibi.py` 开头。
- 去掉了游戏用不上的砸地动作；跑步时腰和头的前倾减到 45%，免得大头把脸埋下去。
- 每个角色的颜色和法器写在 `build_chibi.py` 的 `CHARS` 里。

## 进度
- [x] 吕洞宾
- [ ] 韩湘子、汉钟离、何仙姑、蓝采和、铁拐李、张果老、曹国舅（发型、帽子、法器各不同，需要分别加部件）

## 线上地址
- https://66.huiting.cc/ （2026-11-24 起）。Cloudflare 解析 66 → 154.12.60.227（仅 DNS），服务器 Caddy 静态站，文件在 /srv/baxian-luodao/site。
- 以后更新：`bash tools/deploy.sh`（先跑自检、打包、上传、检查地址）。
