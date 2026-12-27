import * as THREE from 'three';
import { BOX, BOX_THIN, IDENT, LL } from './kit.js';
import { fbm3, paintMasks } from './util.js';
import { sandbagWall } from './dressing.js';
import { buildBuilding } from './buildings.js';

export const MAP_ORDER = ['market', 'shipment', 'rust', 'shoothouse'];

export const MAPS = {
  market: {
    id: 'market',
    name: 'KARKH MARKET',
    tag: 'CRASH / BACKLOT',
    zone: 'ZONE 01 · MARKET',
    fogColor: 0xd4c3ac,
    fogNear: 46,
    fogFar: 108,
    maxViewDist: 112,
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
    fogNear: 36,
    fogFar: 82,
    maxViewDist: 86,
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
    fogNear: 42,
    fogFar: 94,
    maxViewDist: 98,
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
    fogNear: 40,
    fogFar: 90,
    maxViewDist: 94,
    yaw: 0,
    tx: 0,
    tz: 0,
  },
};

export function getMapMeta(id) {
  return MAPS[id] ?? MAPS.market;
}

/* -------------------------------------------------------------------------- */
/*  Shared modular CoD map construction helpers                               */
/* -------------------------------------------------------------------------- */

function buildFlatGround(A, halfSpan, baseKey = 'dirt', roadCross = true) {
  const S = halfSpan * 2 + 40;
  const N = 16;
  const terrain = new THREE.PlaneGeometry(S, S, N, N);
  terrain.rotateX(-Math.PI / 2);
  const pa = terrain.getAttribute('position');
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i);
    const z = pa.getZ(i);
    const outside = Math.abs(x) > halfSpan || Math.abs(z) > halfSpan;
    const h = outside ? (fbm3(x * 0.05, 3.1, z * 0.05, 2) - 0.5) * 1.6 : 0;
    pa.setY(i, h - 0.01);
  }
  terrain.computeVertexNormals();
  paintMasks(terrain, (x, y, z, nx, ny, nz, out) => {
    out[0] = 0.25;
    out[1] = 0.35;
  });
  A.add('sand', terrain, null);
  A.collideGeo('sand', terrain);
  terrain.dispose();

  // Playable flat arena apron (concrete or dirt)
  const pad = new THREE.PlaneGeometry(halfSpan * 2, halfSpan * 2, 10, 10);
  pad.rotateX(-Math.PI / 2);
  paintMasks(pad, (x, y, z, nx, ny, nz, out) => {
    const n = fbm3(x * 0.25, 1.4, z * 0.25, 2);
    out[0] = 0.22 + n * 0.25;
    out[1] = 0.2 + n * 0.3;
  });
  A.addOnce(baseKey, pad, LL(IDENT, 0, 0.015, 0));
  A.box(baseKey === 'concrete' ? 'concrete' : 'dirt', 0, -0.2, 0, halfSpan * 2, 0.42, halfSpan * 2);

  if (roadCross) {
    for (const [sx, sz] of [[halfSpan * 1.9, 6.2], [6.2, halfSpan * 1.9]]) {
      A.add('asphalt', BOX_THIN(A), LL(IDENT, 0, 0.02, 0, 0, sx, 0.025, sz), {
        masks: [0.35, 0.4, 0.15],
      });
    }
  }
}

function addPerimeterWall(A, halfSpan, h = 4.2, wallKey = 'concrete') {
  const t = 0.9;
  const span = halfSpan * 2 + t * 2;
  const sides = [
    [0, -halfSpan - t * 0.5, span, t],
    [0, halfSpan + t * 0.5, span, t],
    [-halfSpan - t * 0.5, 0, t, span],
    [halfSpan + t * 0.5, 0, t, span],
  ];
  for (const [x, z, sx, sz] of sides) {
    A.add(wallKey, BOX(A), LL(IDENT, x, h * 0.5, z, 0, sx, h, sz), { masks: [0.45, 0.65, 0.35] });
    A.add('concrete', BOX_THIN(A), LL(IDENT, x, h + 0.08, z, 0, sx + 0.14, 0.16, sz + 0.14), { detail: true });
    A.box('concrete', x, h * 0.5, z, sx, h, sz);
  }
}

