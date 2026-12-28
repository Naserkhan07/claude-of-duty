/**
 * The gloved hand sculpted in tools/blender/hands.py: one skinned mesh, five
 * separate digits, and a solver that closes them on whatever the hand holds.
 *
 * Hand space: wrist at the origin, fingers along -Z, back of the hand +Y, thumb
 * +X (the mesh is a left hand; the right arm mirrors it).
 */
import * as THREE from 'three';
import { loadPack, loadTexture } from '../core/models.js';

let _kit = null;
export const loadGloves = () => (_kit ??= load());

async function load() {
  const [pack, map, normalMap, orm] = await Promise.all([
    loadPack('hands.owm'),
    loadTexture('hand_base.webp', { srgb: true, aniso: 8 }),
    loadTexture('hand_normal.webp', { aniso: 8 }),
    loadTexture('hand_orm.webp', { aniso: 4 }),
  ]);
  const p = pack.parts.get('glove');
  const g = new THREE.BufferGeometry();
  const nrm = Float32Array.from(p.nrm, (v) => v / 127);
  g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(p.ji, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(p.jw, 4, true));
  g.setIndex(new THREE.BufferAttribute(p.lods[0], 1));
  const light = p.lods[1] && new THREE.BufferGeometry(); // the same skin, fewer triangles: for whole bodies
  if (light) { for (const k in g.attributes) light.setAttribute(k, g.attributes[k]); light.setIndex(new THREE.BufferAttribute(p.lods[1], 1)); }
  const make = (colour) => {
    // the sheet stores its blacks doubled, so they keep their detail in 8 bits
    const material = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, roughness: 1, metalness: 0, color: new THREE.Color(0.5, 0.5, 0.5) });
    material.normalScale.set(1, -1);
    material.name = 'glove_sculpt';
    // its cloth is neutral and dyed to the operator, wherever the sheet's blue channel says cloth
    const dye = { value: new THREE.Color(colour) };
    material.onBeforeCompile = (sh) => {
      sh.uniforms.hDye = dye;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 hDye;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * hDye * 4.76, texture2D(roughnessMap, vRoughnessMapUv).b);');
      // light catching the loose fibres at grazing angles is what says "cloth"
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', `
        float hFuzz = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) * smoothstep(0.55, 0.85, roughnessFactor);
        material.diffuseColor += vec3(0.055, 0.057, 0.062) * hFuzz;
        #include <lights_fragment_begin>`);
    };
    material.customProgramCacheKey = () => 'ow-glove';
    return { material, dye };
  };
  const own = make('#5a4c38'), dyes = new Map();
  /** One material per glove colour, for the hands of whole bodies. */
  const dyed = (colour) => { if (!dyes.has(colour)) dyes.set(colour, make(colour).material); return dyes.get(colour); };
  return { bones: pack.bones, fingers: pack.fingers, thumb: pack.thumb, geometry: g, light, ...own, dyed };
}

/** Curl per joint (radians), sideways spread per finger, thumb base and curl. */
const CLOSED = [-0.05, -0.012, 0.04, 0.095];
const LOOSE = [-0.11, -0.025, 0.07, 0.17];
export const HAND_POSES = {
  open: { fingers: [[0.18, 0.3, 0.2], [0.2, 0.34, 0.22], [0.26, 0.38, 0.24], [0.32, 0.4, 0.26]], spread: LOOSE, base: [0.05, -0.62, -0.95], thumb: [0.12, 0.16] },
  pinch: { fingers: [[0.62, 0.72, 0.42], [0.66, 0.8, 0.46], [0.7, 0.85, 0.48], [0.76, 0.85, 0.5]], spread: CLOSED, base: [-0.35, -0.42, -1.35], thumb: [0.3, 0.3] },
  wrap: { fingers: [[0.8, 0.95, 0.6], [0.85, 1.05, 0.62], [0.9, 1.1, 0.64], [0.95, 1.1, 0.64]], spread: CLOSED, base: [-0.3, -0.5, -1.3], thumb: [0.4, 0.4] },
  cup: { fingers: [[0.85, 0.95, 0.5], [0.95, 1.0, 0.52], [1.0, 1.05, 0.55], [1.05, 1.08, 0.55]], spread: CLOSED, base: [0.0, -0.3, -0.9], thumb: [0.2, 0.2] },
};
const START = [0.02, 0.06, 0.04];
const RATIO = [1, 1.12, 0.72];
const LIMIT = [1.55, 1.85, 1.25];

/** Points on nearby surfaces in a coarse grid: "how close is the nearest metal?" */
export class Surface {
  constructor(cell = 0.012) {
    this.cell = cell;
    this.map = new Map();
    this.count = 0;
  }

  key(x, y, z) { return (x + 512) * 1048576 + (y + 512) * 1024 + z + 512; }

