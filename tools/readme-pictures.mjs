/**
 * Takes the pictures in README.md, in the game itself, and saves them to docs/readme.
 * Needs the dev server (npm run dev) and Chrome.
 *
 *   node tools/readme-pictures.mjs hero vehicles menus operators gameplay     any of these, or all
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs', 'readme');
const PARTS = ['hero', 'vehicles', 'menus', 'operators', 'gameplay'];
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : PARTS;
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const desk = await browser.newPage(); // where pictures are cut and saved
const uri = (buf, type) => `data:image/${type};base64,${buf.toString('base64')}`;

/** items: [picture, sx, sy, sw, sh, dx, dy, dw, dh, name] */
async function webp(w, h, quality, items) {
  const url = await desk.evaluate(async ({ w, h, quality, items }) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#0d1114'; g.fillRect(0, 0, w, h);
    for (const [src, sx, sy, sw, sh, dx, dy, dw, dh, name] of items) {
      const im = new Image(); im.src = src; await im.decode();
      g.drawImage(im, sx, sy, sw || im.width, sh || im.height, dx, dy, dw, dh);
      if (!name) continue;
      const l = g.createLinearGradient(0, dy + dh - 46, 0, dy + dh); l.addColorStop(0, 'rgba(8,11,14,0)'); l.addColorStop(1, 'rgba(8,11,14,.94)');
      g.fillStyle = l; g.fillRect(dx, dy + dh - 46, dw, 46);
      g.fillStyle = '#f2f5f6'; g.font = '600 16px Bahnschrift, "Segoe UI", sans-serif'; g.fillText(name, dx + 9, dy + dh - 10, dw - 14);
    }
    return c.toDataURL('image/webp', quality);
  }, { w, h, quality, items });
  return Buffer.from(url.split(',')[1], 'base64');
}
const save = (name, buf) => { fs.writeFileSync(path.join(OUT, `${name}.webp`), buf); console.log(name, `${Math.round(buf.length / 1024)} kB`); };

/** Boot the game with a clock moved by hand, so nothing depends on how fast this machine draws. */
async function boot(query, width, height, ready = 'window.__READY__===true') {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`http://127.0.0.1:5173/?prewarm=0&q=high&${query}`);
  await page.waitForFunction(ready, null, { timeout: 60000 });
  await page.evaluate(() => {
    const e = window.__ENGINE__; e.stop(); let t = performance.now(); e._last = t;
    const R = e.ctx.get('render'), real = R.render.bind(R);
    window.G = (id) => e.ctx.peek(id);
    window.run = (sec, drawn = 0) => { const n = Math.max(1, Math.round(sec * 60)); for (let i = 0; i < n; i++) { R.render = i >= n - drawn ? real : () => {}; t += 1000 / 60; e.step(t); window.tick?.(); } R.render = real; };
    window.key = (c) => e.input._pendingDown.add(c); window.up = (c) => e.input._pendingUp.add(c);
    window.tap = (c) => { key(c); run(1 / 60); up(c); run(1 / 60); };
    window.bare = () => { document.getElementById('ui').style.display = 'none'; Object.defineProperty(e.ctx.viewScene, 'visible', { get: () => false, set() {} }); };
    window.look = (x, y, z, tx, ty, tz, fov) => { const c = e.ctx.camera; G('player').update = () => { c.position.set(x, y, z); c.lookAt(tx, ty, tz); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true); }; };
  });
  return page;
}

