import { heightAt } from './terrain.js';

/**
 * The big silhouettes of the battle-royale map, put together from the Blender
 * pieces in public/models/props.owm. Each function places its set, its cover and
 * its loot through the City.
 */
const PI = Math.PI;

/** Round thing: two crossed boxes to walk into, one inscribed box to hide behind. */
const round = (C, id, x, z, r, h, floors = 4) => {
  for (const ry of [0, PI / 4]) C.A.box('concrete', x, h / 2, z, r * 1.72, h, r * 0.9, ry), C.A.box('concrete', x, h / 2, z, r * 0.9, h, r * 1.72, ry);
  C.mark(id, x, z, r * 2, r * 2, h, { floors, occ: { w: r * 1.2, d: r * 1.2, h: h * 0.96 } });
};

export function reactor(C, rng, x, z) {
  for (const [dx, dz] of [[-44, -10], [-14, -14]]) {
    C.prop('cooltower', x + dx, 0, z + dz, dx);
    round(C, 'CT', x + dx, z + dz, 12, 37);
  }
  for (const dx of [16, 40]) {
    C.prop('dome', x + dx, 0, z - 12, 0, { tint: '#b9b4a6' });
    round(C, 'RD', x + dx, z - 12, 9, 13, 3);
  }
  C.prop('stack', x + 3, 0, z - 20);
  C.mark('SK', x + 3, z - 20, 4.6, 4.6, 30);
  C.house(rng, { id: 'TH', x: x + 27, z: z + 12, w: 39, d: 13, floors: 3, wallKey: 'metal_green', streetSide: 2, damage: 0.25, doorBays: { 2: 6, 0: 3 } });
  C.house(rng, { id: 'CTL', x: x - 30, z: z + 14, w: 18, d: 10.5, floors: 2, wallKey: 'concrete', streetSide: 2, damage: 0.3 });
  for (const [dx, dz] of [[16, 0.5], [40, 0.5]]) { C.prop('piperack', x + dx, 0, z + dz, PI / 2, { tint: '#5d6a66' }); C.reserve(x + dx, z + dz, 3, 7); }
  for (let i = 0; i < 4; i++) { C.prop('piperack', x - 12 + i * 6, 0, z + 3, 0, { tint: '#5d6a66' }); C.reserve(x - 12 + i * 6, z + 3, 7, 3.2); }
  C.prop('gasball', x - 8, 0, z + 14, 0, { tint: '#c3beb2' });
  round(C, 'GB', x - 8, z + 14, 4.3, 8.5, 2);
  C.run('perimwall', x - 60, z - 27, x + 56, z - 27, { gaps: [9, 27], occ: true });
  C.run('fence', x - 60, z + 24, x + 60, z + 24, { gaps: [4, 5, 13, 18, 19, 20, 30, 31] });
  C.loot.push([x - 30, z + 21], [x - 18, z + 7], [x + 2, z - 6], [x + 28, z - 1], [x + 52, z + 10], [x + 6, z + 18]);
}

export function stadium(C, rng, x, z) {
  const { A } = C;
  const RX = 24, RZ = 36, N = 24;
  for (let i = 0; i < N; i++) {
    if (i % 6 === 0) continue; // four gates
    const a = (i / N) * PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const l = Math.hypot(ca / RX, sa / RZ);
    const nx = ca / RX / l, nz = sa / RZ / l;
    const ry = Math.atan2(nx, nz);
    const k = ((PI * 2 * Math.sqrt(RX * RX * sa * sa + RZ * RZ * ca * ca)) / N + 1.4) / 8.4;
    const at = (o) => [x + ca * RX + nx * o, z + sa * RZ + nz * o];
    const [px, pz] = at(-3.4);
    C.prop('stand', px, 0, pz, ry, { s: [k, 1, 1], tint: i % 2 ? '#3d5f80' : '#7d8a92' });
    for (let s = 0; s < 9; s++) { const [bx, bz] = at(-3.4 + s * 0.86 + 0.44); const h = 0.42 * (s + 1); A.box('concrete', bx, h / 2, bz, 8.4 * k, h, 0.88, ry); }
    const [wx, wz] = at(4.6);
    A.box('concrete', wx, 4.7, wz, 8.4 * k, 9.4, 0.5, ry);
    const [rx, rz] = at(1);
    A.box('metal', rx, 10, rz, 8.4 * k, 0.14, 9, ry);
    C.occ.push({ x: wx, y: 0, z: wz, w: 8.4 * k, d: 0.44, h: 9.4, ry, shrink: 0.04, top: 0.1 });
    if (i % 3 === 1) C.loot.push([x + ca * (RX - 7), z + sa * (RZ - 7)]);
    C.mark('ST', px + nx * 4, pz + nz * 4, 8.4, 8.4, 10, { floors: 3 });
  }
  const line = (dx, dz, w, d) => C.decal('line', x + dx, 0, z + dz, d > w ? 0 : PI / 2, Math.min(w, d) * 6.2, Math.max(w, d));
  for (const s of [-1, 1]) { line(s * 13, 0, 0.14, 44); line(0, s * 22, 26, 0.14); line(0, s * 16.5, 14, 0.12); for (const k of [-7, 7]) line(k, s * 19.2, 0.12, 5.5); }
  line(0, 0, 26, 0.14);
  for (const s of [-1, 1]) {
    C.prop('goal', x, 0, z + s * 22, s > 0 ? PI : 0);
    A.box('metal', x, 1.2, z + s * 22, 7.3, 0.12, 0.12);
    for (const k of [-1, 1]) { C.prop('floodlight', x + s * 29, 0, z + k * 37, Math.atan2(-s * 29, -k * 37)); C.reserve(x + s * 29, z + k * 37, 2); }
    C.scene(rng, 'nest', x + s * 7, z + s * 3, s * 1.2);
    C.scene(rng, 'hesco', x - s * 6, z + s * 11, s);
  }
  C.scene(rng, 'wreck', x + 1, z - 2, 0.7).reserve(x, z, 34, 50);
  C.loot.push([x + 4, z - 5], [x - 4, z + 7]);
}

