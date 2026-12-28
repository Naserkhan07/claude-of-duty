/**
 * Works out where grass, dirt, tarmac, snow and rock go on every map and saves
 * it to public/models/ground-<map>.bin, so the game does not have to at start-up.
 * Run after changing a map's roads, yards, lakes or hills, with `npm run dev` up:
 *   node tools/bake-ground.mjs [map ...]
 */
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';

const maps = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist', '--mute-audio'] });
for (const map of maps.length ? maps : ['market', 'shipment', 'rust', 'shoothouse', 'warzone']) {
  const p = await b.newPage({ viewport: { width: 320, height: 180 } });
  await p.addInitScript(() => { globalThis.__BAKE_GROUND__ = {}; });
  await p.goto(`http://127.0.0.1:5173/?map=${map}&q=low&prewarm=0&autodeploy=1`);
  await p.waitForFunction((m) => __BAKE_GROUND__[m] && __BAKE_GROUND__[`${m}_far`], map, { timeout: 170000 });
  const parts = await p.evaluate((m) => [m, `${m}_far`].map((k) => { let s = ''; const d = __BAKE_GROUND__[k]; for (let i = 0; i < d.length; i += 32768) s += String.fromCharCode(...d.subarray(i, i + 32768)); return btoa(s); }), map);
  const [near, far] = parts.map((s) => Buffer.from(s, 'base64'));
  const head = Buffer.alloc(8);
  head.writeUInt32LE(Math.sqrt(near.length / 4), 0);
  head.writeUInt32LE(Math.sqrt(far.length / 4), 4);
  const out = gzipSync(Buffer.concat([head, near, far]), { level: 9 });
  writeFileSync(new URL(`../public/models/ground-${map}.bin`, import.meta.url), out);
  console.log(map, near.length, far.length, '->', out.length);
  await p.close();
}
await b.close();
