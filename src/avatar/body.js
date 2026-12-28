import * as THREE from 'three';
import { RIG } from '../ai/rig.js';
import { OperatorKit } from '../ai/operators.js';
import { BodyHands, seatGun } from '../weapons/grips.js';
import { buildKey } from '../weapons/attachments.js';
import { Animator } from '../ai/animator.js';
import { AIR, CHUTE, deathPose, DIVE, DOLPHIN, DRIVE, EMOTES, FREEFALL, LAND, PRONE, RIDE, ROLL, SLIDE, SWIM, TREAD } from './poses.js';

/** Player bodies are built without the soldier's welded-in rifle. */
export function operatorVariant(operator = 'rook', outfit = 'base') {
  return `op:${operator}:${outfit}`;
}

/* ---------------------------------------------------------------- guns -- */

const _guns = new Map();

/**
 * One merged, simplified mesh per weapon with its parts fitted, for hands and for
 * the floor. The viewmodel is some thirty meshes per gun; that is a price worth
 * paying exactly once on screen, not once per rifle lying in the street.
 */
export function gunGeometry(weapons, id) {
  const w = weapons?.viewmodel?.weapons?.get(id);
  if (!w) return null;
  const build = buildKey(weapons.states.get(id).build);
  const have = _guns.get(id);
  if (have?.build === build) return have;
  const L = weapons.lowModel(id);
  const out = { ...L, build, weapon: w };
  _guns.set(id, out);
  return out;
}

/* ---------------------------------------------------------------- body -- */

/**
 * An animated operator that is not an AI agent: the local player in third
 * person and every remote player. Feed it a state each frame.
 */
export class SoldierBody {
  constructor(ctx, variant) {
    this.ctx = ctx;
    this.ai = ctx.get('ai');
    const { bones, skeleton, root } = RIG.createSkeleton();
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    this.group.add(root);
    this.mesh = null;
    this.skeleton = skeleton;
    this.gun = new THREE.Mesh(new THREE.BufferGeometry());
    this.gun.matrixAutoUpdate = false;
    this.gun.frustumCulled = false;
    bones[RIG.index('HandR')].add(this.gun);
    this.animator = new Animator(RIG, bones, {
      probe: (x, z, y, out) => this.ai.probeGround(x, z, y, out),
    });
    this.animator.smooth = 13;
    this.setVariant(variant);
    this.weaponId = null;
    this.t = 0;
    this.emote = null;
    this.emoteT = 0;
    this.pitch = 0;
    this.stance = null; // a held state from outside: lobby, end screen
    this._state = null;
    this._stateT = 0;
    this._air = 0;
    this._was = new THREE.Vector3(NaN, 0, 0);
    this._dir = 0;
    this.aim = new THREE.Vector3();
    ctx.scene.add(this.group);
    this.ai.wearers.add(this);
  }

  setVariant(name) {
    if (this.variant === name) return;
    this.variant = name;
    const def = this.ai.variant(name);
    def.late?.then((own) => { if (this.variant === name) { this._wear(own); this._show(true); } });
    if (def.late && this.mesh) return; // the last one stays on until the new one is here
    this._wear(def);
    this._show(!def.late); // also shows him again when the one before never arrived
  }

  /** Body, hands and gun together, so a gun never hangs in the air while its owner is still loading. */
  _show(on) {
    this.mesh.visible = on;
    if (!on) this.gun.visible = false;
    this._grip();
  }

  _wear(def) {
    if (!this.mesh) {
      this.mesh = new THREE.SkinnedMesh(def.geometry, def.materials);
      this.mesh.frustumCulled = false;
      this.group.add(this.mesh);
      this.group.updateMatrixWorld(true);
      this.mesh.bind(this.skeleton);
    } else {
      this.mesh.material = def.materials;
    }
    this.def = def;
    this.hands ? this.hands.fit(def) : (this.hands = new BodyHands(this.mesh, this.skeleton.bones, def));
    this._grip();
    OperatorKit.fit(this.skeleton, def);
  }

  /** The hands: closed on the gun, or open while it is put away. A body made with hands of its own keeps those. */
  _grip() {
    const d = this.def, own = !d.bare || !this.hands.hold(this.ctx.peek('weapons'), this.gun.visible ? this.weaponId : null, d.glove);
    this.hands.mesh.visible = !own && this.mesh.visible;
    this.mesh.geometry = own ? d.geometry : d.bare;
    this._held = this.gun.visible;
  }