export function towers(C, rng, x, z) {
  for (const [dx, dz, w, d, f, wall, enterable] of [
    [-48, 6, 15, 12, 6, 'plaster_cream', true], [-22, -7, 15, 15, 10, 'tower', false], [7, 7, 18, 12, 7, 'plaster_pink', true],
    [31, -8, 15, 12, 12, 'tower', false], [54, 6, 15, 12, 6, 'plaster_blue', true],
  ]) C.skirt(rng, C.house(rng, { id: 'HR', x: x + dx, z: z + dz, w, d, floors: f, wallKey: wall, streetSide: 2, damage: 0.12, enterable, shop: true }), { density: 0.5 });
  C.prop('fountain', x + 5, 0, z - 14);
  C.A.box('concrete', x + 5, 0.4, z - 14, 6, 0.8, 6);
  C.reserve(x + 5, z - 14, 7.5);
  C.prop('playground', x + 32, 0, z + 9, 0.4).reserve(x + 32, z + 9, 5);
  for (const [dx, dz] of [[-35, 12], [-34, 2], [-8, 14], [19, 12], [20, -16], [43, 9], [-40, -15], [44, -16], [-6, -18], [32, 16]]) if (C.free(x + dx, z + dz, 1)) { C.tree(rng, dx % 2 ? 'birch' : 'oak', x + dx, 0, z + dz, { s: rng.range(0.75, 1) }); C.reserve(x + dx, z + dz, 2); }
  for (const dx of [-3, 0, 3]) C.prop('bench', x + 5 + dx * 1.7, 0, z - 18.6 + Math.abs(dx) * 0.2, 0);
}

export function airfield(C, rng, x, z) {
  const pads = [[-14, -12], [12, -12], [-14, 14]];
  for (const [dx, dz] of pads) {
    for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2; C.decal('line', x + dx + Math.cos(a) * 5.6, 0, z + dz + Math.sin(a) * 5.6, -a, 1.6, 2.25); }
    for (const s of [-1, 1]) C.decal('line', x + dx + s * 1.3, 0, z + dz, 0, 2.6, 3.8);
    C.decal('line', x + dx, 0, z + dz, PI / 2, 2.4, 2.8);
    C.decal('skid', x + dx + 3, 0, z + dz + 5, dx, 5, 2.4);
    C.reserve(x + dx, z + dz, 12);
  }
  const [tx, tz] = [x + 22, z + 18];
  C.prop('ctower', tx, 0, tz, PI, { tint: '#b8b2a2' });
  C.mark('AT', tx, tz, 6, 6, 17, { floors: 4, occ: { w: 4.6, d: 4.6, h: 12.8 } });
  hangar(C, rng, x + 1, z + 21, PI, '#7f8a7c');
  for (const s of [0, 1]) C.scene(rng, s ? 'power' : 'store', x + 25 - s * 6, z - 24 + s * 3, 0.3).reserve(x + 25 - s * 6, z - 24 + s * 3, 5);
  C.run('fence', x - 33, z + 34, x + 33, z + 34, { gaps: [7, 8, 18] });
  C.run('fence', x + 34, z - 32, x + 34, z + 32, { gaps: [9, 10] });
  C.prop('mast', x + 29, 0, z + 4, 0, { tint: '#a24a36' }).reserve(x + 29, z + 4, 3);
  C.A.box('metal', x + 29, 5, z + 4, 1, 10, 1);
  C.loot.push([x + 24, z - 20], [x - 26, z + 2], [x, z - 20], [x + 14, z + 6]);
  return pads.map(([dx, dz]) => [x + dx, z + dz]);
}

