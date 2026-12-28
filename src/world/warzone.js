import * as THREE from 'three';
import { HALF, LAKES, ROADS, buildTerrain, heightAt, lakeAt, roadGap, snowAt, waterAt } from './terrain.js';
import { airfield, hangar, pavilion, reactor, stadium, towers, windFarm } from './landmarks.js';

/**
 * DUSTHAVEN — the battle-royale map, 400 x 400 m. A flat built-up middle with a
 * band of hills, forest and big landmarks around it; snow in the north:
 *
 *   FROZEN LAKE |        REACTOR          | WIND FARM
 *   ------------+-------------------------+----------
 *   TIMBERLINE  | REFINERY    FREIGHT PORT|
 *    THE PIT    |        DOWNTOWN         | STADIUM
 *               | SUBURBS     ARMY BASE   |
 *   ------------+-------------------------+----------
 *   LAKESIDE    |       HIGH-RISES        | AIRFIELD
 *
 * Downtown is deliberately a dense block of solid multi-storey buildings: it is
 * what everything else hides behind, so it carries the occlusion culling.
 */
export const WARZONE_HALF = HALF;

/** Named drops: [name, x, z, radius]. Drawn on the map, used to spread loot and bots. */
export const WARZONE_POIS = [
  ['DOWNTOWN', 0, 0, 50],
  ['REFINERY', -88, -88, 36],
  ['FREIGHT PORT', 88, -88, 38],
  ['SUBURBS', -88, 88, 40],
  ['ARMY BASE', 90, 88, 38],
  ['WATER TOWERS', 108, 0, 20],
  ['REACTOR', 10, -168, 46],
  ['STADIUM', 168, 0, 30],
  ['HIGH-RISES', 4, 172, 46],
  ['AIRFIELD', 164, 164, 28],
  ['WIND FARM', 166, -160, 24],
  ['TIMBERLINE', -172, -40, 26],
  ['FROZEN LAKE', -160, -160, 24],
  ['LAKESIDE', -158, 156, 34],
];

/** The Pit: walled 1v1 arena for the second-chance fight. LEVEL space. */
export const PIT = { x: -122, z: 0, hw: 15, hd: 11 };

const PAINT = ['#4f6f86', '#8a4a34', '#56694f', '#4a5257', '#a08242', '#7d8286'];

/** What is parked where. Nothing else is placed on these spots. */
const VEHICLES = (pads) => [
  ...pads.slice(0, 2).map(([x, z]) => ['heli', x, z, 0.6]), ['heli', 66, 34, 0],
  ['boat', -134.5, 162.5, Math.PI / 2], ['boat', -150, 138, 0],
  ['buggy', 61, -30, 0], ['buggy', -61, 86, Math.PI], ['buggy', 100, -137, 1.57], ['buggy', -137, -92, 0],
  ['quad', -100, -2, 1.57], ['quad', -137, 34, 0], ['quad', -96, -137, -1.57], ['quad', 30, 137, 1.57],
  ['jeep', 2, 92, 0], ['jeep', -92, 61, 1.57], ['jeep', 143, 60, Math.PI], ['jeep', 34, -137, -1.57],
  ['sedan', 1.6, 30, Math.PI], ['sedan', -30, 61, 1.57], ['sedan', 55, 60, 0], ['sedan', -40, 143, 1.57], ['sedan', 137, -30, 0],
  ['rhino', 84, 61, -1.57], ['rhino', -61, -34, 0], ['rhino', 143, 122, 0],
  ['truck', 90, -61, 1.57], ['truck', -2, -92, 0], ['truck', 118, 137, 1.57],
];

