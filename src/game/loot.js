import * as THREE from 'three';
import { gunGeometry } from '../avatar/body.js';
import { gear } from './drop.js';
import { sharedWorldMaterial } from '../materials/world.js';
import { ATTACH, FITS } from '../weapons/attachments.js';
import { PERKS } from './loadouts.js';

export const RARITY = [
  { name: 'COMMON', css: '#b9c0c6', rgb: [0.72, 0.75, 0.78], damage: 1 },
  { name: 'UNCOMMON', css: '#5fd35a', rgb: [0.3, 0.85, 0.28], damage: 1.06 },
  { name: 'RARE', css: '#4aa3ff', rgb: [0.22, 0.55, 1], damage: 1.13 },
  { name: 'EPIC', css: '#b565ff', rgb: [0.62, 0.3, 1], damage: 1.21 },
  { name: 'LEGENDARY', css: '#ffb02e', rgb: [1, 0.62, 0.12], damage: 1.3 },
];
const GUNS = ['smg', 'rifle', 'ak', 'shotgun', 'sniper', 'lmg', 'suppressed', 'pistol'];
const LOOSE_PERKS = Object.keys(PERKS).filter((k) => k !== 'plated'); // that one only counts at the start of a life
const PLAIN = new Set(['none', 'std', 'iron', 'can']); // nothing anyone would pick up
const DRAW = 42; // metres
const CAP = 40;
const EDGE = 2.2; // outline, pixels

/**
 * Everything lying on the ground. One instanced draw call per kind of thing,
 * refilled from the items near the player a few times a second, so the map can
 * hold hundreds of items for the price of the dozen kinds in view.
 */
