import * as THREE from 'three';
import { fbm3 } from './util.js';
import { groundMaterial, paintWeights, reflective } from '../materials/world.js';

/**
 * Height field, ground cover and water for the battle-royale map.
 *
 * The built-up middle stays dead flat, so buildings, roads and navigation need
 * no special cases. Hills only grow in the outer band, around the landmarks
 * that ask for level ground (`flats`), and turn into cliffs at the border.
 */
export const HALF = 200;
const GRID = 4; // metres between height samples
const REACH = 220; // the walkable sheet runs a little past the border

export const LAKES = [
  // frozen: a flat sheet of ice you can cross; open: deep enough to swim in
  { name: 'FROZEN LAKE', x: -160, z: -160, rx: 32, rz: 26, frozen: true },
  { name: 'LAKESIDE', x: -158, z: 156, rx: 35, rz: 32, frozen: false },
];
export const WATER_Y = -0.35;
const BED = -3.8;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Ground that has to stay level: [x, z, half width, half depth]. */
const FLATS = [
  [0, 0, 150, 150], // the whole built-up middle
  [10, -172, 66, 28], // reactor
  [168, 0, 32, 46], // stadium
  [0, 172, 68, 28], // high-rises
  [164, 164, 36, 36], // airfield
  [0, 0, 9, 200], [0, 0, 200, 9], // the main roads run to the border
];

/** 0 at a lake's shore, 1 in the middle, negative outside. */
export function lakeAt(l, x, z) {
  const wob = (fbm3(x * 0.05, l.x, z * 0.05, 2) - 0.5) * 0.3;
  return 1 - Math.hypot((x - l.x) / l.rx, (z - l.z) / l.rz) + wob;
}

/** The water's surface here, or -Infinity where there is none. */
export function waterAt(x, z) {
  for (const l of LAKES) if (!l.frozen && lakeAt(l, x, z) > -0.04) return WATER_Y;
  return -Infinity;
}

export function heightAt(x, z) {
  let room = 1e9; // metres to the nearest level ground
  for (const [fx, fz, w, d] of FLATS) {
    room = Math.min(room, Math.hypot(Math.max(0, Math.abs(x - fx) - w), Math.max(0, Math.abs(z - fz) - d)));
  }
  let k = smooth(1, 24, room);
  let bed = 0;
  for (const l of LAKES) {
    const s = lakeAt(l, x, z);
    k *= 1 - smooth(-0.7, -0.12, s);
    if (!l.frozen) bed = Math.min(bed, BED * smooth(-0.02, 0.3, s));
  }
  const roll = fbm3(x * 0.022, 4.7, z * 0.022, 3);
  let h = k * (roll * 11 - 2.2) + bed;
  if (k > 0) h = Math.max(h, bed);
  // cliffs at the border
  const edge = Math.max(Math.abs(x), Math.abs(z)) - (HALF - 1);
  if (edge > 0) h += smooth(0, 11, edge) * (13 + fbm3(x * 0.05, 9.1, z * 0.05, 2) * 9);
  return h;
}

/** 0 = green south, 1 = snowed-in north. */
export function snowAt(x, z) {
  return smooth(-0.5, 0.5, (-z - 78) / 55 + (fbm3(x * 0.03, 1.3, z * 0.03, 3) - 0.5) * 2.4);
}

/** Straight roads, [x0, z0, x1, z1, half width]. The ground paints them, the map dresses them. */
export const ROADS = [
  [-200, 0, 200, 0, 3.1], [0, -200, 0, 200, 3.1],
  [-150, -58, 150, -58, 4], [-150, 58, 150, 58, 4], [-58, -150, -58, 150, 4], [58, -150, 58, 150, 4],
  [-100, -140, 150, -140, 4], [-150, 140, 150, 140, 4], [-140, -105, -140, 110, 4], [140, -150, 140, 150, 4],
  // downtown side streets
  [-25, -50, -25, 50, 2.6], [25, -50, 25, 50, 2.6], [-50, -25, 50, -25, 3], [-50, 25, 50, 25, 3],
];
/** Yards of hard standing: [x, z, half width, half depth, asphalt 0..1]. */
const YARDS = [
  [88, -88, 32, 34, 0.95], [-88, -88, 32, 30, 0.5], [90, 88, 36, 32, 0.8], [164, 164, 32, 32, 0.95],
  [10, -172, 62, 24, 0.75], [0, 172, 66, 24, 0.7], [0, 0, 50, 50, 0.45], [168, 0, 34, 46, 0.55], [108, 0, 13, 22, 0.6], [-122, 0, 15, 11, 0.55],
];

