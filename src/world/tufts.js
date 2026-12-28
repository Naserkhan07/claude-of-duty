/**
 * Grass, weeds and pebbles around the player. The ground is far too big to
 * plant, so a fixed set of instances travels with the camera: every 8 m cell
 * always grows the same tufts, and cells that fall out of range hand theirs to
 * the ones coming in.
 */
import * as THREE from 'three';
import { foliageGeometry, foliageMaterial } from '../materials/foliage.js';
import { Batch, finish, sharedWorldMaterial } from '../materials/world.js';

const CELL = 8;
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _c = new THREE.Color();

function pebble() {
  const p = new THREE.IcosahedronGeometry(1.6, 0).attributes.position;
  const b = new Batch();
  for (let i = 0; i < p.count; i += 3) b.poly([0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k) * 0.6 + 0.4, p.getZ(i + k) * 0.8]), finish('rock'));
  return b.build();
}

export class Tufts {
  /**
   * @param {{parts:Map, height:(x,z)=>number, cover:(x,z)=>[number,number], free?:(x,z)=>boolean, reach?:number, per?:number}} o
   * cover -> [green grass, dry weeds], each 0..1, in LEVEL space
   */
  constructor({ parts, height, cover, free = () => true, reach = 4, per = 22, xform = new THREE.Matrix4() }) {
    Object.assign(this, { height, cover, free, reach, per, xform });
    this.inv = xform.clone().invert();
    this.root = new THREE.Group();
    this.root.name = 'tufts';
    const far = CELL * (reach + 0.4);
    const leaf = foliageMaterial({ far, fade: 9, wind: 1.6 });
    const cells = (2 * reach + 1) ** 2;
    const mk = (geo, mat, n) => {
      const im = new THREE.InstancedMesh(geo, mat, cells * n);
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cells * n * 3).fill(1), 3);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.instanceMatrix.array.fill(0);
      im.frustumCulled = false;
      im.matrixAutoUpdate = false;
      Object.assign(im.userData, { collision: false, owNoShadow: true, owNoPrepass: true });
      this.root.add(im);
      return { im, n };
    };
    this.kinds = [
      mk(foliageGeometry(parts.get('grass')), leaf, Math.round(per * 0.45)),
      mk(foliageGeometry(parts.get('drygrass')), leaf, Math.round(per * 0.55)),
      mk(pebble(), sharedWorldMaterial(), 5),
    ];
    this.slots = Array.from({ length: cells }, () => null);
  }

  update(camera) {
    _p.copy(camera.position).applyMatrix4(this.inv);
    const cx = Math.floor(_p.x / CELL), cz = Math.floor(_p.z / CELL);
    const n = 2 * this.reach + 1;
    let budget = this.primed ? 5 : 1e9;
    for (let j = -this.reach; j <= this.reach && budget; j++) for (let i = -this.reach; i <= this.reach && budget; i++) {
      const x = cx + i, z = cz + j;
      const slot = (((x % n) + n) % n) + (((z % n) + n) % n) * n;
      const key = `${x},${z}`;
      if (this.slots[slot] === key) continue;
      this.slots[slot] = key;
      this._grow(slot, x, z);
      budget--;
    }
    this.primed = true;
  }

  _grow(slot, cx, cz) {
    let h = ((cx * 73856093) ^ (cz * 19349663)) >>> 0;
    const rnd = () => ((h = (Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0) / 4294967296);
    this.kinds.forEach(({ im, n }, k) => {
      for (let i = 0; i < n; i++) {
        const x = (cx + rnd()) * CELL, z = (cz + rnd()) * CELL;
        const c = this.cover(x, z);
        const w = k === 0 ? c[0] : k === 1 ? Math.max(c[1], c[0] * 0.55) : 0.8;
        const r = rnd(), t = rnd(), a = rnd() * 6.28;
        let s = w > r && this.free(x, z) ? 0.55 + t * 0.75 : 0;
        if (k === 2) s *= 0.035 + 0.09 * t * t;
        _s.set(s * (0.8 + r * 0.5), s, s * (0.8 + r * 0.5));
        _m.compose(_p.set(x, this.height(x, z) - 0.03, z), _q.setFromAxisAngle(_up, a), _s).premultiply(this.xform);
        im.setMatrixAt(slot * n + i, _m);
        const v = 0.75 + t * 0.5;
        im.setColorAt(slot * n + i, _c.setRGB(v * (1 + r * 0.25), v, v * (0.85 + r * 0.1)));
      }
      for (const [at, size] of [[im.instanceMatrix, 16], [im.instanceColor, 3]]) {
        if (this.primed) at.addUpdateRange(slot * n * size, n * size);
        at.needsUpdate = true;
      }
    });
  }

  dispose() {
    for (const { im } of this.kinds) { im.geometry.dispose(); im.dispose(); }
    this.root.parent?.remove(this.root);
  }
}