/** Six operators in front of the title, which stands in the street behind them. */
async function hero() {
  const page = await boot('autodeploy=1&map=market&mode=tdm', 1600, 760);
  await page.evaluate(async () => {
    const { SoldierBody } = await import('/src/avatar/body.js'), T = await import('/node_modules/.vite/deps/three.js');
    const e = window.__ENGINE__, M = G('modes');
    G('ai').autoRespawn = false; run(0.3); M.match?.dispose?.(); M.match = null; M._pending = false; M.update = () => {}; G('ai').clearAgents(); G('player').frozen = true; bare();
    const at = [10, 1.15, 17.8], to = [0, 3.4, 0], f = [to[0] - at[0], to[2] - at[2]], l = Math.hypot(...f), fx = f[0] / l, fz = f[1] / l;
    const cv = document.createElement('canvas'); cv.width = 4096; cv.height = 640;
    const g = cv.getContext('2d'); g.font = '700 560px Bahnschrift, "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    const s = 'CLAUDE OF DUTY'; g.setTransform(4000 / g.measureText(s).width, 0, 0, 1, 2048, 340); g.fillText(s, 0, 0);
    const mat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv), alphaTest: 0.5, side: 2, fog: false }); mat.color.setScalar(2.4);
    const sign = new T.Mesh(new T.PlaneGeometry(8.9, 8.9 * 640 / 4096), mat); sign.position.set(at[0] + fx * 6.6, 2.62, at[2] + fz * 6.6); sign.rotation.y = Math.atan2(-fx, -fz); sign.frustumCulled = false; e.ctx.scene.add(sign);
    // operator, gun, metres ahead, metres right, turn
    const cast = [['wicker', 'ak', 4.7, -2.6, 0.25], ['crucible', 'lmg', 4.4, -1.6, 0.2], ['marsh', 'rifle', 3.8, -0.65, 0.12], ['rook', 'rifle', 3.6, 0.4, 0.05], ['fathom', 'smg', 4.0, 1.45, -0.12], ['neon', 'smg', 4.6, 2.5, -0.2]];
    await G('ai').kit.want(cast.map((c) => `op:${c[0]}:base`));
    const men = cast.map(([op, gun, a, r, turn]) => {
      const B = new SoldierBody(e.ctx, `op:${op}:base`); B.setWeapon(gun, false);
      const x = at[0] + fx * a - fz * r, z = at[2] + fz * a + fx * r, yaw = Math.atan2(x - at[0], z - at[2]) + turn;
      return [B, { x, y: G('world').groundHeight?.(x, z) ?? 0, z, yaw, speed: 0, stance: 'stand', sliding: false, airborne: false, air: null, aimWeight: 0.35, reloading: false, aim: new T.Vector3(x - Math.sin(yaw) * 20, 1.4, z - Math.cos(yaw) * 20) }];
    });
    look(...at, ...to, 42);
    for (let i = 0; i < 50; i++) { for (const [B, st] of men) B.update(1 / 60, st); run(1 / 60, i > 32 ? 1 : 0); }
  });
  save('hero', await webp(1600, 600, 0.88, [[uri(await page.screenshot(), 'png'), 0, 70, 1600, 600, 0, 0, 1600, 600]]));
  await page.close();
}

async function vehicles() {
  const page = await boot('autodeploy=1&map=warzone&mode=tdm', 1600, 640);
  await page.evaluate(() => {
    run(0.3); G('ai').clearAgents(); G('modes').match.update = () => {}; bare();
    const seen = {}; let x = 142;
    for (const v of G('vehicles').list) { if (seen[v.type] || v.type === 'boat') continue; seen[v.type] = 1; v.position.set(x, 0.1, 164); v.yaw = 0.5; x += v.type === 'truck' || v.type === 'heli' ? 7 : 4.4; }
    G('vehicles').list.forEach((v) => v._pose(1));
    look(172, 2, 152.5, 160, 1.1, 164, 44); run(0.4, 16);
  });
  save('vehicles', await webp(1600, 460, 0.84, [[uri(await page.screenshot(), 'png'), 0, 60, 1600, 460, 0, 0, 1600, 460]]));
  await page.close();
}

async function menus() {
  const page = await boot('', 1280, 720, '!!document.querySelector(".fe nav")');
  for (const [tab, name] of [['PLAY', 'lobby'], ['OPERATORS', 'operators-page']]) {
    await page.evaluate(async (tab) => { await G('ai').kit.want(['op:rook:base']); G('ui').lobby.front._tab(tab); run(1.5, 14); }, tab);
    await page.waitForTimeout(1200);
    save(name, await webp(1280, 720, 0.84, [[uri(await page.screenshot(), 'png'), 0, 0, 0, 0, 0, 0, 1280, 720]]));
  }
  await page.close();
}

/** Every operator card on one wall. */
async function operators() {
  const page = await browser.newPage(); await page.goto('http://127.0.0.1:5173/src/ai/roster.js');
  const all = await page.evaluate(async () => Object.entries((await import('/src/ai/roster.js')).ROSTER).map(([id, o]) => [id, String(o.name ?? id).toUpperCase()]));
  await page.close();
  const rows = Math.ceil(all.length / 10);
  save('operators', await webp(1600, rows * 188 - 2, 0.84, all.map(([id, name], i) => [uri(fs.readFileSync(path.join(ROOT, 'public', 'ui', 'op', `${id}.webp`)), 'webp'), 0, 20, 320, 376, (i % 10) * 160, Math.floor(i / 10) * 188, 158, 186, name])));
}