  /** Samples a geometry's triangles every 2.5 mm, within `r` of `near`. */
  add(geo, matrix, near, r) {
    const P = geo.attributes.position;
    const I = geo.index;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3();
    const n = I ? I.count : P.count;
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(matrix);
      b.fromBufferAttribute(P, I ? I.getX(i + 1) : i + 1).applyMatrix4(matrix);
      c.fromBufferAttribute(P, I ? I.getX(i + 2) : i + 2).applyMatrix4(matrix);
      const reach = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
      if (a.distanceTo(near) > r + reach) continue;
      const k = Math.max(1, Math.min(60, Math.ceil(reach / 0.0025)));
      for (let u = 0; u <= k; u++) for (let v = 0; v <= k - u; v++) {
        q.set(0, 0, 0).addScaledVector(a, 1 - (u + v) / k).addScaledVector(b, u / k).addScaledVector(c, v / k);
        if (q.distanceTo(near) <= r) this.point(q);
      }
    }
    return this;
  }

  point(q) {
    const h = this.key(Math.floor(q.x / this.cell), Math.floor(q.y / this.cell), Math.floor(q.z / this.cell));
    const l = this.map.get(h);
    if (l) l.push(q.x, q.y, q.z); else this.map.set(h, [q.x, q.y, q.z]);
    this.count++;
  }

  /** Distance to the nearest sample, or Infinity past one cell. */
  dist(p) {
    const i = Math.floor(p.x / this.cell), j = Math.floor(p.y / this.cell), k = Math.floor(p.z / this.cell);
    let best = Infinity;
    for (let x = i - 1; x <= i + 1; x++) for (let y = j - 1; y <= j + 1; y++) for (let z = k - 1; z <= k + 1; z++) {
      const l = this.map.get(this.key(x, y, z));
      if (!l) continue;
      for (let t = 0; t < l.length; t += 3) best = Math.min(best, (l[t] - p.x) ** 2 + (l[t + 1] - p.y) ** 2 + (l[t + 2] - p.z) ** 2);
    }
    return Math.sqrt(best);
  }
}

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _I = new THREE.Quaternion();

