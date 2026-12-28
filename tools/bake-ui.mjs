/**
 * Takes the pictures the menus use, in the game itself, and saves them to public/ui.
 * Needs the dev server (npm run dev).
 *
 *   node tools/bake-ui.mjs lobby        operators, outfits, finishes, two cards
 *   node tools/bake-ui.mjs market shipment rust shoothouse warzone
 *   node tools/bake-ui.mjs lobby op     only one folder
 *   node tools/bake-ui.mjs lobby op/rook op/bulwark     only these cards
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'ui');
const args = process.argv.slice(2);
const SETS = ['lobby', 'market', 'shipment', 'rust', 'shoothouse', 'warzone'];
const sets = args.filter((a) => SETS.includes(a));
const only = args.filter((a) => !SETS.includes(a));

/**
 * file, camera x y z, target x y z, lens, men.
 * A man: [operator, gun, metres ahead of the camera, metres right, turn from facing the camera, state]
 */
const RUN = { speed: 5 }, AIM = { aimWeight: 1 }, KNEEL = { stance: 'crouch', aimWeight: 1 }, FALL = { air: 'fall', up: -0.9 };
const SCENES = {
  market: [
    ['map/market', -14.7, 2.3, -26.7, 0, 2.4, 0, 62],
    ['card/market', 13.7, 2.4, 19.8, 0, 3.2, 0, 60],
    ['mode/tdm', 15.5, 1.5, 27.6, 0, 2.3, 0, 48, [['rook', 'rifle', 2.7, 0.75, 2.9, RUN], ['marsh', 'ak', 3.7, -0.5, 3.3, RUN], ['static', 'lmg', 5.0, 1.5, 3.05, RUN]]],
    ['mode/killconfirmed', -14.7, 1.4, -26.7, 0, 2.2, 0, 44, [['bone', 'suppressed', 2.5, 0.6, 0.45, AIM], ['hollow', 'ak', 3.9, -0.3, 0.3, AIM]]],
  ],
  shipment: [
    ['map/shipment', -22.4, 7, -22.4, 0, 1.5, 0, 58],
    ['card/docks', 22.4, 8, -22.4, 0, 2, 0, 50],
    ['mode/domination', -19.5, 1.5, -20, 0, 2.4, 0, 50, [['p9', 'rifle', 2.9, 0.35, 0.6, KNEEL], ['onyx', 'shotgun', 3.7, 1.35, 0.35, AIM]]],
    ['mode/ffa', 0, 1.4, -21.5, 0, 2.6, 0, 46, [['redline', 'smg', 2.3, 0.55, 0.45, AIM]]],
  ],
  rust: [
    ['map/rust', -27.2, 7, -27.2, 0, 2.5, 0, 58],
    ['card/rust', 27.2, 8, 27.2, 0, 3, 0, 52],
    ['mode/hardpoint', -10, 1.4, -29, 0, 2.6, 0, 50, [['bulwark', 'lmg', 2.7, 0.7, 0.4, AIM], ['cinder', 'ak', 3.6, -0.4, 0.3, KNEEL]]],
    ['card/heavy', -10, 1.2, -29, 0, 2.9, 0, 40, [['bulwark', 'lmg', 2.6, -0.65, 0.35, AIM], ['crucible', 'shotgun', 2.9, 0.75, -0.2, AIM]]],
  ],
  shoothouse: [
    ['map/shoothouse', -27.2, 7, 27.2, 0, 1.5, 0, 55],
    ['card/killhouse', -22, 2.4, 28, 0, 2.6, 0, 58],
    ['mode/gungame', 14, 1.4, 30, 0, 2.2, 0, 46, [['neon', 'pistol', 2.2, 0.5, 0.4, AIM]]],
    ['mode/outbreak', 0, 1.3, 31, 0, 2.3, 0, 50, [['geiger', 'ak', 2.7, 0.65, 0.1, RUN], ['vex', 'ak', 3.4, -0.6, 0.15, RUN], ['gravel', 'smg', 4.4, 1.7, -0.1, RUN], ['drizzle', 'ak', 4.9, 0.3, 0, RUN]]],
  ],
  warzone: [
    ['map/warzone', -180, 26, 20, 60, 12, -40, 58],
    ['mode/br', -200, 130, 230, 0, 40, 0, 52, [['rook', 'rifle', 3.4, 0.8, 0.9, FALL], ['neon', 'ak', 7, -1.6, 0.7, { ...FALL, up: 0.6 }], ['frost', 'ak', 13, 3.4, 0.6, { ...FALL, up: 2.4 }]], { alt: 1 }],
    ['mode/resurgence', 120, 'ground', 240, 0, 16, 40, 48, [['marsh', 'rifle', 2.9, 0.8, 2.7, AIM], ['frost', 'sniper', 4.3, 1.9, 2.9, KNEEL]]],
    ['card/drop', 240, 120, 240, 0, 50, 0, 50, [['undertow', 'rifle', 3.6, -0.9, -0.9, FALL]], { alt: 1 }],
    ['card/coast', -270, 110, 290, -60, 0, 80, 46, [], { alt: 1 }],
    ['card/skyline', 122, 38, 236, -20, 18, 20, 40, [], { alt: 0.5 }],
  ],
};
const SIZE = { map: [1280, 720], mode: [640, 360], card: [640, 300], op: [320, 480], fit: [240, 360], skin: [420, 240] };

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });

