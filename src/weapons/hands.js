import * as THREE from 'three';
import { Glove, HAND_POSES, relative } from './glove.js';

/**
 * First-person arms: shoulder -> elbow -> wrist, solved analytically from the
 * hand (the hands are welded to the weapon, the elbows follow), with the
 * sculpted glove of glove.js at the end and the sleeve of sleeve.js on top.
 *
 * Bone lengths are cheated 10% long: with the weapon far enough from the eye for
 * its magazine and muzzle to be in frame, a true-to-life arm locks dead straight.
 */
const L_UPPER = 0.33;
const L_FORE = 0.3;

const _t = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _perp = new THREE.Vector3();
const _elbow = new THREE.Vector3();
const _up = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _hp = new THREE.Vector3();
const _bx = new THREE.Vector3();
const _by = new THREE.Vector3();
const _bz = new THREE.Vector3();
const _bm = new THREE.Matrix4();
const _inv = new THREE.Matrix4();
const _wq = new THREE.Quaternion();

/**
 * Orient a bone whose geometry runs along its local -Z so that -Z points along
 * `dir`, with local +Y rolled toward `up`.
 *
 * This deliberately does NOT use Object3D.lookAt(): for non-camera objects
 * lookAt aims local **+Z** at the target (so a -Z bone would point backwards),
 * and it interprets the target in WORLD space, which is wrong here because
 * every joint position is authored in the rig's local space.
 */
function aimBone(quat, dir, up) {
  _bz.copy(dir).multiplyScalar(-1).normalize(); // local +Z is opposite the bone
  _by.copy(up);
  _by.addScaledVector(_bz, -_by.dot(_bz));
  if (_by.lengthSq() < 1e-9) {
    // Degenerate roll reference: pick any axis that is not parallel to the bone.
    _by.set(0, 1, 0).addScaledVector(_bz, -_bz.y);
    if (_by.lengthSq() < 1e-9) _by.set(1, 0, 0).addScaledVector(_bz, -_bz.x);
  }
  _by.normalize();
  _bx.crossVectors(_by, _bz).normalize();
  _bm.makeBasis(_bx, _by, _bz);
  return quat.setFromRotationMatrix(_bm);
}

/** Centre of the palm's skin: where a held thing presses. */
const PALM = [[0.018, -0.0025, -0.04], [0, -0.0015, -0.05], [-0.018, -0.0025, -0.04], [0.02, -0.001, -0.075], [0, 0, -0.08], [-0.018, -0.001, -0.074]];

export class Arm {
  constructor(side, gloves, opts = {}) {
    this.side = side; // -1 left, +1 right
    this.scale = opts.scale ?? 1;
    this.l1 = L_UPPER * this.scale;
    this.l2 = L_FORE * this.scale;
    this.root = new THREE.Object3D();
    this.root.name = side < 0 ? 'arm-left' : 'arm-right';
    this.shoulder = new THREE.Vector3(side * (opts.shoulderX ?? 0.19), opts.shoulderY ?? -0.19, opts.shoulderZ ?? 0.12);
    // Elbows swing down and outboard, always, whatever way the hand is rolled.
    this.pole = new THREE.Vector3(side * 0.46, -0.86, 0.22).normalize();

    this.upper = new THREE.Mesh(new THREE.BufferGeometry(), undefined);
    this.fore = new THREE.Mesh(new THREE.BufferGeometry(), undefined);
    this.gear = new THREE.Mesh(new THREE.BufferGeometry(), undefined); // watch or guard
    this.upperPivot = new THREE.Object3D();
    this.forePivot = new THREE.Object3D();
    this.upperPivot.add(this.upper);
    this.forePivot.add(this.fore, this.gear);
    for (const m of [this.upper, this.fore, this.gear]) {
      m.visible = false; m.frustumCulled = false;
      m.scale.set(side < 0 ? this.scale : -this.scale, this.scale, this.scale); // modelled as a left arm, like the glove
    }

    this.hand = new THREE.Object3D();
    this.hand.name = side < 0 ? 'hand-left' : 'hand-right';
    // The sculpt is a left hand, so the right arm carries its mirror image.
    this.mirror = new THREE.Object3D();
    this.mirror.scale.set(side < 0 ? this.scale : -this.scale, this.scale, this.scale);
    this.glove = new Glove(gloves);
    this.mirror.add(this.glove.root);
    this.hand.add(this.mirror);
    this.root.add(this.upperPivot, this.forePivot, this.hand);

    this.poses = {};
    this.setPose(opts.pose ?? 'wrap', 1);
  }

  /** Dress the arm (see ArmKit.dress); a watch is worn on the left only. */
  setSleeve(d, gear = true) {
    for (const [mesh, g, m] of [[this.upper, d.upper, d.material], [this.fore, d.fore, d.material], [this.gear, gear && d.hard, d.metal]]) {
      mesh.visible = !!g;
      if (g) { mesh.geometry = g; mesh.material = m; }
    }
  }

  /** Choose a hand pose; `k` is how far to go there this frame (1 = at once). */
  setPose(name, k = 1) {
    this.pose = name;
    this.glove.pose(this.poses[name] ?? HAND_POSES[name] ?? HAND_POSES.wrap, k);
    return this;
  }

