import * as THREE from 'three';
import { fbm3 } from './util.js';
import { sheet } from './terrain.js';
import { groundMaterial, paintWeights } from '../materials/world.js';
import { buildWarzoneMap } from './warzone.js';
import { buildMarketMap } from './market.js';

export const MAP_ORDER = ['market', 'shipment', 'rust', 'shoothouse', 'warzone'];

export const MAPS = {
  market: {
    id: 'market',
    name: 'KARKH MARKET',
    tag: 'CRASH / BACKLOT',
    zone: 'ZONE 01 · MARKET',
    fogColor: 0xd4c3ac,
    fogNear: 60,
    fogFar: 420,
    maxViewDist: 170,
    far: 620,
    skyFill: 1.7,
    near: 34,
    yaw: 0.5877,
    tx: 0.9,
    tz: 1.34,
  },
  shipment: {
    id: 'shipment',
    name: 'CARGO DOCK',
    tag: 'SHIPMENT CQC',
    zone: 'ZONE 02 · SHIPMENT',
    fogColor: 0xc2ccd4,
    fogNear: 60,
    fogFar: 420,
    maxViewDist: 170,
    far: 620,
    skyFill: 1.7,
    near: 34,
    yaw: 0,
    tx: 0,
    tz: 0,
  },
  rust: {
    id: 'rust',
    name: 'OIL REFINERY',
    tag: 'RUST TOWER',
    fogColor: 0xd8c19e,
    zone: 'ZONE 03 · RUST',
    fogNear: 60,
    fogFar: 420,
    maxViewDist: 170,
    far: 620,
    skyFill: 1.7,
    near: 34,
    yaw: 0,
    tx: 0,
    tz: 0,
  },
  shoothouse: {
    id: 'shoothouse',
    name: 'KILLHOUSE',
    tag: 'SHOOT HOUSE 3-LANE',
    zone: 'ZONE 04 · KILLHOUSE',
    fogColor: 0xd2c4ae,
    fogNear: 60,
    fogFar: 420,
    maxViewDist: 170,
    far: 620,
    skyFill: 1.7,
    near: 34,
    yaw: 0,
    tx: 0,
    tz: 0,
  },
  warzone: {
    id: 'warzone',
    name: 'DUSTHAVEN',
    tag: 'BATTLE ROYALE',
    zone: 'DUSTHAVEN · 400M',
    fogColor: 0xbccbd8,
    fogNear: 70,
    fogFar: 640,
    near: 34,
    maxViewDist: 270,
    far: 760,
    yaw: 0,
    tx: 0,
    tz: 0,
    // Bigger cells and fewer split batches: five times the area has to fit the
    // same draw-call budget.
    cell: 50,
    splitTris: 9000,
    skyFill: 1.7,
    minimapSpan: 430,
    minimapView: 120,
    navCell: 1.0,
  },
};

export function getMapMeta(id) {
  return MAPS[id] ?? MAPS.market;
}

const PI = Math.PI;
const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/* --------------------------------------------------------------- setting -- */

/**
 * Level ground for a small map, with hills standing round it.
 * @param {{half:number, layers:string[], tints?:number[][], paint:(x,z,out)=>void, wet?:number, green?:number, snow?:number}} o
 *        layers: [base, a, b, c, d]; paint() weighs a..d
 */