/** Metres from a point to the edge of the nearest road; negative on it. */
export function roadGap(x, z) {
  let d = 1e9;
  for (const [x0, z0, x1, z1, w] of ROADS) d = Math.min(d, Math.max(Math.abs(x - (x0 + x1) / 2) - Math.max((x1 - x0) / 2, w), Math.abs(z - (z0 + z1) / 2) - Math.max((z1 - z0) / 2, w)));
  return d;
}

/** Blend weights over dry grass: dirt, asphalt, snow, rock. */
export function groundWeights(x, z, out) {
  const n = fbm3(x * 0.045, 7.7, z * 0.045, 3);
  const far = Math.max(Math.abs(x), Math.abs(z));
  const gap = roadGap(x, z);
  let hard = 0;
  let yard = 0;
  for (const [cx, cz, w, d, k] of YARDS) {
    const e = Math.max(Math.abs(x - cx) - w, Math.abs(z - cz) - d);
    const v = smooth(3, -4, e);
    hard = Math.max(hard, v * k);
    yard = Math.max(yard, v);
  }
  out[0] = clamp01(Math.max(smooth(0.40, 0.62, n), yard, smooth(3.4, 0.4, gap) * 0.95));
  out[1] = clamp01(Math.max(hard * (0.42 + n * 0.72), smooth(0.35, -0.35, gap)));
  const h = 1.2;
  const slope = Math.hypot(heightAt(x + h, z) - heightAt(x - h, z), heightAt(x, z + h) - heightAt(x, z - h)) / (2 * h);
  out[2] = snowAt(x, z) * (1 - yard * 0.62) * (1 - 0.72 * smooth(0.8, -0.6, gap)) * smooth(56, 74, far);
  out[3] = smooth(0.62, 1.0, slope);
  for (const l of LAKES) { // a muddy shore
    const w = smooth(-0.16, 0.02, lakeAt(l, x, z));
    out[0] = Math.max(out[0], w);
    if (!l.frozen) out[2] *= 1 - w;
  }
}

