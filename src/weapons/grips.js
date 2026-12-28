/**
 * Hands for whole bodies: the sculpted glove of glove.js, closed on a gun by the
 * same solver first person uses, frozen into one light mesh for both hands. It
 * hangs from the body's own hand and forearm bones, so the arms carry it.
 */
import * as THREE from 'three';
import { BORE_DIR, RIG } from '../ai/rig.js';
import { Glove, HAND_POSES, relative } from './glove.js';

const HAND = { R: RIG.index('HandR'), L: RIG.index('HandL') }, FORE = { R: RIG.index('ForearmR'), L: RIG.index('ForearmL') };
const ONE = new THREE.Vector3(1, 1, 1);

/** How a gun lies in the skeleton's rest pose: bore along the rig's bore line. */
export const GUN_TURN = (() => {
  const bore = new THREE.Vector3(...BORE_DIR).normalize(), x = new THREE.Vector3().crossVectors(bore, new THREE.Vector3(0, 1, 0)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(x, bore).normalize(), bore.negate()));
})();
/** Gun space -> rest pose, with the right wrist (a point in gun space) on the skeleton's own. */
export const seatGun = (wrist) => new THREE.Matrix4().compose(RIG.bindPos[HAND.R].clone().sub(wrist.clone().applyQuaternion(GUN_TURN)), GUN_TURN, ONE);
/** Both wrists, and the end of the stock, on the two rifles enemies carry: needed before any first-person gun exists to ask. */
export const RIFLE_WRISTS = {
  rifle: { R: new THREE.Vector3(0.037, 0.004, 0.103), L: [-0.050, 0.004, -0.175], butt: 0.355 },
  smg: { R: new THREE.Vector3(0.037, 0.025, 0.103), L: [-0.045, -0.007, -0.106], butt: 0.32 },
};

const _made = new Map();
let _glove = null;

/** Both hands around gun `id`, or open and empty for `null`. */
export function handsFor(vm, kit, id) {
  const w = vm?.weapons.get(id ?? 'rifle');
  if (!w || !kit.light) return null;
  const key = id ?? 'open', have = _made.get(key);
  if (have?.weapon === w) return have.geometry;
  have?.geometry.dispose();
  _glove ??= new Glove({ ...kit, geometry: kit.light });
  const out = { pos: [], nrm: [], uv: [], ji: [], jw: [], idx: [] };
  for (const [side, hold, arm] of [['R', w.hold.grip, vm.armR], ['L', w.hold.support, vm.armL]]) freeze(out, side, hold.quat, id ? arm.poses[hold.pose] : HAND_POSES.open);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out.nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(out.ji, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(out.jw, 4));
  g.setIndex(out.idx);
  _made.set(key, { weapon: w, geometry: g });
  return g;
}

function freeze(out, side, holdQ, pose) {
  const mirror = side === 'R' ? -1 : 1, wrist = RIG.bindPos[HAND[side]];
  const handQ = GUN_TURN.clone().multiply(holdQ);
  // the cuff follows the forearm: along the bone, rolled with the back of the hand
  const z = RIG.bindPos[FORE[side]].clone().sub(wrist).normalize(), y = new THREE.Vector3(0, 1, 0).applyQuaternion(handQ);
  y.addScaledVector(z, -y.dot(z)).normalize();
  const fore = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
  const q = relative(handQ, fore, new THREE.Quaternion());
  if (mirror < 0) q.set(q.x, -q.y, -q.z, q.w);
  _glove.now = null; _glove.pull = 0;
  _glove.pose(pose); _glove.wrist(q); _glove.root.updateMatrixWorld(true);
  const { geometry: G, skeleton: K } = _glove.mesh, at = G.attributes, m = K.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, K.boneInverses[i])), last = m.length - 1;
  const used = new Map(), v = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3(), t = new THREE.Vector3();
  const I = G.index.array, base = out.pos.length / 3;
  for (let i = 0; i < I.length; i += 3) for (const k of mirror < 0 ? [0, 2, 1] : [0, 1, 2]) {
    const s = I[i + k];
    if (!used.has(s)) {
      used.set(s, base + used.size);
      v.fromBufferAttribute(at.position, s); n.fromBufferAttribute(at.normal, s);
      const P = new THREE.Vector3(), N = new THREE.Vector3();
      let cuff = 0;
      if (v.z > 0) { // behind the wrist: all forearm within four centimetres, and longer, to reach into any sleeve
        cuff = Math.min(1, v.z / 0.04);
        if (v.z > 0.03) v.z = 0.03 + (v.z - 0.03) * 1.9;
        P.copy(p.copy(v).applyMatrix4(m[0])).lerp(t.copy(v).applyMatrix4(m[last]), cuff);
        N.copy(p.copy(n).transformDirection(m[0])).lerp(t.copy(n).transformDirection(m[last]), cuff);
      } else for (let c = 0; c < 4; c++) {
        const w = at.skinWeight.getComponent(s, c), b = at.skinIndex.getComponent(s, c);
        if (w) { P.addScaledVector(p.copy(v).applyMatrix4(m[b]), w); N.addScaledVector(t.copy(n).transformDirection(m[b]), w); }
      }
      P.x *= mirror; N.x *= mirror;
      P.applyQuaternion(handQ).add(wrist); N.applyQuaternion(handQ).normalize();
      out.pos.push(P.x, P.y, P.z); out.nrm.push(N.x, N.y, N.z); out.uv.push(at.uv.getX(s), at.uv.getY(s));
      out.ji.push(HAND[side], FORE[side], 0, 0); out.jw.push(1 - cuff, cuff, 0, 0);
    }
    out.idx.push(used.get(s));
  }
}

/** The hands of one body. A child of its mesh, so it is shown and hidden with it. */
export class BodyHands {
  constructor(mesh, bones, def) {
    this.mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry());
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
    this.mesh.bind(this.skeleton, new THREE.Matrix4());
    mesh.add(this.mesh);
    this.fit(def);
  }

  /** A body with its own proportions has its wrists elsewhere: the hands go where they are. */
  fit(def) {
    const rest = def.rest ?? RIG.bindPos;
    for (const s of ['R', 'L']) for (const b of [HAND[s], FORE[s]]) {
      const slide = rest[HAND[s]].clone().sub(RIG.bindPos[HAND[s]]);
      this.skeleton.boneInverses[b].compose(rest[b], RIG.bindQuat[b], ONE).invert().multiply(new THREE.Matrix4().setPosition(slide));
    }
  }

  /** @returns whether there are hands to show; until then the body keeps its own. */
  hold(weapons, id, colour) {
    const kit = weapons?.mats?.gloves, g = kit && handsFor(weapons.viewmodel, kit, id);
    if (!g) return false;
    this.mesh.geometry = g;
    this.mesh.material = kit.dyed(colour);
    return true;
  }

  dispose() { this.skeleton.dispose(); }
}