export function setting(A, C, { half, layers, tints, paint, wet = 0.7, green = 0.5, snow = 0.3, surface = 'dirt' }) {
  const R = half + 36;
  const own = (geo, mat, name) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.matrixAutoUpdate = false;
    Object.assign(m.userData, { surface, collision: false, owNoShadow: true });
    if (!A._identity) { geo.applyMatrix4(A.xform); geo.computeBoundingBox(); }
    A.own(m);
    return m;
  };
  const inv = A.xform.clone().invert();
  const weights = paintWeights(512, -R, -R, R * 2, paint, A.mapId);
  own(sheet(-R, -R, R, R, R / 6, () => 0), groundMaterial({ weights, x0: -R, z0: -R, size: R * 2, layers, tints, wet, inv }), 'terrain_floor');
  A.box(surface, 0, -0.5, 0, R * 2, 1, R * 2);
  // hills behind the last houses: never reached, so coarse
  const crest = (k, y, x, z) => 1 - Math.abs(fbm3(x * k, y, z * k, 3) * 2 - 1);
  const hill = (x, z) => {
    const d = Math.max(Math.abs(x), Math.abs(z)) - R;
    return -0.05 + smooth(0, 190, d) * (6 + crest(0.009, half, x, z) ** 2 * 62 + crest(0.028, 5, x, z) ** 2 * 16);
  };
  const X = 460;
  const g = sheet(-X, -X, X, X, 11.5, hill);
  const p = g.attributes.position, ix = g.index.array, keep = [];
  for (let i = 0; i < ix.length; i += 3) if (![0, 1, 2].every((k) => Math.max(Math.abs(p.getX(ix[i + k])), Math.abs(p.getZ(ix[i + k]))) < R - 1)) keep.push(ix[i], ix[i + 1], ix[i + 2]);
  g.setIndex(keep);
  const far = paintWeights(256, -X, -X, X * 2, (x, z, out) => {
    const s = Math.hypot(hill(x + 5, z) - hill(x - 5, z), hill(x, z + 5) - hill(x, z - 5)) / 10;
    const n = fbm3(x * 0.03, 8.1, z * 0.03, 3);
    out[0] = 1 - smooth(0.35, 0.65, n + green - 0.5);
    out[2] = snow > 0 ? smooth(34, 52, hill(x, z) + n * 16) * snow : 0;
    out[3] = smooth(0.4, 0.8, s + (n - 0.5) * 0.6);
  }, `${A.mapId}_far`);
  own(g, groundMaterial({ weights: far, x0: -X, z0: -X, size: X * 2, layers: ['grass', 'dirt', 'asphalt', 'snow', 'rock'], tints: [[1.12, 1, 0.72], [1, 0.96, 0.9], [1, 1, 1], [0.8, 0.86, 0.96], [0.95, 0.9, 0.84]], wet: 0, inv }), 'terrain_far').userData.owAlways = true;
  C.hill = hill;
  return weights;
}

/** Woods and rooftops beyond the walls. */
export function skyline(C, rng, half, { trees = 90, kinds = ['oak', 'birch', 'pine'], houses = [] } = {}) {
  for (const [x, z, w, d, floors, wallKey, roof] of houses) C.building(rng, C.infos, C.occ, { id: 'BG', x, z, w, d, floors, wallKey, enterable: false, roof, damage: 0.05, streetSide: Math.abs(x) > Math.abs(z) ? (x > 0 ? 3 : 1) : z > 0 ? 0 : 2 }), C.infos.pop();
  for (let i = 0, n = 0; i < trees * 6 && n < trees; i++) {
    const a = rng.range(0, PI * 2), r = half * rng.range(1.12, 1.9) + rng.range(0, 60);
    const x = Math.cos(a) * r * 1.15, z = Math.sin(a) * r * 1.15;
    if (Math.max(Math.abs(x), Math.abs(z)) < half + 4 || houses.some(([hx, hz, w, d]) => Math.abs(x - hx) < w / 2 + 3 && Math.abs(z - hz) < d / 2 + 3)) continue;
    C.tree(rng, rng.pick(kinds), x, Math.max(0, C.hill(x, z)) - 0.2, z, { solid: false });
    n++;
  }
}

