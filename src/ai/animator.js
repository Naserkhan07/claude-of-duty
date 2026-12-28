/**
 * AI — the animation runtime: a small layered blend tree plus the three IK
 * solvers that make an armed character believable.
 *
 * LAYERS, in evaluation order
 *   1  locomotion base      idle / walk / run / crouch-walk / crouch-idle,
 *                           crossfaded, phase driven by real ground speed so
 *                           the feet never skate
 *   2  additive             aim, suppression flinch, reload body language,
 *                           firing recoil, per-region hit reactions
 *   3  one-shots            turn-in-place, vault (override weight ramps)
 *
 * IK, after the pose is written to the bones
 *   A  aim      — the spine chain is rotated until the weapon's bore points at
 *                 the aim target; the residual is spread over Spine1/Spine2 and
 *                 clamped, so the AI has to physically turn to cover a wide arc
 *   B  look-at  — neck and head lead the aim, clamped to human limits
 *   C  arm      — two-bone solve puts the support hand back on the handguard
 *                 (or on the magazine during a reload) after the spine moved
 *   D  foot     — ground probe per foot, pelvis drops to keep both feet
 *                 planted, two-bone solve per leg, sole aligned to the normal
 *
 * Everything is preallocated: `update()` does not allocate.
 */

import * as THREE from 'three';
import * as C from './clips.js';
import { clip as recording, gait, play } from './motion.js';
import { BORE_DIR, BORE_ORIGIN } from './rig.js';

const DEG = Math.PI / 180;

/** Pose accumulator handed to clip functions. */
class Poser {
  constructor(rig) {
    this.rig = rig;
    this.d3 = new Float32Array(rig.count * 3);
    this.hipOff = new THREE.Vector3();
    this.w = 1;
    // name -> index cache for the clip helpers
    this._idx = new Map();
    for (let i = 0; i < rig.count; i++) this._idx.set(rig.names[i], i);
  }

  reset() {
    this.d3.fill(0);
    this.hipOff.set(0, 0, 0);
    this.w = 1;
  }

  /** additive euler delta in degrees */
  d(name, x, y, z) {
    const i = this._idx.get(name);
    if (i === undefined) return;
    const w = this.w;
    this.d3[i * 3] += x * w;
    this.d3[i * 3 + 1] += y * w;
    this.d3[i * 3 + 2] += z * w;
  }

  hip(dx, dy, dz) {
    const w = this.w;
    this.hipOff.x += dx * w;
    this.hipOff.y += dy * w;
    this.hipOff.z += dz * w;
  }
}

const FWD = new THREE.Vector3(0, 0, 1);
/** Where a shouldered rifle, and a pistol, point from the chest: the left shoulder leads with a rifle. */
const STANCE_DIR = new THREE.Vector3(0.42, -0.02, 1).normalize(), PISTOL_DIR = new THREE.Vector3(0.1, 0, 1).normalize();
const _m = new THREE.Matrix4(), _fx = new THREE.Vector3(), _fy = new THREE.Vector3();
/** The turn that takes +Z to `z` and +Y as near to `y` as it goes. */
function frame(z, y, out) {
  _fx.crossVectors(y, z).normalize();
  _fy.crossVectors(z, _fx);
  return out.setFromRotationMatrix(_m.makeBasis(_fx, _fy, z));
}