/** Boot, stop the clock, hide the interface. */
async function boot(query, ready) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`http://127.0.0.1:5173/?prewarm=0&q=high&${query}`);
  await page.waitForFunction(ready, null, { timeout: 60000 });
  await page.evaluate(() => {
    const e = window.__ENGINE__;
    e.stop();
    let t = performance.now();
    e._last = t;
    document.getElementById('ui').style.display = 'none';
    // only the last frame of a run is worth drawing, plus a few for the exposure to settle
    const render = e.ctx.get('render'), real = render.render.bind(render);
    window.run = (n, drawn = 14) => { for (let i = 0; i < n; i++) { render.render = i >= n - drawn ? real : () => {}; t += 1000 / 60; e.step(t); } render.render = real; };
    window.G = (id) => e.ctx.peek(id);
  });
  return page;
}

async function save(page, file) {
  const [w, h] = SIZE[file.split('/')[0]];
  const png = (await page.screenshot()).toString('base64');
  const url = await page.evaluate(async ({ png, w, h }) => {
    const im = new Image();
    im.src = `data:image/png;base64,${png}`;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const k = Math.max(w / im.width, h / im.height), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, (w - im.width * k) / 2, (h - im.height * k) / 2, im.width * k, im.height * k);
    return c.toDataURL('image/webp', 0.82);
  }, { png, w, h });
  const to = path.join(OUT, `${file}.webp`);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, Buffer.from(url.split(',')[1], 'base64'));
}
const wants = (dir, id) => !only.length || only.some((o) => o === dir || (id ? o === `${dir}/${id}` : o.startsWith(`${dir}/`)));

async function lobby() {
  const page = await boot('', '!!document.querySelector(".fe nav")');
  const view = (cam, target, fov) => page.evaluate(({ cam, target, fov }) => {
    const e = window.__ENGINE__, s = G('ui').lobby.front.stage;
    const place = Object.getPrototypeOf(s).place;
    s.place = (c) => { place.call(s, c); if (!cam) return; const z = s._set === 'room' ? 2800 : 2400; c.position.set(2400 + cam[0], cam[1], z + cam[2]); c.lookAt(2400 + target[0], target[1], z + target[2]); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true); };
    void e;
  }, { cam, target, fov });
  const dress = (operator, outfit) => page.evaluate(async ({ operator, outfit }) => { await G('ai').kit.want([`op:${operator}:${outfit}`]); const s = G('ui').lobby.front.stage; s.dress({ ...s.state, operator, outfit }); run(16); }, { operator, outfit });
  const { ops, fits, skins } = await page.evaluate(async () => ({ ops: Object.keys((await import('/src/ai/roster.js')).ROSTER), fits: Object.keys((await import('/src/ai/roster.js')).OUTFITS), skins: Object.keys((await import('/src/weapons/materials.js')).WEAPON_SKINS) }));
  if (wants('card')) {
    await page.evaluate(() => { G('ui').lobby.front._tab('PLAY'); run(60); });
    await view([-3.4, 1.0, 6.2], [1.2, 1.5, -3], 46);
    await page.evaluate(() => run(20));
    await save(page, 'card/yard');
    await page.evaluate(() => { const s = G('ui').lobby.front.stage; s.update = () => {}; for (const o of s.men) o.B.visible = false; });
    await view([6.2, 1.2, 1.4], [1.9, 1.75, -5], 50);
    await page.evaluate(() => run(20));
    await save(page, 'card/convoy');
    await page.evaluate(() => { const s = G('ui').lobby.front.stage; G('ui').lobby.front._tab('OPERATORS'); for (const o of s.men) o.B.visible = false; run(30); });
    await view([-1.2, 1.55, 0.4], [2.0, 1.55, -4.4], 48);
    await page.evaluate(() => run(20));
    await save(page, 'card/armoury');
    await page.evaluate(() => { delete G('ui').lobby.front.stage.update; });
  }
  await page.setViewportSize({ width: 480, height: 720 });
  await page.evaluate(() => { G('ui').lobby.front._tab('OPERATORS'); run(40); });
  if (wants('op')) {
    await view([-0.62, 1.62, 1.62], [0.02, 1.5, 0], 30);
    for (const id of ops) if (wants('op', id)) { await dress(id, 'base'); await save(page, `op/${id}`); }
  }
  if (wants('fit')) {
    await view([-0.5, 1.45, 2.5], [0, 1.25, 0], 30);
    for (const id of fits) if (wants('fit', id)) { await dress('marsh', id); await save(page, `fit/${id}`); }
  }
  if (wants('skin')) {
    await page.setViewportSize({ width: 1120, height: 640 });
    await page.evaluate(() => { const f = G('ui').lobby.front; f.look = ['skin', 'default']; f._go(); f.stage.yaw = -0.1; f.stage.t = 0; run(20); });
    await view([0, 1.42, 3.3], [0, 1.42, 0], 14);
    for (const id of skins) {
      await page.evaluate((id) => { G('weapons').setSkin(id); G('ui').lobby.front.stage.t = 0; run(12); }, id);
      await save(page, `skin/${id}`);
    }
  }
  await page.close();
  console.log('lobby done');
}

