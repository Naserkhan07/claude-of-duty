/**
 * CITY — puts the Blender-made pieces together.
 *
 * tools/blender/kit.py models buildings as 3 m wall bays, trim, stairs and roof
 * gear; props.py everything that stands around them; foliage.py the plants.
 * This decides what goes where, and merges the result: one mesh per building
 * (plus its rooms, plus a light version for the distance), one per cell of
 * loose props, one per cell of decals. Trees and grass are instanced.
 *
 * Sides: 0 = -Z, 1 = +X, 2 = +Z, 3 = -X.
 */
import * as THREE from 'three';
import { Batch, finish, partGeometry, sharedWorldMaterial } from '../materials/world.js';
import { foliageGeometry, foliageMaterial } from '../materials/foliage.js';
import { DecalSet } from './decals.js';

const F = 3.2; // floor to floor
const T = 0.24; // wall thickness
const _m = new THREE.Matrix4();
const _n = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const at = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0, m = _m) =>
  m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));

/** Muted finishes. set = which windows and doors suit it. */
const STYLE = {
  plaster_cream: { WALL: ['stucco_worn', '#d2c3a4'], TRIM: ['concrete', 1.05], TINT: ['paint', '#66736a'], set: 'home' },
  plaster_sand: { WALL: ['stucco_worn', '#bfa988'], TRIM: ['precast', 1.0], TINT: ['paint', '#6f5a45'], set: 'home' },
  plaster_blue: { WALL: ['stucco', '#a3b0b2'], TRIM: ['concrete', 1.1], TINT: ['paint', '#4d6570'], set: 'home' },
  plaster_pink: { WALL: ['stucco_worn', '#bf9f8e'], TRIM: ['precast', 1.0], TINT: ['paint', '#7d6a58'], set: 'home' },
  plaster_white: { WALL: ['stucco', '#cfcbc0'], TRIM: ['concrete', 1.0], TINT: ['paint', '#5c6468'], set: 'home' },
  brick: { WALL: ['brick', 1.0], TRIM: ['concrete', 1.0], TINT: ['paint', '#4b5a52'], set: 'brick' },
  brick_dark: { WALL: ['brick', '#a89a92'], TRIM: ['precast', 0.9], TINT: ['paint', '#39424a'], set: 'brick' },
  concrete: { WALL: ['precast', 0.95], TRIM: ['concrete', 0.9], TINT: ['paint', '#5b6266'], set: 'block' },
  concrete_dark: { WALL: ['concrete', 0.75], TRIM: ['concrete', 0.9], TINT: ['paint', '#6a5b48'], set: 'block' },
  block: { WALL: ['block', 1.0], TRIM: ['concrete', 1.0], TINT: ['paint', '#5d6a55'], set: 'block' },
  metal_rust: { WALL: ['corrugated', '#c9a287'], TRIM: ['rust', 1.0], TINT: ['paint', '#7a4a35'], set: 'hall' },
  metal_green: { WALL: ['corrugated', '#8d9c84'], TRIM: ['paint', '#4b5846'], TINT: ['paint', '#525f4b'], set: 'hall' },
  metal_dark: { WALL: ['corrugated', '#7d8488'], TRIM: ['steel', 0.4], TINT: ['paint', '#3f474c'], set: 'hall' },
  metal_blue: { WALL: ['corrugated', '#8198a8'], TRIM: ['paint', '#3f5a6d'], TINT: ['paint', '#3f5a6d'], set: 'hall' },
  tower: { WALL: ['precast', 1.0], TRIM: ['concrete', 1.0], TINT: ['paint', '#54626a'], set: 'tower' },
};
const SETS = {
  home: { ground: ['win', 'shut', 'win', 'wide'], upper: ['win', 'shut', 'balcony', 'french', 'shut', 'win'], open: 'winopen' },
  brick: { ground: ['wide', 'win', 'win'], upper: ['win', 'win', 'wide', 'escape'], open: 'winopen' },
  block: { ground: ['wide', 'win', 'strip'], upper: ['wide', 'wide', 'balcony2', 'win'], open: 'wideopen' },
  hall: { ground: ['blank', 'strip', 'garage', 'blank'], upper: ['strip', 'blank', 'strip'], open: 'wideopen' },
  tower: { ground: ['shop', 'wide'], upper: ['curtain'], open: 'wideopen' },
};
/** What you can walk, climb or shoot through: x0, x1, y0, y1 in bay space. */
const HOLE = {
  winopen: [-0.6, 0.6, 0.9, 2.55], wideopen: [-1.05, 1.05, 0.9, 2.55], door: [-0.55, 0.55, 0, 2.2], breach: [-0.95, 1.0, 0, 2.25],
  garageopen: [-1.25, 1.25, 0, 2.1], shopopen: [-1.36, 1.36, 0.5, 2.45], shopdoor: [-0.85, 0.85, 0, 2.45], innerdoor: [-0.55, 0.55, 0, 2.15],
};
/** Solid size of a prop: width, height, depth, physics surface, [centre y offset]. */
const SOLID = {
  container: [2.44, 2.65, 6.1, 'metal'], jersey: [0.6, 0.9, 2, 'concrete'], blastwall: [0.5, 3.1, 1.5, 'concrete'], perimwall: [3, 3.75, 0.34, 'concrete'], boardwall: [3, 2.6, 0.16, 'wood'],
  fence: [3, 2.4, 0.1, 'metal'], fencewood: [3, 1.8, 0.1, 'wood'], hesco: [1.1, 1.38, 1.1, 'sand'], sandbags: [2.8, 0.85, 0.5, 'sand'], tanktrap: [1.1, 1.1, 1.1, 'metal'],
  barrel_rust: [0.56, 0.9, 0.56, 'metal'], barrel_blue: [0.56, 0.9, 0.56, 'metal'], barrel_red: [0.56, 0.9, 0.56, 'metal'], crate_c: [0.9, 0.9, 0.9, 'wood'], crate_b: [1.4, 1.4, 1.4, 'wood'],
  stall: [2.4, 0.95, 1.2, 'wood'], fountain: [6, 0.8, 6, 'concrete'], gazebo: [0.1, 0.1, 0.1, 'wood'],
  milbox: [1.3, 0.52, 0.54, 'metal'], bricks: [1, 0.95, 0.9, 'concrete'], reel: [1.5, 1.5, 0.9, 'wood'], pipes: [5, 0.75, 1.25, 'concrete'], tyres: [0.66, 1, 0.66, 'wood'],
  generator: [2, 1.25, 0.95, 'metal'], dumpster: [2.1, 1.25, 1.4, 'metal'], bench: [1.8, 0.5, 0.5, 'wood'], hydrant: [0.35, 0.75, 0.35, 'metal'], mailbox: [0.5, 1.2, 0.45, 'metal'], bin: [0.55, 0.9, 0.55, 'metal'],
  car: [1.8, 1.35, 4.5, 'metal'], wreck: [1.8, 1.3, 4.5, 'metal'], statue: [2.2, 2.6, 2.2, 'concrete'], lamp_post: [0.3, 5, 0.3, 'metal'], powerpole: [0.34, 8, 0.34, 'wood'], floodlight: [0.7, 21, 0.7, 'metal'],
  gasball: [7, 8, 7, 'metal'], column: [2, 18, 2, 'metal'], stack: [3.8, 30, 3.8, 'concrete'], ctower: [4.8, 13, 4.8, 'concrete'], turbine: [2.6, 25, 2.6, 'metal'], boulder_0: [2.4, 1.5, 1.9, 'concrete'], boulder_1: [1.6, 2, 1.8, 'concrete'], boulder_2: [3.4, 1.2, 2.2, 'concrete'], cliff: [8, 7, 5, 'concrete'],
  trafficlight: [0.3, 5, 0.3, 'metal'], roadsign: [0.12, 2.4, 0.12, 'metal'], sofa: [2, 0.75, 0.85, 'wood'], bed: [1.6, 0.6, 2.1, 'wood'], desk: [1.6, 0.76, 0.8, 'wood'], shelf: [1.25, 1.9, 0.45, 'metal'], cabinet: [1, 1.9, 0.5, 'wood'], locker: [1.2, 1.85, 0.44, 'metal'], fridge: [0.7, 1.75, 0.68, 'metal'], counter: [2, 0.92, 0.6, 'wood'], workbench: [2.2, 0.9, 0.76, 'wood'], table_small: [1.4, 0.76, 0.9, 'wood'], tv: [1.4, 0.5, 0.4, 'wood'],
};
/** Small enough to leave out of the distant picture. */
const SMALL = new Set('hydrant mailbox bin roadsign bench chair pallet milbox tyre boxes rubble goal plant camonet generator tanktrap playground bricks curb'.split(' '));
const PAINTS = ['#6d7a80', '#7b6a52', '#5c6b57', '#8a8f90', '#5f4038', '#3f5a6d', '#8d8267', '#4b4f52'];
const FURNITURE = {
  home: ['sofa', 'tv', 'bed', 'cabinet', 'counter', 'fridge', 'shelf', 'table_small', 'plant', 'boxes'],
  brick: ['counter', 'fridge', 'sofa', 'shelf', 'bed', 'cabinet', 'desk', 'boxes', 'tv'],
  block: ['desk', 'locker', 'shelf', 'cabinet', 'desk', 'boxes', 'locker', 'plant'],
  hall: ['workbench', 'shelf', 'crate_c', 'barrel_blue', 'locker', 'pallet', 'milbox', 'crate_b', 'barrel_rust', 'shelf'],
  tower: ['desk', 'locker', 'shelf', 'desk', 'plant', 'cabinet'],
};