const perimeter = (C, rng, H, decal) => {
  for (const [a, b, c, d] of [[-H, -H, H, -H], [H, H, -H, H], [-H, H, -H, -H], [H, -H, H, H]]) C.run('perimwall', a, b, c, d, { occ: true, rng, decal });
  for (const s of [-1, 1]) { C.A.box('concrete', s * (H + 0.4), 5, 0, 0.6, 10, H * 2 + 2); C.A.box('concrete', 0, 5, s * (H + 0.4), H * 2 + 2, 10, 0.6); }
};
const finishMap = (C, H, weights, spawns, extra = {}) => ({
  infos: C.infos,
  occSpecs: C.occ,
  loot: C.loot,
  weights,
  spawns: spawns.map(([x, z, tag]) => [x, z, Math.atan2(x, z), tag]),
  bounds: new THREE.Box3(new THREE.Vector3(-H - 2, -2, -H - 2), new THREE.Vector3(H + 2, 22, H + 2)),
  groundHeight: () => 0,
  isOpen: (x, z, m = 0.4) => Math.abs(x) < H - m && Math.abs(z) < H - m && C.infos.every(({ spec: b }) => b.enterable || Math.abs(x - b.x) > b.w / 2 + m || Math.abs(z - b.z) > b.d / 2 + m),
  ...extra,
});
/** Loose cover and dirt in whatever space is left. */
const fill = (C, rng, H, { n = 14, kinds, stains = 60, r = 2.6 }) => {
  for (let i = 0, k = 0; i < 400 && k < n; i++) {
    const x = rng.range(-H + 3, H - 3), z = rng.range(-H + 3, H - 3);
    if (!C.free(x, z, r)) continue;
    C.scene(rng, kinds[k % kinds.length], x, z).reserve(x, z, 4.4);
    k++;
  }
  for (let i = 0; i < stains; i++) C.decal(rng.pick(['oil', 'stain', 'crack', 'crack2', 'litter', 'leaves', 'drift', 'glass', 'skid', 'tracks']), rng.range(-H, H), 0, rng.range(-H, H), rng.range(0, 6), rng.range(1.4, 3.8));
};
const stacks = (C, rng, list, tints) => {
  for (const [x, z, ry, t, o = 0, y = 0] of list) C.container(x, z, { ry, y: y * 2.66, tint: tints[t], open: !!o, code: rng.pick(['a1', 'b2', 'c7', 'n04', 'n17', null]) });
};

/* -------------------------------------------------------- CARGO DOCK -- */

function buildShipmentMap(A, rng, C) {
  const H = 26;
  const weights = setting(A, C, {
    half: H, layers: ['concrete', 'dirt', 'asphalt', 'gravel', 'pavers'], tints: [[0.82, 0.82, 0.8], [1, 0.97, 0.9], [1, 1, 1], [1, 1, 1], [1, 1, 1]], wet: 1, surface: 'concrete',
    paint(x, z, out) {
      const n = fbm3(x * 0.09, 2, z * 0.09, 3);
      out[0] = smooth(0.52, 0.66, n) * 0.8 + smooth(H - 1, H + 6, Math.max(Math.abs(x), Math.abs(z)));
      out[1] = Math.max(smooth(3.6, 2.6, Math.abs(x)), smooth(3.6, 2.6, Math.abs(z))) * 0.95;
    },
  });
  for (const [x, z] of [[-19.5, -20], [19.5, 20], [19.5, -20], [-19.5, 20], [0, -21.5], [0, 21.5], [-21.5, 0], [21.5, 0]]) C.reserve(x, z, 2.6);
  perimeter(C, rng, H, ['restricted', 'tag1', 'tag2', 'danger', 'sector', 'poster']);
  C.house(rng, { id: 'GATE_N', x: -10.5, z: -22.4, w: 6, d: 5.4, floors: 1, wallKey: 'block', streetSide: 2, damage: 0.3, shop: false });
  C.house(rng, { id: 'GATE_S', x: 10.5, z: 22.4, w: 6, d: 5.4, floors: 1, wallKey: 'brick', streetSide: 0, damage: 0.3, shop: false });
  const q = PI / 2;
  stacks(C, rng, [
    [-13.5, -13.5, 0, 0], [-9.5, -13.5, 0, 1, 1], [-13.5, -13.5, 0.03, 2, 0, 1], [12.5, -13, q, 2], [12.5, -9, q, 3, 1], [12.5, -13, q + 0.04, 0, 0, 1],
    [-12.5, 12.5, q, 1], [-12.5, 8.6, q, 0, 1], [-12.5, 12.5, q - 0.03, 3, 0, 1], [13.5, 13.5, 0, 3], [9.5, 13.5, 0, 2, 1], [13.5, 13.5, 0.02, 1, 0, 1],
    [0, -6.2, q, 0, 1], [0, 6.2, q, 2, 1], [-6.4, 0, 0, 1, 1], [6.4, 0, 0, 3, 1], [-20.5, 5, 0.32, 2], [20.5, -5, 0.32, 0],
  ], ['#4f6f86', '#8a4a34', '#56694f', '#5a5f60']);
  C.ramp(-13.5, -19.4, 0).ramp(13.5, 19.4, PI);
  C.crane(0, -10, 1.2, 0, '#3f6a86').crane(0, 11, 1.2, 0, '#a5702c');
  C.scene(rng, 'store', 0, 0, 0.3).reserve(0, 0, 4);
  for (const [k, x, z, ry] of [['store', -20, -15, 1], ['power', 20, 15, 2], ['yard', -19, 14.5, 1.5], ['trash', 21.5, -13.5, -1.57], ['nest', -4.5, -19, 0], ['nest', 4.5, 19, PI], ['block', -3, 16, 0.1], ['block', 3, -16, -0.1], ['hesco', 18.5, 6.5, -1.4], ['hesco', -18.5, -5, 1.6]]) C.scene(rng, k, x, z, ry).reserve(x, z, 4.6);
  for (const [x, z, ry] of [[-24.6, -10, 0], [24.6, -14, PI], [-24.6, 17, 0], [24.6, 9, PI]]) C.prop('lamp_post', x, 0, z, ry);
  fill(C, rng, H, { n: 8, kinds: ['tyres', 'trash', 'store'] });
  // the harbour beyond the fence
  skyline(C, rng, H, { trees: 70, houses: [[0, -37, 33, 11, 3, 'brick'], [2, 37, 33, 11, 2, 'concrete'], [-37, 0, 11, 30, 2, 'metal_blue'], [37, 2, 11, 30, 3, 'plaster_cream'], [-38, -38, 15, 15, 4, 'concrete_dark'], [38, 38, 15, 15, 5, 'plaster_blue']] });
  for (const [x, z] of [[-34, 27], [33, -28]]) C.silo(x, z, 0.9, 1.3);
  C.crane(-6, -52, 1.3, 0.05, '#8a4a34');
  return finishMap(C, H, weights, [[-19.5, -20, 'nw corner'], [19.5, 20, 'se corner'], [19.5, -20, 'ne corner'], [-19.5, 20, 'sw corner'], [0, -21.5, 'north lane'], [0, 21.5, 'south lane'], [-21.5, 0, 'west lane'], [21.5, 0, 'east lane']], { cover: () => [0, 0.12] });
}

