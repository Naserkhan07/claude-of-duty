/**
 * KARKH MARKET: one street down -Z between tight terraces, two alleys either
 * side, stalls and wrecks along it, and the old gate closing the view. Authored
 * in LEVEL space; the Assembler turns it onto the hero camera's axis.
 */
import * as THREE from 'three';
import { ALLEYS, SET_PIECES, STREET } from './layout.js';
import { setting, skyline } from './maps.js';
import { fbm3 } from './util.js';

const PI = Math.PI;
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const HALF = 58;

const HOUSES = [
  ['W5', -12.5, 31, 12, 14, 2, 'plaster_cream', 1, 0.2, true], ['W1', -13.5, 15, 14, 10, 2, 'brick', 1, 0.25, true], ['W2', -14, -1.5, 15, 13, 3, 'plaster_sand', 1, 0.3, true],
  ['W3', -13, -19, 13, 14, 2, 'plaster_blue', 1, 0.8, true], ['W4', -14.5, -34.5, 16, 14.6, 2, 'plaster_pink', 1, 0.3, false],
  ['E5', 12.5, 33, 12, 14, 2, 'plaster_blue', 3, 0.2, false], ['E1', 14, 16, 15, 15, 3, 'plaster_cream', 3, 0.35, true], ['E2', 13.5, -5, 14, 14, 3, 'brick_dark', 3, 0.3, true],
  ['E3', 14, -22, 15, 15, 2, 'plaster_sand', 3, 0.95, true], ['E4', 13.5, -39, 14, 14, 3, 'plaster_pink', 3, 0.35, false],
];
const BEHIND = [
  [-31, 8, 16, 22, 3, 'plaster_sand'], [-32, -18, 18, 24, 2, 'plaster_cream'], [32, 18, 18, 20, 3, 'plaster_pink'], [33, -8, 18, 19, 2, 'plaster_blue'], [32, -36, 16, 18, 3, 'plaster_cream'],
  [-19, -61, 20, 14, 3, 'plaster_sand'], [15, -62, 24, 16, 2, 'brick'], [-16, 54, 20, 14, 2, 'plaster_cream'], [16, 55, 22, 16, 3, 'plaster_pink'], [-32, 34, 15, 20, 2, 'brick'], [31, 40, 15, 18, 2, 'plaster_sand'], [-34, -42, 18, 18, 3, 'concrete'], [0, 62, 12, 12, 4, 'plaster_white'],
];