export function sheet(x0, z0, x1, z1, step, height) {
  const nx = Math.round((x1 - x0) / step);
  const nz = Math.round((z1 - z0) / step);
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3);
  const nrm = new Float32Array(pos.length);
  const idx = [];
  let o = 0;
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++, o += 3) {
      const x = x0 + i * step;
      const z = z0 + j * step;
      const y = height(x, z);
      const e = step * 0.5;
      // normals from the field itself, so tiles meet without a seam
      const dx = (height(x + e, z) - height(x - e, z)) / step;
      const dz = (height(x, z + e) - height(x, z - e)) / step;
      const l = 1 / Math.hypot(dx, 1, dz);
      pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
      nrm[o] = -dx * l; nrm[o + 1] = l; nrm[o + 2] = -dz * l;
      if (i < nx && j < nz) {
        const a = j * (nx + 1) + i;
        idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setIndex(idx);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/** Mountains past the border: never reached, so coarse and without collision. */
function mountain(x, z) {
  const d = Math.max(Math.abs(x), Math.abs(z)) - 206;
  const crest = (k, y, o) => 1 - Math.abs(fbm3(x * k, y, z * k, o) * 2 - 1);
  const ridge = crest(0.0085, 3.3, 3);
  const spur = crest(0.026, 6.1, 3) ** 2;
  return heightAt(Math.max(-REACH, Math.min(REACH, x)), Math.max(-REACH, Math.min(REACH, z))) * smooth(60, 0, d)
    - 2 + smooth(0, 130, d) * (4 + ridge ** 2 * 78 + spur * ridge * 26) * (1 + 0.35 * smooth(0, -250, z));
}
function mountainWeights(x, z, out) {
  if (Math.max(Math.abs(x), Math.abs(z)) < 212) return groundWeights(x, z, out);
  const y = mountain(x, z);
  const n = fbm3(x * 0.02, 5.5, z * 0.02, 3);
  const fine = fbm3(x * 0.075, 2.5, z * 0.075, 2);
  const slope = Math.hypot(mountain(x + 5, z) - mountain(x - 5, z), mountain(x, z + 5) - mountain(x, z - 5)) / 10;
  out[0] = smooth(0.4, 0.6, n) * 0.7;
  out[2] = smooth(40, 58, y + fine * 14 + (z < 0 ? 10 : -14)) * smooth(1.25, 0.7, slope + (fine - 0.5) * 0.8);
  out[3] = smooth(0.32, 0.8, slope + (fine - 0.5) * 0.7);
}

/** Fine ripples for the water, tiled. */
function rippleTexture(rng) {
  const n = 128;
  const h = new Float32Array(n * n);
  const waves = [...Array(14)].map(() => [rng.int(1, 6) * (rng.float() < 0.5 ? -1 : 1), rng.int(1, 6), rng.range(0, 6.28), rng.range(0.4, 1)]);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      for (const [a, b, p, w] of waves) h[y * n + x] += Math.sin(((x * a + y * b) / n) * Math.PI * 2 + p) * w;
    }
  }
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      const at = (u, v) => h[((v + n) % n) * n + ((u + n) % n)];
      d[i] = 128 + (at(x - 1, y) - at(x + 1, y)) * 9;
      d[i + 1] = 128 + (at(x, y - 1) - at(x, y + 1)) * 9;
      d[i + 2] = 255;
      d[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/**
 * Build the ground into the assembler. Returns the water material, so the world
 * can move its ripples, and the painted ground cover.
 */
export function buildTerrain(A, rng) {
  const layers = ['grass', 'dirt', 'asphalt', 'snow', 'rock'];
  const tints = [[1.12, 1.0, 0.72], [1, 0.98, 0.94], [0.92, 0.92, 0.94], [0.80, 0.86, 0.96], [0.86, 0.86, 0.88]];
  const weights = paintWeights(1024, -REACH, -REACH, REACH * 2, groundWeights, 'warzone');
  const soil = groundMaterial({ weights, x0: -REACH, z0: -REACH, size: REACH * 2, layers, tints, wet: 0.95 });
  const heights = groundMaterial({ weights: paintWeights(384, -520, -520, 1040, mountainWeights, 'warzone_far'), x0: -520, z0: -520, size: 1040, layers, tints, wet: 0 });
  const own = (geo, mat, name, cast = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.userData.surface = 'dirt';
    m.userData.collision = false;
    A.own(m);
    return m;
  };
  const T = 88;
  for (let x = -REACH; x < REACH; x += T) {
    for (let z = -REACH; z < REACH; z += T) {
      const g = sheet(x, z, x + T, z + T, GRID, heightAt);
      own(g, soil, 'terrain_tile');
      A.collideGeo('dirt', g);
    }
  }
  // the border itself: nobody climbs out
  for (const s of [-1, 1]) {
    A.box('concrete', s * (HALF + 5), 20, 0, 2, 60, HALF * 2 + 16);
    A.box('concrete', 0, 20, s * (HALF + 5), HALF * 2 + 16, 60, 2);
  }
  const far = sheet(-520, -520, 520, 520, 13, mountain);
  const ix = far.index.array;
  const keep = [];
  const p = far.attributes.position;
  for (let i = 0; i < ix.length; i += 3) {
    const inside = [0, 1, 2].every((k) => Math.max(Math.abs(p.getX(ix[i + k])), Math.abs(p.getZ(ix[i + k]))) < 200);
    if (!inside) keep.push(ix[i], ix[i + 1], ix[i + 2]);
  }
  far.setIndex(keep);
  own(far, heights, 'terrain_far').userData.owAlways = true;

  const ripples = rippleTexture(rng);
  const water = reflective(new THREE.MeshStandardMaterial({ color: 0x1d3a3f, roughness: 0.07, metalness: 0.1, normalMap: ripples, normalScale: new THREE.Vector2(0.55, 0.55) }), { bend: 0.045, base: 0.05 });
  const ice = reflective(new THREE.MeshStandardMaterial({ color: 0x9fc0cf, roughness: 0.22, metalness: 0, normalMap: ripples, normalScale: new THREE.Vector2(0.12, 0.12) }), { bend: 0.05, base: 0.09 });
  for (const l of LAKES) {
    const n = 48;
    const pos = [l.x, 0, l.z];
    const uv = [0, 0];
    const idx = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      let r = 1;
      for (let k = 0; k < 12; k++) r += lakeAt(l, l.x + Math.cos(a) * r * l.rx, l.z + Math.sin(a) * r * l.rz) * 0.7;
      if (!l.frozen) r += 0.04; // run under the bank
      pos.push(l.x + Math.cos(a) * r * l.rx, 0, l.z + Math.sin(a) * r * l.rz);
      uv.push((Math.cos(a) * r * l.rx) / 7, (Math.sin(a) * r * l.rz) / 7);
      idx.push(0, 1 + ((i + 1) % n), 1 + i);
    }
    const y = l.frozen ? 0.03 : WATER_Y;
    for (let i = 1; i < pos.length; i += 3) pos[i] = y;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    own(g, l.frozen ? ice : water, l.frozen ? 'lake_ice' : 'lake_water');
  }
  return { water, weights };
}