export class Animator {
  /**
   * @param rig    the shared Rig
   * @param bones  this instance's THREE.Bone array (same order as the rig)
   * @param opts   { weapon, rng, probe, scale }
   */
  constructor(rig, bones, opts = {}) {
    this.rig = rig;
    this.bones = bones;
    this.weapon = opts.weapon ?? null;
    this.rng = opts.rng ?? null;
    this.probe = opts.probe ?? null;
    this.scale = opts.scale ?? 1;
    this.enabled = true;

    this.P = new Poser(rig);

    this.state = {
      clip: 'idle',
      speed: 0,
      dir: 0,
      crouch: false,
      aimTarget: null,
      lookTarget: null,
      aimWeight: 1,
      suppress: 0,
      hurt: 0,
    };

    this.phase = 0;
    this.cur = 'idle'; // the recording being played, and the one fading out
    this.prev = 'idle';
    this.blend = 1; // weight of the current clip vs the previous one
    this.time = 0;

    // one-shot timers (negative = inactive)
    this.recoilT = -1;
    this.recoilK = 1;
    this.hitT = -1;
    this.hitRegion = 'torso';
    this.hitSide = 1;
    this.hitK = 1;
    this.reloadT = -1;
    this.reloadDur = 2.4;
    this.vaultT = -1;
    this.vaultDur = 0.85;
    this.turnT = -1;
    this.turnDir = 1;
    this.footIk = true;
    /** Optional layers driven by src/avatar; soldiers leave them unset. */
    this.strikeT = -1;
    this.custom = null;
    this.customT = 0;
    this.customSpeed = 0;
    this.smooth = 0;

    /* ---- indices we touch often ---- */
    this.iHips = rig.index('Hips');
    this.iSpine = rig.index('Spine');
    this.iSpine1 = rig.index('Spine1');
    this.iSpine2 = rig.index('Spine2');
    this.iNeck = rig.index('Neck');
    this.iHead = rig.index('Head');
    this.iHandR = rig.index('HandR');
    this.armL = [rig.index('UpperArmL'), rig.index('ForearmL'), rig.index('HandL')];
    this.armR = [rig.index('UpperArmR'), rig.index('ForearmR'), rig.index('HandR')];
    this.legs = [
      [rig.index('UpLegR'), rig.index('LegR'), rig.index('FootR')],
      [rig.index('UpLegL'), rig.index('LegL'), rig.index('FootL')],
    ];

    /* ---- weapon anchors, expressed in HandR bind-local space ---- */
    const qInv = rig.bindQuat[this.iHandR].clone().invert();
    const handPos = rig.bindPos[this.iHandR];
    const toLocal = (p) =>
      new THREE.Vector3(p[0] - handPos.x, p[1] - handPos.y, p[2] - handPos.z).applyQuaternion(qInv);
    this.boreLocal = new THREE.Vector3(...BORE_DIR).applyQuaternion(qInv).normalize();
    this.muzzleLocal = this.weapon ? toLocal(this.weapon.muzzle) : new THREE.Vector3(0, 0, 0.4);
    this.foregripLocal = this.weapon ? toLocal(this.weapon.foregrip) : new THREE.Vector3(0, 0, 0.2);
    this.magLocal = this.weapon ? toLocal(this.weapon.magBottom) : new THREE.Vector3(0, -0.2, 0);
    this.ejectLocal = this.weapon ? toLocal(this.weapon.ejection) : new THREE.Vector3(0, 0, 0);

    /** The middle of the butt plate. `stock` is false for a pistol, held out in both hands. */
    this.buttLocal = toLocal([BORE_ORIGIN[0], BORE_ORIGIN[1] - 0.03, BORE_ORIGIN[2]]);
    if (this.weapon?.butt) this.buttLocal = toLocal(this.weapon.butt);
    this.stock = true;
    this._chestInv = rig.bindQuat[this.iSpine2].clone().invert();
    this._gunInv = frame(new THREE.Vector3(...BORE_DIR), new THREE.Vector3(0, 1, 0), new THREE.Quaternion()).invert();

    /* ---- scratch ---- */
    this._h = {};
    for (const k of ['fwd', 'low', 'butt', 'dir', 'at', 'n', 'dU', 'dL', 'bU', 'bL', 'bn']) this._h[k] = new THREE.Vector3();
    for (const k of ['chest', 'yaw', 'turn', 'handR', 'handL', 'q', 'q2', 'q3']) this._h[k] = new THREE.Quaternion();
    this._q = new THREE.Quaternion();
    this._q2 = new THREE.Quaternion();
    this._q3 = new THREE.Quaternion();
    this._qa = new THREE.Quaternion();
    this._qb = new THREE.Quaternion();
    this._qc = new THREE.Quaternion();
    this._qd = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
    this._v3 = new THREE.Vector3();
    this._v4 = new THREE.Vector3();
    this._v5 = new THREE.Vector3();
    this._pole = new THREE.Vector3();
    this._elbow = new THREE.Vector3();
    this._target = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._probeOut = { y: 0, nx: 0, ny: 1, nz: 0, hit: false };
    this._footY = [0, 0];
    this._footN = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)];
    this._aimApplied = 0;
    this.muzzleWorld = new THREE.Vector3();
    this.muzzleDir = new THREE.Vector3(0, 0, 1);
    this.ejectWorld = new THREE.Vector3();
  }

  setState(s) {
    const st = this.state;
    if (s.clip !== undefined) st.clip = s.clip;
    if (s.speed !== undefined) st.speed = s.speed;
    if (s.dir !== undefined) st.dir = s.dir;
    if (s.crouch !== undefined) st.crouch = s.crouch;
    if (s.aimTarget !== undefined) st.aimTarget = s.aimTarget;
    if (s.lookTarget !== undefined) st.lookTarget = s.lookTarget;
    if (s.aimWeight !== undefined) st.aimWeight = s.aimWeight;
    if (s.suppress !== undefined) st.suppress = s.suppress;
    if (s.hurt !== undefined) st.hurt = s.hurt;
  }

  /* ---------------- one-shot triggers ---------------- */

  fire(strength = 1) {
    this.recoilT = 0;
    this.recoilK = strength;
  }

  hit(region = 'torso', side = 1, strength = 1) {
    this.hitT = 0;
    this.hitRegion = region;
    this.hitSide = side;
    this.hitK = strength;
  }

  reload(duration = 2.4) {
    this.reloadT = 0;
    this.reloadDur = duration;
  }

  get reloading() {
    return this.reloadT >= 0;
  }

  /** A blow with the rifle, from the shoulders. */
  strike() { this.strikeT = 0; }

  vault(duration = 0.85) {
    this.vaultT = 0;
    this.vaultDur = duration;
  }

  get vaulting() {
    return this.vaultT >= 0;
  }

  turn(dir) {
    if (this.turnT >= 0) return;
    this.turnT = 0;
    this.turnDir = dir >= 0 ? 1 : -1;
  }

  /* ---------------- main ---------------- */

  update(dt, now) {
    if (!this.enabled) return;
    this.time = now;
    const st = this.state;
    const P = this.P;

    /* --- layer 1: movement. The stride sets the pace, so the feet stay put --- */
    const kind = st.clip === 'run' && st.speed > 5 && Math.abs(st.dir) < 0.7 ? 'sprint' : gait(st.clip, st.dir, this.cur);
    if (kind !== this.cur) {
      this.prev = this.cur;
      this.cur = kind;
      this.blend = 0;
    }
    if (this.blend < 1) this.blend = Math.min(1, this.blend + dt / 0.2);
    const rec = recording(kind);
    const rate = !rec ? 0 : rec.dist ? Math.max(0.35, st.speed / rec.dist) : 1 / rec.dur;
    this.phase = (this.phase + dt * rate) % 1;
    P.reset();
    if (this.blend < 1) {
      const was = recording(this.prev);
      P.w = 1 - this.blend;
      if (was) play(P, this.prev, this.phase * was.dur);
    }
    P.w = this.blend;
    if (rec) play(P, kind, this.phase * rec.dur);
    // A full-body override (slide, prone, freefall, emotes: see src/avatar).
    if (this.custom) {
      P.reset();
      this.custom.pose(P, this.customT, this.customSpeed);
    }

    /* --- layer 2: additives --- */
    P.w = 1;
    if (st.aimWeight > 0 && !this.vaulting) C.aimAdd(P, st.aimWeight * (1 - (this.reloadT >= 0 ? 0.6 : 0)));
    if (st.suppress > 0) C.suppressAdd(P, Math.min(1, st.suppress));
    if (this.recoilT >= 0) {
      C.recoilAdd(P, this.recoilT, this.recoilK);
      this.recoilT += dt;
      if (this.recoilT > 0.3) this.recoilT = -1;
    }
    if (Math.abs(st.lean ?? 0) > 0.02) {
      P.w = Math.abs(st.lean);
      play(P, st.lean > 0 ? 'leanR' : 'leanL', 99, { from: 0, hip: 0 });
      P.w = 1;
    }
    if (this.strikeT >= 0) {
      P.w = Math.min(1, this.strikeT / 0.08, (0.62 - this.strikeT) / 0.2);
      if (P.w > 0) play(P, 'punch', 0.3 + this.strikeT, { from: 0, hip: 0.5 });
      P.w = 1;
      this.strikeT = this.strikeT > 0.62 ? -1 : this.strikeT + dt;
    }
    if (this.hitT >= 0) {
      C.hitAdd(P, this.hitRegion, this.hitT, this.hitSide, this.hitK);
      this.hitT += dt;
      if (this.hitT > C.HIT_TIME) this.hitT = -1;
    }
    if (this.reloadT >= 0) {
      play(P, 'reload', (this.reloadT / this.reloadDur) * recording('reload').dur, { from: 0 });
      this.reloadT += dt;
      if (this.reloadT > this.reloadDur) this.reloadT = -1;
    }
    if (this.turnT >= 0) {
      // out and back: the body itself is what turns
      P.w = this.turnDir * Math.sin(Math.PI * Math.min(1, this.turnT / 0.42)) * 0.7;
      play(P, 'turn', 0.35, { from: 0, hip: 0 });
      P.w = 1;
      this.turnT += dt;
      if (this.turnT > 0.42) this.turnT = -1;
    }
    if (this.vaultT >= 0) {
      P.reset();
      play(P, 'vault', (this.vaultT / this.vaultDur) * recording('vault').dur, { hip: 0.4 });
      this.vaultT += dt;
      if (this.vaultT > this.vaultDur) this.vaultT = -1;
    }

    // Pose-space smoothing: any change of clip, override or additive blends.
    if (this.smooth) {
      const prev = this._sm ?? (this._sm = Float32Array.from(P.d3));
      const hip = this._smHip ?? (this._smHip = P.hipOff.clone());
      const f = 1 - Math.exp(-dt * this.smooth);
      for (let i = 0; i < prev.length; i++) P.d3[i] = prev[i] += (P.d3[i] - prev[i]) * f;
      P.hipOff.copy(hip.lerp(P.hipOff, f));
    }

    /* --- write the pose --- */
    this._writePose();

    /* --- IK --- */
    const root = this.bones[0];
    root.updateMatrixWorld(true);

    if (this.footIk && !this.vaulting) this._footIk();
    if (st.aimTarget && st.aimWeight > 0.01 && !this.vaulting) this._aimIk(st.aimTarget, st.aimWeight);
    if (this._eye01 > 0.01 && this.stock && st.aimTarget && !this.custom?.noGun) { // cheek down to the stock
      this._applyWorld(this.iNeck, this._q3.setFromAxisAngle(this._v.set(0.75, 0, 0.65).normalize().applyQuaternion(this._chestQ(this._q2)), 0.34 * this._eye01));
    }
    if (st.lookTarget) this._lookAt(st.lookTarget, Math.max(0.35, st.aimWeight));
    if (!this.custom?.noGun && !this.vaulting) this._holdGun(dt);
    this._updateMuzzle();
  }

  _writePose() {
    const rig = this.rig;
    const bones = this.bones;
    const d3 = this.P.d3;
    const at = bones[0].userData.joints ?? rig.localPos; // a body with its own proportions brings its own joints
    const e = this._e;
    const q = this._q;
    for (let i = 0; i < rig.count; i++) {
      const x = d3[i * 3], y = d3[i * 3 + 1], z = d3[i * 3 + 2];
      const b = bones[i];
      if (x || y || z) {
        e.set(x * DEG, y * DEG, z * DEG, 'XYZ');
        q.setFromEuler(e);
        b.quaternion.copy(rig.localQuat[i]).multiply(q);
      } else {
        b.quaternion.copy(rig.localQuat[i]);
      }
      if (i === 0) {
        b.position.copy(at[i]).add(this.P.hipOff);
      } else {
        b.position.copy(at[i]);
      }
      b.updateMatrix();
    }
  }

  /* ---------------- helpers on world transforms ---------------- */

  _wp(i, out) {
    const m = this.bones[i].matrixWorld.elements;
    return out.set(m[12], m[13], m[14]);
  }

  _wq(i, out) {
    return this.bones[i].getWorldQuaternion(out);
  }

  /** Rotate bone `i` in world space by quaternion `dq`, keeping its position. */
  _applyWorld(i, dq) {
    const b = this.bones[i];
    const parent = b.parent;
    // NOTE: private scratch — callers pass their own quaternions in as `dq`,
    // so this must never reuse the shared _q/_q2/_q3 slots.
    const q = this._qa;
    if (parent) parent.getWorldQuaternion(q);
    else q.identity();
    const cur = this._qb.copy(q).multiply(b.quaternion); // current world
    cur.premultiply(dq);
    b.quaternion.copy(q.invert()).multiply(cur);
    b.updateMatrix();
    b.updateMatrixWorld(true);
  }

  /** Point bone `i`'s +Y axis along `dir` (world, unit), preserving twist. */
  _aimBone(i, dir) {
    const b = this.bones[i];
    const wq = this._wq(i, this._qc);
    const cur = this._v5.set(0, 1, 0).applyQuaternion(wq);
    const dq = this._qd.setFromUnitVectors(cur, dir);
    this._applyWorld(i, dq);
    return b;
  }

  /* ---------------- A: aim ---------------- */

  /** Turns the torso until a rifle held in the shoulder would point at the target; the left shoulder leads. */
  _aimIk(target, weight) {
    const spread = [
      [this.iSpine, 0.12],
      [this.iSpine1, 0.34],
      [this.iSpine2, 0.54],
    ];
    for (let iter = 0; iter < 2; iter++) {
      const bore = this._v.copy(this.stock ? STANCE_DIR : PISTOL_DIR).applyQuaternion(this._chestQ(this._q2));
      const want = this._v3.copy(target).sub(this._wp(this.armR[0], this._v2));
      if (want.lengthSq() < 1e-6) return;
      want.normalize();
      const dot = Math.min(1, Math.max(-1, bore.dot(want)));
      let ang = Math.acos(dot) * weight;
      if (ang < 0.0015) return;
      // clamp how far the spine will twist before the body has to turn
      const maxThisIter = iter === 0 ? 0.9 : 0.35;
      if (ang > maxThisIter) ang = maxThisIter;
      const axis = this._v4.crossVectors(bore, want);
      if (axis.lengthSq() < 1e-10) return;
      axis.normalize();
      for (const [bi, f] of spread) {
        this._q3.setFromAxisAngle(axis, ang * f);
        this._applyWorld(bi, this._q3);
      }
    }
  }

  /** How the chest has turned from the bind pose, in world space. */
  _chestQ(out) { return this._wq(this.iSpine2, out).multiply(this._chestInv); }

  /* ---------------- B: look-at ---------------- */

  _lookAt(target, weight) {
    // the head's forward is its local +Z
    const chain = [
      [this.iNeck, 0.4],
      [this.iHead, 0.6],
    ];
    for (const [bi, f] of chain) {
      const wq = this._wq(bi, this._q2);
      const fwd = this._v.set(0, 0, 1).applyQuaternion(wq);
      const want = this._v2.copy(target).sub(this._wp(bi, this._v3));
      if (want.lengthSq() < 1e-6) return;
      want.normalize();
      const dot = Math.min(1, Math.max(-1, fwd.dot(want)));
      let ang = Math.acos(dot) * weight * f;
      if (ang < 0.002) continue;
      if (ang > 0.5) ang = 0.5; // ~29 deg per bone per frame cap
      const axis = this._v4.crossVectors(fwd, want);
      if (axis.lengthSq() < 1e-10) continue;
      axis.normalize();
      this._q3.setFromAxisAngle(axis, ang);
      this._applyWorld(bi, this._q3);
    }
  }

  /* ---------------- C: the gun, and both arms to it ---------------- */

  /**
   * The gun is placed first: its butt in front of the right shoulder, its bore at
   * the target (or down across the body while nothing is aimed at). Then each arm
   * is bent to where that puts its hand. A pistol goes out in front in both hands.
   */
  _holdGun(dt) {
    const st = this.state, H = this._h, ease = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    const w = st.aimTarget ? this.custom?.hold ?? st.aimWeight : 0;
    const f = this._up01 === undefined ? 1 : 1 - Math.exp(-dt * 11);
    this._up01 = (this._up01 ?? 0) + (ease(0.12, 0.55, w) - (this._up01 ?? 0)) * f; // off the hip
    this._eye01 = (this._eye01 ?? 0) + (ease(0.6, 1, w) - (this._eye01 ?? 0)) * f; // up to the cheek
    this._run01 = (this._run01 ?? 0) + (ease(3.4, 5.5, st.speed) - (this._run01 ?? 0)) * f;
    let up = this._up01; const eye = this._eye01, s = this.scale;
    const load = this.reloadT >= 0 ? Math.sin(Math.PI * Math.min(1, this.reloadT / this.reloadDur)) ** 0.5 : 0;
    const chest = this._chestQ(H.chest), fwd = H.fwd.set(0, 0, 1).applyQuaternion(chest);

    /* where the bore points */
    const low = (this.stock ? H.low.set(0.42 + 0.35 * this._run01, -0.52, 0.74 - 0.2 * this._run01) : H.low.set(0.22, -0.8, 0.55)).applyQuaternion(chest).normalize();
    const butt = H.butt.set(0, 0, 0);
    if (this.stock) butt.set(0.052 - 0.012 * eye, -0.045 + 0.02 * up + 0.075 * eye - 0.05 * load, 0);
    else butt.set(0.15, -0.27 + 0.21 * up + 0.07 * eye, 0);
    butt.multiplyScalar(s).applyQuaternion(chest).add(this._wp(this.armR[0], this._v));
    const dir = H.dir;
    if (st.aimTarget && up > 0) {
      dir.copy(st.aimTarget).sub(butt).normalize();
      const line = this._v2.copy(this.stock ? STANCE_DIR : PISTOL_DIR).applyQuaternion(chest), off = Math.acos(Math.min(1, Math.max(-1, dir.dot(line))));
      if (off > 0.8) dir.lerp(line, 1 - 0.8 / off).normalize(); // no further than the shoulder allows
      dir.lerp(low, 1 - up).normalize();
    } else dir.copy(low);
    if (load) dir.addScaledVector(this._v2.set(0.35, 0.1, 0).applyQuaternion(chest), load).normalize(); // turned in to see the magazine well
    // lying down the chest faces the ground: then the gun lies ahead, not under it
    butt.addScaledVector(fwd, (this.stock ? 0.085 : 0.4 - 0.03 * (1 - up)) * s * ease(0.05, 0.5, dir.dot(fwd)));
    if (!this.stock) butt.addScaledVector(dir, 0.4 * s * (1 - ease(0.05, 0.5, dir.dot(fwd))));
    if (this.recoilT >= 0) {
      const k = this.recoilK * Math.exp(-this.recoilT * 16);
      butt.addScaledVector(dir, -0.022 * k * s);
      dir.y += 0.035 * k; dir.normalize();
    }
    if (this.strikeT >= 0) { // the blow: gun driven forward, muzzle round to the left
      const k = Math.sin(Math.PI * Math.min(1, this.strikeT / 0.62));
      butt.addScaledVector(fwd, 0.24 * k * s);
      dir.addScaledVector(this._v2.set(1.1, 0.25, 0).applyQuaternion(chest), k).normalize();
    }

    /* the gun's turn from the bind pose, and from it both hands */
    const side = this._v2.set(this.stock ? -0.22 * (1 - up) - 0.3 * load : 0, 1, 0).applyQuaternion(H.yaw.setFromUnitVectors(FWD, this._v3.set(fwd.x, 0, fwd.z + 1e-6).normalize()));
    const turn = frame(dir, side, H.turn).multiply(this._gunInv);
    const handR = H.handR.copy(turn).multiply(this.rig.bindQuat[this.iHandR]);
    const at = H.at.copy(this.buttLocal).multiplyScalar(-s).applyQuaternion(handR).add(butt);
    this._pole.set(-0.55, -1, -0.25).applyQuaternion(chest);
    this._limb(this.armR, at, this._pole, handR);

    const hand = this.bones[this.iHandR], t = this._target;
    hand.updateMatrixWorld(true);
    const grip = t.copy(this.foregripLocal).applyMatrix4(hand.matrixWorld);
    // arms too short for the usual place: slide back along the barrel to where they do reach
    const from = this._wp(this.armL[0], this._v), elbow = this._wp(this.armL[1], this._v2), reach = (from.distanceTo(elbow) + elbow.distanceTo(this._wp(this.armL[2], this._v3))) * 0.97;
    const far = this._v4.copy(grip).sub(from);
    if (far.lengthSq() > reach * reach) {
      const along = far.dot(dir), off = far.lengthSq() - along * along;
      grip.addScaledVector(dir, -Math.min(0.16 * s, Math.max(0, along - Math.sqrt(Math.max(0, reach * reach - off)))));
    }
    if (this.reloadT >= 0) {
      const p = this.reloadT / this.reloadDur;
      // magwell -> chest pouch -> magwell -> slap -> back to the handguard
      const mag = this._v.copy(this.magLocal).applyMatrix4(hand.matrixWorld);
      const pouch = this._v3.set(0.1, 1.12, 0.17).applyMatrix4(this.bones[0].parent.matrixWorld);
      const home = this._v2.copy(grip);
      if (p < 0.18) t.copy(home).lerp(mag, p / 0.18);
      else if (p < 0.42) t.copy(mag).lerp(pouch, (p - 0.18) / 0.24);
      else if (p < 0.62) t.copy(pouch).lerp(mag, (p - 0.42) / 0.20);
      else if (p < 0.78) t.copy(mag);
      else t.copy(mag).lerp(home, (p - 0.78) / 0.22);
    }
    this._pole.set(0.6, -1, -0.15).applyQuaternion(chest);
    this._limb(this.armL, t, this._pole, H.handL.copy(turn).multiply(this.rig.bindQuat[this.armL[2]]));
  }

  /**
   * An arm bent to `target`, elbow towards `pole`, hand turned to `handQ`. Each bone's
   * whole turn is worked out from the bind pose, so the sleeves never wring.
   */
  _limb([iu, il, ie], target, pole, handQ) {
    const rig = this.rig, H = this._h, at = this.bones[0].userData.joints ?? rig.localPos;
    const A = this._wp(iu, this._v), l1 = A.distanceTo(this._wp(il, this._v2)), l2 = this._v3.copy(this._v2).distanceTo(this._wp(ie, this._v4));
    const dir = this._v4.copy(target).sub(A);
    const d = Math.min(l1 + l2 - 1e-3, Math.max(Math.abs(l1 - l2) + 1e-3, dir.length()));
    dir.normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const perp = this._elbow.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();
    const n = H.n.crossVectors(perp, dir).normalize();
    const dU = H.dU.copy(dir).multiplyScalar(a).addScaledVector(perp, h).normalize();
    const dL = H.dL.copy(dir).multiplyScalar(d - a).addScaledVector(perp, -h).normalize();
    const bU = H.bU.copy(at[il]).applyQuaternion(rig.bindQuat[iu]).normalize(), bL = H.bL.copy(at[ie]).applyQuaternion(rig.bindQuat[il]).normalize(), bn = H.bn.crossVectors(bU, bL).normalize();
    this._setWorld(iu, frame(dU, n, H.q).multiply(frame(bU, bn, H.q2).invert()).multiply(rig.bindQuat[iu]));
    const fore = frame(dL, n, H.q).multiply(frame(bL, bn, H.q2).invert()); // turn from bind
    // the wrist's roll is shared with the forearm, as it is in a real one
    const roll = H.q2.copy(handQ).multiply(H.q3.copy(fore).multiply(rig.bindQuat[ie]).invert());
    const k = roll.x * dL.x + roll.y * dL.y + roll.z * dL.z;
    let ang = 2 * Math.atan2(k, roll.w);
    if (ang > Math.PI) ang -= 2 * Math.PI; else if (ang < -Math.PI) ang += 2 * Math.PI;
    fore.premultiply(H.q3.setFromAxisAngle(dL, ang * 0.6));
    this._setWorld(il, fore.multiply(rig.bindQuat[il]));
    this._setWorld(ie, handQ);
  }

  _setWorld(i, q) {
    const b = this.bones[i];
    b.quaternion.copy(b.parent.getWorldQuaternion(this._qa).invert()).multiply(q);
    b.updateMatrix();
    b.updateMatrixWorld(true);
  }

  /* ---------------- D: feet ---------------- */

  _footIk() {
    if (!this.probe) return;
    const s = this.scale;
    const ankleH = 0.088 * s;
    let drop = 0;
    for (let k = 0; k < 2; k++) {
      const ankle = this._wp(this.legs[k][2], this._v);
      const ok = this.probe(ankle.x, ankle.z, ankle.y + 0.55 * s, this._probeOut);
      if (!ok) {
        this._footY[k] = ankle.y;
        this._footN[k].set(0, 1, 0);
        continue;
      }
      const want = this._probeOut.y + ankleH;
      this._footY[k] = want;
      this._footN[k].set(this._probeOut.nx, this._probeOut.ny, this._probeOut.nz);
      const d = want - ankle.y;
      if (d < drop) drop = d;
    }
    drop = Math.max(-0.32 * s, drop);
    if (drop < -0.002) {
      const b = this.bones[0];
      b.position.y += drop / s; // hips offset is in the actor's local space
      b.updateMatrix();
      b.updateMatrixWorld(true);
    }
    for (let k = 0; k < 2; k++) {
      const leg = this.legs[k];
      const ankle = this._wp(leg[2], this._v);
      const target = this._target.set(ankle.x, Math.max(this._footY[k], ankle.y - 0.001), ankle.z);
      // knee pole: forward, in the actor's facing
      this._pole
        .set(k === 0 ? -0.12 : 0.12, 0.05, 1)
        .applyQuaternion(this.bones[0].parent.getWorldQuaternion(this._q2));
      this._twoBone(leg, target, this._pole);
      // roll the sole onto the ground plane
      const n = this._footN[k];
      if (n.y < 0.999) {
        const foot = leg[2];
        const up = this._v2.set(0, 0, 1).applyQuaternion(this._wq(foot, this._q2));
        const dot = Math.min(1, Math.max(-1, up.dot(n)));
        let ang = Math.acos(dot);
        if (ang > 0.35) ang = 0.35;
        const axis = this._v4.crossVectors(up, n);
        if (axis.lengthSq() > 1e-10) {
          axis.normalize();
          this._q3.setFromAxisAngle(axis, ang);
          this._applyWorld(foot, this._q3);
        }
      }
    }
  }

  /* ---------------- two-bone solver ---------------- */

  /**
   * Classic analytic two-bone IK. `chain` = [upper, lower, end] bone indices.
   * Preserves the bones' twist and never over-extends.
   */
  _twoBone(chain, target, pole) {
    const [iu, il, ie] = chain;
    const A = this._wp(iu, this._v);
    const B = this._wp(il, this._v2);
    const Cp = this._wp(ie, this._v3);
    const l1 = A.distanceTo(B);
    const l2 = B.distanceTo(Cp);
    if (l1 < 1e-5 || l2 < 1e-5) return;
    const dir = this._v4.copy(target).sub(A);
    let d = dir.length();
    if (d < 1e-5) return;
    dir.multiplyScalar(1 / d);
    const min = Math.abs(l1 - l2) + 1e-4;
    const max = l1 + l2 - 1e-4;
    d = Math.min(max, Math.max(min, d));
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    // pole component perpendicular to the limb axis
    const perp = this._elbow.copy(pole).addScaledVector(dir, -pole.dot(dir));
    if (perp.lengthSq() < 1e-8) perp.set(0, 1, 0).addScaledVector(dir, -dir.y);
    perp.normalize();
    // elbow/knee position
    const ex = A.x + dir.x * a + perp.x * h;
    const ey = A.y + dir.y * a + perp.y * h;
    const ez = A.z + dir.z * a + perp.z * h;
    // upper segment
    const toE = this._elbow.set(ex - A.x, ey - A.y, ez - A.z);
    if (toE.lengthSq() < 1e-10) return;
    this._aimBone(iu, toE.normalize());
    // lower segment (world matrices refreshed by _aimBone)
    const B2 = this._wp(il, this._v2);
    const toT = this._elbow.set(target.x - B2.x, target.y - B2.y, target.z - B2.z);
    if (toT.lengthSq() < 1e-10) return;
    this._aimBone(il, toT.normalize());
  }

  /* ---------------- outputs for FX / ballistics ---------------- */

  _updateMuzzle() {
    const hand = this.bones[this.iHandR];
    this.muzzleWorld.copy(this.muzzleLocal).applyMatrix4(hand.matrixWorld);
    this.ejectWorld.copy(this.ejectLocal).applyMatrix4(hand.matrixWorld);
    this.muzzleDir
      .copy(this.boreLocal)
      .applyQuaternion(hand.getWorldQuaternion(this._q2))
      .normalize();
  }

  /** World position of a bone, for hitboxes and FX. */
  bonePos(name, out) {
    return this._wp(this.rig.index(name), out);
  }
}
