// 无头 Chrome 实测（电脑 1280×720 / 手机 390×844 竖屏，多指触摸走 CDP）。
// 用法：先在 game-3d 目录 python3 -m http.server 8091，再 node tools/qa-3d.cjs phone|desk [端口]
// 需要 puppeteer-core（默认找 /workspace/.qa-tools/node_modules）和 /usr/bin/google-chrome。
const puppeteer = require(process.env.PUPPETEER || '/workspace/.qa-tools/node_modules/puppeteer-core');
const path = require('path');
const out = process.env.QA_OUT || path.join(__dirname, '../../qa/3d-v2/');
const mode = process.argv[2] || 'desk';
const port = process.argv[3] || '8091';
const results = [];
const check = (ok, name, extra = '') => { results.push([ok, name]); console.log((ok ? '  ✓ ' : '  ✗ ') + name + (extra ? '  ' + extra : '')); };
(async () => {
  const browser = await puppeteer.launch({ protocolTimeout: 240000, executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-proxy-server', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  const phone = mode === 'phone';
  if (phone) await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  else await page.setViewport({ width: 1280, height: 720 });
  const cdp = await page.createCDPSession();
  const url = `http://127.0.0.1:${port}/index.html`;
  await page.goto(url, { waitUntil: 'networkidle0', timeout: 120000 });
  await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle0', timeout: 120000 });
  const w = ms => new Promise(r => setTimeout(r, ms));
  const shot = n => page.screenshot({ path: out + mode + '-' + n + '.png' });
  const ev = (f, ...a) => page.evaluate(f, ...a);
  const until = async (f, t = 60000, ...a) => { try { await page.waitForFunction(f, { timeout: t, polling: 200 }, ...a); return true; } catch { return false; } };
  // 触摸：CDP 多指。touchMove 里少了哪根手指，就等于那根手指抬起
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p.x, y: p.y, id: p.id, radiusX: 8, radiusY: 8, force: 1 })) });
  const tap = async (x, y) => { await touch('touchStart', [{ x, y, id: 9 }]); await w(60); await touch('touchEnd', []); };
  const ctr = async (sel) => ev((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, l: r.left, t: r.top, r: r.right, b: r.bottom }; }, sel);
  const pos = () => ev(() => { const g = window.__game; return { x: g.player.x, z: g.player.z, yaw: g.cam.yaw, h: g.player.h, sp: g.player.speed, busy: g.player.busy }; });
  const over = (a, b) => !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t);

  await until(() => window.__game, 120000);
  const env = await ev(() => window.__game.env);
  check(env && env.missing === 0 && Object.values(env.status).every(s => s === 'ok'), '场景模型 4 个 glb 全部读到', JSON.stringify(env));
  await w(1200); await shot('01-title');
  await ev(() => document.getElementById('btnNew').click()); await w(2200); await shot('02-select');
  await ev(() => document.querySelectorAll('.card')[0].click()); await w(500);
  await ev(() => document.getElementById('btnGo').click()); await w(2500); await shot('03-intro');
  check(await until(() => window.__game.cam.mode === 'play', 150000), '开场落地后进入游玩');
  await w(2200); await shot('04-play-help');
  await ev(() => document.querySelector('[data-close="help"]').click()); await w(400);
  const joyShown = await ev(() => !document.getElementById('joy').hidden);
  if (phone) {
    check(joyShown, '手机：游玩界面显示左下摇杆');
    check(await ev(() => !document.getElementById('btnUse').hidden), '手机：显示「采」键');
    const rects = {}; for (const s of ['#joy', '#btnBag', '#btnUse', '.stats', '.topright']) rects[s] = await ctr(s);
    check(!over(rects['#joy'], rects['#btnBag']) && !over(rects['#joy'], rects['#btnUse']) && !over(rects['#joy'], rects['.stats']), '摇杆不压囊、采键、饱渴力条');
    check(rects['#joy'].b <= 844 && rects['#joy'].l >= 0, '摇杆在屏内', JSON.stringify(rects['#joy']));
    await shot('05-joystick-idle');
    const J = await ctr('.joy-base');
    let p0 = await pos();
    await touch('touchStart', [{ x: J.x, y: J.y, id: 1 }]);
    for (let i = 1; i <= 6; i++) { await touch('touchMove', [{ x: J.x, y: J.y - i * 6, id: 1 }]); await w(16); }
    for (let i = 0; i < 12; i++) { await w(100); await touch('touchMove', [{ x: J.x + (i % 2), y: J.y - 36, id: 1 }]); }
    let p1 = await pos();
    await shot('06-joystick-walk');
    const fx = Math.sin(p0.yaw), fz = Math.cos(p0.yaw);
    const fwdMove = (p1.x - p0.x) * fx + (p1.z - p0.z) * fz, sideMove = Math.abs((p1.x - p0.x) * fz - (p1.z - p0.z) * fx);
    check(fwdMove > 1.0 && sideMove < fwdMove * 0.5, '摇杆往上推：人往镜头前方走', `前进 ${fwdMove.toFixed(2)}m 侧移 ${sideMove.toFixed(2)}m`);
    check(p1.sp > 0.5 && p1.sp < 5, '推一半是走路速度', 'speed=' + p1.sp.toFixed(2));
    await touch('touchMove', [{ x: J.x, y: J.y - 90, id: 1 }]); await w(500);
    const pr = await pos();
    check(pr.sp > 5, '推满是跑', 'speed=' + pr.sp.toFixed(2));
    // 双指：左手摇杆不放，右手拖动转镜头
    const yaw0 = (await pos()).yaw; const pa = await pos();
    await touch('touchMove', [{ x: J.x, y: J.y - 40, id: 1 }]);
    await touch('touchStart', [{ x: J.x, y: J.y - 40, id: 1 }, { x: 300, y: 420, id: 2 }]);
    for (let i = 1; i <= 12; i++) { await touch('touchMove', [{ x: J.x, y: J.y - 40, id: 1 }, { x: 300 - i * 12, y: 420 + i, id: 2 }]); await w(30); }
    await shot('07-two-finger');
    const pb = await pos();
    check(Math.abs(pb.yaw - yaw0) > 0.3, '双指：右手拖动能转镜头', `yaw ${yaw0.toFixed(2)} → ${pb.yaw.toFixed(2)}`);
    check(Math.hypot(pb.x - pa.x, pb.z - pa.z) > 0.5 && pb.sp > 0.5, '双指：转镜头时摇杆照样在走', `移动 ${Math.hypot(pb.x - pa.x, pb.z - pa.z).toFixed(2)}m`);
    await touch('touchMove', [{ x: J.x, y: J.y - 40, id: 1 }]); await w(250); // 只抬起右手
    check((await ev(() => window.__game.joy.id)) !== null && (await pos()).sp > 0.5, '右手先抬起，左手摇杆还在走');
    const pr0 = await pos();
    await touch('touchMove', [{ x: J.x + 40, y: J.y, id: 1 }]); await w(900);
    const pr1 = await pos();
    const right = (pr1.x - pr0.x) * (-Math.cos(pr0.yaw)) + (pr1.z - pr0.z) * Math.sin(pr0.yaw);
    check(right > 0.5, '摇杆往右推：人往画面右边走', `右移 ${right.toFixed(2)}m`);
    await touch('touchEnd', []); await w(150);
    const s0 = await pos(); await w(600); const s1 = await pos();
    check(Math.hypot(s1.x - s0.x, s1.z - s0.z) < 0.05 && s1.sp === 0, '松手就停', `${Math.hypot(s1.x - s0.x, s1.z - s0.z).toFixed(3)}m`);
    check(await ev(() => window.__game.joy.mag === 0 && window.__game.joy.id === null), '摇杆复位');
    await ev(() => { const g = window.__game; g.player.x = 6; g.player.z = 20; g.player.h = Math.PI * 0.85; g.cam.yaw = g.player.h; g.state().time = 0.4; });
    await w(1500); await shot('08-beach');
    await ev(() => { const g = window.__game; const ns = g.nodes.nodes.filter(n => n.alive && n.type === '枯枝'); const n = ns[0]; g.player.x = n.x + 1.0; g.player.z = n.z + 0.6; g.player.h = Math.atan2(n.x - g.player.x, n.z - g.player.z); g.cam.yaw = g.player.h; });
    await w(500);
    check(await ev(() => document.getElementById('btnUse').classList.contains('ready')), '走近采集物，「采」键亮起', await ev(() => document.getElementById('btnUse').textContent));
    await shot('09-use-ready');
    const U = await ctr('#btnUse'); const inv0 = await ev(() => window.__game.state().inv['枯枝'] || 0);
    await tap(U.x, U.y);
    check(await until(() => window.__game.player.busy > 0, 5000), '按「采」键开始采');
    await w(300); await shot('10-gathering');
    check(await until((n) => (window.__game.state().inv['枯枝'] || 0) > n, 8000, inv0), '采到了枯枝');
    await w(300);
    const t0 = await pos(); await tap(195, 330); await w(1500); const t1 = await pos();
    check(Math.hypot(t1.x - t0.x, t1.z - t0.z) > 0.8, '点地面仍然能走过去', `${Math.hypot(t1.x - t0.x, t1.z - t0.z).toFixed(2)}m`);
  } else {
    check(!joyShown, '电脑：不显示摇杆');
    check(await ev(() => document.getElementById('btnUse').hidden), '电脑：不显示「采」键');
    await page.mouse.move(640, 360);
    // 软件渲染很慢，按「走够了没有」判断，不按固定时间
    const p0 = await pos();
    await page.keyboard.down('KeyW'); await until((a) => Math.hypot(window.__game.player.x - a.x, window.__game.player.z - a.z) > 2, 30000, p0); await page.keyboard.up('KeyW'); await w(300);
    const p1 = await pos();
    const fdot = (p1.x - p0.x) * Math.sin(p0.h) + (p1.z - p0.z) * Math.cos(p0.h);
    check(fdot > 1.8, 'W 键往前走（朝人面向的方向）', fdot.toFixed(2) + 'm');
    await w(400); const pst = await pos(); await w(500); const pst2 = await pos();
    check(Math.hypot(pst2.x - pst.x, pst2.z - pst.z) < 0.05, '松开 W 就停');
    await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW'); await w(600); const pr = await pos(); await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
    check(pr.sp > 5, 'Shift+W 跑', 'speed=' + pr.sp.toFixed(2));
    const h0 = (await pos()).h;
    await page.keyboard.down('KeyA'); await until((h) => Math.abs(window.__game.player.h - h) > 0.6, 30000, h0); await page.keyboard.up('KeyA'); const pa = await pos();
    check(pa.h - h0 > 0.5, 'A 键转身（向左）', (pa.h - h0).toFixed(2));
    const y0 = (await pos()).yaw;
    await page.mouse.move(700, 400); await page.mouse.down(); for (let i = 1; i <= 10; i++) { await page.mouse.move(700 - i * 20, 400); await w(20); } await page.mouse.up();
    check(Math.abs((await pos()).yaw - y0) > 0.4, '鼠标拖动转视角');
    await ev(() => { const g = window.__game; g.player.x = 6; g.player.z = 20; g.player.h = Math.PI * 0.85; g.cam.yaw = g.player.h; g.cam.manual = 0; g.state().time = 0.4; });
    await w(1500); await shot('05-beach');
    await ev(() => { const g = window.__game; const ns = g.nodes.nodes.filter(n => n.alive && n.type === '枯枝'); g.goGather(ns[0]); });
    check(await until(() => window.__game.player.busy > 0, 30000), '点采集物会走过去采'); await w(300); await shot('06-gathering');
    check(await until(() => (window.__game.state().inv['枯枝'] || 0) > 0, 30000), '采到了枯枝');
  }
  // 砍树
  await ev(() => { const g = window.__game; const n = g.nodes.nodes.find(n => n.type === '松木' && n.alive); g.player.x = n.x + 2.2; g.player.z = n.z + 2.2; g.player.h = Math.atan2(-1, -1); g.cam.yaw = g.player.h; g.goGather(n); });
  check(await until(() => window.__game.player.busy > 0, 30000), '走到松树下开砍'); await w(700); await shot('11-chop');
  check(await until(() => (window.__game.state().inv['松木'] || 0) > 0, 30000), '砍到松木'); await w(900); await shot('12-treefell');
  check(await ev(() => { const n = window.__game.nodes.nodes.find(n => n.type === '松木' && !n.alive); return !!n && n.tree.userData.stump.visible && !n.tree.userData.top.visible; }), '树倒后只剩树桩');
  // 生火
  await ev(() => { const g = window.__game; const s = g.state(); s.inv['枯枝'] = 5; s.inv['碎石'] = 3; s.inv['蟹'] = 1; g.player.x = g.world.camp.x + 3; g.player.z = g.world.camp.z + 2.5; g.player.task = { camp: true }; });
  check(await until(() => window.__game.world.camp.lit, 30000), '营地生起篝火');
  await ev(() => { const g = window.__game; g.player.x = g.world.camp.x + 2.4; g.player.z = g.world.camp.z + 0.4; g.player.h = Math.atan2(-2.4, -0.4); g.cam.yaw = g.player.h + 0.55; g.cam.manual = 30; });
  await w(1500); await shot('13-campfire');
  if (phone) {
    const rr = await ev(() => { const q = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, hid: document.querySelector(s).hidden }; }; return { joy: q('#joy'), a1: q('#btnAct'), a2: q('#btnAct2'), use: q('#btnUse'), bag: q('#btnBag') }; });
    check(!rr.a1.hid && !over(rr.joy, rr.a1) && (rr.a2.hid || !over(rr.joy, rr.a2)) && !over(rr.a1, rr.use) && !over(rr.a1, rr.bag), '营地按钮不压摇杆、不压采/囊', JSON.stringify([rr.joy, rr.a1, rr.a2]));
  }
  await ev(() => { window.__game.cam.manual = 0; });
  // 林缘
  await ev(() => { const g = window.__game; g.player.x = 2; g.player.z = -14; g.player.h = Math.PI; g.cam.yaw = Math.PI; g.cam.manual = 0; g.moveTo({ x: 0, z: -30 }, true); });
  await w(3000); await shot('14-forest');
  check(await ev(() => document.getElementById('zoneTag').textContent === '林缘'), '走进林缘');
  await ev(() => { const g = window.__game; g.player.x = 1; g.player.z = 24; g.player.h = 0; g.cam.yaw = 0; g.cam.manual = 0; });
  await w(1800); await shot('15-look-inland');
  await ev(() => { const g = window.__game; g.player.x = -2; g.player.z = 26; g.player.h = Math.PI * 0.92; g.cam.yaw = g.player.h; g.cam.manual = 0; });
  await w(1800); await shot('16-look-sea');
  await ev(() => { const g = window.__game; g.state().time = 0.77; g.player.x = g.world.camp.x + 2; g.player.z = g.world.camp.z + 2.5; g.player.h = Math.atan2(-2, -2.5); g.cam.yaw = g.player.h; });
  await w(2200); await shot('17-dusk');
  await ev(() => { window.__game.state().time = 0.45; });
  if (phone) { const B = await ctr('#btnBag'); await tap(B.x, B.y); } else await page.keyboard.press('KeyB');
  await w(700);
  check(await ev(() => !document.getElementById('bag').hidden), '打开行囊'); await shot('18-bag');
  const info = await ev(() => { const r = window.__game.renderer.info.render; return { calls: r.calls, tris: r.triangles, q: window.__game.quality, inst: window.__game.world.stats, pines: window.__game.world.pineCount, grass: window.__game.world.grassCount }; });
  console.log('render', JSON.stringify(info));
  const bad = errs.filter(e => !/GPU stall|swiftshader|WebGL|Automatic fallback/i.test(e));
  check(bad.length === 0, '控制台无报错', bad.slice(0, 8).join(' | '));
  const fails = results.filter(r => !r[0]).length;
  console.log(`\n${mode}: ${results.length - fails} 项通过，${fails} 项失败`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})();