export function buildWarzoneMap(A, rng, C) {
  const H = WARZONE_HALF;
  C.ground = heightAt;
  const { water, weights } = buildTerrain(A, rng);
  const { x: gx, z: gz, hw, hd } = PIT;
  const tree = (x, z, s) => C.tree(rng, snowAt(x, z) > 0.4 ? 'pinesnow' : rng.pick(['oak', 'oak', 'birch']), x, heightAt(x, z), z, s ? { s } : {});

  // ---- keep clear: vehicles, the Pit, spawn points ----
  const vehicleSpots = VEHICLES([[150, 152], [176, 152]]);
  for (const [, x, z] of vehicleSpots) C.reserve(x, z, 7);
  C.reserve(gx, gz, hw * 2 + 3, hd * 2 + 3);

  // ---- road paint: dashes, crossings, manholes, cracks, rubber ----
  for (const [x0, z0, x1, z1, w] of ROADS) {
    const alongX = z0 === z1;
    const l = alongX ? x1 - x0 : z1 - z0;
    const at = (t, o) => (alongX ? [x0 + t, z0 + o] : [x0 + o, z0 + t]);
    const ry = alongX ? Math.PI / 2 : 0;
    const main = w >= 3.1;
    for (let t = 6; t < l - 4; t += 10) {
      const [x, z] = at(t, 0);
      const cross = ROADS.some((r) => (r[2] === r[0]) === alongX && Math.abs((alongX ? r[0] - x : r[1] - z)) < r[4] + 3 && (alongX ? z > r[1] && z < r[3] : x > r[0] && x < r[2]));
      if (cross) continue;
      if (main) C.decal('line', x, heightAt(x, z), z, ry, 0.95, 3.4);
      const q = rng.float();
      const [px, pz] = at(t + 3, rng.range(-0.6, 0.6) * w);
      const y = heightAt(px, pz);
      if (q < 0.10) C.decal('manhole', px, y, pz, 0, 1.0);
      else if (q < 0.24) C.decal(rng.pick(['crack', 'crack2']), px, y, pz, q * 40, rng.range(2, 3.6));
      else if (q < 0.32) C.decal('skid', px, y, pz, ry + Math.PI / 2 + rng.range(-0.2, 0.2), 6, 2.2);
      else if (q < 0.42) C.decal(rng.pick(['oil', 'stain', 'stain', 'leaves', 'litter', 'drift']), px, y, pz, q * 30, rng.range(1.4, 3));
      if (q > 0.7) { // wheels that left the road
        const [ox, oz] = at(t, (q > 0.85 ? 1 : -1) * (w + 1.6));
        C.decal('tracks', ox, heightAt(ox, oz), oz, ry + Math.PI / 2 + rng.range(-0.1, 0.1), 9, 2.2);
      }
    }
  }
  for (const s of [-1, 1]) for (const k of [-2.3, -1.4, -0.5, 0.4, 1.3, 2.2]) { C.decal('line', s * 5.4, 0, k, Math.PI / 2, 2.6, 2.4); C.decal('line', k, 0, s * 5.4, 0, 2.6, 2.4); }

  // ---- DOWNTOWN: 4 x 4 blocks on a 25 m grid ----
  const walls = ['plaster_cream', 'brick', 'plaster_sand', 'concrete', 'plaster_blue', 'brick_dark', 'plaster_pink', 'plaster_white'];
  const town = [];
  for (let gx2 = 0; gx2 < 4; gx2++) {
    for (let gz2 = 0; gz2 < 4; gz2++) {
      const x = (gx2 - 1.5) * 25, z = (gz2 - 1.5) * 25;
      const street = gx2 < 2 ? 1 : 3;
      const floors = 2 + ((gx2 * 7 + gz2 * 5) % 4);
      town.push(C.house(rng, {
        id: `DT_${gx2}${gz2}`, x, z, w: gx2 % 2 ? 15 : 16, d: gz2 % 2 ? 14.4 : 15, floors,
        wallKey: walls[(gx2 * 2 + gz2 * 3) % walls.length], streetSide: street, damage: 0.14 + 0.05 * ((gx2 + gz2) % 4), shop: (gx2 + gz2) % 3 !== 2,
        doorBays: { [street]: 1, [gz2 < 2 ? 2 : 0]: 3 }, enterable: (gx2 + gz2 * 3) % 5 !== 4,
      }));
      C.loot.push([x + (street === 1 ? 10.5 : -10.5), z], [x, z + 10]);
    }
  }
  // pavements: a kerb along every block front
  const pave = (x, z, len, ry, deep) => {
    const n = Math.round(len / 3), c = Math.cos(ry), s = Math.sin(ry);
    for (let i = 0; i < n; i++) { const t = (i + 0.5 - n / 2) * 3; C.prop('curb', x + c * t, -0.05, z - s * t, ry, { s: [1, 1, deep / 2.2], solid: false }); }
    A.box('concrete', x - s * (deep / 2), 0.02, z - c * (deep / 2), n * 3, 0.13, deep, ry);
  };
  for (const s of [-1, 1]) {
    for (const o of [-37.5, -12.5, 12.5, 37.5]) {
      pave(s * 3.15, o, 18, (s * Math.PI) / 2 + Math.PI, 1.3);
      pave(o, s * 3.15, 18, s > 0 ? Math.PI : 0, 1.3);
    }
  }
  C.wire(rng, 15, 0.75);
  C.prop('statue', 0, 0, 0, 0.8);
  C.A.box('concrete', 0, 0.2, 0, 3.4, 0.4, 3.4);
  C.reserve(0, 0, 4);
  for (const [kind, x, z, ry] of [
    ['wreck', 1.4, 14, 0.2], ['block', 0, 47.5, 0], ['block', 0, -47.5, Math.PI], ['block', 47.5, 0.5, Math.PI / 2], ['block', -47.5, -0.5, -Math.PI / 2],
    ['wreck', -25.4, -9, 0.1], ['wreck', 12, 25.5, 1.4], ['nest', -23.2, 24.5, 0.5], ['nest', 25, -24.5, 3.6], ['parked', -24, 36, 0.03], ['parked', 26.2, 11, 3.1],
    ['parked', -13, -26.2, 1.6], ['parked', 38, 23.8, -1.55], ['parked', 1.9, -34, 3.14], ['parked', -34, 1.8, 1.57], ['hesco', 24, 47.5, 0], ['hesco', -47, 24, 1.57], ['parked', 34, -1.8, -1.57], ['wreck', -1.4, -16, 0.4],
  ]) { C.scene(rng, kind, x, z, ry); C.reserve(x, z, kind === 'block' ? 7.5 : 5); }
  for (const s of [-1, 1]) for (const o of [-37, -13, 13, 37]) {
    for (const [x, z, ry] of [[s * 4.0, o + s * 5.6, s > 0 ? Math.PI : 0], [o + s * 5.6, s * 4.0, s > 0 ? Math.PI / 2 : -Math.PI / 2]]) if (C.free(x, z, 0.1) || true) C.prop('lamp_post', x, 0, z, ry);
  }
  for (const [x, z, ry] of [[4.1, 4.1, Math.PI], [-4.1, -4.1, 0], [4.1, -4.1, Math.PI / 2], [-4.1, 4.1, -Math.PI / 2]]) C.prop('trafficlight', x, 0, z, ry);
  C.prop('busstop', -4.1, 0, 18, Math.PI / 2).prop('busstop', 18, 0, -4.1, 0).prop('billboard', 49, 0, -36, -Math.PI / 2, { tint: '#6d5a48' }).prop('billboard', -49, 0, 38, Math.PI / 2, { tint: '#46606a' });
  for (const i of town) C.skirt(rng, i, { density: 0.8 });

  // ---- REFINERY ----
  const [rx, rz] = [-88, -88];
  for (const [dx, dz, k, h, t] of [[-20, -18, 1.1, 1.05, '#b8b0a0'], [-7, -21, 1.0, 1.0, '#a89f90'], [6, -19, 0.9, 0.85, '#9a6a4a'], [18, -20, 0.9, 0.85, '#b0a898'], [-22, 15, 0.8, 0.75, '#8f9a94'], [21, 14, 1, 0.9, '#a7a094']]) {
    C.silo(rx + dx, rz + dz, k, h, t);
    C.loot.push([rx + dx + 5.4 * k + 1, rz + dz + 1]);
  }
  C.skirt(rng, C.house(rng, { id: 'RF_HALL', x: rx, z: rz + 4, w: 24, d: 14, floors: 2, wallKey: 'metal_rust', streetSide: 2, damage: 0.4, doorBays: { 2: 3, 0: 5 } }), { density: 0.7 });
  C.skirt(rng, C.house(rng, { id: 'RF_OFFICE', x: rx - 6, z: rz + 24.5, w: 12, d: 9, floors: 2, wallKey: 'block', streetSide: 0, damage: 0.3 }), { density: 0.6 });
  for (const [dx, dz] of [[-13, -9], [-1, -10.5], [11, -9]]) { C.prop('column', rx + dx, 0, rz + dz, dx, { tint: '#a9a79c', s: 0.92 }); C.mark('CL', rx + dx, rz + dz, 2.4, 2.4, 17); }
  for (let i = 0; i < 6; i++) if (i !== 2) { C.prop('piperack', rx - 17 + i * 6.05, 0, rz - 13.6, 0, { tint: '#6a4a34' }); C.reserve(rx - 17 + i * 6.05, rz - 13.6, 6.4, 3); }
  C.prop('stack', rx + 27, 0, rz + 2).mark('SK', rx + 27, rz + 2, 4.6, 4.6, 30);
  C.prop('gasball', rx + 12, 0, rz + 24, 0, { tint: '#c9c4b6' });
  C.A.box('metal', rx + 12, 5, rz + 24, 6.4, 8, 6.4);
  C.mark('GB', rx + 12, rz + 24, 8.4, 8.4, 8.6);
  C.run('perimwall', rx - 29, rz - 28, rx + 28, rz - 28, { gaps: [6, 13], occ: true, rng, decal: ['danger', 'tag1', 'poster', 'fuel'] });
  C.run('perimwall', rx - 29.5, rz - 27, rx - 29.5, rz + 25, { gaps: [5, 12], occ: true, rng, decal: ['restricted', 'tag2', 'voltage', 'bare'] });
  C.run('fence', rx + 30, rz - 26, rx + 30, rz + 24, { gaps: [4, 5, 11] });
  C.loot.push([rx - 6, rz + 17], [rx, rz - 16], [rx + 16, rz + 4]);

  // ---- FREIGHT PORT: container stacks, some walk-through ----
  const [px, pz] = [88, -88];
  const codes = ['a1', 'b2', 'c7', 'n04', 'n17', null, null];
  let c = 0;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 4; col++, c++) {
      const x = px + (col - 1.5) * 13 + (row % 2) * 3, z = pz + (row - 2) * 12;
      const open = c % 4 === 2;
      const box = (dx, y, k, o) => C.container(x + dx, z + rng.range(-0.25, 0.25), { y, ry: rng.range(-0.02, 0.02), tint: PAINT[(c * 3 + k) % 6], open: o, code: rng.pick(codes) });
      box(0, 0, 0, open);
      if (!open) {
        box(2.6, 0, 1);
        if (c % 3 === 0) box(0.1, 2.66, 2), c % 2 && box(0.2, 5.32, 4);
        else if (c % 5 === 1) box(2.7, 2.66, 3);
      }
      if (c % 2 === 0) C.loot.push([x - 3, z]);
      if (c % 5 === 0) C.loot.push([x, z, 2.7 + (c % 3 === 0 ? 2.66 : 0)]);
    }
  }
  C.crane(px, pz - 6, 1.32, 0, '#3f6a86').crane(px, pz + 18, 1.32, 0, '#a5702c');
  C.skirt(rng, C.house(rng, { id: 'PT_OFFICE', x: px + 2, z: pz + 38, w: 21, d: 10, floors: 2, wallKey: 'brick', streetSide: 0, damage: 0.2, shop: false }), { density: 0.7 });
  C.ramp(px - 19.5, pz - 29.8, 0);
  C.run('fence', px - 33, pz - 34, px + 33, pz - 34, { gaps: [6, 7, 15] });

  // ---- SUBURBS: houses with tiled roofs, gardens and drives ----
  const [sx, sz] = [-88, 88];
  for (let i = 0; i < 9; i++) {
    const x = sx + ((i % 3) - 1) * 26, z = sz + (Math.floor(i / 3) - 1) * 25;
    const side = i % 2 ? 0 : 2;
    const k = side === 2 ? 1 : -1;
    const flat = i % 4 === 3;
    const h = C.house(rng, { id: `SB_${i}`, x, z, w: i % 2 ? 12 : 11, d: i % 3 ? 10.5 : 9.5, floors: i % 3 === 1 ? 2 : 1 + (i % 2), wallKey: walls[(i * 3 + 1) % walls.length], streetSide: side, damage: 0.14, roof: flat ? 'flat' : 'gable', shop: false, doorBays: { [side]: 1 } });
    C.loot.push([x, z + k * 8]);
    C.scene(rng, i % 3 ? 'parked' : 'wreck', x + 8.6, z + k * 2, 0.03).reserve(x + 8.6, z + k * 2, 4, 6);
    C.run(i % 2 ? 'fencewood' : 'boardwall', x - 10.5, z - k * 9, x + 10.5, z - k * 9, { gaps: [i % 7], tint: '#7a6a56' });
    C.run('fencewood', x - 10.6, z - k * 8.6, x - 10.6, z + k * 5.5, { gaps: [3], tint: '#7a6a56' });
    for (const [dx, dz] of [[-8.6, 6.4], [6.6, -7], [-8.8, -5.4]]) if (C.free(x + dx, z + k * dz, 0.6)) { tree(x + dx, z + k * dz, rng.range(0.7, 1)); C.reserve(x + dx, z + k * dz, 1.4); }
    C.skirt(rng, h, { density: 0.45, kinds: ['trash', 'store', 'tyres'], singles: ['boxes', 'bin', 'bench', 'plant', 'pallet', 'tyre'] });
    C.prop('mailbox', x + 3.4, 0, z + k * 8.4, 0);
  }
  C.prop('playground', sx + 13, 0, sz + 12, 0.5).reserve(sx + 13, sz + 12, 5);

  // ---- ARMY BASE ----
  const [bx, bz] = [90, 88];
  for (const [i, dx] of [-21, 4, 29].entries()) hangar(C, rng, bx + dx, bz - 14, 0, ['#66705a', '#7c7f78', '#66705a'][i]);
  for (const [i, dx] of [-20, 0, 20].entries()) C.skirt(rng, C.house(rng, { id: `AB_BARRACK${i}`, x: bx + dx, z: bz + 22, w: 12, d: 9, floors: 1 + (i === 1), wallKey: i === 1 ? 'concrete' : 'metal_green', streetSide: 0, damage: 0.12, shop: false }), { density: 0.6, singles: ['milbox', 'sandbags', 'crate_c', 'barrel_blue', 'bench', 'boxes'] });
  for (const [k, dx, dz, ry] of [['hesco', -28, 7, 0.1], ['nest', -10, 8, 0], ['nest', 10, 8, 3.1], ['hesco', 27, 7, -0.1], ['power', 14, 2, 0.3], ['store', -9, 1, 1]]) C.scene(rng, k, bx + dx, bz + dz, ry).reserve(bx + dx, bz + dz, 5);
  for (const [dx, dz, ry] of [[-10, 14, 0], [10, 14, 0]]) { C.prop('tent', bx + dx, 0, bz + dz, ry, { tint: ['canvas', '#6e7257'], s: 0.85 }); C.reserve(bx + dx, bz + dz, 7); }
  C.prop('camonet', bx + 1, 0, bz + 9, 0.1).reserve(bx + 1, bz + 9, 5);
  C.prop('ctower', bx - 34, 0, bz - 2, Math.PI / 2, { tint: '#6c7460', s: 0.8 }).mark('AT', bx - 34, bz - 2, 5, 5, 14, { occ: { w: 3.6, d: 3.6, h: 10 } });
  C.run('perimwall', bx - 37, bz + 29.5, bx + 42, bz + 29.5, { gaps: [7, 8, 17, 18], occ: true, rng, decal: ['restricted', 'danger', 'sector', 'unit', 'notice'] });
  C.run('perimwall', bx + 42.5, bz - 25, bx + 42.5, bz + 29, { gaps: [5, 12], occ: true, rng, decal: ['restricted', 'noentry', 'tag2'] });

  // ---- WATER TOWERS ----
  for (const dz of [-14, 0, 14]) {
    C.prop('watertower', 108, 0, dz, dz, { tint: ['#9fb0b4', '#b5ab98', '#8fa3a0'][(dz + 14) / 14] });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; A.box('metal', 108 + Math.cos(a) * 3.9, 5, dz + Math.sin(a) * 3.9, 0.4, 10, 0.4); }
    A.box('metal', 108, 12.8, dz, 6.4, 6, 6.4);
    A.box('metal', 108, 5, dz, 0.9, 10, 0.9);
    C.mark('WT', 108, dz, 8.6, 8.6, 16);
  }
  for (const [k, dx, dz] of [['store', 99, -7], ['yard', 98.5, 6], ['power', 116, 7], ['trash', 116, -7]]) C.scene(rng, k, dx, dz, dx).reserve(dx, dz, 5);
  C.loot.push([101, -7], [101, 7], [114, 0]);

  // ---- THE PIT ----
  for (const [x0, z0, x1, z1, ry] of [[gx - hw, gz - hd, gx + hw, gz - hd, 0], [gx - hw, gz + hd, gx + hw, gz + hd, Math.PI], [gx - hw, gz - hd, gx - hw, gz + hd, 1], [gx + hw, gz - hd, gx + hw, gz + hd, 1]]) {
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / 3), a = -Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; for (const y of [0, 3.55]) C.prop('perimwall', x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, a, { s: [l / n / 3, y ? 0.95 : 1, 1], solid: false }); }
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    A.box('concrete', cx, 3.5, cz, l, 7, 0.5, a);
    C.occ.push({ x: cx, y: 0, z: cz, w: l, d: 0.3, h: 7, ry: a, shrink: 0.02, top: 0.05 });
    C.infos.push({ spec: { id: `PIT_${C.infos.length}`, x: cx, z: cz, w: ry === 1 ? 0.8 : l, d: ry === 1 ? l : 0.8, h: 7 }, h: 7 });
  }
  C.prop('crate_b', gx, 0, gz - 0.7).prop('crate_b', gx, 0, gz + 0.75).prop('crate_b', gx, 1.4, gz, 0.1);
  for (const s of [-1, 1]) for (const k of [-1, 1]) { C.prop('jersey', gx + s * 7, 0, gz + k * 5, 0.05 + Math.PI / 2, {}).prop('tyres', gx + s * 10, 0, gz + k * 1.6); C.prop('sandbags', gx + s * 4, 0, gz + k * 7.6, k * 0.1); }
  C.decal('blast', gx + 3, 0, gz + 2, 1, 6).decal('drift', gx - 6, 0, gz, 2, 5).decal('oil', gx - 2, 0, gz - 4, 0, 2.4);

  // ---- the outer ring ----
  reactor(C, rng, 10, -172);
  stadium(C, rng, 168, 0);
  towers(C, rng, 0, 172);
  const pads = airfield(C, rng, 164, 164);
  const hubs = windFarm(C, rng, 166, -160);
  pavilion(C, -158, 156);

  // ---- poles and cables beside the outer roads ----
  for (const [x0, z0, x1, z1, off] of [[-140, -58, 140, -58, -6.4], [-140, 58, 140, 58, 6.4], [-58, -140, -58, 140, -6.4], [58, -140, 58, 140, 6.4]]) {
    let last = null;
    const n = 11;
    for (let i = 0; i <= n; i++) {
      const alongX = z0 === z1;
      const x = x0 + ((x1 - x0) * i) / n + (alongX ? 0 : off), z = z0 + ((z1 - z0) * i) / n + (alongX ? off : 0);
      if (!C.free(x, z, 0.4) || roadGap(x, z) < 0.6) { last = null; continue; }
      C.prop('powerpole', x, heightAt(x, z), z, alongX ? 0 : Math.PI / 2);
      C.reserve(x, z, 1.4);
      const y = heightAt(x, z) + 8.5;
      if (last) for (const k of [-0.95, 0, 0.95]) C.cable([last[0] + (alongX ? 0 : k), last[1], last[2] + (alongX ? k : 0)], [x + (alongX ? 0 : k), y, z + (alongX ? k : 0)], 1.1, 0.02);
      last = [x, y, z];
    }
  }
  for (const [x, z, ry, t] of [[-52, -64, 0.3, '#6a5a44'], [64, 52, -2.4, '#4a5a64'], [52, 146, Math.PI, '#6d4a3c'], [-134, -50, 1.2, '#59624c'], [134, 60, -1.4, '#5a4c40']]) if (C.free(x, z, 3)) C.prop('billboard', x, heightAt(x, z), z, ry, { tint: t }).reserve(x, z, 6);

  // ---- small camps, wrecks and cover in the ground between landmarks ----
  const open = (x, z, r) => Math.max(Math.abs(x), Math.abs(z)) < H - 4 && C.free(x, z, r) && roadGap(x, z) > r + 0.6 && LAKES.every((l) => lakeAt(l, x, z) < -0.06);
  const kinds = ['store', 'nest', 'wreck', 'yard', 'hesco', 'block', 'rocks', 'tyres', 'trash', 'rocks', 'power', 'wreck'];
  let placed = 0;
  for (let i = 0; i < 1500 && placed < 130; i++) {
    const m = placed < 100 ? 145 : H - 8;
    const x = rng.range(-m, m), z = rng.range(-m, m);
    if (!open(x, z, 3.4)) continue;
    const y = heightAt(x, z);
    if (Math.abs(heightAt(x + 2, z) - y) > 0.5 || Math.abs(heightAt(x, z + 2) - y) > 0.5) continue;
    C.scene(rng, kinds[placed % kinds.length], x, z, rng.range(0, 6.28), y - 0.04).reserve(x, z, 6);
    if (placed % 3 === 0) C.loot.push([x + 2.8, z + 2.8]);
    placed++;
  }
  // stray walls and ruins that break the long views
  for (let i = 0, n = 0; i < 400 && n < 22; i++) {
    const x = rng.range(-138, 138), z = rng.range(-138, 138);
    if (!open(x, z, 6)) continue;
    const a = rng.range(0, 3.1), l = rng.pick([6, 9]);
    C.run('perimwall', x - Math.cos(a) * l / 2, z - Math.sin(a) * l / 2, x + Math.cos(a) * l / 2, z + Math.sin(a) * l / 2, { occ: true, rng, decal: ['tag1', 'tag2', 'pocks', 'bare', 'poster'] });
    C.scene(rng, 'trash', x + 2 * Math.sin(a), z - 2 * Math.cos(a), -a);
    n++;
  }

  // ---- woods, boulders and undergrowth ----
  let trees = 0;
  for (let i = 0; i < 3200 && trees < 470; i++) {
    const x = rng.range(-H - 2, H + 2), z = rng.range(-H - 2, H + 2);
    const out = Math.max(Math.abs(x), Math.abs(z));
    // thick on the hills, thinning out toward the middle
    const want = out > 148 ? (x < -145 ? 1 : 0.62) : out > 118 ? 0.24 : out > 52 ? 0.13 : 0;
    if (rng.float() > want || !C.free(x, z, 1) || roadGap(x, z) < 2 || LAKES.some((l) => lakeAt(l, x, z) > -0.08)) continue;
    const snow = snowAt(x, z);
    const kind = snow > 0.45 ? 'pinesnow' : x < -130 || snow > 0.25 || rng.float() < 0.3 ? 'pine' : rng.float() < 0.08 ? 'deadtree' : rng.float() < 0.3 ? 'birch' : 'oak';
    C.tree(rng, kind, x, heightAt(x, z), z).reserve(x, z, 2);
    if (trees % 14 === 0) C.loot.push([x + 2, z + 1.5]);
    trees++;
  }
  // the slopes nobody can reach: trees for the skyline only
  for (let i = 0; i < 420; i++) {
    const a = rng.range(0, Math.PI * 2);
    const k = ((H + 9) / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))) * rng.range(1.0, 1.35);
    const x = Math.cos(a) * k, z = Math.sin(a) * k;
    if (Math.max(Math.abs(x), Math.abs(z)) < 217) C.tree(rng, z < -60 ? 'pinesnow' : 'pine', x, heightAt(x, z) - 0.3, z, { solid: false, s: rng.range(0.9, 1.5) });
  }
  for (let i = 0, n = 0; i < 700 && n < 80; i++) {
    const x = rng.range(-H + 5, H - 5), z = rng.range(-H + 5, H - 5);
    if (Math.max(Math.abs(x), Math.abs(z)) < 62 || !open(x, z, 2)) continue;
    const s = rng.range(0.4, 1.35);
    C.prop(`boulder_${n % 3}`, x, heightAt(x, z) - 0.15 * s, z, rng.range(0, 6.28), { s }).reserve(x, z, 3 * s);
    n++;
  }
  for (const [x, z, s] of [[-196, 60, 1.6], [-190, -96, 1.8], [196, -96, 1.7], [196, 96, 1.5], [104, -196, 1.6], [-96, -194, 1.8], [-90, 196, 1.5], [104, 197, 1.7]]) C.prop('cliff', x, heightAt(x, z) - 1, z, rng.range(0, 6.28), { s }).reserve(x, z, 12);
  for (let i = 0, n = 0; i < 1800 && n < 520; i++) {
    const x = rng.range(-H, H), z = rng.range(-H, H);
    if (snowAt(x, z) > 0.4 || weights.userData.at(x, z, 1) > 0.4 || !C.free(x, z, 0.3)) continue;
    C.tree(rng, rng.float() < 0.7 ? 'bush' : 'sapling', x, heightAt(x, z), z, { s: rng.range(0.6, 1.25) });
    n++;
  }

  const spawns = WARZONE_POIS.flatMap(([name, x, z, r]) => [
    [x + (x === 0 ? 0 : r * 0.55), z + r * 0.98, 0, name.toLowerCase()],
    [x - r * 0.98, z + (z === 0 ? 12.5 : 0), -Math.PI / 2, name.toLowerCase()],
  ]);
  return {
    infos: C.infos, occSpecs: C.occ, loot: C.loot, spawns, water, weights, hubs, pads, vehicleSpots,
    bounds: new THREE.Box3(new THREE.Vector3(-H - 1, -2, -H - 1), new THREE.Vector3(H + 1, 46, H + 1)),
    groundHeight: heightAt, waterAt,
    isOpen: (x, z, m = 0.4) => Math.abs(x) < H - m && Math.abs(z) < H - m && C.infos.every(({ spec: b }) => Math.abs(x - b.x) > b.w / 2 + m || Math.abs(z - b.z) > b.d / 2 + m),
    /** Ground tones for the minimap, drawn in level space. */
    mapArt(g) {
      const S = 5;
      for (let x = -H; x < H; x += S) {
        for (let z = -H; z < H; z += S) {
          const s2 = snowAt(x, z) * (Math.max(Math.abs(x), Math.abs(z)) > 56 ? 1 : 0);
          const hill = Math.min(1, Math.max(0, heightAt(x, z) / 6)) * 16;
          const c = [78 + s2 * 72 + hill, 92 + s2 * 66 + hill, 74 + s2 * 98 + hill].map(Math.round);
          g.fillStyle = `rgb(${c})`;
          g.fillRect(x, z, S + 0.4, S + 0.4);
        }
      }
      for (const l of LAKES) {
        g.fillStyle = l.frozen ? '#a9c4d2' : '#2f5563';
        g.beginPath();
        g.ellipse(l.x, l.z, l.rx, l.rz, 0, 0, 7);
        g.fill();
      }
      g.fillStyle = '#9aa3a8';
      for (const [x0, z0, x1, z1, w] of ROADS) g.fillRect(x0 === x1 ? x0 - w : x0, z0 === z1 ? z0 - w : z0, x0 === x1 ? w * 2 : x1 - x0, z0 === z1 ? w * 2 : z1 - z0);
      g.fillStyle = '#4d7a45';
      g.fillRect(153, -23, 30, 46);
    },
  };
}