export class City {
  constructor(A, parts, { cell = 40, near = 46, lod = 1, trees = 1 } = {}) {
    Object.assign(this, { A, parts, cell, near, trees });
    A.city = this;
    A.lodScale = lod;
    this.mat = sharedWorldMaterial();
    this.fin = new Map();
    this.cells = new Map();
    this.decals = new DecalSet(cell);
    this.plants = new Map(); // kind -> [matrix, tint][]
    this.roofs = [];
    this.infos = []; // footprints: minimap, open-ground test
    this.occ = []; // solid boxes that hide what is behind them
    this.loot = [];
    this.busy = []; // [x, z, half width, half depth] nothing else may stand here
    this.ground = () => 0;
    this.stats = { buildings: 0, props: 0, trees: 0 };
  }

  finish_(v) {
    const k = JSON.stringify(v);
    let f = this.fin.get(k);
    if (!f) this.fin.set(k, (f = finish(v)));
    return f;
  }

  _cell(x, z) {
    const k = `${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`;
    let c = this.cells.get(k);
    if (!c) this.cells.set(k, (c = { near: new Batch(), far: new Batch() }));
    return c;
  }

  // ----------------------------------------------------------------- plan --
  reserve(x, z, w, d = w) { this.busy.push([x, z, w / 2, d / 2]); return this; }

  /** Is a circle clear of everything placed or reserved so far? */
  free(x, z, r = 0.5) {
    for (const b of this.busy) if (Math.abs(x - b[0]) < b[2] + r && Math.abs(z - b[1]) < b[3] + r) return false;
    return true;
  }

  /** Put a footprint on the map and keep other things off it. */
  mark(id, x, z, w, d, h, { floors = 2, occ = null, ry = 0, y = 0, enterable = false } = {}) {
    if (Math.abs(Math.sin(ry)) > 0.7) [w, d] = [d, w];
    this.infos.push({ spec: { id: `${id}_${this.infos.length}`, x, z, w, d, h: y + h, floors, enterable }, h: y + h });
    this.reserve(x, z, w + 0.6, d + 0.6);
    if (occ) this.occ.push({ x, y, z, ry, shrink: 0.03, top: 0.05, ...occ });
    return this;
  }

  /** Enterable or solid house. See building(). */
  house(rng, spec) {
    const info = this.building(rng, this.infos, this.occ, spec);
    const { x, z, w, d } = spec;
    this.reserve(x, z, w + 0.8, d + 0.8);
    for (const [dx, dz] of info.doors) { this.reserve(dx, dz, 3.4); this.loot.push([dx, dz, spec.y ?? 0]); }
    this.loot.push(...info.loot);
    return info;
  }

  container(x, z, { y = 0, ry = 0, tint = '#5b6f80', open = false, code = null } = {}) {
    this.prop(open ? 'container_open' : 'container', x, y, z, ry, { tint, solid: !open });
    const c = Math.cos(ry), s = Math.sin(ry);
    if (open) {
      for (const k of [-1, 1]) this.A.box('metal', x + c * k * 1.17, y + 1.33, z - s * k * 1.17, 0.1, 2.65, 6.1, ry);
      this.A.box('metal', x, y + 2.6, z, 2.44, 0.1, 6.1, ry);
      this.A.box('wood', x, y + 0.08, z, 2.3, 0.15, 6.1, ry);
      this.loot.push([x, z, y + 0.15]);
    }
    if (code) for (const k of [-1, 1]) this.decal(code, x + c * k * 1.245, y + 1.75, z - s * k * 1.245, ry + (k * Math.PI) / 2, 1.1, 1.1, true);
    if (y < 0.5) this.mark('C', x, z, 2.45, 6.1, 2.65, { ry, enterable: open, occ: open ? null : { w: 2.4, d: 6, h: 2.65 } });
    else if (!open) this.occ.push({ x, y, z, w: 2.4, d: 6, h: 2.65, ry, shrink: 0.03, top: 0.05 });
    return this;
  }

  silo(x, z, k = 1, h = 1, tint = '#a9a398') {
    this.prop('silo', x, 0, z, (x * 7 + z) % 6, { tint, s: [k, h, k] });
    for (const a of [0, Math.PI / 4]) this.A.box('metal', x, 4.6 * h, z, 7.4 * k, 9.2 * h, 7.4 * k * (a ? 1 : 0.98), a);
    return this.mark('T', x, z, 9.4 * k, 9.4 * k, 9.9 * h, { occ: { w: 6.1 * k, d: 6.1 * k, h: 8.8 * h } });
  }

  crane(x, z, k = 1, ry = 0, tint = '#a8742c') {
    this.prop('crane', x, 0, z, ry, { tint, s: [k, 1, 1] });
    const c = Math.cos(ry), s = Math.sin(ry);
    for (const sx of [-23 * k, 23 * k]) for (const sz of [-3.2, 3.2]) {
      const px = x + c * sx + s * sz, pz = z - s * sx + c * sz;
      this.A.box('metal', px, 7.5, pz, 0.85, 15, 0.85, ry);
      this.reserve(px, pz, 2.4);
    }
    return this;
  }