function shippingContainer(A, infos, occSpecs, { x, y = 0, z, ry = 0, key = 'metal_blue', open = false }) {
  const W = 2.45;
  const H = 2.65;
  const L = 6.1;
  const T = 0.14;
  const cy = y + H * 0.5;

  if (!open) {
    // Solid enclosed shipping container + corrugated side ribs
    A.add(key, BOX(A), LL(IDENT, x, cy, z, ry, W, H, L), { masks: [0.55, 0.5, 0.4] });
    A.box('metal', x, cy, z, W, H, L, ry);
    occSpecs.push({ x, y, z, w: W, d: L, h: H, ry });
  } else {
    // Walk-through open container: left/right walls + roof + floor plate
    const sin = Math.sin(ry), cos = Math.cos(ry);
    const wx = (lx) => x + cos * lx;
    const wz = (lx) => z - sin * lx;
    for (const s of [-1, 1]) {
      const ox = (W * 0.5 - T * 0.5) * s;
      A.add(key, BOX(A), LL(IDENT, wx(ox), cy, wz(ox), ry, T, H, L), { masks: [0.55, 0.5, 0.4] });
      A.box('metal', wx(ox), cy, wz(ox), T, H, L, ry);
    }
    A.add(key, BOX_THIN(A), LL(IDENT, x, y + H - T * 0.5, z, ry, W, T, L), { masks: [0.5, 0.45, 0.35] });
    A.box('metal', x, y + H - T * 0.5, z, W, T, L, ry);
    A.add('wood_dark', BOX_THIN(A), LL(IDENT, x, y + 0.04, z, ry, W - T * 2, 0.08, L));
    A.box('wood', x, y + 0.04, z, W - T * 2, 0.08, L, ry);
  }

  // Corrugated steel vertical rib accents along flanks (cullable detail)
  const sin = Math.sin(ry), cos = Math.cos(ry);
  for (let i = -2; i <= 2; i++) {
    const lz = i * 1.15;
    const rx = x + sin * lz;
    const rz = z + cos * lz;
    A.add(key, BOX_THIN(A), LL(IDENT, rx, cy, rz, ry, W + 0.08, H - 0.24, 0.14), {
      masks: [0.65, 0.3, 0.55],
      detail: true,
    });
  }

  // Minimap spec
  const swap = Math.abs(Math.sin(ry)) > 0.7;
  infos.push({
    spec: {
      id: `C_${infos.length}`,
      x,
      z,
      w: swap ? L : W,
      d: swap ? W : L,
      h: y + H,
      enterable: open,
    },
    h: y + H,
  });
}

function blastWall(A, infos, occSpecs, x, z, ry, w, h, d, key = 'concrete') {
  A.add(key, BOX(A), LL(IDENT, x, h * 0.5, z, ry, w, h, d), { masks: [0.5, 0.55, 0.35] });
  A.add('concrete_dark', BOX_THIN(A), LL(IDENT, x, 0.12, z, ry, w + 0.1, 0.24, d + 0.1), {
    masks: [0.25, 0.85, 0.5],
    detail: true,
  });
  A.box(key === 'wood_dark' ? 'wood' : 'concrete', x, h * 0.5, z, w, h, d, ry);
  if (h >= 2.3) occSpecs.push({ x, y: 0, z, w, d, h, ry });
  const swap = Math.abs(Math.sin(ry)) > 0.7;
  infos.push({ spec: { id: `W_${infos.length}`, x, z, w: swap ? d : w, d: swap ? w : d, h }, h });
}

function addRamp(A, x, z, ry, width, rise, run, key = 'metal_dark') {
  const len = Math.hypot(rise, run);
  const pitch = Math.atan2(rise, run);
  const cy = rise * 0.5;
  const geom = new THREE.BoxGeometry(width, 0.16, len);
  const m = LL(IDENT, x, cy, z, ry, 1, 1, 1);
  const rxMat = new THREE.Matrix4().makeRotationX(-pitch);
  m.multiply(rxMat);
  A.add(key, geom, m, { masks: [0.6, 0.45, 0.3] });
  A.collideGeo(key === 'wood_dark' ? 'wood' : 'metal', geom, m);
  geom.dispose();
}

function addAreaLights(A, pts) {
  for (const [x, y, z, color, intensity, range] of pts) {
    const l = new THREE.PointLight(color, intensity, range, 2);
    l.position.set(x, y, z);
    l.castShadow = false;
    A.light(l, { range, priority: 2 });
  }
}