export class Glove {
  constructor(kit) {
    this.kit = kit;
    this.root = new THREE.Object3D();
    const bone = (parent, z = 0) => { const b = new THREE.Bone(); b.position.z = z; parent.add(b); return b; };
    const hand = bone(this.root);
    const bones = [hand];
    this.digits = [...kit.fingers, kit.thumb].map((f) => {
      const base = bone(hand);
      base.position.fromArray(f.at);
      if (f.rot) base.rotation.fromArray(f.rot); else base.rotation.y = f.yaw;
      const d = { base, len: f.len, r: f.r, joints: [], helpers: [], s: [0, f.len[0], f.len[0] + f.len[1]] };
      let parent = base;
      for (let j = 0; j < 3; j++) {
        const z = j ? -f.len[j - 1] : 0;
        const help = bone(parent, z); // turns half as far, so a bent joint keeps its thickness
        const joint = bone(parent, z);
        d.joints.push(joint);
        d.helpers.push(help);
        bones.push(joint, help);
        parent = joint;
      }
      return d;
    });
    this.foreh = bone(hand);
    this.fore = bone(hand);
    bones.push(this.foreh, this.fore);
    this.root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones, bones.map((b) => b.matrixWorld.clone().invert()));
    this.mesh = new THREE.SkinnedMesh(kit.geometry, kit.material);
    this.mesh.bind(skeleton, new THREE.Matrix4());
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.root.add(this.mesh);
    this.now = null;
    this.pull = 0;
    this.fired = null;
  }

  /** Put the joints at a pose, `k` of the way there (1 = at once). */
  pose(P, k = 1) {
    if (!this.now) { this.now = structuredClone(P); k = 1; }
    const N = this.now;
    const go = (a, b) => { for (let i = 0; i < b.length; i++) a[i] += (b[i] - a[i]) * k; };
    P.fingers.forEach((c, i) => go(N.fingers[i], c));
    go(N.spread, P.spread); go(N.base, P.base); go(N.thumb, P.thumb);
    this.apply(N);
  }

  apply(N) {
    for (let i = 0; i < 4; i++) {
      const d = this.digits[i];
      const t = i === 0 ? this.pull : 0;
      d.base.rotation.y = N.spread[i];
      for (let j = 0; j < 3; j++) this.bend(d, j, N.fingers[i][j] + t * (j ? 0.16 : 0.05));
    }
    const th = this.digits[4];
    th.base.rotation.fromArray(N.base);
    this.bend(th, 0, 0);
    this.bend(th, 1, N.thumb[0]);
    this.bend(th, 2, N.thumb[1]);
  }

  bend(d, j, a) { d.joints[j].rotation.x = -a; d.helpers[j].rotation.x = -a / 2; }

  /** Turn the wrist so the cuff follows the forearm. `q` is the forearm in hand space. */
  wrist(q) {
    this.fore.quaternion.copy(q);
    this.foreh.quaternion.copy(_I.identity()).slerp(q, 0.5);
  }

  /** Middle of digit `i`'s bone `j`, `t` along it, in the space `inv` maps world to. */
  point(i, j, t, inv, out) {
    const d = this.digits[i];
    return out.set(0, 0, -d.len[j] * t).applyMatrix4(d.joints[j].matrixWorld).applyMatrix4(inv);
  }

  touches(i, j, surface, inv, press) {
    const d = this.digits[i];
    for (let k = 1; k <= 5; k++) {
      const t = k / 5 - (j === 2 && k === 5 ? 0.3 : 0);
      this.point(i, j, t, inv, _p);
      if (surface.dist(_p) < (d.r[j] + (d.r[j + 1] - d.r[j]) * t) * press) return true;
    }
    return false;
  }

  /**
   * Close the hand on `surface`: every joint curls until the bone past it meets
   * something, then the rest keep going, the way fingers do.
   * @param inv world -> the space the surface was sampled in
   */
  grip(from, surface, inv, { skip = [], press = 0.9 } = {}) {
    const P = structuredClone(from);
    this.pull = 0;
    const settle = () => { this.apply(P); this.root.updateMatrixWorld(true); };
    settle();
    for (let i = 0; i < 4; i++) {
      if (skip.includes(i)) continue;
      const a = (P.fingers[i] = START.slice());
      let held = -1;
      // a straight finger may start inside the trigger guard: curl past it first
      for (let n = 0; n < 60; n++) {
        settle();
        if (![0, 1, 2].some((j) => this.touches(i, j, surface, inv, press))) break;
        for (let j = 0; j < 3; j++) a[j] = Math.min(LIMIT[j], a[j] + RATIO[j] * 0.022);
        if (n === 59) P.fingers[i] = a.splice(0, 3, ...START) && a;
      }
      for (let n = 0; n < 130 && held < 2; n++) {
        settle();
        for (let j = 2; j > held; j--) if (this.touches(i, j, surface, inv, press)) { held = j; break; }
        let moved = false;
        for (let j = held + 1; j < 3; j++) if (a[j] < LIMIT[j]) { a[j] += RATIO[j] * 0.022; moved = true; }
        if (!moved) break;
      }
    }
    // the thumb closes last, over the gun or over the fingers already there
    const near = (j) => {
      if (this.touches(4, j, surface, inv, press)) return true;
      const d = this.digits[4];
      const p = new THREE.Vector3();
      for (const t of [0.4, 0.85]) {
        this.point(4, j, t, inv, p);
        for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) for (const u of [0.2, 0.6, 1]) {
          if (p.distanceTo(this.point(i, k, u, inv, _p)) < (d.r[j + 1] + this.digits[i].r[k + 1]) * 0.86) return true;
        }
      }
      return false;
    };
    P.thumb = [0, 0];
    let held = 0;
    for (let n = 0; n < 70 && held < 2; n++) {
      settle();
      for (let j = 2; j > held; j--) if (near(j)) { held = j; break; }
      if (held < 1) P.thumb[0] = Math.min(0.95, P.thumb[0] + 0.02);
      if (held < 2) P.thumb[1] = Math.min(1.1, P.thumb[1] + 0.022);
      if (P.thumb[0] >= 0.95 && P.thumb[1] >= 1.1) break;
    }
    return P;
  }

  /** Lay the pad of the index finger on the trigger. */
  trigger(P, target, inv) {
    let best = Infinity;
    let keep = null;
    for (let y = -0.26; y <= 0.2; y += 0.04) for (let a = 0.05; a <= 1.2; a += 0.06) for (let b = 0.1; b <= 1.5; b += 0.07) {
      const c = b * 0.55;
      this.digits[0].base.rotation.y = y;
      this.bend(this.digits[0], 0, a); this.bend(this.digits[0], 1, b); this.bend(this.digits[0], 2, c);
      this.digits[0].base.updateMatrixWorld(true);
      _p.set(0, -this.digits[0].r[2] * 0.9, -this.digits[0].len[2] * 0.42).applyMatrix4(this.digits[0].joints[2].matrixWorld).applyMatrix4(inv);
      const e = _p.distanceTo(target) + Math.abs(y + 0.05) * 0.004;
      if (e < best) { best = e; keep = [y, a, b, c]; }
    }
    P.spread = [keep[0], ...P.spread.slice(1)];
    P.fingers[0] = keep.slice(1);
    return best;
  }
}

/** Forearm direction in hand space, from both rotations. */
export const relative = (hand, fore, out = _q) => out.copy(hand).invert().multiply(fore);