  /** A row of wall or fence panels. `gaps` are the numbers of missing panels. */
  run(id, x0, z0, x1, z1, { gaps = [], step = 3, tint = null, occ = false, decal = null, rng = null } = {}) {
    const l = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(l / step));
    const ry = -Math.atan2(z1 - z0, x1 - x0);
    const k = l / (n * step);
    for (let i = 0; i < n; i++) {
      if (gaps.includes(i)) continue;
      const t = (i + 0.5) / n;
      const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      const y = this.ground(x, z);
      this.prop(id, x, y, z, ry, { s: [k, 1, 1], tint });
      this.reserve(x, z, Math.abs(Math.cos(ry)) * step + 0.8, Math.abs(Math.sin(ry)) * step + 0.8);
      if (occ) this.occ.push({ x, y, z, w: step * k, d: 0.3, h: 3.6, ry, shrink: 0.02, top: 0.05 });
      if (rng && decal && rng.float() < 0.35) { const o = 0.175; this.decal(rng.pick(decal), x + Math.sin(ry) * o, y + 1.7, z + Math.cos(ry) * o, ry, rng.range(0.8, 1.6), undefined, true); }
    }
    return this;
  }

  /** 5.2 m long, climbing 2.65 m toward its +Z. `s` stretches it. */
  ramp(x, z, ry, s = 1, tint = '#6b6f70') {
    const [sx, sy, sz] = Array.isArray(s) ? s : [s, s, s];
    this.prop('ramp', x, 0, z, ry, { tint, s });
    const g = new THREE.BoxGeometry(2.1, 0.16, Math.hypot(2.65, 5.2)).rotateX(-Math.atan2(2.65, 5.2)).translate(0, 1.27, 0);
    this.A.collideGeo('metal', g, at(x, 0, z, ry, sx, sy, sz));
    g.dispose();
    return this.reserve(x, z, 5.4 * sz);
  }

  // --------------------------------------------------------------- props --
  /**
   * Stand a prop. `s` is a number or [x, y, z]; `tint` paints its body colour.
   * `solid: false` leaves it without collision, `into` puts it in another batch.
   */
  prop(id, x, y, z, ry = 0, { tint = null, s = 1, solid = true, into = null, far = true, rx = 0, rz = 0 } = {}) {
    const p = this.parts.get(id);
    if (!p) return console.warn(`[city] no part "${id}"`), this;
    const S = Array.isArray(s) ? s : [s, s, s];
    const m = at(x, y, z, ry, ...S, rx, rz);
    const subs = { TINT: this.finish_(tint ? (Array.isArray(tint) ? tint : ['paint', tint]) : ['paint', '#6d7473']) };
    if (into) into.add(p, 0, m, subs);
    else {
      const c = this._cell(x, z);
      c.near.add(p, 0, m, subs);
      if (far && !SMALL.has(id)) c.far.add(p, 1, m, subs);
      this.stats.props++;
    }
    const b = solid && SOLID[id];
    if (b) this.A.box(b[3], x, y + (b[1] * S[1]) / 2, z, b[0] * S[0], b[1] * S[1], b[2] * S[2], ry);
    return this;
  }

  /** A decal on the ground (`ry` turns it) or, with `wall`, upright facing `ry`. */
  decal(name, x, y, z, ry, w, h = w, wall = false) {
    this.decals.add(name, wall ? at(x, y, z, ry) : at(x, y + 0.012, z, ry, 1, 1, 1, -Math.PI / 2), w, h);
    return this;
  }

  /** A sagging cable between two points. */
  cable(a, b, sag = 0.6, r = 0.018) {
    const bt = this._cell(a[0], a[2]).near;
    const f = this.finish_(['matte', 0.02]);
    const n = 8;
    const P = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const sx = (-(b[2] - a[2]) / l) * r, sz = ((b[0] - a[0]) / l) * r;
    for (let i = 0; i < n; i++) {
      const p = P(i / n), q = P((i + 1) / n);
      const c = [[sx, -r, sz], [-sx, -r, -sz], [0, r, 0]];
      for (let k = 0; k < 3; k++) {
        const u = c[k], v = c[(k + 1) % 3];
        bt.poly([[p[0] + u[0], p[1] + u[1], p[2] + u[2]], [q[0] + u[0], q[1] + u[1], q[2] + u[2]], [q[0] + v[0], q[1] + v[1], q[2] + v[2]], [p[0] + v[0], p[1] + v[1], p[2] + v[2]]], f);
      }
    }
    return this;
  }

  // -------------------------------------------------------------- plants --
  /** kind: pine | pinesnow | oak | birch | deadtree | bush | sapling */
  tree(rng, kind, x, y, z, { s = rng.range(0.78, 1.25), solid = true } = {}) {
    const m = new THREE.Matrix4();
    const q = rng.range(0.9, 1.1);
    at(x, y - 0.05, z, rng.range(0, 6.28), s * q, s, s * q, rng.range(-0.04, 0.04), rng.range(-0.04, 0.04), m);
    const warm = kind === 'pinesnow' ? -0.06 : rng.range(-0.12, 0.16);
    const v = rng.range(0.82, 1.14) * (kind === 'pinesnow' ? 1.05 : 1);
    let l = this.plants.get(kind);
    if (!l) this.plants.set(kind, (l = []));
    l.push([m, [v * (1 + warm), v, v * (1 - warm * 0.6)]]);
    if (solid && kind !== 'bush' && kind !== 'sapling') this.A.box('wood', x, y + 1.6 * s, z, 0.5 * s, 3.4 * s, 0.5 * s);
    this.stats.trees++;
    return this;
  }

  _instances(geo, mat, list, cell, flags, name) {
    const by = new Map();
    if (!geo.boundingBox) geo.computeBoundingBox();
    for (const e of list) {
      const k = cell ? `${Math.floor(e[0].elements[12] / cell)},${Math.floor(e[0].elements[14] / cell)}` : 0;
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(e);
    }
    for (const l of by.values()) {
      const im = new THREE.InstancedMesh(geo, mat, l.length);
      im.name = name;
      const c = new Float32Array(l.length * 3);
      l.forEach(([m, t], i) => { im.setMatrixAt(i, this.A._identity ? m : _n.multiplyMatrices(this.A.xform, m)); c.set(t, i * 3); });
      if (flags.tint) im.instanceColor = new THREE.InstancedBufferAttribute(c, 3);
      im.computeBoundingBox();
      im.computeBoundingSphere();
      im.matrixAutoUpdate = false;
      Object.assign(im.userData, { surface: 'wood', collision: false, owNoShadow: true, owNoPrepass: true }, flags.ud);
      this.A.own(im);
    }
  }

  // ----------------------------------------------------------- buildings --
  /**
   * @param {{id, x, z, w, d, floors, wallKey, streetSide, enterable?, doorBays?, damage?, y?, roof?, shop?, open?}} spec
   * roof: 'flat' | 'gable'. Returns { spec, h, loot, roofY }.
   */
  building(rng, infos, occ, spec) {
    const { A } = this;
    const { x, z, w, d, floors = 2, streetSide = 2, damage = 0.2, y = 0 } = spec;
    const st = STYLE[spec.wallKey] ?? STYLE.concrete;
    const set = SETS[st.set];
    const subs = {
      WALL: this.finish_(st.WALL), TRIM: this.finish_(st.TRIM), INNER: this.finish_(st.INNER ?? (st.set === 'hall' ? ['block', 1.1] : ['stucco', rng.pick(['#c9c3b4', '#b7bcae', '#c2b39c', '#a9b0b4'])])),
      TINT: this.finish_(rng.float() < 0.5 ? st.TINT : ['paint', rng.pick(PAINTS)]),
    };
    const enter = spec.enterable !== false && w >= 5 && d >= 5;
    const near = new Batch({ ground: y });
    const far = new Batch({ ground: y });
    const inside = new Batch();
    const N = [Math.max(1, Math.round(w / 3)), Math.max(1, Math.round(d / 3))];
    const stairs = enter && floors >= 1 && d >= 8.4 && w >= 6 && spec.roofAccess !== false && (floors > 1 || rng.float() < 0.6) && spec.roof !== 'gable';
    const sx = x - w / 2 + T + 0.68; // stair centre
    const sz = z - d / 2 + T + 1.25 + 4.2; // foot of the flight; it climbs toward -Z
    const H = floors * F;
    const loot = [];
    const side = (s) => {
      const alongX = s === 0 || s === 2;
      const len = alongX ? w : d;
      const n = N[alongX ? 0 : 1];
      const half = (alongX ? d : w) / 2;
      const ry = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][s];
      const c = Math.cos(ry), k = Math.sin(ry);
      return { s, n, len, half, ry, k: len / (n * 3), pt: (u, o) => [x + c * u + k * (half + o), z - k * u + c * (half + o)] };
    };
    const S = [0, 1, 2, 3].map(side);
    const u = (q, i) => -q.len / 2 + (i + 0.5) * 3 * q.k;
    // which bays are doors
    const back = (streetSide + 2) % 4;
    const doors = new Map();
    for (const [s, i] of Object.entries(spec.doorBays ?? { [streetSide]: Math.floor(S[streetSide].n / 2) })) doors.set(+s, Math.min(S[s].n - 1, i));
    if (enter && spec.backDoor !== false && !doors.has(back)) doors.set(back, S[back].n - 1);
    if (stairs) for (const s of [0, 3]) if (doors.has(s)) doors.set(s, S[s].n - 1 - (s === 0 ? (S[0].n > 1 ? 1 : 0) : 0));
    if (stairs && doors.has(0)) doors.set(0, 0); // side 0 counts from +X, away from the stairwell
    const shop = spec.shop ?? (st.set !== 'hall' && (spec.bayKinds || rng.float() < 0.35));
    const plan = [];
    for (const q of S) {
      const col = Array.from({ length: q.n }, (_, i) => set.upper[(i * 5 + q.s * 3 + (spec.id?.length ?? 0) + rng.int(0, 1)) % set.upper.length]);
      for (let f = 0; f < floors; f++) {
        for (let i = 0; i < q.n; i++) {
          let kind = f === 0 ? (shop && q.s === streetSide ? 'shop' : set.ground[(i + q.s) % set.ground.length]) : col[i];
          let extra = null;
          const nearStair = stairs && ((q.s === 3 && i < Math.ceil(5.9 / (3 * q.k))) || (q.s === 0 && i === q.n - 1));
          if (kind === 'escape') { kind = 'win'; extra = q.s === back ? 'escape' : null; }
          if (f === 0 && doors.get(q.s) === i) kind = enter ? (st.set === 'hall' ? 'garageopen' : shop && q.s === streetSide ? 'shopdoor' : 'door') : st.set === 'hall' ? 'garage' : 'shutdoor';
          else if (enter && !nearStair) {
            const r = rng.float();
            if (kind === 'shop' && r < 0.45) kind = 'shopopen';
            else if (st.set !== 'tower' && r < damage * 0.32 && f < 2) kind = 'breach';
            else if (r < 0.34 && !['blank', 'garage', 'shop'].includes(kind)) kind = set.open;
          }
          if (f === 0 && ['balcony', 'balcony2', 'french', 'curtain'].includes(kind)) kind = 'win';
          plan.push([q, f, i, kind, extra]);
        }
      }
    }
    for (const [q, f, i, kind, extra] of plan) {
      const [px, pz] = q.pt(u(q, i), 0);
      const fy = y + f * F;
      at(px, fy, pz, q.ry, q.k, 1, 1);
      near.add(this.parts.get(kind), 0, _m, subs);
      far.add(this.parts.get(kind), 1, _m, subs);
      if (extra) near.add(this.parts.get(extra), 0, _m, subs), far.add(this.parts.get(extra), 1, _m, subs);
      this._dressBay(rng, near, q, f, i, kind, fy, u(q, i), subs, damage, shop && q.s === streetSide);
    }
    // corners, plinth, bands, parapet
    const gable = spec.roof === 'gable';
    for (const q of S) {
      for (let i = 0; i < q.n; i++) {
        const [px, pz] = q.pt(u(q, i), 0);
        const put = (id, py) => { at(px, py, pz, q.ry, q.k, 1, 1); near.add(this.parts.get(id), 0, _m, subs); far.add(this.parts.get(id), 1, _m, subs); };
        if (st.set !== 'hall') { if (floors > 1 && st.set !== 'tower') put('band', y + F - 0.16); if (!gable) put('cornice', y + H - 0.46); }
        if (!gable) put('parapet', y + H);
      }
      const [cx, cz] = q.pt(-q.len / 2, 0);
      for (let f = 0; f < floors; f++) {
        if (st.set === 'home' || st.set === 'brick') { at(cx, y + f * F, cz, q.ry); near.add(this.parts.get('quoin'), 0, _m, subs); }
        else if (st.set === 'hall' || st.set === 'block') { at(cx, y + f * F, cz, q.ry); near.add(this.parts.get('pier'), 0, _m, subs); }
        if (q.s % 2 === 0) { const [dx, dz] = q.pt(q.len / 2 - 0.45, 0); at(dx, y + f * F, dz, q.ry); near.add(this.parts.get('drain'), 0, _m, subs); }
      }
    }
    // --- floors, roof ---
    const roofFin = this.finish_(['roofing', 1]);
    const hole = stairs ? [x - w / 2 + T, sx + 0.66, sz - 4.2, sz - 0.65] : null; // long enough to clear your head
    const X0 = x - w / 2 + 0.02, X1 = x + w / 2 - 0.02, Z0 = z - d / 2 + 0.02, Z1 = z + d / 2 - 0.02;
    const slab = (bt, y0, y1, top, under, cutOut, surface, collide = true) => {
      const rects = cutOut ? [[X0, X1, Z0, hole[2]], [X0, X1, hole[3], Z1], [hole[1], X1, hole[2], hole[3]], [X0, hole[0], hole[2], hole[3]]] : [[X0, X1, Z0, Z1]];
      for (const [a, b, c, e] of rects) {
        bt.box(a, b, y0, y1, c, e, under, cutOut ? '' : 's', top);
        if (collide && b - a > 0.05) A.box(surface, (a + b) / 2, (y0 + y1) / 2, (c + e) / 2, b - a, y1 - y0, e - c);
      }
    };
    const floorFin = this.finish_(rng.pick(st.set === 'hall' ? [['concrete', 0.8]] : [['tiles', 0.95], ['planks', 0.9], ['planks', 0.65], ['tiles', '#b9ab92']]));
    if (gable) this._gable(near, far, x, z, w, d, y + H, subs, rng);
    else {
      slab(near, y + H - 0.2, y + H + 0.02, roofFin, subs.INNER, !!stairs, 'concrete');
      far.box(X0, X1, y + H - 0.2, y + H + 0.02, Z0, Z1, roofFin, 'sb', roofFin);
      this._roofGear(rng, near, far, spec, subs, y + H + 0.02, stairs ? hole : null, st.set);
      if (stairs) {
        at(sx + 0.75, y + H + 0.02, sz - 2.45, Math.PI, 1, 1, 1.28);
        near.add(this.parts.get('hut'), 0, _m, subs);
        far.add(this.parts.get('hut'), 1, _m, subs);
        const hx = sx + 0.75, hz = sz - 2.45, hy = y + H;
        for (const [a, b, c, e] of [[hx - 1.42, hz, 0.15, 3.8], [hx + 1.42, hz, 0.15, 3.8], [hx, hz + 1.82, 3, 0.15], [hx + 0.6, hz - 1.82, 1.8, 0.15]]) A.box('concrete', a, hy + 1.3, b, c, 2.6, e);
        A.box('concrete', hx, hy + 2.67, hz, 3.3, 0.14, 4.3);
        A.box('concrete', hx - 0.75, hy + 2.4, hz - 1.82, 0.9, 0.45, 0.15);
      }
      for (const q of S) { const [px, pz] = q.pt(0, -0.1); A.box('concrete', px, y + H + 0.5, pz, q.len, 1.05, 0.22, q.ry); }
      loot.push([x + w * 0.18, z + d * 0.22, y + H + 0.05]);
    }
    // --- walls you can hit ---
    if (!enter) {
      A.box('concrete', x, y + H / 2, z, w - 0.02, H, d - 0.02);
      occ.push({ x, y, z, w: w - 0.5, d: d - 0.5, h: H, shrink: 0.02, top: 0.1 });
    } else {
      const surface = st.set === 'hall' ? 'metal' : 'concrete';
      for (let f = 0; f < floors; f++) for (const q of S) this._wallBoxes(q, y + f * F, plan.filter((p) => p[0] === q && p[1] === f).map((p) => p[3]), surface, occ, u);
      inside.box(X0 + T, X1 - T, y - 0.1, y + 0.035, Z0 + T, Z1 - T, floorFin, 'sb', floorFin);
      A.box(st.set === 'hall' ? 'concrete' : 'wood', x, y - 0.1, z, w - T, 0.26, d - T);
      for (let f = 1; f < floors; f++) slab(inside, y + f * F - 0.22, y + f * F, floorFin, subs.INNER, !!stairs, 'wood');
      if (stairs) {
        const stop = floors;
        const ramp = new THREE.BufferGeometry();
        ramp.setAttribute('position', new THREE.Float32BufferAttribute([-0.62, 0, 0, 0.62, 0, 0, 0.62, 3.2, -4.2, -0.62, 3.2, -4.2, -0.62, -0.4, 0, 0.62, -0.4, 0, 0.62, 2.8, -4.2, -0.62, 2.8, -4.2], 3));
        ramp.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 1, 5, 6, 1, 6, 2, 0, 3, 7, 0, 7, 4]);
        ramp.computeVertexNormals();
        for (let f = 0; f < stop; f++) {
          at(sx, y + f * F + 0.03, sz, 0);
          inside.add(this.parts.get('stair'), 0, _m, subs);
          A.collideGeo('concrete', ramp, _m);
          if (f) { at(hole[1] + 0.05, y + f * F, (hole[2] + hole[3]) / 2, Math.PI / 2, (hole[3] - hole[2]) / 3, 1, 1); inside.add(this.parts.get('railing'), 0, _m, subs); A.box('metal', hole[1] + 0.05, y + f * F + 0.5, (hole[2] + hole[3]) / 2, 0.06, 1, hole[3] - hole[2]); }
        }
        ramp.dispose();
      }
      for (let f = 0; f < floors; f++) this._furnish(rng, inside, { x, z, w, d, y: y + f * F + 0.035, f, stairs, sz, set: st.set, doors: f === 0 ? [...doors].map(([s, i]) => S[s].pt(u(S[s], i), -1)) : [], subs, N, surface }, loot);
    }
    for (const [bt, ud] of [[near, { owNear: this.near + Math.max(w, d) * 0.3, owRoof: enter }], [far, { owFar: this.near + Math.max(w, d) * 0.3 }], [inside, { owNear: 26 }]]) this._emit(bt, ud, spec.id);
    const h = y + H + 1;
    this.roofs.push([x, y + H + 0.9, z, w, d]);
    const info = { spec: { ...spec, enterable: enter, h }, h, loot, roofY: y + H, doors: [...doors].map(([q, i]) => S[q].pt(u(S[q], i), 2)) };
    infos.push(info);
    this.stats.buildings++;
    return info;
  }

  /** What hangs on, leaks from and is stuck to one bay. */
  _dressBay(rng, bt, q, f, i, kind, fy, uu, subs, damage, shopSide) {
    const add = (id, o, dy, du = 0, sub = subs) => { const [px, pz] = q.pt(uu + du, o); at(px, fy + dy, pz, q.ry); bt.add(this.parts.get(id), 0, _m, sub); };
    const dec = (name, du, dy, w, h = w) => { const [px, pz] = q.pt(uu + du, 0.012); this.decal(name, px, fy + dy, pz, q.ry, w, h, true); };
    const r = rng.float();
    const closed = ['win', 'shut', 'blank', 'strip', 'wide', 'french', 'garage'].includes(kind);
    if (f > 0 && closed && kind !== 'french' && r < 0.18) add('ac', 0, 0.12, 0.75);
    if (f === 0 && r > 0.86 && closed) add('conduit', 0, 0, 1.2);
    if (f === 0 && (kind === 'shop' || kind === 'shopopen') && rng.float() < 0.55) add('awning', 0.02, 2.72, 0, { TINT: this.finish_(['canvas', rng.pick(['#7a4038', '#4f6455', '#54647a', '#8a7a52'])]) });
    if (f === 0 && kind.startsWith('shop')) { const n = (i + q.s) % 4; if (i % 2 === 0) { const [px, pz] = q.pt(uu, 0.115); this.decal(['cafe', 'pharmacy', 'hardware', 'garage'][n], px, fy + 2.815, pz, q.ry, 2.4, 0.56, true); } }
    if (f === 1 && shopSide && r < 0.3) add('signv', 0.02, 1.3, 1.42, { TINT: this.finish_(['paint', rng.pick(PAINTS)]) });
    // weathering
    if (f === 0) dec('splash', 0, 0.42, 3.0 * q.k, 0.95);
    if (kind.startsWith('win') || kind.startsWith('wide') || kind === 'strip') if (rng.float() < 0.55) dec('streaks', 0, (kind === 'strip' ? 1.62 : 0.80) - 0.42, kind.startsWith('win') ? 1.3 : 2.2, 0.85);
    if (rng.float() < damage) dec(rng.pick(['crack', 'crack2', 'bare', 'pocks', 'stain']), rng.pick([-1.02, 1.02]) * q.k, rng.range(0.9, 2.2), rng.range(0.7, 0.95));
    if (kind === 'blank' && rng.float() < 0.6) dec(rng.pick(['bare', 'stain', 'moss', 'tag1', 'tag2', 'pocks', 'crack']), 0, rng.range(1.2, 1.9), rng.range(1.3, 2.1));
    if (f === 0 && closed && rng.float() < 0.3) dec(rng.pick(['poster', 'danger', 'notice', 'poster', 'tag1', 'restricted', 'voltage', 'tag2']), -1.03 * q.k, rng.range(1.35, 1.75), 0.62);
    if ((kind === 'winopen' || kind === 'wideopen' || kind === 'shopopen' || kind === 'breach') && f === 0) {
      const [gx, gz] = q.pt(uu, 0.8);
      this.decal(kind === 'breach' ? 'drift' : 'glass', gx, fy, gz, rng.range(0, 6), kind === 'breach' ? 3.4 : 1.7);
      if (kind === 'breach') this.prop('rubble', gx, fy, gz, rng.range(0, 6), { s: rng.range(1.1, 1.6), solid: false });
    }
    if (kind === 'breach') dec('soot', 0.3, 2.5, 2.4, 1.6);
  }

  _wallBoxes(q, fy, kinds, surface, occ, u) {
    const { A } = this;
    const slab = (u0, u1, y0, y1) => {
      if (u1 - u0 < 0.02 || y1 - y0 < 0.02) return;
      const [px, pz] = q.pt((u0 + u1) / 2, -T / 2);
      A.box(surface, px, fy + (y0 + y1) / 2, pz, u1 - u0, y1 - y0, T, q.ry);
      if (u1 - u0 > 2.6 && y1 - y0 > 3) { const [ox, oz] = q.pt((u0 + u1) / 2, -0.19); occ.push({ x: ox, y: fy, z: oz, w: u1 - u0, d: 0.1, h: F, ry: q.ry, shrink: 0.01, top: 0.02 }); }
    };
    let run = -q.len / 2;
    kinds.forEach((k, i) => {
      const h = HOLE[k];
      if (!h) return;
      const c = u(q, i);
      const a = c + h[0] * q.k, b = c + h[1] * q.k;
      slab(run, a, 0, F);
      slab(a, b, 0, h[2]);
      slab(a, b, h[3], F);
      run = b;
    });
    slab(run, q.len / 2, 0, F);
  }

  _gable(near, far, x, z, w, d, y, subs, rng) {
    const { A } = this;
    const tile = this.finish_(rng.pick([['rooftile', 1], ['rooftile', '#b9a79a'], ['roofing', 0.8]]));
    const alongX = w >= d;
    const o = 0.45, r = (alongX ? d : w) * 0.32, L = (alongX ? w : d) / 2, S = (alongX ? d : w) / 2;
    const P = (a, h, b) => (alongX ? [x + a, y + h, z + b] : [x + b, y + h, z - a]);
    const e = -o * (r / S);
    for (const bt of [near, far]) {
      bt.poly([P(-L - o, e, S + o), P(L + o, e, S + o), P(L + o, r, 0), P(-L - o, r, 0)], tile);
      bt.poly([P(L + o, e, -S - o), P(-L - o, e, -S - o), P(-L - o, r, 0), P(L + o, r, 0)], tile);
      bt.poly([P(-L - o, e - 0.02, S + o), P(-L - o, r - 0.02, 0), P(L + o, r - 0.02, 0), P(L + o, e - 0.02, S + o)], subs.TRIM, 0.5);
      bt.poly([P(L + o, e - 0.02, -S - o), P(L + o, r - 0.02, 0), P(-L - o, r - 0.02, 0), P(-L - o, e - 0.02, -S - o)], subs.TRIM, 0.5);
      bt.poly([P(L, 0, S), P(L, 0, -S), P(L, r, 0)], subs.WALL);
      bt.poly([P(-L, 0, -S), P(-L, 0, S), P(-L, r, 0)], subs.WALL);
    }
    near.box(x - w / 2 + 0.1, x + w / 2 - 0.1, y - 0.16, y - 0.02, z - d / 2 + 0.1, z + d / 2 - 0.1, subs.INNER, 's');
    const c = P(L * 0.4, r * 0.45, S * 0.4);
    at(...c, 0); near.add(this.parts.get('chimney'), 0, _m, subs); far.add(this.parts.get('chimney'), 1, _m, subs);
    const a = Math.atan2(r, S);
    const len = Math.hypot(r, S) + 0.4;
    const g = new THREE.BoxGeometry(alongX ? w + 0.8 : len, 0.14, alongX ? len : w * 0 + d + 0.8);
    for (const s of [-1, 1]) { const m = alongX ? at(x, y + r / 2, z + (s * S) / 2, 0, 1, 1, 1, s * a, 0) : at(x + (s * S) / 2, y + r / 2, z, 0, 1, 1, 1, 0, -s * a); A.collideGeo('concrete', g, m); }
    g.dispose();
    A.box('concrete', x, y - 0.09, z, w - 0.2, 0.14, d - 0.2);
  }

  _roofGear(rng, near, far, spec, subs, y, hole, set) {
    const { x, z, w, d } = spec;
    const list = set === 'tower' ? ['hvac', 'hvac', 'antenna', 'skylight', 'duct', 'tank'] : set === 'hall' ? ['vent', 'vent', 'skylight', 'hvac'] : ['tank', 'hvac', 'antenna', 'vent', 'chimney', 'dish', 'skylight', 'vent'];
    const used = hole ? [[hole[0] - 0.5, hole[1] + 2.6, hole[2] - 2, hole[3] + 0.8]] : [];
    const n = Math.min(7, Math.max(2, Math.round((w * d) / 34)));
    for (let i = 0; i < n; i++) {
      const id = list[(i + rng.int(0, 2)) % list.length];
      const r = { duct: 1.7, hvac: 1.1, tank: 1.0, skylight: 1.2 }[id] ?? 0.5;
      for (let k = 0; k < 8; k++) {
        const px = x + rng.range(-0.5, 0.5) * (w - 1.6 - r * 2), pz = z + rng.range(-0.5, 0.5) * (d - 1.6 - r * 2);
        if (used.some(([a, b, c, e]) => px + r > a && px - r < b && pz + r > c && pz - r < e)) continue;
        used.push([px - r, px + r, pz - r, pz + r]);
        at(px, y, pz, rng.pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]));
        near.add(this.parts.get(id), 0, _m, subs);
        far.add(this.parts.get(id), 1, _m, subs);
        if (r >= 1) this.A.box('metal', px, y + 0.6, pz, r * 1.5, 1.2, r * 1.3);
        break;
      }
    }
    for (let i = 0; i < 3; i++) this.decal(rng.pick(['stain', 'moss', 'drift', 'leaves', 'crack2']), x + rng.range(-0.35, 0.35) * w, y, z + rng.range(-0.35, 0.35) * d, rng.range(0, 6), rng.range(1.6, 3));
  }

  /** Partition the floor, stand furniture along the walls, leave the way clear. */
  _furnish(rng, bt, o, loot) {
    const { x, z, w, d, y, stairs, sz, set, doors, subs, N } = o;
    const { A } = this;
    const x0 = x - w / 2 + T, x1 = x + w / 2 - T, z0 = z - d / 2 + T, z1 = z + d / 2 - T;
    const blocked = doors.map(([a, b]) => [a - 1.1, a + 1.1, b - 1.1, b + 1.1]);
    if (stairs) blocked.push([x0, x0 + 1.9, sz - 5.5, sz + 1.3]);
    let line = null;
    if (d > 10.5 && set !== 'hall') {
      const k = d / (N[1] * 3);
      const j = Math.max(2, Math.ceil((stairs ? sz + 1.2 - (z - d / 2) : d * 0.4) / (3 * k)));
      if (j < N[1]) {
        line = z - d / 2 + j * 3 * k;
        const bays = N[0];
        const gate = rng.int(0, bays - 1);
        const kx = (w - 0.02) / (bays * 3);
        for (let i = 0; i < bays; i++) {
          const cx = x - w / 2 + (i + 0.5) * 3 * kx;
          at(cx, y - 0.03, line + 0.06, 0, kx, 1, 1);
          bt.add(this.parts.get(i === gate ? 'innerdoor' : 'inner'), 0, _m, subs);
          if (i === gate) {
            blocked.push([cx - 1, cx + 1, line - 1.1, line + 1.1]);
            for (const s of [-1, 1]) A.box('concrete', cx + s * 1.02 * kx, y + 1.55, line, 0.95 * kx, 3.1, 0.12);
            A.box('concrete', cx, y + 2.62, line, 1.1 * kx, 0.95, 0.12);
          } else A.box('concrete', cx, y + 1.55, line, 3 * kx, 3.1, 0.12);
        }
      }
    }
    const rooms = line === null ? [[z0, z1]] : [[z0, line - 0.1], [line + 0.1, z1]];
    for (const [a, b] of rooms) {
      const list = FURNITURE[set];
      const off = rng.int(0, list.length - 1);
      const area = (x1 - x0) * (b - a);
      const n = Math.min(9, Math.round(area / 7));
      let k = 0;
      for (let i = 0; i < n * 4 && k < n; i++) {
        const id = list[(off + k) % list.length];
        const size = SOLID[id] ?? [0.8, 0.5, 0.7];
        const s = rng.int(0, 3);
        const along = s === 0 || s === 2;
        const len = along ? x1 - x0 : b - a;
        if (len < size[0] + 0.4) continue;
        const t = rng.range(size[0] / 2 + 0.1, len - size[0] / 2 - 0.1);
        const g = size[2] / 2 + 0.06;
        const [px, pz, ry] = s === 0 ? [x0 + t, a + g, 0] : s === 2 ? [x0 + t, b - g, Math.PI] : s === 3 ? [x0 + g, a + t, Math.PI / 2] : [x1 - g, a + t, -Math.PI / 2];
        const hx = (along ? size[0] : size[2]) / 2 + 0.08, hz = (along ? size[2] : size[0]) / 2 + 0.08;
        if (blocked.some(([p, q, r, e]) => px + hx > p && px - hx < q && pz + hz > r && pz - hz < e)) continue;
        blocked.push([px - hx, px + hx, pz - hz, pz + hz]);
        this.prop(id, px, y, pz, ry, { into: bt, tint: ['canvas', 0].includes(id) ? null : rng.pick(['#6a6f66', '#75604c', '#59666f', '#7a746a']) });
        if (id === 'desk' || id === 'table_small') this.prop('chair', px + Math.sin(ry) * 0.75, y, pz + Math.cos(ry) * 0.75, ry + rng.range(-0.6, 0.6), { into: bt, solid: false });
        k++;
      }
      const cx = (x0 + x1) / 2 + (stairs ? 0.9 : 0), cz = (a + b) / 2;
      if (set === 'home' && rng.float() < 0.6) this.prop('rug', cx, y, cz, rng.pick([0, Math.PI / 2]), { into: bt, solid: false, tint: ['canvas', rng.pick(['#7a4a3e', '#4e5a6a', '#6d6a4d'])] });
      this.decal(rng.pick(['litter', 'drift', 'glass', 'stain', 'litter']), cx + rng.range(-1, 1), y, cz + rng.range(-1, 1), rng.range(0, 6), rng.range(1.5, 2.6));
      if (!blocked.some(([p, q, r, e]) => cx > p && cx < q && cz > r && cz < e)) loot.push([cx, cz, y]);
      // a lamp on the ceiling: the light itself is baked into nothing, it just glows
      bt.box(cx - 0.6, cx + 0.6, y + F - 0.34, y + F - 0.28, cz - 0.08, cz + 0.08, this.finish_(['lamp', '#ffe9c4']), '');
    }
  }

  // ------------------------------------------------------------- clutter --
  /** A little scene of its own: cover, storage, wreckage. */
  scene(rng, kind, x, z, ry = rng.range(0, 6.28), y = 0) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const P = (id, dx, dz, r = 0, o) => this.prop(id, x + c * dx + s * dz, y, z - s * dx + c * dz, ry + r, o);
    const D = (n, dx, dz, w, h, r = rng.range(0, 6)) => this.decal(n, x + c * dx + s * dz, y, z - s * dx + c * dz, r, w, h);
    const j = (v) => rng.range(-v, v);
    switch (kind) {
      case 'nest': P('sandbags', 0, 0.9); P('sandbags', -1.55, -0.3, Math.PI / 2); P('milbox', 0.6, 0.2, j(0.3)); P('barrel_rust', 1.5, 0.4); P('milbox', -0.8, -0.2, 1.4 + j(0.2)); D('litter', 0.2, -0.4, 1.8); break;
      case 'store': P('crate_b', 0, 0, j(0.1)); P('crate_c', 1.35, 0.2, j(0.4)); P('barrel_blue', -1.15, 0.35); P('barrel_rust', -1.2, -0.4); P('pallet', 1.2, -0.95, j(0.5)); P('crate_c', 1.3, 1.25, j(0.5)); D('stain', 0, 0, 3.4); break;
      case 'trash': P('dumpster', 0, 0, 0, { tint: rng.pick(['#4c5f4a', '#3f5566', '#6d5440']) }); P('bin', 1.55, 0.2, 0, { tint: '#50585a' }); P('boxes', -1.6, 0.4, j(1)); P('tyre', 1.7, 0.95); D('litter', 0.4, 1.3, 2.6); D('oil', -0.6, 1.1, 1.6); break;
      case 'block': P('jersey', -1.3, 0, Math.PI / 2 + j(0.08)); P('jersey', 1.0, 0.1, Math.PI / 2 + j(0.08)); P('tanktrap', 3.1, 0.3, j(1)); P('roadsign', -2.8, 0.2); D('skid', 0, 2.2, 5, 2.5, ry); break;
      case 'wreck': P('wreck', 0, 0, j(0.2)); P('tyre', 1.7, 1.2); P('rubble', -1.6, 1.6, 0, { s: 1.3, solid: false }); D('blast', 0, 0.2, 6.5); D('glass', 1.2, -0.5, 1.8); break;
      case 'parked': P('car', 0, 0, j(0.06), { tint: rng.pick(PAINTS) }); D('oil', 0, 0.6, 1.4); D('leaves', 1.3, 1, 2); break;
      case 'yard': P('pipes', 0, 0, j(0.1)); P('bricks', 3.2, 0.2, j(0.3)); P('reel', 0.4, 1.9, j(0.4)); P('pallet', 2.4, 1.7, j(0.6)); P('rubble', -2.2, 1.6, 0, { s: 1.4, solid: false }); D('drift', 0.6, 1, 4.2); break;
      case 'hesco': for (const k of [-1.15, 0, 1.15]) P('hesco', k, 0); P('hesco', -1.15, 1.15); P('milbox', 0.4, 1.0, j(0.3)); P('sandbags', 1.9, 1.0, Math.PI / 2); break;
      case 'power': P('generator', 0, 0, 0, { tint: '#5d644b' }); P('barrel_red', 1.5, 0.2); P('barrel_red', 1.55, 0.85); D('oil', 0.6, 0.8, 1.8); break;
      case 'tyres': P('tyres', 0, 0); P('tyres', 0.72, 0.1); P('tyres', 0.35, 0.66); P('tyre', -0.8, 0.5); break;
      case 'rocks': P('boulder_0', 0, 0, 0, { s: rng.range(0.55, 0.9) }); P('boulder_1', 1.5, 0.6, 1, { s: rng.range(0.35, 0.6) }); P('rubble', -1.2, 0.9, 0, { s: 1.4, solid: false }); break;
      default: break;
    }
    return this;
  }

  /**
   * Fill the strip along a building's walls: storage, rubbish, benches, plants.
   * Skips doors and anything already standing there.
   */
  skirt(rng, info, { density = 0.6, kinds = ['store', 'trash', 'yard', 'tyres', 'power'], singles = ['barrel_blue', 'crate_c', 'pallet', 'boxes', 'bin', 'bench', 'barrel_rust', 'tyre', 'bricks', 'hydrant', 'plant'] } = {}) {
    const { x, z, w, d, y = 0 } = info.spec;
    for (const [nx, nz, len, half] of [[0, -1, w, d / 2], [1, 0, d, w / 2], [0, 1, w, d / 2], [-1, 0, d, w / 2]]) {
      for (let t = -len / 2 + 1; t < len / 2 - 0.5; t += rng.range(1.9, 3.4)) {
        if (rng.float() > density) continue;
        const big = rng.float() < 0.3;
        const o = half + (big ? 1.9 : 0.75);
        const px = x + nx * o + (nx ? 0 : t), pz = z + nz * o + (nz ? 0 : t);
        const r = big ? 2.1 : 0.45;
        // the building itself is reserved with a margin: test from just outside it
        if (!this.free(x + nx * (half + 0.5 + r) + (nx ? 0 : t), z + nz * (half + 0.5 + r) + (nz ? 0 : t), r - 0.05)) continue;
        const ry = Math.atan2(nx, nz);
        if (big) { this.scene(rng, rng.pick(kinds), px, pz, ry, y); this.reserve(px, pz, 4.2); }
        else {
          const id = rng.pick(singles);
          this.prop(id, px, y, pz, id === 'bench' ? ry : ry + rng.range(-0.5, 0.5));
          this.reserve(px, pz, 1.2);
          if (rng.float() < 0.5) this.decal(rng.pick(['litter', 'stain', 'leaves', 'glass', 'drift']), px + nx * 0.6, y, pz + nz * 0.6, rng.range(0, 6), rng.range(1.2, 2.2));
        }
      }
    }
    return this;
  }

  /** String cables between roofs that stand close together. */
  wire(rng, max = 15, chance = 0.6) {
    const R = this.roofs;
    for (let i = 0; i < R.length; i++) for (let k = i + 1; k < R.length; k++) {
      const [ax, ay, az, aw, ad] = R[i], [bx, by, bz, bw, bd] = R[k];
      const gx = Math.abs(ax - bx) - (aw + bw) / 2, gz = Math.abs(az - bz) - (ad + bd) / 2;
      const acrossX = gx > 1 && gx < max && gz < -3, acrossZ = gz > 1 && gz < max && gx < -3;
      if (!(acrossX || acrossZ) || rng.float() > chance) continue;
      const y = Math.min(ay, by) - rng.range(0.4, 1.6);
      for (let n = 0; n < 2; n++) {
        const o = rng.range(-2.5, 2.5);
        if (acrossX) { const s = Math.sign(bx - ax), zz = (Math.max(az - ad / 2, bz - bd / 2) + Math.min(az + ad / 2, bz + bd / 2)) / 2 + o; this.cable([ax + (s * aw) / 2, y, zz], [bx - (s * bw) / 2, y + rng.range(-0.5, 0.5), zz + rng.range(-1, 1)], rng.range(0.4, 1.1)); }
        else { const s = Math.sign(bz - az), xx = (Math.max(ax - aw / 2, bx - bw / 2) + Math.min(ax + aw / 2, bx + bw / 2)) / 2 + o; this.cable([xx, y, az + (s * ad) / 2], [xx + rng.range(-1, 1), y + rng.range(-0.5, 0.5), bz - (s * bd) / 2], rng.range(0.4, 1.1)); }
      }
    }
  }

  // -------------------------------------------------------------- finish --
  _emit(bt, ud, name = 'props') {
    if (bt.empty) return;
    const m = new THREE.Mesh(bt.build(this.A._identity ? null : this.A.xform), this.mat);
    m.name = `city_${name}`;
    m.matrixAutoUpdate = false;
    Object.assign(m.userData, { surface: 'concrete', collision: false, owNoShadow: true }, ud);
    this.A.own(m);
  }

  finish() {
    for (const c of this.cells.values()) {
      this._emit(c.near, { owNear: this.near });
      this._emit(c.far, { owFar: this.near });
    }
    for (const m of this.decals.meshes()) {
      if (!this.A._identity) { m.geometry.applyMatrix4(this.A.xform); m.geometry.computeBoundingBox(); }
      m.userData.owNear = 60;
      this.A.own(m);
    }
    const k = this.A.lodScale;
    const L0 = 24 * k * this.trees, L1 = 62 * k * this.trees;
    const near = foliageMaterial({ far: L0 }), mid = foliageMaterial({ near: L0, far: L1 }), far = foliageMaterial({ near: L1, wind: 0, shade: 0.7 }), low = foliageMaterial({ far: 70, fade: 14 });
    this.leafMaterials = [near, mid, far, low];
    for (const [kind, list] of this.plants) {
      const p = this.parts.get(kind);
      const wood = this.parts.get(`${kind}_wood`);
      if (kind === 'deadtree') this._instances(partGeometry(p), this.mat, list, 48, { ud: { owNear: 110 } }, kind);
      else if (!wood) this._instances(foliageGeometry(p), low, list, 48, { tint: 1, ud: { owNear: 72 / k } }, kind);
      else {
        this._instances(foliageGeometry(p, 0), near, list, 32, { tint: 1, ud: { owNear: L0 / k } }, kind);
        this._instances(foliageGeometry(p, 1), mid, list, 48, { tint: 1, ud: { owNear: L1 / k } }, kind);
        this._instances(foliageGeometry(this.parts.get(`${kind}_far`)), far, list, 130, { tint: 1, ud: {} }, kind);
        this._instances(partGeometry(wood), this.mat, list, 48, { ud: { owNear: (L1 + 4) / k } }, `${kind}_wood`);
      }
    }
    this.cells.clear();
    this.plants.clear();
  }
}
