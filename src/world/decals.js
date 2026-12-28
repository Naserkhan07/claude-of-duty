/**
 * Signs, stencils, cracks, soot, tyre tracks and litter from one atlas
 * (tools/blender/decals.py). Every decal is a quad lying just off its surface;
 * they are merged per cell, so a whole block's worth costs one draw.
 */
import * as THREE from 'three';
import { loadTexture } from '../core/models.js';

/** name: [column, row, width, height] in 256-pixel cells. */
export const DECALS = {
  danger: [0, 0], restricted: [1, 0], voltage: [2, 0], notice: [3, 0], hazard: [4, 0], noentry: [5, 0], exit: [6, 0], poster: [7, 0],
  a1: [0, 1], b2: [1, 1], c7: [2, 1], n04: [3, 1], n17: [4, 1], sector: [5, 1, 2, 1], fuel: [7, 1],
  stripes: [0, 2, 2, 1], arrow: [2, 2], line: [3, 2], manhole: [4, 2], unit: [5, 2], dust: [6, 2], blue: [7, 2],
  cafe: [0, 3, 2, 1], pharmacy: [2, 3, 2, 1], hardware: [4, 3, 2, 1], garage: [6, 3, 2, 1],
  crack: [0, 4], crack2: [1, 4], bare: [2, 4], pocks: [3, 4], soot: [4, 4], oil: [5, 4], stain: [6, 4], rustrun: [7, 4],
  tracks: [0, 5, 2, 1], skid: [2, 5, 2, 1], leaves: [4, 5], litter: [5, 5], glass: [6, 5], pane: [7, 5],
  drift: [0, 6], moss: [1, 6], splash: [2, 6], streaks: [3, 6], blast: [4, 6, 2, 2], tag1: [6, 6], tag2: [7, 6],
};

let _mat = null;
export async function loadDecals() {
  if (_mat) return _mat;
  const map = await loadTexture('decals.webp', { srgb: true });
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  _mat = new THREE.MeshStandardMaterial({
    map, transparent: true, depthWrite: false, roughness: 0.82, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  _mat.name = 'ow-decal';
  return _mat;
}

const _v = new THREE.Vector3();
export class DecalSet {
  constructor(cell = 48) { this.cell = cell; this.cells = new Map(); this.count = 0; }

  /** Quad of size w x h in the XY plane of `m`, facing its +Z. */
  add(name, m, w, h) {
    const [c, r, cw = 1, ch = 1] = DECALS[name];
    _v.setFromMatrixPosition(m);
    const key = `${Math.floor(_v.x / this.cell)},${Math.floor(_v.z / this.cell)}`;
    let e = this.cells.get(key);
    if (!e) this.cells.set(key, (e = { pos: [], nrm: [], uv: [], idx: [] }));
    const b = e.pos.length / 3;
    const n = [m.elements[8], m.elements[9], m.elements[10]];
    for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
      _v.set(x * w, y * h, 0).applyMatrix4(m);
      e.pos.push(_v.x, _v.y, _v.z);
      e.nrm.push(...n);
      e.uv.push((c + (x + 0.5) * cw) / 8, (r + (0.5 - y) * ch) / 8);
    }
    e.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    this.count++;
  }

  meshes() {
    const out = [];
    for (const e of this.cells.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(e.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(e.nrm, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(e.uv, 2));
      g.setIndex(e.idx);
      g.computeBoundingBox();
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, _mat);
      m.name = 'decals';
      m.renderOrder = 1;
      m.userData.owNoShadow = m.userData.owNoPrepass = true;
      out.push(m);
    }
    return out;
  }
}