export function buildMarketMap(A, rng, C) {
  const inAlley = (x, z, m = 0) => ALLEYS.some(({ rect: [a, b, c, d] }) => x > Math.min(a, c) + m && x < Math.max(a, c) - m && z > Math.min(b, d) + m && z < Math.max(b, d) - m);
  const weights = setting(A, C, {
    half: HALF, layers: ['dirt', 'asphalt', 'pavers', 'gravel', 'grass'], tints: [[1.08, 1, 0.88], [1, 0.98, 0.94], [0.95, 0.9, 0.82], [1, 0.95, 0.86], [1.1, 1, 0.7]], wet: 0.85, green: 0.2, snow: 0,
    paint(x, z, out) {
      const n = fbm3(x * 0.08, 6, z * 0.08, 3);
      out[0] = smooth(STREET.halfWidth + 0.3, STREET.halfWidth - 0.5, Math.abs(x)) * (0.62 + n * 0.75);
      out[1] = 0;
      out[2] = smooth(0.5, 0.62, n) * smooth(5, 7, Math.abs(x));
      out[3] = smooth(0.62, 0.74, n) * smooth(24, 34, Math.abs(x));
    },
  });
  const spawns = [[0.4, 22.5, PI, 'north street'], [-2.4, 30, PI, 'north plaza'], [3.6, 5, PI, 'market'], [-3.4, -12, 0, 'mid street'], [2.6, -32, 0, 'south street'], [-1, -38, 0, 'gate'], [10.5, 4.6, -PI / 2, 'east alley'], [-9, -10.2, PI / 2, 'west alley']];
  for (const [x, z] of spawns) C.reserve(x, z, 2.4);

  const street = [];
  for (const [id, x, z, w, d, floors, wallKey, streetSide, damage, enterable] of HOUSES) street.push(C.house(rng, { id, x, z, w, d, floors, wallKey, streetSide, damage, enterable, shop: true }));
  for (const [x, z, w, d, floors, wallKey] of BEHIND) C.house(rng, { id: 'B', x, z, w, d, floors, wallKey, streetSide: Math.abs(x) > 24 ? (x > 0 ? 3 : 1) : z > 0 ? 0 : 2, damage: 0.2, enterable: false, shop: false });

  // pavements either side of the road
  for (const s of [-1, 1]) for (let z = STREET.zMin + 13; z < STREET.zMax - 1; z += 3) C.prop('curb', s * STREET.halfWidth, -0.05, z, s > 0 ? -PI / 2 : PI / 2, { s: [1, 1, 0.92], solid: false });
  for (const s of [-1, 1]) A.box('concrete', s * 5.5, 0.02, 0.3, 2, 0.13, 92);

  // the gate, and what blocks the other end
  C.prop('gate', 0, 0, -42.5, 0, {});
  for (const [x0, x1, h, z1] of [[-8.6, -2.8, 7.9, 1.6], [2.8, 6.1, 9.5, 2.15], [6.1, 9.4, 12.4, 3.1]]) {
    A.box('concrete', (x0 + x1) / 2, h / 2, -42.5 + (z1 - 1.6) / 2, x1 - x0, h, z1 + 1.6);
    C.occ.push({ x: (x0 + x1) / 2, y: 0, z: -42.5, w: x1 - x0, d: 3, h, shrink: 0.05, top: 0.1 });
    C.mark('GATE', (x0 + x1) / 2, -42.5, x1 - x0, 3.4, h, { floors: 3 });
  }
  A.box('concrete', 0, 5.9, -42.5, 5.6, 2, 3.2);
  for (const [a, b, c, d] of [[-HALF, -HALF, HALF, -HALF], [HALF, HALF, -HALF, HALF], [-HALF, HALF, -HALF, -HALF], [HALF, -HALF, HALF, HALF]]) C.run('perimwall', a, b, c, d, { occ: true, rng, decal: ['tag1', 'tag2', 'poster', 'bare', 'curfew'].map((n) => (n === 'curfew' ? 'poster' : n)) });
  for (const s of [-1, 1]) { A.box('concrete', s * (HALF + 0.4), 5, 0, 0.6, 10, HALF * 2 + 2); A.box('concrete', 0, 5, s * (HALF + 0.4), HALF * 2 + 2, 10, 0.6); }
  // seal the gaps between the back rows, so play stays round the street
  for (const [a, b, c, d] of [[-24, 40.5, -5, 40.5], [5, 42.5, 25, 42.5], [-6, 47, 6, 47], [-23, -50.5, -9, -50.5], [9, -50.5, 25, -50.5]]) C.run('perimwall', a, b, c, d, { occ: true, rng, decal: ['restricted', 'tag2', 'poster'] });

  // ---- hand-placed: stalls, barriers, wrecks, lamps ----
  const awn = ['#7a4038', '#4f6455', '#54647a', '#8a7a52'];
  SET_PIECES.stalls.forEach(([x, z, , w], i) => {
    const side = Math.abs(x) < 1 ? 0.1 : x < 0 ? PI / 2 : -PI / 2;
    if (!C.free(x, z, 1.2)) return;
    C.prop('stall', x, 0, z, side + rng.range(-0.08, 0.08), { tint: ['canvas', awn[i % 4]], s: w / 2.4 }).reserve(x, z, 3.2);
    C.decal('litter', x + 0.6, 0, z + 1.2, i, 2.4);
  });
  for (const [x, z, ry] of SET_PIECES.jerseys) if (C.free(x, z, 0.8)) C.prop('jersey', x, 0, z, ry).reserve(x, z, 2);
  for (const [x, z, ry] of SET_PIECES.sandbagWalls) if (C.free(x, z, 1)) C.scene(rng, 'nest', x, z, ry).reserve(x, z, 3.6);
  for (const [x, z, ry] of [[2.3, 0.8, 0.32], [-2.6, -28, -2.8], [3.4, 24.4, 0.1]]) C.scene(rng, 'wreck', x, z, ry).reserve(x, z, 4);
  for (const [x, z, ry] of [[-3.3, 36, 0.02], [3.3, -13.6, 3.1], [-3.4, 20, 0]]) if (C.free(x, z, 1)) C.scene(rng, 'parked', x, z, ry).reserve(x, z, 3, 5);
  for (const [x, z] of SET_PIECES.lamps) C.prop('lamp_post', x < 0 ? -5.0 : 5.0, 0.08, z, x < 0 ? 0 : PI);
  for (const [x, z, s] of SET_PIECES.palms) if (Math.abs(x) > 6.4) C.tree(rng, rng.pick(['oak', 'birch']), x, 0, z, { s: s * 0.7 });
  for (const [x0, y0, z0, x1, y1, z1] of SET_PIECES.laundry) C.prop('laundry', (x0 + x1) / 2 * 0.985, (y0 + y1) / 2, (z0 + z1) / 2, PI / 2, { solid: false, s: [Math.abs(z1 - z0) / 5, 1, 1] });
  for (const [x, y, z, ry, w] of SET_PIECES.hangings) C.prop('hanging', Math.sign(x) * 6.42, y - 1, z, ry, { solid: false, s: [w / 1.4, 1, 1], tint: ['canvas', rng.pick(awn)] });
  for (const [x0, y0, z0, x1, y1, z1, sag] of SET_PIECES.cables) C.cable([x0, y0, z0], [x1, y1, z1], sag);
  // washing strung right across the street, high up
  for (const [z, y] of [[13, 6.1], [-7.5, 5.8], [-23.5, 5.6]]) C.prop('laundry', 0, y, z, 0.05, { solid: false, s: [2.5, 1, 1] });
  C.wire(rng, 15, 0.9);
  for (const [x, z, r] of SET_PIECES.rubble) if (C.free(x, z, 0.5)) { C.prop('rubble', x, 0, z, r, { s: r * 0.8, solid: false }).decal('drift', x, 0, z, r, r * 2.6); C.prop('rubble', x + 1, 0, z + 0.7, r * 3, { s: r * 0.5, solid: false }); }
  for (const [x, z, n] of SET_PIECES.tyres) if (C.free(x, z, 0.4)) C.prop('tyres', x, 0, z, n).reserve(x, z, 1);
  for (const h of street) C.skirt(rng, h, { density: 0.8 });

  // ---- alleys and the yard behind the ruin ----
  for (const { rect: [ax, az, bx, bz] } of ALLEYS) {
    const [x0, x1, z0, z1] = [Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz)];
    for (let i = 0; i < 26; i++) {
      const x = rng.range(x0 + 1.5, x1 - 1.5), z = rng.range(z0 + 0.8, z1 - 0.8);
      C.decal(rng.pick(['litter', 'stain', 'glass', 'drift', 'leaves', 'oil', 'tracks']), x, 0, z, rng.range(0, 6), rng.range(1.2, 2.8));
      if (i < 5 && C.free(x, z, 2)) C.scene(rng, rng.pick(['store', 'trash', 'yard', 'tyres']), x, z, rng.pick([0, PI / 2])).reserve(x, z, 4.4);
    }
  }
  for (let z = -40; z < 44; z += 4.2) {
    C.decal(rng.pick(['crack', 'crack2', 'stain', 'oil', 'litter', 'drift', 'manhole', 'skid']), rng.range(-3.6, 3.6), 0, z, rng.range(0, 6), rng.range(1.2, 3));
    if (z % 8 < 4.2) C.decal('line', 0, 0, z, 0, 0.9, 3);
  }
  skyline(C, rng, HALF, { trees: 60, kinds: ['oak', 'birch', 'deadtree'], houses: [[-72, -20, 18, 22, 4, 'plaster_sand'], [-74, 24, 16, 20, 3, 'plaster_cream'], [73, 8, 18, 22, 5, 'plaster_pink'], [72, -34, 18, 18, 3, 'brick'], [-22, -76, 22, 14, 5, 'plaster_cream'], [20, -78, 20, 16, 4, 'concrete'], [-6, 78, 26, 14, 4, 'plaster_blue'], [34, 76, 18, 16, 3, 'plaster_sand']] });

  const shut = C.infos.filter(({ spec }) => !spec.enterable);
  return {
    infos: C.infos, occSpecs: C.occ, loot: C.loot, weights, spawns,
    bounds: new THREE.Box3(new THREE.Vector3(-34, -2, -51), new THREE.Vector3(34, 26, 47)),
    groundHeight: () => 0,
    cover: (x, z) => [0, Math.abs(x) < 4.6 ? 0.03 : 0.16 + 0.5 * weights.userData.at(x, z, 3)],
    isOpen: (x, z, m = 0.4) => ((Math.abs(x) < STREET.kerb - 0.1 && z > -50 && z < 46.5) || inAlley(x, z, m)) && shut.every(({ spec: b }) => Math.abs(x - b.x) > b.w / 2 + m || Math.abs(z - b.z) > b.d / 2 + m),
  };
}
