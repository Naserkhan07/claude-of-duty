/**
 * Occlusion-culling gate. Renders the same camera poses with wall occlusion ON
 * and OFF and compares pixels: culling is only correct if hiding the occluded
 * chunks changes nothing on screen. Also reports the draw calls it saves.
 *
 *   node tools/occlusion-check.mjs --maps=market,rust --poses=24
 */
import { chromium } from 'playwright';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const maps = arg('maps', 'market,shipment,rust,shoothouse,warzone').split(',');
const poses = Number(arg('poses', 24));
const cell = Number(arg('cell', 0)); // try another chunk size without editing the map
const base = arg('url', 'http://127.0.0.1:5173/');

const browser = await chromium.launch({
  channel: arg('channel', 'chrome'),
  headless: true,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}?capture=1&lockstep=1&prewarm=0&q=low&map=${maps[0]}`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction('window.__READY__===true', null, { timeout: 90000 });

let bad = 0;
for (const map of maps) {
  const res = await page.evaluate(async ({ map, n, cell }) => {
    const e = window.__ENGINE__;
    const c = e.ctx;
    const world = c.get('world');
    if (cell) world.constructor.MAPS[map] && (world.constructor.MAPS[map].cell = cell);
    if (cell || world.mapId !== map) await world.loadMap(map);
    if (world.mapId !== map) return { map, missing: true };
    const { renderer } = c.get('render');
    const cam = c.camera;
    const A = world.A;
    const THREE = await import('/node_modules/.vite/deps/three.js').catch(() => null);
    const W = 480;
    const H = 270;
    // Geometry only: a normal-material pass has no exposure, fog or temporal
    // history, so any difference is geometry that culling removed.
    const RT = window.__rt ?? (window.__rt = new THREE.WebGLRenderTarget(W, H));
    const over = window.__nm ?? (window.__nm = new THREE.MeshNormalMaterial());
    const draw = (on) => {
      A.occlusionEnabled = on;
      const occ = A.occluders;
      if (!on) A.setOccluders([]);
      A.updateLod(cam, world._maxViewDist);
      const occluded = A.lodStats.occluded;
      if (!on) A.setOccluders(occ);
      const px = new Uint8Array(W * H * 4);
      const bg = c.scene.background;
      c.scene.background = null;
      c.scene.overrideMaterial = over;
      renderer.setRenderTarget(RT);
      renderer.clear();
      renderer.info.reset();
      renderer.render(c.scene, cam);
      const { calls, triangles } = renderer.info.render;
      renderer.readRenderTargetPixels(RT, 0, 0, W, H, px);
      renderer.setRenderTarget(null);
      c.scene.overrideMaterial = null;
      c.scene.background = bg;
      return { calls, triangles, occluded, px };
    };
    const out = [];
    const t = [];
    for (let i = 0; i < n; i++) {
      const s = world.spawnPoints[i % world.spawnPoints.length];
      const high = i % 6 === 5 ? 9 : 0; // rooftops see over walls: test those too
      cam.position.set(s.position.x, s.position.y + 1.65 + high, s.position.z);
      cam.rotation.set(high ? -0.25 : 0, s.yaw + i * 2.399, 0, 'YXZ');
      cam.updateMatrixWorld(true);
      A._lastCullPos.set(1e9, 1e9, 1e9);
      A.updateLod(cam, world._maxViewDist);
      const t0 = performance.now();
      for (let k = 0; k < 20; k++) A.updateLod(cam, world._maxViewDist);
      t.push((performance.now() - t0) / 20);
      const a = draw(true);
      const b = draw(false);
      let diff = 0;
      for (let p = 0; p < a.px.length; p += 4) {
        if (a.px[p] !== b.px[p] || a.px[p + 1] !== b.px[p + 1] || a.px[p + 2] !== b.px[p + 2]) diff++;
      }
      out.push({ i, callsOn: a.calls, callsOff: b.calls, trisOn: a.triangles, trisOff: b.triangles, occluded: a.occluded, diff });
    }
    A.occlusionEnabled = true;
    const avg = (k) => Math.round(out.reduce((s, o) => s + o[k], 0) / n);
    const worst = out.reduce((a, b) => (b.diff > a.diff ? b : a));
    return {
      map, chunks: A._occMeshes.length, occluders: A.occluders.length,
      drawCalls: `${avg('callsOff')} -> ${avg('callsOn')}`, triangles: `${avg('trisOff')} -> ${avg('trisOn')}`,
      bestPose: Math.max(...out.map((o) => Math.round((1 - o.trisOn / Math.max(1, o.trisOff)) * 100))) + '% fewer tris',
      cullMs: +(t.reduce((s, v) => s + v, 0) / n).toFixed(3),
      wrongPixels: out.reduce((s, o) => s + o.diff, 0), worst: worst.diff ? worst : undefined,
    };
  }, { map, n: poses, cell });
  console.log(JSON.stringify(res));
  bad += res.wrongPixels ?? 0;
}
if (errors.length) console.log('page errors:', errors.slice(0, 5));
await browser.close();
process.exit(bad || errors.length ? 1 : 0);