/* ------------------------------------------------------ OIL REFINERY -- */

function buildRustMap(A, rng, C) {
  const H = 35;
  const weights = setting(A, C, {
    half: H, layers: ['dirt', 'gravel', 'concrete', 'asphalt', 'grass'], tints: [[1.08, 0.98, 0.84], [1, 0.94, 0.84], [0.8, 0.78, 0.74], [0.9, 0.9, 0.9], [1.1, 1, 0.7]], wet: 0.8, green: 0.2, snow: 0,
    paint(x, z, out) {
      const n = fbm3(x * 0.07, 5, z * 0.07, 3);
      const r = Math.max(Math.abs(x), Math.abs(z));
      out[0] = smooth(0.48, 0.6, n);
      out[1] = Math.max(smooth(7.5, 6, r), smooth(5.2, 4.4, Math.hypot(Math.abs(x) - 21, Math.abs(z) - 21))) * (0.6 + n * 0.7);
      out[3] = smooth(H - 5, H + 3, r) * smooth(0.45, 0.6, 1 - n);
    },
  });
  const spawns = [[-10, -29, 'north bunker'], [8, 29, 'south bunker'], [27, -27, 'ne tank'], [-27, 27, 'sw tank'], [-25.5, 0, 'west pipe'], [25.5, 0, 'east pipe'], [-27, -28, 'nw tank'], [27, 28, 'se tank']];
  for (const [x, z] of spawns) C.reserve(x, z, 3);
  perimeter(C, rng, H, ['danger', 'fuel', 'voltage', 'tag1', 'bare', 'restricted']);
  for (const h of [
    { id: 'CONTROL', backDoor: false, x: -30, z: -13, w: 9, d: 11.4, floors: 2, wallKey: 'concrete', streetSide: 1, damage: 0.3 },
    { id: 'PUMP', backDoor: false, x: 30, z: 13, w: 9, d: 11.4, floors: 2, wallKey: 'brick', streetSide: 3, damage: 0.4 },
    { id: 'BUNKER_NE', x: 13, z: -29.5, w: 9, d: 7, floors: 1, wallKey: 'block', streetSide: 2, damage: 0.3 },
    { id: 'BUNKER_SW', x: -13, z: 29.5, w: 9, d: 7, floors: 1, wallKey: 'plaster_sand', streetSide: 0, damage: 0.4 },
  ]) C.skirt(rng, C.house(rng, { ...h, shop: false }), { density: 0.5 });
  // the tower
  C.prop('rusttower', 0, 0, 0, 0, { tint: '#7a5238' });
  for (const sx of [-4, 4]) for (const sz of [-4, 4]) A.box('metal', sx, 3.05, sz, 0.5, 6.1, 0.5);
  for (const sx of [-2.8, 2.8]) for (const sz of [-2.8, 2.8]) A.box('metal', sx, 7.4, sz, 0.34, 2.6, 0.34);
  A.box('metal', 0, 3.0, 0, 9.2, 0.44, 9.2);
  A.box('metal', 0, 6.1, 0, 6.4, 0.44, 6.4);
  A.box('metal', 0, 9, 0, 6.8, 0.5, 6.8);
  A.box('metal', 0, 1.4, 0, 3.3, 2.8, 3.3);
  C.occ.push({ x: 0, y: 0, z: 0, w: 2.6, d: 2.6, h: 2.7, shrink: 0.02, top: 0.05 });
  C.reserve(0, 0, 11);
  C.infos.push({ spec: { id: 'TOWER', x: 0, z: 0, w: 9.2, d: 9.2, h: 9, floors: 3, enterable: true }, h: 9 });
  C.ramp(-5.6, -1.6, 0, [1.05, 1.22, 1.15], '#5d5f5c').ramp(0, 7.6, PI, [1.2, 1.22, 1.18], '#6a4a34');
  const up = new THREE.BoxGeometry(1.5, 0.16, 4.6).rotateX(-Math.atan2(3.1, 3.4));
  A.collideGeo('metal', up, new THREE.Matrix4().makeRotationY(PI / 2).setPosition(-0.6, 4.7, 3.9));
  up.dispose();
  C.prop('ramp', -0.6, 3.2, 3.9, PI / 2, { s: [0.72, 1.16, 0.66], solid: false, tint: '#5d5f5c' });
  C.loot.push([1.5, 1.5, 3.3], [0, 0, 6.35]);
  for (const [x, z, t] of [[-21, -21, '#a9886a'], [21, -21, '#b3ab9a'], [-21, 21, '#8e9a94'], [21, 21, '#a8765a']]) C.silo(x, z, 0.76, 0.72, t);
  for (const [x, z, ry] of [[-11.5, -21, 0], [-5.5, -21, 0], [5.5, 21, 0], [11.5, 21, 0], [-21, -6, PI / 2], [-21, 6.5, PI / 2], [21, -6.5, PI / 2], [21, 6, PI / 2]]) { C.prop('piperack', x, 0, z, ry, { tint: '#6a4a34' }); for (const s of [-1, 1]) for (const k of [-1.2, 1.2]) A.box('metal', x + (ry ? k : s * 3), 2.6, z + (ry ? s * 3 : k), 0.26, 5.2, 0.26); C.reserve(x, z, ry ? 3 : 6.4, ry ? 6.4 : 3); }
  stacks(C, rng, [[-15, 0.5, 0, 0, 1], [15, -0.5, 0, 1], [15, -0.5, 0.05, 2, 0, 1]], ['#4f6f86', '#56694f', '#8a4a34']);
  C.run('blastwall', -4.2, -15, 4.2, -15, { step: 1.2, occ: false }).run('blastwall', -4.2, 14.6, 4.2, 14.6, { step: 1.2 });
  C.prop('column', 27.5, 0, -14, 1, { tint: '#a9a79c', s: 0.8 }).mark('CL', 27.5, -14, 2.4, 2.4, 14).prop('column', -28, 0, 14, 2, { tint: '#9a8a74', s: 0.7 }).mark('CL', -28, 14, 2.4, 2.4, 12);
  for (const [k, x, z, ry] of [['wreck', -9.5, 14, 0.6], ['nest', -10, -13, 0.4], ['nest', 10.5, 13, 3.5], ['power', 9.5, -12, 0.2], ['store', -9, 7, 0.7], ['store', 9.6, -5.5, 2], ['yard', 0, -28, 0.1], ['hesco', 0, 27, PI], ['tyres', -16.5, 9.5, 0], ['parked', 28.5, -4, 0.1], ['wreck', -28.5, 6.5, 0.05]]) C.scene(rng, k, x, z, ry).reserve(x, z, 4.6);
  fill(C, rng, H, { n: 16, kinds: ['store', 'rocks', 'tyres', 'trash', 'hesco', 'yard'], stains: 70 });
  skyline(C, rng, H, { trees: 60, kinds: ['deadtree', 'oak', 'pine'], houses: [[-12, -48, 30, 14, 3, 'metal_rust'], [14, 48, 30, 14, 3, 'concrete'], [48, -10, 14, 24, 2, 'metal_dark'], [-48, 12, 14, 24, 2, 'brick_dark']] });
  C.prop('stack', -44, 0, -40).prop('stack', 40, 0, 44).prop('gasball', 46, 0, 18, 0, { tint: '#c4bcac' }).prop('gasball', -46, 0, -16, 1, { tint: '#b8a48c' }).prop('cooltower', 74, -1, -66, 0);
  C.silo(28, -46, 1.1, 1.1).silo(-28, 47, 1.1, 1.1);
  return finishMap(C, H, weights, spawns, { cover: (x, z) => [0, 0.08 + 0.6 * weights.userData.at(x, z, 3)] });
}

