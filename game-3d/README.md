# 八仙落岛 · 立体试玩版（game-3d）

Three.js 做的 3D 版：一整座大岛，不切场景、不用解锁。南边海滩开局，往北是林缘 → 溪谷 → 密林，东边礁石岸，中间一座大山（山脚、山洞、山腰）。
能选八仙、走遍全岛、采集 16 种物资，在海滩营地生篝火 → 搭简易棚 → 盖木屋（通关），最后还能点亮仙灯（彩蛋）。
二维版在 `../game/`，没动过。

## 本地打开

需要联网（Three.js r170 走 jsdelivr CDN），用任意静态服务器打开本目录：

```bash
cd game-3d
python3 -m http.server 8091
# 浏览器打开 http://127.0.0.1:8091/
```

不能直接双击 index.html（ES 模块和贴图需要 http）。

## 操作

| | 电脑 | 手机 |
|---|---|---|
| 走路 | W/S 前后，A/D 转身（方向键同理）；Shift 跑；也可点地面 | **左下摇杆**：往哪推往哪走（相对镜头），推到底是跑，松手就停；也可点地面走过去 |
| 看四周 | 按住鼠标拖动；滚轮拉近拉远 | 右手在画面上拖动，可以和左手摇杆同时用 |
| 采集 | 点发光的东西；E 或空格采最近的 | 走近后右下「采」键亮起（会变成 拾/砍/摘/火 等），按一下；也可直接点发光的东西 |
| 行囊 | B / Tab；Esc 关闭 | 右下角「囊」 |
| 地图 | 点右上角小地图，或按 M | 点右上角小地图 |
| 盖房 | 走到营地旁木桩围的空地，点它或按 E | 走近后「采」键变成「盖」，按一下 |

- 摇杆只在触屏设备显示（`pointer: coarse`）；电脑上第一次用手指点屏幕也会打开。电脑键鼠不显示摇杆。
- 有摇杆时取消「按住地面一直跟着走」，免得和右手拖镜头打架；单点地面走过去照常。
- 镜头放手后会自己转回背后；用摇杆往前推时镜头跟到背后，横推/后拉时镜头先不动。
- 身后有树时镜头会自动拉近，离镜头 2.8 米以内的树叶不画；挡在人和镜头之间的树叶、树干、洞顶做成镂空，看得见人。山洞里镜头自动拉近压低。
- 小地图只画玩家位置和朝向；点开大地图能看到每个区在哪个方向、远不远。点一个区只会立起金色光柱和屏幕上方的指路箭头，**不会瞬移**。
- 左上角目标栏一直写着下一步：生篝火 → 盖简易棚 → 盖木屋，缺什么、去哪儿找。建筑材料可以分几次放到工地上（背包装不下也不怕）。

## 自检