export class LootField {
  constructor(ctx, rng) {
    this.ctx = ctx;
    this.rng = rng;
    this.items = [];
    this.group = new THREE.Group();
    this.group.name = 'loot';
    ctx.scene.add(this.group);
    this.mat = sharedWorldMaterial();
    this.pools = new Map();
    this._timer = 0;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._s = new THREE.Vector3(1, 1, 1);
    this._p = new THREE.Vector3();
    this._c = new THREE.Color();

    // a dot in the colour of its rarity on everything (as in T6-Battle-Royale)
    const dots = new THREE.BufferGeometry();
    for (const k of ['position', 'color']) dots.setAttribute(k, new THREE.BufferAttribute(new Float32Array(CAP * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.dots = new THREE.Points(dots, new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { size: { value: 13 } },
      vertexShader: `attribute vec3 color; varying vec3 c; uniform float size;
        void main(){ c = color; vec4 p = viewMatrix * vec4(position, 1.); float d = -p.z;
          p.xyz *= 1. - min(.35, d * .3) / max(d, .01); // in front of the thing it marks
          gl_Position = projectionMatrix * p; gl_PointSize = size * clamp(1.25 - d * .02, .55, 1.); }`,
      fragmentShader: `varying vec3 c; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(c, .85 * smoothstep(1., .72, r)); }`,
    }));
    this.dots.frustumCulled = false;
    this.group.add(this.dots);

    // White line round the thing F would pick up: the shape drawn eight times, each
    // pushed a couple of pixels, just before the thing itself covers the middle.
    this.edge = new THREE.ShaderMaterial({
      depthWrite: false,
      uniforms: { px: { value: new THREE.Vector2() } },
      vertexShader: `uniform vec2 px; void main(){ float a = float(gl_InstanceID) * .7853982;
        vec4 p = viewMatrix * modelMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p;
        p.z = min(p.z + .1, -.05); vec4 q = projectionMatrix * p; gl_Position.z = q.z / q.w * gl_Position.w; // depth only
        gl_Position.xy += vec2(cos(a), sin(a)) * px * gl_Position.w; }`,
      fragmentShader: 'void main(){ gl_FragColor = vec4(1.); }',
    });
    this.outlines = new Map();
    this.focus = null;
  }

  /** The item in reach that is being looked at, or null. */
  _outline() {
    const it = this.focus;
    const pool = it && it.pop <= 0 && !it.falling ? this._poolFor(it) : null;
    for (const [g, m] of this.outlines) m.visible = g === pool?.geometry;
    if (!pool) return;
    let m = this.outlines.get(pool.geometry);
    if (!m) {
      const g = new THREE.InstancedBufferGeometry();
      g.index = pool.geometry.index;
      g.setAttribute('position', pool.geometry.attributes.position);
      g.instanceCount = 8;
      m = new THREE.Mesh(g, this.edge);
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.renderOrder = 1; // after the world, before the loot
      this.outlines.set(pool.geometry, m);
      this.group.add(m);
    }
    m.matrix.copy(this._place(it));
    m.matrixWorldNeedsUpdate = true;
    this.edge.uniforms.px.value.set(2 * EDGE / innerWidth, 2 * EDGE / innerHeight);
  }

  _place(it) {
    const k = it.pop;
    this._p.set(it.x, it.y, it.z);
    if (k > 0) this._p.set(it.x + (it.fx - it.x) * k, it.y + (it.fy - it.y) * k + Math.sin(k * Math.PI) * 0.7, it.z + (it.fz - it.z) * k);
    const gun = it.kind === 'gun';
    if (gun) this._p.y += 0.06;
    this._e.set(0, it.ry, gun ? Math.PI / 2 : 0);
    return this._m.compose(this._p, this._q.setFromEuler(this._e), this._s.setScalar(1));
  }

  _pool(geo, mat, cap = CAP) {
    const m = new THREE.InstancedMesh(geo, mat, cap);
    m.count = 0;
    m.frustumCulled = false;
    m.renderOrder = 2;
    this.group.add(m);
    return m;
  }

  _poolFor(it) {
    const key = it.kind === 'gun' ? `gun:${it.id}` : it.supply && it.kind === 'crate' ? 'supply' : it.kind;
    let p = this.pools.get(key);
    if (!p) {
      const gun = it.kind === 'gun' ? gunGeometry(this.ctx.peek('weapons'), it.id) : null;
      const geo = it.kind === 'gun' ? gun?.geometry : gear(this.ctx, key);
      if (!geo) return null;
      p = this._pool(geo, gun?.plain ?? this.mat, it.kind === 'gun' ? 10 : CAP);
      this.pools.set(key, p);
    }
    return p;
  }

  add(o) {
    const it = { ry: this.rng.range(0, 6.28), rarity: 0, pop: 0, ...o };
    this.items.push(it);
    this._timer = 0;
    return it;
  }

  remove(it) {
    const i = this.items.indexOf(it);
    if (i >= 0) this.items.splice(i, 1);
    this._timer = 0;
  }

  rollRarity(luck = 0) {
    const r = this.rng.float() + luck;
    return r > 1.12 ? 4 : r > 0.94 ? 3 : r > 0.76 ? 2 : r > 0.45 ? 1 : 0;
  }

  /** One gun plus the odd extra, or a crate, at each anchor. */
  scatter(points) {
    for (const p of points) {
      if (this.rng.float() < 0.38) {
        this.add({ kind: 'crate', x: p.x, y: p.y, z: p.z, rarity: this.rng.float() < 0.2 ? 3 : 1 });
        continue;
      }
      this.add(this.gun(p.x, p.y, p.z));
      const extra = this.extra();
      this.add({ ...extra, x: p.x + this.rng.range(0.7, 1.2), y: p.y, z: p.z + this.rng.range(-0.6, 0.6) });
    }
  }

  gun(x, y, z, luck = 0) {
    return { kind: 'gun', id: GUNS[this.rng.int(0, GUNS.length - 1)], rarity: this.rollRarity(luck), x, y, z };
  }

  extra() {
    const r = this.rng.float();
    if (r < 0.26) return { kind: 'ammo', rarity: 0 };
    if (r < 0.49) return { kind: 'plate', n: 1, rarity: 1 };
    if (r < 0.67) return { kind: 'cash', n: this.rng.int(3, 9) * 100, rarity: 1 };
    if (r < 0.78) return { kind: 'medkit', rarity: 1 };
    if (r < 0.82) return { kind: 'grenade', rarity: 0 };
    if (r < 0.86) return { kind: 'boost', rarity: 1 };
    if (r < 0.91) return this.worn();
    if (r < 0.96) return this.part();
    if (r < 0.985) return { kind: 'perk', perk: LOOSE_PERKS[this.rng.int(0, LOOSE_PERKS.length - 1)], rarity: 3 };
    return { kind: 'uav', rarity: 3 };
  }

  /** A gun part, picked so that it fits at least one gun. */
  part() {
    const slots = Object.values(FITS)[this.rng.int(0, Object.keys(FITS).length - 1)];
    const all = Object.entries(slots).flatMap(([slot, l]) => l.filter((p) => !PLAIN.has(p)).map((part) => ({ slot, part })));
    return { kind: 'part', ...all[this.rng.int(0, all.length - 1)], rarity: 2 };
  }

  /** A helmet or a backpack. Level 3 is the rare one. */
  worn(luck = 0) {
    const r = this.rng.float() + luck;
    const level = r > 0.9 ? 3 : r > 0.55 ? 2 : 1;
    return { kind: this.rng.float() < 0.5 ? 'helmet' : 'pack', level, rarity: level };
  }

  static partName(it) {
    return ATTACH[it.slot][it.part].name;
  }

  static plain(part) {
    return PLAIN.has(part);
  }

  /** Burst a list of items out of a point. */
  spill(x, y, z, list) {
    const n = list.length;
    const base = this.rng.range(0, 6.28);
    list.forEach((o, i) => {
      const a = base + (i / n) * Math.PI * 2;
      const p = this.ctx.get('ai').openCell(x + Math.cos(a) * 1.25, z + Math.sin(a) * 1.25, y, 1);
      this.add({ ...o, x: p?.x ?? x, y: p?.y ?? y, z: p?.z ?? z, pop: 1, fx: x, fy: y + 0.5, fz: z });
    });
  }

  openCrate(it) {
    it.kind = 'opened';
    it.rarity = -1;
    const luck = it.supply ? 0.5 : it.y > 1 ? 0.2 : 0.14;
    const list = [this.gun(0, 0, 0, luck), this.extra(), { kind: 'plate', n: it.supply ? 3 : 1, rarity: 1 }];
    if (it.supply) list.push({ kind: 'medkit', rarity: 1 }, this.worn(0.5), this.gun(0, 0, 0, luck), { kind: 'cash', n: 2500, rarity: 3 });
    this.spill(it.x, it.y, it.z, list);
  }

  /** What is within arm's reach, the thing in the middle of the view (`look`) first. */
  nearest(pos, look, reach = 2.1) {
    let best = null;
    let bs = Infinity;
    for (const it of this.items) {
      if (it.kind === 'opened' || it.falling || Math.abs(it.y - pos.y) > 1.6) continue;
      const dx = it.x - pos.x;
      const dz = it.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d > reach) continue;
      // angle off the line of sight, from the eyes
      const dy = it.y + 0.1 - (pos.y + 1.6);
      const score = d * 0.25 - 3 * ((dx * look.x + dy * look.y + dz * look.z) / Math.hypot(dx, dy, dz));
      if (score < bs) {
        bs = score;
        best = it;
      }
    }
    return best;
  }