/** Half-round hangar, 18 x 20, open on the side `ry` faces. */
export function hangar(C, rng, x, z, ry, tint = '#77806f') {
  const { A } = C;
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (dx, dz) => [x + c * dx + s * dz, z - s * dx + c * dz];
  C.prop('hangar', x, 0, z, ry, { tint });
  for (const k of [-1, 1]) {
    const [wx, wz] = P(k * 8.8, 0);
    A.box('metal', wx, 1.9, wz, 0.4, 3.8, 20, ry);
    const [ux, uz] = P(k * 7.4, 0);
    A.box('metal', ux, 4.9, uz, 2.2, 2.4, 20, ry);
    const [vx, vz] = P(k * 4.4, 0);
    A.box('metal', vx, 7, vz, 4.6, 1.4, 20, ry);
    const [fx, fz] = P(k * 7.4, 9.9);
    A.box('metal', fx, 2.6, fz, 3, 5.2, 0.2, ry);
    C.occ.push({ x: wx, y: 0, z: wz, w: 0.3, d: 19.6, h: 3.6, ry, shrink: 0.02, top: 0.05 });
  }
  const [bx, bz] = P(0, -9.9);
  A.box('metal', bx, 4, bz, 18, 8, 0.2, ry);
  A.box('metal', x, 8, z, 9, 0.3, 20, ry);
  C.occ.push({ x: bx, y: 0, z: bz, w: 13, d: 0.16, h: 6, ry, shrink: 0.02, top: 0.05 });
  C.mark('HG', x, z, 18, 20, 8.2, { ry, enterable: true, floors: 1 });
  for (const [id, dx, dz, r, tint2] of [['workbench', -7, -6, PI / 2], ['shelf', -7.3, -2.5, PI / 2], ['shelf', -7.3, -1.2, PI / 2], ['crate_b', 5.6, -7.8, 0.1], ['crate_c', 4.2, -8.2, 0.4], ['crate_b', 6.2, -5.9, -0.05], ['barrel_blue', 7, -3.9, 0], ['barrel_red', 6.4, -3.4, 0], ['locker', -3, -9.3, 0], ['locker', -1.7, -9.3, 0], ['milbox', 0.8, -8.9, 0.1], ['pallet', 6.4, 1.6, 0.2], ['tyres', -7, 3.6, 0], ['generator', 6.8, 5, PI / 2, '#5d644b']]) {
    const [px, pz] = P(dx, dz);
    C.prop(id, px, 0.03, pz, ry + r, { tint: tint2 });
  }
  for (const [n, dx, dz, w] of [['oil', 1, 1, 3], ['stain', -3, -4, 4], ['tracks', 0, 5, 6]]) { const [px, pz] = P(dx, dz); C.decal(n, px, 0.03, pz, ry + PI / 2, w, n === 'tracks' ? 3 : w); }
  const [nx, nz] = P(7.4, 10.03);
  C.decal(rng.pick(['a1', 'b2', 'c7', 'n04', 'n17']), nx, 2.9, nz, ry, 2, 2, true);
  for (const [dx, dz] of [[-2, -5], [2, -1], [0, 6]]) C.loot.push([...P(dx, dz), 0.05]);
  C.reserve(...P(0, 13), 10);
}

/** Turbines on the north-east ridge. Returns the rotor hubs. */
export function windFarm(C, rng, x, z) {
  const hubs = [];
  for (const [dx, dz] of [[-10, 6], [16, -12]]) {
    const y = heightAt(x + dx, z + dz) - 0.3;
    C.prop('turbine', x + dx, y, z + dz, PI, { s: [1.3, 1.4, 1.3] });
    C.reserve(x + dx, z + dz, 7);
    hubs.push([x + dx, y + 25.45 * 1.4, z + dz + 2.1]);
    C.loot.push([x + dx + 4, z + dz + 3]);
  }
  return hubs;
}

/** Timber pavilion on a pier over the open lake. */
export function pavilion(C, x, z) {
  const { A } = C;
  C.prop('gazebo', x, 0.1, z);
  A.box('wood', x, 0.12, z, 7.6, 0.5, 7.6);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) A.box('wood', x + sx * 3.2, 1.9, z + sz * 3.2, 0.3, 3.4, 0.3);
  for (let i = 0; i < 7; i++) C.prop('dock', x + 5.2 + i * 2.95, 0.3, z, 0, { s: [1, 1, 1.25] });
  A.box('wood', x + 14, 0.2, z, 21, 0.3, 2.5);
  C.mark('PV', x, z, 8, 8, 5);
  C.loot.push([x + 1, z + 1, 0.4], [x + 20, z, 0.4]);
}