```bash
node test-3d.js                 # 语法、资源、场景 glb（合法/体积/面数/部件齐全/有备用网格）、摇杆数学、玩法逻辑、地形可走、动画名容错
node tools/qa-3d.cjs phone      # 无头 Chrome 手机竖屏 390×844 实测：摇杆走/停/跑/双指转镜头/采键/砍树/生火/林缘/行囊
node tools/qa-3d.cjs desk       # 电脑 1280×720：无摇杆、WASD、Shift 跑、鼠标转视角……
```
node tools/qa-tour.cjs desk      # v3：整岛巡游截图（各区、盖棚、木屋、胜利、地图、背包）+ 吕洞宾模型实测（加载/背面/脚贴地/走跑切换）
node tools/qa-tour.cjs phone     # v3 手机：各区、摇杆、小地图不压摇杆
```
实测脚本要先开本地服务器（8091），截图存到 `../qa/3d-v3/`（旧版 qa-3d.cjs 存 `../qa/3d-v2/`）。

## 发布

```bash
tools/make-dist.sh dist          # 拷一份到 dist/：只带 models.json 登记的人物 glb（lvdongbin.glb），不带没登记的旧文件 lv-dongbin.glb
```

## 场景模型（原创）

海滩和林缘的树、草、石头、残船都是自己程序建模 + Python 手绘贴图做的 glb，没有用任何现成游戏素材：

| 文件 | 内容 | 体积 |
|---|---|---|
| `assets/models/env/trees.glb` | 3 种松（层叠高松 / 海边伞形黑松 / 小松）、树桩、棕榈 | 约 0.65 MB |
| `assets/models/env/plants.glb` | 2 种灌木、2 种草丛（一种带小野花）、蕨 | 约 0.25 MB |
| `assets/models/env/rocks.glb` | 3 种礁石 + 长苔藓的林中石、碎石堆、营火石圈 | 约 0.25 MB |
| `assets/models/env/props.glb` | 搁浅木船残骸（带木箱、缆绳）、2 种漂木、篝火柴堆、枯枝 | 约 0.15 MB |

- 重新生成：`cd tools && python3 gen-env-models.py`（模型）、`python3 gen-ground.py`（地面彩色贴图 sand_c / grass_c / litter_c）。
- 加载：`js/env.js` 开局先读这 4 个文件；哪个读不到就用程序拼的备用网格补上（锯齿多层松冠、凹凸石头），不会白屏。
- 用法：同一种模型做实例化，按 24 米分块，看不见的块整块跳过（含阴影）；画质三档调草量、松树数量、阴影。
- 叶子、草是镂空贴图卡片，跟风摆动；砍树倒下留树桩、采集点发光圈都接在新模型上。

## 换成正式人物模型（.glb）

人物现在是分部件几何体占位。正式模型流程：2D 立绘 → T 字姿势图 → 图转 3D → 自动绑骨 + 动画 → 导出 `.glb`。

1. 把文件放到 `assets/models/<角色id>.glb`。id 对照：
   吕洞宾 `lvdongbin`、铁拐李 `tieguaili`、汉钟离 `hanzhongli`、张果老 `zhangguolao`、
   何仙姑 `hexiangu`、蓝采和 `lancaihe`、韩湘子 `hanxiangzi`、曹国舅 `caoguojiu`。
2. 在 `assets/models/models.json` 登记（没登记的不会去请求，避免 404）：
   ```json
   { "lvdongbin": { "file": "lvdongbin.glb", "rotateY": 0 } }
   ```
   模型应面朝 +Z（glTF 惯例）；朝向不对就填 `rotateY`（弧度，比如 `3.1416`）。
3. 动画名自动认：`idle / walk / run / jump`，大小写和 `Armature|`、`mixamo.com|`、`CharacterArmature|`、`_Loop` 等前后缀都能容错
   （也认 `Walking`、`Jog`、`Idle_Loop` 等）。可选 `pick`/`gather`（采集）、`chop`（砍树，优先 `Chop_Tree`，没有才退到 swing/attack 一类）。
   按移动速度切换并 crossFade 0.25 秒；没有 run 就用 walk 加速。
4. 自动缩放到统一身高（约 1.85 米，各人略有差别）、脚贴地、水平居中。
5. 文件坏了、加载失败、没登记：自动回退占位人物，游戏照常玩。
6. 吕洞宾已登记：`lvdongbin.glb`（5.2 MB，66 根骨骼；Idle_A / Walk / Run_Anime / Jump_2 / PickUp_Table / Chop_Tree）。选到谁才下载谁的模型。
7. 建议：单个 glb ≤ 2 MB，贴图 1024 以内（用 WebP 或 KTX2 更好），骨骼 ≤ 60 根，面数 ≤ 15k，手机才流畅。

## 文件

- `index.html`、`css/style.css`
- `js/main.js` 入口、主循环、镜头、操作、流程
- `js/world.js` 地形网格（沙/草/林下落叶/岩石混合、小路、湿地）、海、溪/潭/潮水坑、天空云星月、光照、按区撒的植被（glb 实例化 + 分块剔除）、礁石、山洞、营地、简易棚/木屋/仙灯、萤火虫、日夜和各区气氛
- `js/minimap.js` 小地图/大地图（纯函数可测 + 画图）
- `assets/models/env/world.glb` 原创：洞顶、礁石、阔叶树、雷击木、简易棚、国风木屋（`tools/gen-env-models.py world.glb` 重生成）
- `tools/make-dist.sh` 发布打包；`tools/qa-tour.cjs` v3 巡游截图
- `js/env.js` 场景 glb 加载、备用网格、风摆；`js/envlist.js` 部件清单；`js/joymath.js` 摇杆数学
- `js/terrain.js` 解析式高度场（建网格、贴地、可走判定、水位、区域划分、小路共用）
- `js/character.js` 占位人物骨架与动画（八人换装）
- `js/avatar.js` glb 加载与 AnimationMixer；`js/clipnames.js` 动画名匹配
- `js/nodes.js` 采集点（随机刷新、发光、采后再长）
- `js/logic.js` 纯玩法逻辑（可在 Node 里测）
- `js/audio.js` Web Audio 合成音效
- `assets/tex/*.webp` 程序生成的可平铺细节纹理（`tools/gen-textures.py` 可重生成）
- `test-3d.js` 自检
