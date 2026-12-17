# 八仙落岛（baxian-luodao）工程约定

## 1. 版本底座与绝对红线
- **唯一权威主干**：`https://github.com/Sulongz/baxian-luodao`（`main` 分支）。
- **孩子的主线剧情与核心玩法不可改动**：
  - 开局即执纯阳神剑与专属法宝（`isTreasureUnlocked` 恒为 `true`）；
  - 三元圆满（饱腹/水分/体力全满）→ 东岸战「二郎神 · 杨戬」→ 破全岛 7 处封印解救其余七仙 → 南岸码头合造「大仙舟」→ 扬帆渡海击溃 3 批海盗抵天庭；
  - 保留全部 10 区（含桃林、竹海）、8 位 Q 版仙人模型、6 种 PBR 动物、红栏拱桥（`BRIDGE`）、桃林凉亭（`PAVILION`）、古风地标与配乐。
- **禁止未经确认推送或上线**：改动先在本机通过 `node test-3d.js` 与真机浏览器核验，由用户和孩子试玩满意后再 `git push` 或运行 `tools/deploy.sh`。

## 2. 渲染与模块架构要点
- **Three.js 本地自托管**：`game-3d/vendor/three/` 内置 r170 核心及 14 个 addons（`index.html` importmap 指向 `./vendor/three/`，不依赖外网 CDN）；`game-3d/tools/make-dist.sh` 打包时必须同步携带 `vendor/` 及 `assets/models/` 下所有子目录（`env`、`animals`、`landmarks`、`boss`、`props_hq`）。
- **蓬莱青绿山水远景（`js/environment-effects.js`）**：
  - 所有自定义 `ShaderMaterial` 使用 `DIRECT_OUTPUT` 宏区分后处理线性管线（`medium`/`high` 走 `EffectComposer` + `OutputPass`）与直出管线（`fast`/`low`），防止双重色调映射导致远景泛白。
  - 南岸两座海上仙崖留出宽阔海门（`x ∈ [-45, 50], z ∈ [36, 235]`），确保大仙舟与三批海盗战航道无穿模。
  - `world.seascape` 严禁随帧自转。
- **画面细节规范（`js/world.js` / `js/atmosphere.js` / `js/nodes.js` / `js/terrain.js`）**：
  - 镜头遮挡使用 4×4 Bayer 有序抖动（`orderedDither`），且所有树干关闭遮挡挖洞（`occ: false`），仅树叶与山洞顶启用。
  - 太阳阴影经 `snapShadow` 对齐纹素网格防移动闪烁；`playerRimLight` 随角色在密林/山洞/夜间补轮廓光。
  - 红栏拱桥 `bridgeHeightAt` 严格对齐 `bridge.glb` 缩放后的实际踏面高度（中心顶 `+1.28m`），且 `clearing()` 与溪岸芦苇清空桥周 `6.4–6.6m` 防穿模。
  - 丁达尔光柱使用菲涅尔柔边 + 上下渐隐 Shader，避免几何圆锥硬边。
  - 采集地面光圈（鱼除外）经 `alignToSlope` 按地形法线贴合坡面。
- **体验底座（`js/navigation.js` / `js/storage.js` / `js/logic.js`）**：
  - 点地与点目标走 A* 避障寻路（`createNavigator`），兼容 `BRIDGE` 踏面与 `CAVE` 入口，进入海战时自动清空航点与坐姿下沉。
  - 存档走双份校验存储（`createStorage`：`SAVE_KEY` + `BACKUP_KEY`），主档损坏自动回退备份。
  - 汉钟离 `fire_craft` 生篝火省材料且烤食双份产出；支持篝火一键全烤（`craftAll`）、有棚/木屋时「睡到天亮」（`sleepToDawn`），以及饿渴归零静止时的持续耗力晕倒逻辑。

## 3. 验证命令
```bash
cd game-3d && node test-3d.js
bash game-3d/tools/make-dist.sh /tmp/baxian-dist-check && rm -rf /tmp/baxian-dist-check
python3 tools/dev_server.py 8091
```

## 4. 写实角色资产储备（尚未替换游戏内 Q 版）
- `art/realistic-v2/` 保存吕洞宾写实束袖 T-Pose 四视图、独立纯阳剑二视图与海滩营地主视觉基准图，待后续单走 3D 白模盲审与绑骨流程后再决定是否接入。