const FPS = 12;
async function film(page, n, step = () => {}) {
  const out = [];
  for (let i = 0; i < n; i++) { await page.evaluate(step, i); await page.evaluate((s) => run(s, 1), 1 / FPS); out.push(uri(await page.screenshot({ type: 'jpeg', quality: 92 }), 'jpeg')); }
  await page.close();
  return out;
}
async function jump() {
  const page = await boot('autodeploy=1&mode=br', 960, 540);
  await page.evaluate(() => { run(2.5); tap('Space'); key('KeyW'); run(3.4); });
  return film(page, 22);
}
async function fight() {
  const page = await boot('autodeploy=1&map=market&mode=tdm', 960, 540);
  await page.evaluate(() => {
    run(4.5);
    const P = G('player'), ai = G('ai'), c = window.__ENGINE__.ctx.camera, V = c.position.constructor, x0 = 8.2, z0 = 14.6, fx = -0.49, fz = -0.872;
    P.invulnerable = true; ai.autoRespawn = false; P.teleport({ x: x0, y: 1.75, z: z0 }, Math.atan2(10, 17.8)); run(0.5); ai.clearAgents();
    const foes = [['redline', 7.2, 1.5], ['neon', 9.4, 2.7], ['marsh', 8.4, 0.7], ['cinder', 11.5, 1.9]].map(([op, d, r]) => { const x = x0 + fx * d - fz * r, z = z0 + fz * d + fx * r; return ai.spawn(`op:${op}:base`, new V(x, G('world').groundHeight(x, z), z), Math.atan2(x0 - x, z0 - z), { team: 1, health: 70 }); });
    run(0.25);
    let cur = null, held = 0;
    window.tick = () => {
      const m = P.movement;
      if (!cur?.alive) { held = 0; up('Mouse0'); cur = foes.filter((a) => a.alive).sort((a, b) => a.position.distanceTo(c.position) - b.position.distanceTo(c.position))[0]; }
      if (!cur) return;
      const dx = cur.position.x - c.position.x, dz = cur.position.z - c.position.z, yaw = Math.atan2(-dx, -dz) - m.yaw, dY = Math.atan2(Math.sin(yaw), Math.cos(yaw)), dP = Math.atan2(cur.position.y + 1.05 - c.position.y, Math.hypot(dx, dz)) - m.pitch;
      m.yaw += dY * 0.13; m.pitch += dP * 0.13;
      if (Math.abs(dY) < 0.045 && Math.abs(dP) < 0.05 && ++held === 6) key('Mouse0');
    };
  });
  return film(page, 27);
}
async function drive() {
  const page = await boot('autodeploy=1&map=warzone&mode=tdm', 960, 540);
  await page.evaluate(() => {
    run(4.5); G('ai').clearAgents(); G('modes').match.update = () => {}; G('player').invulnerable = true;
    const v = G('vehicles').list.find((k) => k.type === 'buggy' && k.alive); v.position.set(3, 0.2, 130); v.yaw = 0; v._pose(1);
    G('player').movement.teleport(v.position.x + v.spec.hw + 0.8, v.position.y + 0.1, v.position.z); run(0.1); tap('KeyF'); key('KeyW'); run(1.6);
  });
  return film(page, 18);
}

/** A moving WebP is a list of still ones, each wrapped in an ANMF chunk. */
async function gameplay() {
  const [sky, street] = await Promise.all([jump(), fight()]), frames = [...sky, ...street, ...await drive()];
  const W = 800, H = 450, u24 = (n) => Buffer.from([n & 255, (n >> 8) & 255, (n >> 16) & 255]);
  const chunk = (id, d) => { const h = Buffer.alloc(8); h.write(id, 0, 'latin1'); h.writeUInt32LE(d.length, 4); return Buffer.concat([h, d, Buffer.alloc(d.length & 1)]); };
  const parts = [chunk('VP8X', Buffer.concat([Buffer.from([2, 0, 0, 0]), u24(W - 1), u24(H - 1)])), chunk('ANIM', Buffer.alloc(6))];
  for (const f of frames) {
    const w = await webp(W, H, 0.62, [[f, 0, 0, 0, 0, 0, 0, W, H]]);
    let o = 12, img = null;
    while (o < w.length && !img) { const id = w.toString('latin1', o, o + 4), n = w.readUInt32LE(o + 4), end = o + 8 + n + (n & 1); if (id === 'VP8 ' || id === 'VP8L') img = w.subarray(o, end); o = end; }
    parts.push(chunk('ANMF', Buffer.concat([u24(0), u24(0), u24(W - 1), u24(H - 1), u24(Math.round(1000 / FPS)), Buffer.from([2]), img])));
  }
  const body = Buffer.concat([Buffer.from('WEBP'), ...parts]), head = Buffer.alloc(8); head.write('RIFF', 0, 'latin1'); head.writeUInt32LE(body.length, 4);
  save('gameplay', Buffer.concat([head, body]));
}

for (const part of wanted) await { hero, vehicles, menus, operators, gameplay }[part]();
await browser.close();
