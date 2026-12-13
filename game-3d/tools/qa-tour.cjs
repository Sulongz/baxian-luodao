// v3 整岛巡游截图 + 吕洞宾模型实测（无头 Chrome，软件渲染）。
// 用法：在 game-3d 目录 python3 -m http.server 8091，再 node tools/qa-tour.cjs desk|phone [端口]
// 截图存到 ../qa/3d-v3/
const puppeteer = require(process.env.PUPPETEER || '/workspace/.qa-tools/node_modules/puppeteer-core');
const path = require('path');
const out = process.env.QA_OUT || path.join(__dirname, '../../qa/3d-v3/');
const mode = process.argv[2] || 'desk';
const port = process.argv[3] || '8091';
const phone = mode === 'phone';
const results = [];
const check = (ok, name, extra = '') => { results.push([ok, name]); console.log((ok ? '  ✓ ' : '  ✗ ') + name + (extra ? '  ' + extra : '')); };
(async () => {
  const browser = await puppeteer.launch({ protocolTimeout: 600000, executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-proxy-server', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ': ' + m.text()); });
  if (phone) await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  else await page.setViewport({ width: 1280, height: 720 });
  const url = `http://127.0.0.1:${port}/index.html`;
  await page.goto(url, { waitUntil: 'networkidle0', timeout: 180000 });
  await page.evaluate((q) => { localStorage.clear(); localStorage.setItem('baxian-luodao-3d-quality', q); }, process.env.QA_Q || 'medium');
  await page.reload({ waitUntil: 'networkidle0', timeout: 180000 });
  const w = ms => new Promise(r => setTimeout(r, ms));
  const pre = phone ? 'phone-' : '';
  const shot = n => page.screenshot({ path: out + pre + n + '.png' });
  const ev = (f, ...a) => page.evaluate(f, ...a);
  const until = async (f, t = 60000, ...a) => { try { await page.waitForFunction(f, { timeout: t, polling: 250 }, ...a); return true; } catch { return false; } };
  const frames = async (n = 6) => { const f0 = await ev(() => window.__frames || 0); await until((a, b) => (window.__frames || 0) >= a + b, 90000, f0, n); };
  await until(() => window.__game, 180000);
  await ev(() => { const r = () => { window.__frames = (window.__frames || 0) + 1; requestAnimationFrame(r); }; r(); });
  const env = await ev(() => window.__game.env);
  check(env && env.missing === 0 && Object.values(env.status).every(s => s === 'ok'), '场景模型 glb 全部读到', JSON.stringify(env));
  await w(1500); await frames(4); await shot('title');
  await ev(() => document.getElementById('btnNew').click()); await w(1200);
  await ev(() => document.querySelectorAll('.card')[0].click());
  const loaded = await until(() => !!window.__game.player.char?.model, 120000);
  check(loaded, '选吕洞宾：绑骨模型 lvdongbin.glb 加载成功');
  await frames(8); await shot(phone ? 'select' : 'char-lvdongbin-select');
  if (!phone) await shot('select');
  const clips = await ev(() => { const m = window.__game.player.char.model; return m ? Object.fromEntries(Object.entries(m.actions).map(([k, a]) => [k, a.getClip().name])) : null; });
  check(clips && clips.chop === 'Chop_Tree', '砍树动作用 Chop_Tree', JSON.stringify(clips));
  await ev(() => document.getElementById('btnGo').click());
  await w(1500); await frames(4); await shot('intro');
  await w(2500); await ev(() => window.__game.skipIntro()); await frames(2); await ev(() => window.__game.skipIntro());
  check(await until(() => window.__game.cam.mode === 'play', 200000), '开场落地后进入游玩');
  await w(1200);
  await ev(() => { document.querySelector('[data-close="help"]').click(); });
  // 背面朝镜头、脚贴地（等落地动作放完、回到站立）
  await until(() => window.__game.player.char.model.current === 'idle' && !window.__game.player.char.action, 60000); await frames(3);
  const g0 = await ev(() => {
    const g = window.__game, T = g.THREE, c = g.player.char, root = c.root; root.updateMatrixWorld(true);
    let minY = Infinity; const box = new T.Box3();
    root.traverse((o) => { if (o.isSkinnedMesh) { o.computeBoundingBox(); box.copy(o.boundingBox).applyMatrix4(o.matrixWorld); minY = Math.min(minY, box.min.y); } });
    const camDir = new T.Vector3(); g.renderer && 0; return { minY, py: g.player.y, h: g.player.h, yaw: g.cam.yaw, rot: c.model.holder.rotation.y };
  });
  check(Math.abs(g0.minY - g0.py) < 0.12, '脚贴地（模型最低点和地面差 < 12cm）', `差 ${(g0.minY - g0.py).toFixed(3)}m`);
  await frames(6); await shot('char-lvdongbin-back');
  // 走 → 跑
  if (!phone) {
    await page.keyboard.down('KeyW'); await until(() => window.__game.player.char.model.current === 'walk', 20000);
    const cw = await ev(() => window.__game.player.char.model.current); check(cw === 'walk', '按 W：走路动画', cw);
    await frames(3); await shot('char-lvdongbin-walk');
    await page.keyboard.down('ShiftLeft'); await until(() => window.__game.player.char.model.current === 'run', 20000);
    const cr = await ev(() => window.__game.player.char.model.current); check(cr === 'run', 'Shift+W：跑步动画', cr);
    await frames(3); await shot('char-lvdongbin-run');
    await page.keyboard.up('ShiftLeft'); await until(() => window.__game.player.char.model.current === 'walk', 20000);
    check((await ev(() => window.__game.player.char.model.current)) === 'walk', '松开 Shift 回到走路');
    await page.keyboard.up('KeyW'); await until(() => window.__game.player.char.model.current === 'idle', 20000);
    check((await ev(() => window.__game.player.char.model.current)) === 'idle', '松开 W 回到站立');
    // 背面：镜头在人背后时，模型正面（+Z 朝向 player.h）背对镜头
    const back = await ev(() => { const g = window.__game, T = g.THREE; const cam = g.cam.pos; const f = new T.Vector3(Math.sin(g.player.h), 0, Math.cos(g.player.h)); const toCam = new T.Vector3(cam.x - g.player.x, 0, cam.z - g.player.z).normalize(); return f.dot(toCam); });
    check(back < -0.5, '第三人称：人物面朝前、背对镜头', 'dot=' + back.toFixed(2));
  }
  // 巡游：把人放到各区落脚点，镜头对着有看头的方向
  const place = (x, z, h, t = 0.42, pitch) => ev((a) => { const g = window.__game; g.player.x = a.x; g.player.z = a.z; g.player.h = a.h; g.cam.yaw = a.h; g.cam.manual = 3; if (a.pitch) g.cam.pitch = a.pitch; g.state().time = a.t; g.player.target = null; g.player.task = null; }, { x, z, h, t, pitch });
  const stops = phone ? [
    ['beach', 2, 18, Math.PI * 0.9], ['valley', -5, -29, Math.PI + 0.25], ['dense-forest', -28, -72, Math.PI * 0.9], ['reef', 60, 8, Math.PI * 0.6],
  ] : [
    ['beach', 2, 18, Math.PI * 0.85], ['forest-edge', 2, -6, Math.PI], ['valley', -5, -29, Math.PI + 0.25], ['valley-pond', -50, -38, -Math.PI / 2],
    ['dense-forest', -28, -72, Math.PI * 0.95], ['reef', 60, 8, Math.PI * 0.55], ['foot-cave', -6, -52, Math.PI * 0.8], ['cave-inside', 4.5, -59.8, Math.PI * 0.7],
    ['mountainside', 34, -54, Math.PI * 0.95], ['mountain-view', 40, -66, 0.3],
  ];
  for (const [name, x, z, h] of stops) {
    await place(x, z, h); await w(800); await frames(10);
    const zone = await ev(() => document.getElementById('zoneTag').textContent);
    console.log('   ', name, zone);
    await shot('zone-' + name);
  }
  // 地图、背包
  await place(2, 18, Math.PI); await frames(6);
  await ev(() => window.__game.openBigMap()); await w(600); await frames(3); await shot('bigmap');
  await ev(() => window.__game.setTarget('溪谷')); await w(400); await shot('bigmap-target');
  await ev(() => document.querySelector('[data-close="bigmap"]').click()); await frames(6); await shot('target-arrow');
  const tp = await ev(() => ({ x: window.__game.player.x, z: window.__game.player.z }));
  check(Math.hypot(tp.x - 2, tp.z - 18) < 0.5, '点地图只标目标，不瞬移');
  await ev(() => { const s = window.__game.state(); Object.assign(s.inv, { 枯枝: 3, 碎石: 2, 松木: 3, 青石: 2, 野果: 2, 清泉: 1, 蟹: 1, 鱼: 1, 麻: 2, 铁: 1, 玉石: 1, 蘑菇: 2 }); window.__game.openBag(); });
  await w(500); await shot('bag');
  await ev(() => document.querySelector('[data-close="bag"]').click());
  // 盖房：篝火 → 简易棚 → 木屋
  await ev(() => { const g = window.__game, s = g.state(); s.inv = { 枯枝: 20, 碎石: 4, 松木: 14, 麻: 6, 青石: 4, 铁: 2 }; });
  await place(-1, 18, Math.PI * 1.05);
  await ev(() => { const g = window.__game; g.player.task = { camp: true }; });
  await until(() => window.__game.state().built['篝火'], 30000);
  check(await ev(() => !!window.__game.state().built['篝火']), '篝火生起来了');
  await place(-6, 22, Math.PI * 1.2, 0.85); await w(500); await frames(12); await shot('camp-fire-night');
  await place(-4, 21, Math.PI * 1.15);
  await ev(() => window.__game.siteAction('简易棚', true)); await w(500); await frames(30);
  check(await ev(() => !!window.__game.state().built['简易棚']), '简易棚盖好了（3D 里出现）');
  await place(-7, 24, Math.PI * 1.15); await frames(8); await shot('build-shed');
  await ev(() => window.__game.siteAction('木屋', true));
  check(await ev(() => !!window.__game.state().built['木屋']), '木屋盖好了');
  await w(1800); await frames(10); await shot('victory');
  await ev(() => document.getElementById('btnVicOk').click()); await w(600);
  await place(-11, 21, Math.PI * 1.2, 0.42, 0.3); await frames(30); await shot('build-cabin');
  await place(-11, 21, Math.PI * 1.2, 0.86, 0.3); await frames(12); await shot('build-cabin-night');
  if (phone) {
    await place(2, 18, Math.PI); await frames(6); await shot('joystick');
    const rects = await ev(() => Object.fromEntries(['#joy', '#miniWrap', '#goal', '#btnBag', '#btnUse', '.stats'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [s, { l: r.left, t: r.top, r: r.right, b: r.bottom }]; })));
    const over = (a, b) => !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t);
    check(!over(rects['#miniWrap'], rects['#joy']) && !over(rects['#miniWrap'], rects['#goal']) && !over(rects['#miniWrap'], rects['.stats']) && !over(rects['#goal'], rects['#joy']), '手机：小地图、目标栏不压摇杆和饱渴条', JSON.stringify(rects));
    check(rects['#miniWrap'].b < 844 * 0.3 && rects['#miniWrap'].l > 390 * 0.55, '手机：小地图在右上角，不挡人物');
  }
  const fps = await ev(() => window.__fps);
  console.log('   fps(软件渲染)=', fps, 'tree/grass', await ev(() => [window.__game.world.treeCount, window.__game.world.grassCount, window.__game.world.stats.chunks]));
  check(errs.length === 0, '没有页面报错', errs.slice(0, 5).join(' | '));
  const bad = results.filter(r => !r[0]).length;
  console.log(`\n${results.length - bad} 项通过，${bad} 项失败`);
  await browser.close();
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
