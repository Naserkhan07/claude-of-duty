/**
 * Body movement recorded offline with NVIDIA MotionBricks (tools/motion) and
 * played back here. The recording holds how far each joint of the network's own
 * skeleton has turned from standing; `loadMotion` turns that into this rig's
 * local angles once, so playing a frame is a lerp over plain arrays.
 */
import * as THREE from 'three';
import { RIG } from './rig.js';

const FROM = {
  Hips: 'Hips', Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Chest', Neck: 'Neck2', Head: 'Head',
  ClavicleL: 'LeftShoulder', UpperArmL: 'LeftArm', ForearmL: 'LeftForeArm', HandL: 'LeftHand',
  ClavicleR: 'RightShoulder', UpperArmR: 'RightArm', ForearmR: 'RightForeArm', HandR: 'RightHand',
  UpLegL: 'LeftLeg', LegL: 'LeftShin', FootL: 'LeftFoot', ToeL: 'LeftToeBase',
  UpLegR: 'RightLeg', LegR: 'RightShin', FootR: 'RightFoot', ToeR: 'RightToeBase',
};
// The rifle is modelled into this rig's bind pose; these are the arm directions
// of the recording's standing pose, and how far the palm turns to match it.
const ARMS = {
  UpperArmL: [[0.627, -0.778, 0.042], 40], ForearmL: [[0.698, -0.577, 0.427], 80], HandL: [[0.566, -0.633, 0.528], 90],
  UpperArmR: [[-0.627, -0.778, 0.042], 0], ForearmR: [[-0.698, -0.577, 0.427], 0], HandR: [[-0.566, -0.633, 0.528], 0],
};
const DEG = 180 / Math.PI;
const clips = new Map();
let loading = null;

export const clip = (name) => clips.get(name);

export function loadMotion() {
  return (loading ??= (async () => {
    const base = `${import.meta.env?.BASE_URL ?? '/'}models/motion`;
    const [head, bin] = await Promise.all([fetch(`${base}.json`).then((r) => r.json()), fetch(`${base}.bin`).then((r) => r.arrayBuffer())]);
    const data = new Int16Array(bin);
    const nj = head.joints.length;
    const row = nj * 4 + 9;
    const n = RIG.count;
    const src = RIG.names.map((b) => head.joints.indexOf(FROM[b]));
    const rest = RIG.names.map((b, i) => {
      const q = RIG.bindQuat[i].clone();
      const a = ARMS[b];
      if (!a) return q;
      const to = new THREE.Vector3(...a[0]).normalize();
      q.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0).applyQuaternion(q), to));
      return q.premultiply(new THREE.Quaternion().setFromAxisAngle(to, a[1] / DEG));
    });
    const G = RIG.names.map(() => new THREE.Quaternion());
    const q = new THREE.Quaternion(), e = new THREE.Euler();
    for (const [name, c] of Object.entries(head.clips)) {
      const ang = new Float32Array(c.frames * n * 3);
      const hip = new Float32Array(c.frames * 3);
      for (let f = 0; f < c.frames; f++) {
        const o = c.at + f * row;
        for (let i = 0; i < n; i++) {
          const p = RIG.parent[i];
          if (src[i] < 0) { G[i].copy(G[p]).multiply(RIG.localQuat[i]); continue; }
          const k = o + src[i] * 4;
          G[i].set(data[k], data[k + 1], data[k + 2], data[k + 3]).normalize().multiply(rest[i]);
          q.copy(RIG.localQuat[i]).invert();
          if (p >= 0) q.multiply(G[p].clone().invert());
          e.setFromQuaternion(q.multiply(G[i]), 'XYZ');
          const at = (f * n + i) * 3;
          for (const [d, v] of [[0, e.x], [1, e.y], [2, e.z]]) {
            let a = v * DEG;
            if (f) { const was = ang[at + d - n * 3]; while (a - was > 180) a -= 360; while (a - was < -180) a += 360; }
            ang[at + d] = a;
          }
        }
        for (let d = 0; d < 3; d++) hip[f * 3 + d] = data[o + nj * 4 + d] / 8000;
      }
      clips.set(name, { ...c, name, ang, hip, dur: c.frames / 30 });
    }
  })());
}

const ARM = RIG.names.map((b) => /Clavicle|UpperArm|Forearm|Hand|Fingers/.test(b));

/**
 * Add a clip at `t` seconds to the pose, weighted by `P.w`.
 * @param {{arms?:boolean, from?:number, hip?:number}} o arms: take the arms too (nothing in the hands);
 *        from: add only the change since this second; hip: how much of the hips' travel to use;
 *        travel: let the body move over the ground too, for a clip played once
 */
export function play(P, name, t, { arms = false, from = -1, hip = 1, travel = false } = {}) {
  const c = clips.get(name);
  if (!c) return;
  const n = RIG.count, w = P.w, d3 = P.d3, A = c.ang;
  let f = Math.max(0, t * 30);
  if (c.loop) f %= c.frames; else f = Math.min(f, c.frames - 1);
  const i0 = Math.floor(f), i1 = c.loop ? (i0 + 1) % c.frames : Math.min(i0 + 1, c.frames - 1), k = f - i0;
  const a = i0 * n * 3, b = i1 * n * 3, r = from < 0 ? -1 : Math.floor(from * 30) * n * 3;
  for (let i = 0; i < n; i++) {
    if (ARM[i] && !arms) continue;
    for (let d = 0; d < 3; d++) {
      const j = i * 3 + d;
      let u = A[a + j], v = A[b + j];
      if (v - u > 180) v -= 360; else if (v - u < -180) v += 360;
      d3[j] += (u + (v - u) * k - (r < 0 ? 0 : A[r + j])) * w;
    }
  }
  if (!hip) return;
  const H = c.hip, q = r < 0 ? -1 : (r / n);
  const at = (d) => H[i0 * 3 + d] + (H[i1 * 3 + d] - H[i0 * 3 + d]) * k - (q < 0 ? 0 : H[q + d]);
  const over = c.loop || travel ? hip : 0;
  P.hip(at(0) * over, Math.min(0.05, at(1)) * hip, at(2) * over);
}

/** Which recording fits a pace and a direction (radians, 0 ahead, + to the left). */
export function gait(kind, dir, was) {
  if (kind !== 'walk' && kind !== 'run') return kind;
  const a = Math.abs(dir);
  const hold = was === kind || was === 'sprint' ? 0.16 : was?.endsWith('B') ? -0.16 : 0;
  if (a < 0.96 + hold) return kind;
  if (a > 2.2 + hold) return `${kind}B`;
  return kind + (dir > 0 ? 'L' : 'R');
}