  setWeapon(id, finish) {
    const weapons = this.ctx.peek('weapons');
    const gun = gunGeometry(weapons, id);
    if (!gun) return;
    if (this._gun === gun) return;
    this._gun = gun;
    this.weaponId = id;
    this.gun.geometry = gun.geometry;
    this.gun.material = finish ? gun.skinned : gun.plain;
    // The right wrist is the skeleton's; the gun hangs from it the way the hand holds it in first person.
    const hand = RIG.index('HandR');
    const hold = gun.weapon.hold, wrist = new THREE.Vector3(...hold.grip.pos);
    const toHand = new THREE.Matrix4().compose(RIG.bindPos[hand], RIG.bindQuat[hand], new THREE.Vector3(1, 1, 1)).invert().multiply(seatGun(wrist));
    const place = (v) => v.applyMatrix4(toHand);
    this.gun.matrix.copy(toHand);
    this.gun.matrixWorldNeedsUpdate = true;
    const an = this.animator;
    an.muzzleLocal.copy(place(gun.weapon.muzzle.clone()));
    an.ejectLocal.copy(place(gun.weapon.eject.clone()));
    an.foregripLocal.copy(place(new THREE.Vector3(...hold.support.pos)));
    an.magLocal.copy(place(hold.mag ? new THREE.Vector3(...hold.mag.pos) : gun.weapon.magSeatPos.clone()));
    gun.geometry.boundingBox ?? gun.geometry.computeBoundingBox();
    an.stock = gun.geometry.boundingBox.max.z - wrist.z > 0.1;
    if (an.stock) an.buttLocal.copy(place(new THREE.Vector3(0, gun.weapon.muzzle.y - 0.03, gun.geometry.boundingBox.max.z)));
    else an.buttLocal.set(0, 0, 0);
    this._grip();
  }

  playEmote(id) {
    this.emote = EMOTES.find((e) => e.id === id) ?? null;
    this.emoteT = 0;
  }

  /**
   * @param s { x,y,z, yaw, speed, stance, sliding, airborne, air, aim, aimWeight, reloading }
   *   `yaw` is the player's view yaw (looking down -Z at 0); `air` is
   *   'fall' | 'dive' | 'chute' | null; also `dead`, `swim`, `dolphin` and `lean` (-1 left, 1 right).
   */
  update(dt, s) {
    this.t += dt;
    const an = this.animator;
    if (this.emote) {
      this.emoteT += dt;
      if (this.emote.dur && this.emoteT >= this.emote.dur) this.emote = null;
    }
    const moving = s.speed > 0.4;
    const C = s.dead ? this.fall ?? (this.fall = deathPose(Math.random() * 97, s.shotFromFront !== false))
      : s.swim ? (moving ? SWIM : TREAD) : s.dolphin ? DOLPHIN : s.air === 'drive' ? DRIVE : s.air === 'ride' ? RIDE : s.air === 'chute' ? CHUTE : s.air === 'dive' ? DIVE : s.air ? FREEFALL
      : this.emote ? this.emote
        : s.sliding ? SLIDE
          : s.stance === 'prone' ? PRONE
            : s.airborne ? AIR : this._air < 0 ? (this._rolls ? ROLL : LAND) : this.stance;
    if (!s.dead) this.fall = null;
    // how long the feet have been off the ground; below zero while landing
    if (s.airborne) this._air = Math.max(0, this._air) + dt;
    else {
      if (this._air > 0.45) this._rolls = this._air > 0.75 && s.speed >= 2;
      this._air = this._air > 0.45 && (this._rolls || s.speed < 2) ? (this._rolls ? -1.15 : -0.7) : Math.min(0, this._air + dt);
    }
    if (C !== this._state) { this._state = C; this._stateT = C?.skip ?? 0; } else this._stateT += dt;
    const clip = s.stance === 'crouch' ? (moving ? 'crouchWalk' : 'crouchIdle') : s.speed > 3.4 ? 'run' : moving ? 'walk' : 'idle';

    const wantPitch = C?.pitch ?? 0;
    this.pitch += (wantPitch - this.pitch) * Math.min(1, dt * 9);
    const k = Math.min(1, Math.abs(this.pitch) / 1.2);
    const back = (C?.back ?? 0) * k;
    const yaw = s.yaw + Math.PI;
    if (dt > 0) {
      const vx = s.x - this._was.x, vz = s.z - this._was.z;
      if (vx * vx + vz * vz > (0.3 * dt) ** 2 && vx * vx + vz * vz < 4) this._dir = Math.atan2(vx, vz);
      this._was.set(s.x, s.y, s.z);
    }
    const dir = moving ? this._dir - yaw : 0;
    this.group.position.set(
      s.x - Math.sin(yaw) * back,
      s.y + (C?.lift ?? 0) * k,
      s.z - Math.cos(yaw) * back
    );
    this.group.rotation.set(this.pitch, yaw, 0);
    this.group.updateMatrixWorld(true);

    const free = C?.noGun === true;
    this.gun.visible = (!free || !!C.keepGun) && !!this.weaponId && this.mesh.visible;
    if (this.gun.visible !== this._held) this._grip();
    an.footIk = !C;
    an.custom = C;
    an.customT = this._stateT;
    an.customSpeed = s.speed;
    an.setState({
      clip,
      speed: s.speed,
      dir: Math.atan2(Math.sin(dir), Math.cos(dir)),
      crouch: s.stance === 'crouch',
      lean: C ? 0 : s.lean ?? 0,
      aimTarget: free ? null : s.aim,
      lookTarget: free ? null : s.aim,
      aimWeight: free ? 0 : s.aimWeight ?? 0.8,
    });
    if (s.reloading && !an.reloading && !free) an.reload(s.reloadTime ?? 2.2);
    an.update(dt, this.ctx.time.elapsed);
  }

  set visible(v) { this.group.visible = v; }
  get visible() { return this.group.visible; }

  dispose() {
    this.ai.wearers.delete(this);
    this.group.removeFromParent();
    this.skeleton.dispose?.();
    this.hands.dispose();
  }
}