/* --------------------------------------------------------- KILLHOUSE -- */

function buildShootHouseMap(A, rng, C) {
  const H = 36;
  const weights = setting(A, C, {
    half: H, layers: ['gravel', 'dirt', 'concrete', 'asphalt', 'grass'], tints: [[0.95, 0.92, 0.86], [1.05, 0.98, 0.88], [0.82, 0.81, 0.78], [0.95, 0.95, 0.95], [1.1, 1, 0.72]], wet: 0.8, green: 0.55, snow: 0,
    paint(x, z, out) {
      const n = fbm3(x * 0.07, 3, z * 0.07, 3);
      out[0] = smooth(0.42, 0.58, n);
      out[1] = smooth(13, 11, Math.abs(x)) * smooth(17, 15, Math.abs(z)) * (0.55 + n * 0.8);
      out[2] = smooth(4, 3, Math.abs(Math.abs(x) - 17)) * 0.85;
      out[3] = smooth(H - 6, H + 2, Math.max(Math.abs(x), Math.abs(z)));
    },
  });
  const spawns = [[-14, -30, 'north spawn A'], [14, 30, 'south spawn B'], [0, -31, 'north sniper deck'], [0, 31, 'south sniper deck'], [-22, 28, 'west junkyard'], [25, -26, 'east office'], [-21, -29, 'nw flank'], [26, 26, 'se flank']];
  for (const [x, z] of spawns) C.reserve(x, z, 3);
  perimeter(C, rng, H, ['restricted', 'notice', 'unit', 'tag2', 'noentry', 'poster']);
  for (const h of [
    { id: 'OFFICE', x: 25, z: 0, w: 12, d: 16, floors: 2, wallKey: 'plaster_sand', streetSide: 3, damage: 0.35, doorBays: { 3: 1, 0: 1 } },
    { id: 'GARAGE', x: -30, z: 18, w: 9, d: 13, floors: 1, wallKey: 'metal_rust', streetSide: 1, damage: 0.45 },
    { id: 'ANNEX', x: -29.6, z: -21, w: 9, d: 9.4, floors: 2, wallKey: 'block', streetSide: 1, damage: 0.35 },
  ]) C.skirt(rng, C.house(rng, { ...h, shop: false }), { density: 0.55 });
  // the plywood killhouse in the middle
  const wall = (x0, z0, x1, z1, o = {}) => C.run('boardwall', x0, z0, x1, z1, { tint: '#8a7a60', ...o });
  wall(-11, -8.6, -5, -5.8).run('boardwall', 5, 5.8, 11, 8.6, { tint: '#8a7a60' });
  C.run('blastwall', -10.6, 6.2, -5.2, 8.4, { step: 1.2 }).run('blastwall', 5.2, -8.4, 10.6, -6.2, { step: 1.2 });
  wall(-9, 0, -3, 0, { gaps: [1] }); wall(3, 0, 9, 0, { gaps: [0] }); wall(0, -4.5, 0, -1.5); wall(0, 1.5, 0, 4.5); wall(-3, -12, 3, -12, { gaps: [1] }); wall(-3, 12, 3, 12, { gaps: [0] });
  for (const s of [-1, 1]) {
    for (const x of [-2.6, 0, 2.6]) C.prop('table_small', x, 0, s * 18.5, 0, { s: [1.5, 1.35, 1.3] });
    C.scene(rng, 'nest', s * 5, s * 18.5, s > 0 ? PI : 0).reserve(s * 5, s * 18.5, 4).reserve(0, s * 18.5, 8, 2.5);
    C.prop('sandbags', 0, 0, s * 9.2, s > 0 ? PI : 0).reserve(0, s * 9.2, 3.4, 1.6);
  }
  // west lane: junkyard; east lane: containers
  stacks(C, rng, [[-23.5, -10, 0, 1, 1], [-23.5, 10.4, 0, 0], [-23.4, 10.4, 0.06, 2, 0, 1], [24, -14.5, 0, 2, 1], [24, 15.5, 0, 0, 1], [27.2, 15.4, 0.03, 1]], ['#4f6f86', '#8a4a34', '#56694f']);
  for (const [k, x, z, ry] of [['wreck', -21, 0, 0.35], ['wreck', -27, -3.5, -0.2], ['parked', -31.5, 4.5, 0.1], ['store', -12, -21, 0.4], ['store', 12, 21, 3], ['tyres', -18.5, 5, 0], ['trash', -33, -6, 1.57], ['yard', 12, -20, 0.2], ['yard', -12.5, 20, 0.1], ['power', 17, -24, 0.6], ['hesco', -13.5, -13.5, 0.4], ['hesco', 13.5, 13.5, 3.5], ['block', 0, -25, 0], ['block', 0, 25, PI]]) C.scene(rng, k, x, z, ry).reserve(x, z, 4.6);
  C.prop('scaffold', -13.2, 0, 0, -PI / 2);
  A.box('wood', -13.2, 2.62, 0, 3.2, 0.12, 3.2);
  for (const sx of [-1.5, 1.5]) for (const sz of [-1.5, 1.5]) A.box('metal', -13.2 + sx, 1.8, sz, 0.12, 3.6, 0.12);
  C.reserve(-13.2, 0, 4).ramp(-17.4, 0, PI / 2, [0.8, 1, 1], '#7a6a56');
  C.loot.push([-13.2, 0, 2.7]);
  C.crane(-4, 0, 0.95, PI / 2, '#a5702c');
  for (const [x, z, ry] of [[-16, -33, -PI / 2], [16, 33, PI / 2], [34, -18, PI], [-34, 8, 0]]) C.prop('lamp_post', x, 0, z, ry);
  fill(C, rng, H, { n: 16, kinds: ['store', 'tyres', 'trash', 'block', 'nest'], stains: 70 });
  skyline(C, rng, H, { trees: 110, houses: [[0, -48, 30, 12, 2, 'concrete'], [0, 48, 30, 12, 2, 'brick'], [49, 4, 13, 22, 3, 'metal_green'], [-49, -14, 13, 20, 2, 'metal_dark'], [-46, 34, 14, 14, 2, 'plaster_cream', 'gable']] });
  C.prop('ctower', 46, 0, -36, 0, { tint: '#6c7460' }).prop('watertower', -48, 0, 14, 0, { tint: '#b5ab98' }).prop('mast', 44, 0, 34, 0, { tint: '#a24a36' });
  return finishMap(C, H, weights, spawns, { cover: (x, z) => [0.6 * weights.userData.at(x, z, 3), 0.1 + 0.5 * weights.userData.at(x, z, 3)] });
}

export function buildCustomMap(mapId, A, rng, city) {
  return { market: buildMarketMap, shipment: buildShipmentMap, rust: buildRustMap, shoothouse: buildShootHouseMap, warzone: buildWarzoneMap }[mapId]?.(A, rng, city) ?? null;
}