  /** Trigger-finger pull, 0 = resting on the trigger, 1 = fully pressed. */
  setTrigger(t) { this.glove.pull = t; }

  /**
   * Take hold of something: slide the palm onto `surface`, then close the
   * fingers on it. Stores the pose as `name`; returns where the wrist ended up.
   * @param {{ pos?:number[], anchor?:number[], local?:number[], base?:number[], trigger?:number[], slide?:number }} at
   *   either the wrist itself, or `anchor`, a point that must sit at `local` in the hand
   */
  hold(name, quat, at, surface) {
    const pos = new THREE.Vector3();
    const back = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
    const place = (v, out) => out.set(v[0] * this.mirror.scale.x, v[1] * this.scale, v[2] * this.scale).applyQuaternion(quat);
    if (at.anchor) pos.fromArray(at.anchor).sub(place(at.local ?? [0.0092, -0.03, -0.075], _t));
    else pos.fromArray(at.pos);
    const slide = at.slide ?? 0.03;
    if (slide) {
      pos.addScaledVector(back, slide);
      for (let n = 0; n < slide * 2000; n++) {
        if (PALM.some((v) => surface.dist(place(v, _t).add(pos)) < 0.0108 * this.scale)) break;
        pos.addScaledVector(back, -0.001);
      }
    }
    this.hand.position.copy(pos);
    this.hand.quaternion.copy(quat);
    this.root.updateMatrixWorld(true);
    _inv.copy(this.root.matrixWorld).invert();
    const from = structuredClone(HAND_POSES[at.from ?? 'wrap']);
    if (at.base) from.base = at.base.slice();
    const P = this.glove.grip(from, surface, _inv, { skip: at.trigger ? [0] : [] });
    if (at.trigger) this.glove.trigger(P, new THREE.Vector3().fromArray(at.trigger), _inv);
    this.poses[name] = P;
    this.setPose(name, 1);
    return pos;
  }

  /** The posed skin as points, so the other hand can close on top of this one. */
  addTo(surface) {
    this.root.updateMatrixWorld(true);
    this.glove.mesh.skeleton.update();
    _inv.copy(this.root.matrixWorld).invert().multiply(this.glove.mesh.matrixWorld);
    const n = this.glove.mesh.geometry.attributes.position.count;
    for (let i = 0; i < n; i++) {
      this.glove.mesh.getVertexPosition(i, _t).applyMatrix4(_inv);
      surface.point(_t);
    }
  }

  /**
   * Solve the two-bone chain so the hand lands exactly on `targetPos` with
   * orientation `targetQuat`, elbow swung toward the pole.
   */
  solve(targetPos, targetQuat) {
    this.hand.position.copy(targetPos);
    this.hand.quaternion.copy(targetQuat);

    _t.copy(targetPos).sub(this.shoulder);
    let d = _t.length();
    const maxD = (this.l1 + this.l2) * 0.995;
    const minD = Math.abs(this.l1 - this.l2) * 1.05 + 1e-4;
    if (d > maxD) {
      _t.multiplyScalar(maxD / d);
      d = maxD;
    } else if (d < minD) {
      if (d < 1e-5) _t.set(0, 0, -minD);
      else _t.multiplyScalar(minD / d);
      d = minD;
    }
    _dir.copy(_t).divideScalar(d);

    // Circle of possible elbow positions; pick the point toward the pole.
    const a = (this.l1 * this.l1 - this.l2 * this.l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, this.l1 * this.l1 - a * a));
    _pole.copy(this.pole);
    _perp.copy(_pole).addScaledVector(_dir, -_pole.dot(_dir));
    if (_perp.lengthSq() < 1e-8) {
      _perp.set(this.side, -1, 0).addScaledVector(_dir, 0);
      _perp.addScaledVector(_dir, -_perp.dot(_dir));
    }
    _perp.normalize();
    _elbow.copy(this.shoulder).addScaledVector(_dir, a).addScaledVector(_perp, h);

    // Upper arm: shoulder -> elbow. The elbow pad sits on the bone's +Y, which
    // must end up on the OUTSIDE of the bend — that is the pole side.
    this.upperPivot.position.copy(this.shoulder);
    _hp.copy(_elbow).sub(this.shoulder);
    if (_hp.lengthSq() > 1e-12) aimBone(this.upperPivot.quaternion, _hp, _perp);

    // Forearm: elbow -> wrist, rolled with the back of the hand so the cuff and
    // the wrist line up with the glove.
    this.forePivot.position.copy(_elbow);
    _up.set(0, 1, 0).applyQuaternion(targetQuat);
    _hp.copy(targetPos).sub(_elbow);
    if (_hp.lengthSq() > 1e-12) aimBone(this.forePivot.quaternion, _hp, _up);
    const q = relative(targetQuat, this.forePivot.quaternion, _wq);
    if (this.side > 0) q.set(q.x, -q.y, -q.z, q.w);
    this.glove.wrist(q);
    return this;
  }

  dispose() {
    this.glove.mesh.skeleton.dispose();
  }
}