  update(dt, eye) {
    let moving = false;
    for (const it of this.items) {
      if (it.pop > 0) {
        it.pop = Math.max(0, it.pop - dt * 2.2);
        moving = true;
      }
      if (it.falling) {
        it.y = Math.max(it.floor, it.y - dt * 9);
        moving = true;
        if (it.y <= it.floor) {
          it.falling = false;
          it.onLand?.(it);
        }
      }
    }
    if (this.focus !== this._focused || moving) {
      this._focused = this.focus;
      this._outline();
    }
    this._timer -= dt;
    if (this._timer > 0 && !moving) return;
    this._timer = 0.2;
    for (const p of this.pools.values()) p.count = 0;
    const { position, color } = this.dots.geometry.attributes;
    let n = 0;
    for (const it of this.items) {
      const dx = it.x - eye.x;
      const dz = it.z - eye.z;
      const far = it.supply ? 260 : DRAW;
      if (dx * dx + dz * dz > far * far) continue;
      const pool = this._poolFor(it);
      if (!pool || pool.count >= pool.instanceMatrix.count) continue;
      pool.setMatrixAt(pool.count++, this._place(it));
      if (it.rarity >= 0 && it.kind !== 'opened' && n < position.count) {
        const c = RARITY[it.rarity].rgb;
        position.setXYZ(n, this._p.x, this._p.y + (it.kind === 'gun' ? 0 : 0.12), this._p.z);
        color.setXYZ(n++, c[0] ** 2, c[1] ** 2, c[2] ** 2);
      }
    }
    for (const p of this.pools.values()) p.instanceMatrix.needsUpdate = true;
    this.dots.geometry.setDrawRange(0, n);
    position.needsUpdate = color.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    for (const [key, p] of this.pools) {
      if (!key.startsWith('gun:')) p.geometry.dispose(); // guns are shared
      p.dispose();
    }
    this.dots.geometry.dispose();
    this.dots.material.dispose();
    this.edge.dispose();
  }
}