function addGantryCrane(A, x, z, span = 34, h = 13.5, ry = 0, key = 'metal_blue') {
  const sin = Math.sin(ry), cos = Math.cos(ry);
  const wx = (lx, lz) => x + cos * lx + sin * lz;
  const wz = (lx, lz) => z - sin * lx + cos * lz;
  // Twin A-frame legs on each side of the span
  for (const sx of [-span * 0.5, span * 0.5]) {
    for (const sz of [-2.4, 2.4]) {
      const px = wx(sx, sz), pz = wz(sx, sz);
      A.add(key, BOX(A), LL(IDENT, px, h * 0.5, pz, ry, 0.72, h, 0.72), { masks: [0.55, 0.45, 0.4] });
      A.box('metal', px, h * 0.5, pz, 0.72, h, 0.72, ry);
    }
    A.add('metal_rust', BOX(A), LL(IDENT, wx(sx, 0), h * 0.48, wz(sx, 0), ry, 0.45, 0.45, 5.2));
  }
  // Dual overhead bridge beams + trolley cabin
  for (const bz of [-1.4, 1.4]) {
    A.add(key, BOX(A), LL(IDENT, wx(0, bz), h + 0.5, wz(0, bz), ry, span + 6, 1.1, 0.65));
  }
  A.add('metal_rust', BOX(A), LL(IDENT, wx(4, 0), h - 0.5, wz(4, 0), ry, 3.2, 1.4, 3.2));
}