async function map(id) {
  const page = await boot(`autodeploy=1&map=${id}&mode=tdm`, 'window.__READY__===true');
  await page.evaluate(async (id) => {
    const { SoldierBody } = await import('/src/avatar/body.js');
    const M = G('modes');
    G('ai').autoRespawn = false;
    run(20);
    M.match?.dispose?.(); M.match = null; M._pending = false; M.update = () => {};
    G('ai').clearAgents();
    const e = window.__ENGINE__, c = e.ctx.camera;
    Object.defineProperty(e.ctx.viewScene, 'visible', { get: () => false, set() {} });
    G('player').frozen = true;
    window.men = [];
    window.scene = ([, x, y, z, tx, ty, tz, fov, cast = [], extra = null]) => {
      for (const b of window.men) b.dispose();
      if (y === 'ground') y = G('world').groundHeight(x, z) + 1.7;
      const f = [tx - x, tz - z], l = Math.hypot(...f), fx = f[0] / l, fz = f[1] / l;
      const at = cast.map(([op, gun, ahead, right, turn, state]) => {
        const B = new SoldierBody(e.ctx, `op:${op}:base`);
        B.setWeapon(gun, false);
        const px = x + fx * ahead - fz * right, pz = z + fz * ahead + fx * right;
        const ground = state.air ? 0 : G('world').groundHeight?.(px, pz) ?? 0;
        const yaw = Math.atan2(-(x - px), -(z - pz)) + turn;
        return { B, s: { x: px, y: state.air ? y + (ahead * (ty - y)) / l + (state.up ?? 0) : ground, z: pz, yaw, speed: 0, stance: 'stand', sliding: false, airborne: false, air: null, aimWeight: 0.5, reloading: false, ...state } };
      });
      window.men = at.map((o) => o.B);
      G('player').update = () => { c.position.set(x, y, z); c.lookAt(tx, ty, tz); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true); };
      G('world').setAltitudeView?.(extra?.alt ?? 0);
      const V = c.position.constructor;
      window.tick = () => { for (const { B, s } of at) B.update(1 / 60, { ...s, aim: new V(s.x - Math.sin(s.yaw) * 20, s.y + 1.4, s.z - Math.cos(s.yaw) * 20) }); };
      for (let i = 0; i < 40; i++) { window.tick(); run(1, i > 24 ? 1 : 0); }
    };
    void id;
  }, id);
  for (const s of SCENES[id]) if (wants(s[0].split('/')[0])) { await page.evaluate(async (s) => { await G('ai').kit.want((s[8] ?? []).map((m) => `op:${m[0]}:base`)); window.scene(s); }, s); await save(page, s[0]); }
  await page.close();
  console.log(id, 'done');
}

for (const s of sets) await (s === 'lobby' ? lobby() : map(s));
await browser.close();