function addIndustrialSilo(A, infos, occSpecs, tx, tz, r = 3.2, h = 5.8, key = 'metal_rust') {
  const tank = new THREE.CylinderGeometry(r, r, h, 14);
  A.addOnce(key, tank, LL(IDENT, tx, h * 0.5, tz), { masks: [0.6, 0.5, 0.45] });
  const dome = new THREE.SphereGeometry(r * 0.96, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
  A.addOnce('metal_dark', dome, LL(IDENT, tx, h - 0.05, tz), { masks: [0.5, 0.4, 0.3] });
  // Concrete plinth ring under tank
  const base = new THREE.CylinderGeometry(r + 0.35, r + 0.4, 0.4, 12);
  A.addOnce('concrete_dark', base, LL(IDENT, tx, 0.2, tz));
  A.box('metal', tx, h * 0.5, tz, r * 1.8, h, r * 1.8);
  occSpecs.push({ x: tx, y: 0, z: tz, w: r * 1.7, d: r * 1.7, h: h - 0.3, ry: 0 });
  infos.push({ spec: { id: `T_${infos.length}`, x: tx, z: tz, w: r * 2, d: r * 2, h }, h });
}

function addStructBuilding(A, rng, infos, occSpecs, spec) {
  const info = buildBuilding(A, rng, spec);
  infos.push(info);
  if (!spec.enterable && !spec.ruin) {
    occSpecs.push({ x: spec.x, y: 0, z: spec.z, w: spec.w, d: spec.d, h: info.h });
  }
  return info;
}

/* -------------------------------------------------------------------------- */
/*  Map 2: CARGO DOCK (Shipment-style CQC + Harbor Buildings & Cranes)        */
/* -------------------------------------------------------------------------- */

function buildShipmentMap(A, rng) {
  const infos = [];
  const occSpecs = [];
  const H = 26;
  buildFlatGround(A, H + 12, 'concrete', true);
  addPerimeterWall(A, H, 3.8, 'concrete');

  // Dockyard Harbor Buildings ringing the port yard (real multi-story facades, windows, roofs & balconies)
  const dockBuildings = [
    { id: 'SHP_N', x: 0, z: -33.5, w: 30, d: 10, floors: 2, wallKey: 'concrete', streetSide: 2, balconies: 0.45, damage: 0.2, doorBays: { 2: 2 } },
    { id: 'SHP_S', x: 0, z: 33.5, w: 32, d: 10, floors: 2, wallKey: 'plaster_blue', streetSide: 0, balconies: 0.3, damage: 0.15, doorBays: { 0: 3 } },
    { id: 'SHP_W', x: -33.5, z: 0, w: 10, d: 28, floors: 2, wallKey: 'brick', streetSide: 1, damage: 0.2, arches: false, doorBays: { 1: 2 } },
    { id: 'SHP_E', x: 33.5, z: 0, w: 10, d: 28, floors: 2, wallKey: 'plaster_cream', streetSide: 3, balconies: 0.5, damage: 0.25, doorBays: { 3: 1 } },
  ];
  for (const spec of dockBuildings) addStructBuilding(A, rng, infos, occSpecs, spec);

  // Towering Harbor Gantry Cranes spanning overhead
  addGantryCrane(A, 0, -10, 38, 13.5, 0, 'metal_blue');
  addGantryCrane(A, 0, 11, 38, 13.5, 0, 'metal_rust');

  // Container layout: classic 4-quadrant lanes + diagonal flankers + center crossroad
  const containers = [
    // North-west quadrant
    { x: -13.5, z: -13.5, ry: 0, key: 'metal_blue' },
    { x: -9.5, z: -13.5, ry: 0, key: 'metal_rust', open: true },
    { x: -13.5, y: 2.65, z: -13.5, ry: 0, key: 'metal_green' },
    // North-east quadrant
    { x: 12.5, z: -13.0, ry: Math.PI * 0.5, key: 'metal_green' },
    { x: 12.5, z: -9.0, ry: Math.PI * 0.5, key: 'metal_dark', open: true },
    { x: 12.5, y: 2.65, z: -13.0, ry: Math.PI * 0.5, key: 'metal_blue' },
    // South-west quadrant
    { x: -12.5, z: 12.5, ry: Math.PI * 0.5, key: 'metal_rust' },
    { x: -12.5, z: 8.6, ry: Math.PI * 0.5, key: 'metal_blue', open: true },
    { x: -12.5, y: 2.65, z: 12.5, ry: Math.PI * 0.5, key: 'metal_dark' },
    // South-east quadrant
    { x: 13.5, z: 13.5, ry: 0, key: 'metal_dark' },
    { x: 9.5, z: 13.5, ry: 0, key: 'metal_green', open: true },
    { x: 13.5, y: 2.65, z: 13.5, ry: 0, key: 'metal_rust' },
    // Center cross lanes (walk-through + flanking)
    { x: 0, z: -6.2, ry: Math.PI * 0.5, key: 'metal_blue', open: true },
    { x: 0, z: 6.2, ry: Math.PI * 0.5, key: 'metal_green', open: true },
    { x: -6.4, z: 0, ry: 0, key: 'metal_rust', open: true },
    { x: 6.4, z: 0, ry: 0, key: 'metal_dark', open: true },
    // Angled corner flank containers
    { x: -20.5, z: 0, ry: 0.32, key: 'metal_green' },
    { x: 20.5, z: 0, ry: -0.32, key: 'metal_blue' },
  ];
  for (const c of containers) shippingContainer(A, infos, occSpecs, c);

  // Harbor corner loading shelters & climbable container ramps for verticality
  addStructBuilding(A, rng, infos, occSpecs, {
    id: 'SHP_GATE_N', x: -19.5, z: -22.5, w: 6.5, d: 5.5, floors: 1, wallKey: 'concrete', streetSide: 2, damage: 0.1,
    enterable: true, doorBays: { 2: 0 }, bayKinds: { 2: { 0: { 0: { kind: 'shop', drop: 0 } } } },
    rooms: [{ walls: [], furnish: [{ kind: 'storage', x0: 0, z0: 0, x1: 1, z1: 1 }] }],
  });
  addStructBuilding(A, rng, infos, occSpecs, {
    id: 'SHP_GATE_S', x: 19.5, z: 22.5, w: 6.5, d: 5.5, floors: 1, wallKey: 'brick', streetSide: 0, damage: 0.1,
    enterable: true, doorBays: { 0: 0 }, bayKinds: { 0: { 0: { 0: { kind: 'shop', drop: 0 } } } },
    rooms: [{ walls: [], furnish: [{ kind: 'storage', x0: 0, z0: 0, x1: 1, z1: 1 }] }],
  });
  addRamp(A, -13.5, -18.5, 0, 2.1, 2.65, 5.2, 'metal_dark');
  addRamp(A, 13.5, 18.5, Math.PI, 2.1, 2.65, 5.2, 'metal_rust');

  // Center crate stack + corner Jersey, sandbags, tyres & barrel cover
  for (const [cx, cz] of [[0, 0], [-19.5, -19.5], [19.5, 19.5], [-19.5, 19.5], [19.5, -19.5]]) {
    A.add('wood_dark', BOX(A), LL(IDENT, cx, 0.72, cz, 0.25, 1.45, 1.45, 1.45), { masks: [0.5, 0.4, 0.3] });
    A.box('wood', cx, 0.72, cz, 1.45, 1.45, 1.45, 0.25);
    A.put('barrel_rust', cx + 1.15, 0, cz - 0.6, rng.float() * 6.28);
    A.put('barrel_blue', cx - 1.1, 0, cz + 0.85, rng.float() * 6.28);
    A.put('pallet', cx + 0.2, 0, cz + 1.4, rng.float() * 6.28);
  }
  for (const [jx, jz, ry] of [
    [-4.2, -16.5, 0], [4.2, 16.5, 0], [-16.5, 4.2, Math.PI * 0.5], [16.5, -4.2, Math.PI * 0.5],
    [-4.2, 16.5, 0.1], [4.2, -16.5, -0.1],
  ]) {
    A.put('jersey', jx, 0, jz, ry);
    A.box('concrete', jx, 0.45, jz, 2.0, 0.9, 0.6, ry);
  }
  sandbagWall(A, rng, -5.5, -21, 0, 2.8, 3, 0);
  sandbagWall(A, rng, 5.5, 21, 0, 2.8, 3, 0);
  for (const [lx, lz, ry] of [[-22, -18, 0.7], [22, -18, -0.7], [-22, 18, 2.4], [22, 18, -2.4]]) {
    A.put('lamp_post', lx, 0, lz, ry);
    A.put('lamp_glass', lx, 5.2, lz, ry);
  }
  addAreaLights(A, [[0, 6.2, 0, 0xffd09a, 4.5, 18]]);

  return {
    infos,
    occSpecs,
    spawns: [
      [-19.5, -20.0, Math.atan2(-19.5, -20.0), 'nw corner'],
      [19.5, 20.0, Math.atan2(19.5, 20.0), 'se corner'],
      [19.5, -20.0, Math.atan2(19.5, -20.0), 'ne corner'],
      [-19.5, 20.0, Math.atan2(-19.5, 20.0), 'sw corner'],
      [0, -21.5, Math.atan2(0, -21.5), 'north lane'],
      [0, 21.5, Math.atan2(0, 21.5), 'south lane'],
      [-21.5, 0, Math.atan2(-21.5, 0), 'west lane'],
      [21.5, 0, Math.atan2(21.5, 0), 'east lane'],
    ],
    bounds: new THREE.Box3(new THREE.Vector3(-H - 2, -2, -H - 2), new THREE.Vector3(H + 2, 18, H + 2)),
    groundHeight: () => 0.02,
    isOpen: (x, z, margin = 0.4) => Math.abs(x) < H - margin && Math.abs(z) < H - margin,
  };
}

/* -------------------------------------------------------------------------- */
/*  Map 3: OIL REFINERY (Rust-style central tower, refinery buildings & silos) */
/* -------------------------------------------------------------------------- */

function buildRustMap(A, rng) {
  const infos = [];
  const occSpecs = [];
  const H = 35;
  buildFlatGround(A, H + 12, 'dirt', false);
  addPerimeterWall(A, H, 4.2, 'metal_rust');

  // Complete industrial refinery buildings on outer rim (doors, windows, roofs & interior bunkers)
  const refBuildings = [
    {
      id: 'RST_CONTROL', x: -30, z: -12, w: 9, d: 11, floors: 2, wallKey: 'concrete', streetSide: 1, damage: 0.25, balconies: 0.4,
      enterable: true, doorBays: { 1: 1 }, bayKinds: { 1: { 0: { 1: { kind: 'shop', drop: 0 } } } },
      rooms: [{ walls: [], furnish: [{ kind: 'storage', x0: 0, z0: 0, x1: 1, z1: 1 }] }],
    },
    {
      id: 'RST_PUMP', x: 30, z: 12, w: 9, d: 11, floors: 1, wallKey: 'brick', streetSide: 3, damage: 0.3,
      enterable: true, doorBays: { 3: 1 }, bayKinds: { 3: { 0: { 1: { kind: 'shop', drop: 0 } } } },
      rooms: [{ walls: [], furnish: [{ kind: 'storage', x0: 0, z0: 0, x1: 1, z1: 1 }] }],
    },
    { id: 'RST_PLANT_N', x: -12, z: -42, w: 22, d: 10, floors: 2, wallKey: 'plaster_sand', streetSide: 2, damage: 0.35, doorBays: { 2: 2 } },
    { id: 'RST_PLANT_S', x: 12, z: 42, w: 22, d: 10, floors: 2, wallKey: 'concrete', streetSide: 0, damage: 0.25, doorBays: { 0: 2 } },
    {
      id: 'RST_BUNKER_NE', x: 14, z: -28, w: 8, d: 7, floors: 1, wallKey: 'concrete', streetSide: 2, damage: 0.15,
      enterable: true, doorBays: { 2: 1 }, bayKinds: { 2: { 0: { 1: { kind: 'shop', drop: 0 } } } },
      rooms: [{ walls: [], furnish: [{ kind: 'storage', x0: 0, z0: 0, x1: 1, z1: 1 }] }],
    },
    {
      id: 'RST_BUNKER_SW', x: -14, z: 28, w: 8, d: 7, floors: 1, wallKey: 'plaster_cream', streetSide: 0, damage: 0.15,
      enterable: true, doorBays: { 0: 1 }, bayKinds: { 0: { 0: { 1: { kind: 'shop', drop: 0 } } } },
      rooms: [{ walls: [], furnish: [{ kind: 'storage', x0: 0, z0: 0, x1: 1, z1: 1 }] }],
    },
  ];
  for (const spec of refBuildings) addStructBuilding(A, rng, infos, occSpecs, spec);

  // Central 3-tier Rust tower with walkable decks, railings & climbable ramps
  const towerLevels = [
    { y: 3.1, w: 9.2, d: 9.2, key: 'metal_dark' },
    { y: 6.2, w: 6.4, d: 6.4, key: 'metal_rust' },
  ];
  for (const sx of [-4.0, 4.0]) {
    for (const sz of [-4.0, 4.0]) {
      A.add('metal_rust', BOX(A), LL(IDENT, sx, 3.6, sz, 0, 0.52, 7.2, 0.52));
      A.box('metal', sx, 3.6, sz, 0.52, 7.2, 0.52);
    }
  }
  for (const lv of towerLevels) {
    A.add(lv.key, BOX_THIN(A), LL(IDENT, 0, lv.y, 0, 0, lv.w, 0.24, lv.d));
    A.box('metal', 0, lv.y, 0, lv.w, 0.24, lv.d);
    const rw = lv.w * 0.46;
    A.add('metal_rust', BOX_THIN(A), LL(IDENT, 0, lv.y + 0.58, -lv.d * 0.5 + 0.1, 0, rw, 0.9, 0.14), { detail: true });
    A.add('metal_rust', BOX_THIN(A), LL(IDENT, 0, lv.y + 0.58, lv.d * 0.5 - 0.1, 0, rw, 0.9, 0.14), { detail: true });
    A.add('metal_rust', BOX_THIN(A), LL(IDENT, lv.w * 0.5 - 0.1, lv.y + 0.58, 0, 0, 0.14, 0.9, rw), { detail: true });
  }
  // Upper sniper nest canopy roof on top of Rust tower
  A.add('metal_dark', BOX_THIN(A), LL(IDENT, 0, 8.8, 0, 0, 5.2, 0.22, 5.2));
  addRamp(A, -6.5, 0, 0, 2.4, 3.1, 6.4, 'metal_dark');
  addRamp(A, 0, 6.5, Math.PI * 0.5, 2.2, 3.1, 6.0, 'metal_rust');
  blastWall(A, infos, occSpecs, 0, 0, 0, 3.8, 3.0, 3.8, 'metal_dark');

  // 4 Domed Industrial Oil Silos + overhead pipeline network
  for (const [tx, tz] of [[-21, -21], [21, -21], [-21, 21], [21, 21]]) {
    addIndustrialSilo(A, infos, occSpecs, tx, tz, 3.2, 5.8, 'metal_rust');
  }
  for (const [px, pz, ry, len] of [
    [-12, -21, Math.PI * 0.5, 16], [12, 21, Math.PI * 0.5, 16],
    [-21, 0, 0, 34], [21, 0, 0, 34],
  ]) {
    const pipe = new THREE.CylinderGeometry(0.45, 0.45, len, 10);
    pipe.rotateX(Math.PI * 0.5);
    A.addOnce('metal_blue', pipe, LL(IDENT, px, 3.9, pz, ry), { masks: [0.55, 0.45, 0.35] });
  }

  // Shipping containers, concrete bunkers, wrecks, sandbags & crates across lanes
  shippingContainer(A, infos, occSpecs, { x: -16, z: 0, ry: 0, key: 'metal_blue', open: true });
  shippingContainer(A, infos, occSpecs, { x: 16, z: 0, ry: 0, key: 'metal_green' });
  blastWall(A, infos, occSpecs, 0, -21, 0, 8.5, 2.8, 1.4, 'concrete');
  blastWall(A, infos, occSpecs, 0, 21, 0, 8.5, 2.8, 1.4, 'concrete');
  sandbagWall(A, rng, -9, -13, 0.4, 3.4, 3, 0);
  sandbagWall(A, rng, 9, 13, 0.4, 3.4, 3, 0);
  A.put('wreck', -9, 0, 14, 0.6);
  A.box('metal', -9, 0.75, 14, 1.9, 1.5, 4.2, 0.6);
  for (const [bx, bz] of [[-11, 8], [11, -8], [-25, -8], [25, 8], [8, -26], [-8, 26], [-18, 9], [18, -9]]) {
    A.put('barrel_rust', bx, 0, bz, rng.float() * 6.28);
    A.put('crate_c', bx + 1.4, 0, bz + 0.5, rng.float() * 6.28);
    A.box('wood', bx + 1.4, 0.45, bz + 0.5, 0.9, 0.9, 0.9);
  }
  addAreaLights(A, [[0, 7.6, 0, 0xffc07a, 4.5, 18], [-29, 3.0, -12, 0xffc07a, 4.0, 12]]);

  return {
    infos,
    occSpecs,
    spawns: [
      [-10, -28, Math.atan2(-10, -28), 'north bunker'],
      [10, 28, Math.atan2(10, 28), 'south bunker'],
      [27, -27, Math.atan2(27, -27), 'ne tank'],
      [-27, 27, Math.atan2(-27, 27), 'sw tank'],
      [-25, 0, Math.atan2(-25, 0), 'west pipe'],
      [25, 0, Math.atan2(25, 0), 'east pipe'],
      [-26, -26, Math.atan2(-26, -26), 'nw tank'],
      [26, 26, Math.atan2(26, 26), 'se tank'],
    ],
    bounds: new THREE.Box3(new THREE.Vector3(-H - 2, -2, -H - 2), new THREE.Vector3(H + 2, 20, H + 2)),
    groundHeight: () => 0.02,
    isOpen: (x, z, margin = 0.4) => Math.abs(x) < H - margin && Math.abs(z) < H - margin,
  };
}

/* -------------------------------------------------------------------------- */
/*  Map 4: KILLHOUSE (Shoot House 3-Lane compound with 2-floor Shoothouse)    */
/* -------------------------------------------------------------------------- */

function buildShootHouseMap(A, rng) {
  const infos = [];
  const occSpecs = [];
  const H = 36;
  buildFlatGround(A, H + 12, 'concrete', true);
  addPerimeterWall(A, H, 4.4, 'concrete');

  // North & South Range Ready Bunkers behind sniper decks + East 2-Story CQB Shoothouse + West Junkyard Shed
  const shBuildings = [
    {
      id: 'SH_OFFICE', x: 24.5, z: 0, w: 12, d: 16, floors: 2, wallKey: 'plaster_sand', streetSide: 3, damage: 0.2, balconies: 0.5,
      enterable: true, doorBays: { 3: 1, 0: 1 }, bayKinds: { 3: { 0: { 1: { kind: 'shop', drop: 0 } } } },
      stairFlights: [{ floor: 0, x: 0.2, z: 0.25, ry: 0, w: 1.2, railing: 'right' }],
      rooms: [{ walls: [[0.52, 0, 0.52, 1, 0.36]], furnish: [{ kind: 'storage', x0: 0, z0: 0, x1: 1, z1: 1 }] }],
    },
    { id: 'SH_NORTH', x: 0, z: -42.5, w: 28, d: 10, floors: 2, wallKey: 'concrete', streetSide: 2, damage: 0.2, doorBays: { 2: 2 } },
    { id: 'SH_SOUTH', x: 0, z: 42.5, w: 28, d: 10, floors: 2, wallKey: 'brick', streetSide: 0, damage: 0.2, doorBays: { 0: 2 } },
    {
      id: 'SH_GARAGE', x: -30.5, z: 18, w: 9, d: 13, floors: 1, wallKey: 'metal_rust', streetSide: 1, damage: 0.35,
      enterable: true, doorBays: { 1: 1 }, bayKinds: { 1: { 0: { 1: { kind: 'shop', drop: 0 } } } },
      rooms: [{ walls: [], furnish: [{ kind: 'storage', x0: 0, z0: 0, x1: 1, z1: 1 }] }],
    },
    {
      id: 'SH_ANNEX_NW', x: -29.5, z: -22, w: 8.5, d: 9.5, floors: 1, wallKey: 'concrete', streetSide: 1, damage: 0.2,
      enterable: true, doorBays: { 1: 1 }, bayKinds: { 1: { 0: { 1: { kind: 'shop', drop: 0 } } } },
      rooms: [{ walls: [], furnish: [{ kind: 'storage', x0: 0, z0: 0, x1: 1, z1: 1 }] }],
    },
  ];
  for (const spec of shBuildings) addStructBuilding(A, rng, infos, occSpecs, spec);

  // North & South sniper peek tables + approach decks (classic Shoot House center lane!)
  for (const sz of [-18.5, 18.5]) {
    blastWall(A, infos, occSpecs, 0, sz, 0, 7.2, 1.18, 1.4, 'wood_dark');
    addRamp(A, sz < 0 ? -4.8 : 4.8, sz, Math.PI * 0.5, 1.8, 0.6, 2.4, 'wood_dark');
  }
  // Center courtyard killhouse plywood maze walls & watchtower platform
  blastWall(A, infos, occSpecs, -8.5, -6.5, 0.25, 6.2, 3.1, 0.45, 'wood_dark');
  blastWall(A, infos, occSpecs, 8.5, 6.5, 0.25, 6.2, 3.1, 0.45, 'wood_dark');
  blastWall(A, infos, occSpecs, -8.5, 7.5, -0.25, 5.4, 2.8, 0.45, 'concrete');
  blastWall(A, infos, occSpecs, 8.5, -7.5, -0.25, 5.4, 2.8, 0.45, 'concrete');
  blastWall(A, infos, occSpecs, 0, 0, 0, 3.2, 2.2, 0.6, 'wood_dark');

  // West Lane: Junkyard corridor (shipping containers + wrecked vehicles + tires)
  shippingContainer(A, infos, occSpecs, { x: -23.5, z: -11.0, ry: 0, key: 'metal_rust', open: true });
  shippingContainer(A, infos, occSpecs, { x: -23.5, z: 11.0, ry: 0, key: 'metal_blue' });
  A.put('wreck', -21.0, 0, 0, 0.35);
  A.box('metal', -21.0, 0.75, 0, 1.9, 1.5, 4.2, 0.35);
  A.put('wreck', -27.5, 0, -2.0, -0.2);
  A.box('metal', -27.5, 0.8, -2.0, 2.0, 1.6, 4.6, -0.2);
  for (const [cx, cz] of [[-12, -21], [12, 21], [-12, 18], [12, -18], [-4, -14], [4, 14]]) {
    A.put('crate_c', cx, 0, cz, rng.float() * 6.28);
    A.put('barrel_blue', cx + 1.2, 0, cz - 0.5, 0);
    A.box('wood', cx, 0.45, cz, 0.9, 0.9, 0.9);
  }

  // East Lane flanking container + overhead gantry + central watch-deck ramp
  shippingContainer(A, infos, occSpecs, { x: 23.5, z: -14.5, ry: 0, key: 'metal_green', open: true });
  shippingContainer(A, infos, occSpecs, { x: 23.5, z: 14.5, ry: 0, key: 'metal_blue', open: true });
  addGantryCrane(A, -12, 0, 26, 12.0, Math.PI * 0.5, 'metal_rust');
  addRamp(A, -16.5, 0, Math.PI * 0.5, 2.0, 2.65, 5.4, 'wood_dark');
  A.add('wood_dark', BOX_THIN(A), LL(IDENT, -12.8, 2.65, 0, 0, 3.2, 0.2, 3.2));
  A.box('wood', -12.8, 2.65, 0, 3.2, 0.2, 3.2);

  // Cover barriers, sandbags & crates across lanes
  for (const [jx, jz, ry] of [[-2.4, 0, 0], [2.4, 0, 0], [-4.5, -11, 0.4], [4.5, 11, -0.4], [-15, -24, 0], [15, 24, 0]]) {
    A.put('jersey', jx, 0, jz, ry);
    A.box('concrete', jx, 0.45, jz, 2.0, 0.9, 0.6, ry);
  }
  sandbagWall(A, rng, 0, -10.5, 0, 3.2, 3, 0);
  sandbagWall(A, rng, 0, 10.5, 0, 3.2, 3, 0);
  addAreaLights(A, [[24.5, 3.2, 0, 0xffd088, 4.5, 14], [-30.5, 3.0, 18, 0xffc07a, 4.0, 12]]);

  return {
    infos,
    occSpecs,
    spawns: [
      [-14, -30, Math.atan2(-14, -30), 'north spawn A'],
      [14, 30, Math.atan2(14, 30), 'south spawn B'],
      [0, -29, Math.atan2(0, -29), 'north sniper deck'],
      [0, 29, Math.atan2(0, 29), 'south sniper deck'],
      [-26, 22, Math.atan2(-26, 22), 'west junkyard'],
      [26, -22, Math.atan2(26, -22), 'east office'],
      [-26, -22, Math.atan2(-26, -22), 'nw flank'],
      [26, 22, Math.atan2(26, 22), 'se flank'],
    ],
    bounds: new THREE.Box3(new THREE.Vector3(-H - 2, -2, -H - 2), new THREE.Vector3(H + 2, 18, H + 2)),
    groundHeight: () => 0.02,
    isOpen: (x, z, margin = 0.4) => Math.abs(x) < H - margin && Math.abs(z) < H - margin,
  };
}

export function buildCustomMap(mapId, A, rng) {
  if (mapId === 'shipment') return buildShipmentMap(A, rng);
  if (mapId === 'rust') return buildRustMap(A, rng);
  if (mapId === 'shoothouse') return buildShootHouseMap(A, rng);
  return null;
}
