import * as THREE from 'three';
import { SoldierBody, operatorVariant } from './body.js';
import { EMOTES } from './poses.js';
import { WEAPON_SKINS } from '../weapons/materials.js';

/**
 * AVATAR — the local player's own body, the third-person camera and emotes.
 *
 *   P       switch first / third person
 *   J       emote wheel, then 1-0, - and =
 *
 * Runs after `player` and `weapons`: the player writes the first-person camera,
 * this pulls it back over the shoulder. Rounds are still aimed with the
 * crosshair: `aimShot` finds what is under it and fires from the real muzzle.
 */
const SHOULDER = 0.52;
const DIST = 2.7;
const DIST_ADS = 1.35;

/** The emote wheel's keys. */
const KEYS = [...'1234567890'].map((n) => [`Digit${n}`, n]).concat([['Minus', '-'], ['Equal', '=']]);

export class AvatarSystem {
  static id = 'avatar';
  static deps = ['player', 'weapons', 'ai'];

  init(ctx) {
    this.ctx = ctx;
    this.third = false;
    this.body = null;
    this.wheelOpen = false;
    this.operator = 'rook';
    this.outfit = 'base';
    /** Set by game code (drop, victory) to own the framing: { dist, height }. */
    this.rigOverride = null;
    this.offset = new THREE.Vector3();
    this.dist = DIST;
    this._dir = new THREE.Vector3();
    this._pivot = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._aim = new THREE.Vector3();
    this._v = new THREE.Vector3();
    this._active = false;
    this._state = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, stance: 'stand', sliding: false, airborne: false, air: null, aim: this._aim, aimWeight: 0.8, reloading: false };
    ctx.get('weapons').avatar = this;
    this._off = [
      ctx.events.on('weapon:fire', (e) => { if (e?.weapon !== 'ai_rifle' && this._active) this.body?.animator.fire(1); }),
      ctx.events.on('player:death', () => this.stopEmote()),
    ];
    this.wheel = document.createElement('div');
    this.wheel.className = 'ow-emotes';
    this.wheel.innerHTML = `<b>EMOTES</b>${EMOTES.map((e, i) => `<span data-key="${KEYS[i][0]}"><i>${KEYS[i][1]}</i>${e.name}</span>`).join('')}`;
    this.wheel.hidden = true;
    (document.getElementById('ui') ?? document.body).appendChild(this.wheel);
    this._dress();
  }

  /** True while the camera is outside the player's head. */
  get active() { return this._active; }
  get emoting() { return !!this.body?.emote; }

  setLook(operator, outfit) {
    this.operator = operator || 'rook';
    this.outfit = outfit || 'base';
    this.body?.setVariant(operatorVariant(this.operator, this.outfit));
    this._dress();
  }

  /** The first-person arms wear the same clothes. */
  _dress() {
    const kit = this.ctx.peek('ai')?.kit;
    const vm = this.ctx.peek('weapons')?.viewmodel;
    if (!kit?.pack || !vm?.sleeves) return;
    const name = operatorVariant(this.operator, this.outfit);
    vm.wear(kit.arms(name));
  }

  toggle() {
    this.third = !this.third;
    this.ctx.peek('ui')?.banner?.show?.(this.third ? 'THIRD PERSON' : 'FIRST PERSON', 'PRESS P TO SWITCH', 1.2);
  }

  emote(id) {
    const p = this.ctx.get('player');
    if (p.dead || p.airborne || p.sliding) return false;
    this._ensure();
    this.body.playEmote(id);
    return this.emoting;
  }

  stopEmote() { if (this.body) this.body.emote = null; }

  _ensure() {
    if (this.body) return this.body;
    this.body = new SoldierBody(this.ctx, operatorVariant(this.operator, this.outfit));
    return this.body;
  }

  /** Below the surface everything goes green and dim. */
  _underwater(ctx) {
    const c = ctx.camera.position, w = ctx.peek('world');
    const under = !!w?.water && c.y < w.waterAt(c.x, c.z) - 0.02;
    if (under === this._under) return;
    this._under = under;
    this.sea ??= Object.assign(document.createElement('div'), { className: 'ow-under' });
    if (!this.sea.parentNode) (document.getElementById('ui') ?? document.body).prepend(this.sea);
    this.sea.hidden = !under;
  }

  /** Bend a round from the muzzle to whatever the crosshair covers. */
  aimShot(muzzle, dir) {
    if (!this._active || !this.body) return false;
    const phys = this.ctx.get('physics');
    const cam = this._v.copy(this.ctx.get('player').eyePosition).add(this.offset);
    // start past the body, or cover beside the camera would catch the shot
    cam.addScaledVector(dir, this.dist);
    const h = phys.raycast(cam.x, cam.y, cam.z, dir.x, dir.y, dir.z, 250, phys.MASK.BULLET);
    const d = h.hit ? cam.distanceTo(h.point) : 250;
    muzzle.copy(this.body.animator.muzzleWorld);
    dir.multiplyScalar(d).add(cam).sub(muzzle).normalize();
    return true;
  }

  update(dt, ctx) {
    const input = ctx.input;
    const p = ctx.get('player');
    const w = ctx.get('weapons');
    const live = input.enabled && !input.frozen && ctx.time.scale > 0;
    this._underwater(ctx);
    if (live && !ctx.config.deterministic) {
      if (input.pressed('KeyP') && !this.rigOverride) this.toggle();
      if (input.pressed('KeyJ') && !p.dead) this.wheelOpen = !this.wheelOpen;
      if (this.wheelOpen) {
        for (let i = 0; i < EMOTES.length; i++) {
          if (input.pressed(KEYS[i][0])) { this.emote(EMOTES[i].id); this.wheelOpen = false; }
        }
      }
      if (this.emoting && (input.fire || input.ads || p.horizontalSpeed > 0.6 || p.airborne)) this.stopEmote();
    }
    if (p.dead) this.wheelOpen = false;
    this.wheel.hidden = !this.wheelOpen || ctx.time.scale === 0;

    const scoped = this.third && !this.rigOverride && w.current?.id === 'sniper' && w.adsProgress > 0.45;
    this._active = !p.dead && !scoped && (this.third || this.emoting || !!this.rigOverride);
    ctx.viewScene.visible = !this._active && !p.swimming;
    if (!this._active) {
      if (this.body) this.body.visible = false;
      this.offset.set(0, 0, 0);
      return;
    }
    const body = this._ensure();
    body.visible = true;
    body.setWeapon(w.activeId, WEAPON_SKINS[w.mats?.activeSkin ?? 'default']);
    this._camera(dt, ctx, p, w);

    const s = this._state;
    const pos = p.position;
    s.x = pos.x; s.y = pos.y; s.z = pos.z;
    // During an emote the camera orbits and the body holds its heading.
    if (!this.emoting) this._bodyYaw = p.driver?.bodyYaw ?? p.yaw;
    s.yaw = this._bodyYaw;
    s.speed = p.horizontalSpeed;
    s.stance = p.stance;
    s.sliding = p.sliding;
    s.airborne = p.airborne && !p.driver;
    s.swim = p.swimming; s.dolphin = p.diving; s.lean = p.leanAmount;
    s.air = p.driver?.pose ?? null;
    s.aimWeight = p.sprinting ? 0.15 : 0.55 + 0.45 * w.adsProgress;
    s.reloading = w.reloading;
    if (p.free?.yaw || p.free?.pitch) this._dir.set(-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch));
    this._aim.copy(ctx.camera.position).addScaledVector(this._dir, 30);
    body.update(dt, s);
    // Backed against a wall the camera ends up inside the body: hide it.
    if (p.driver?.hideBody || this.dist < 0.75) body.visible = false;
  }

  _camera(dt, ctx, p, w) {
    const cam = ctx.camera;
    const phys = ctx.get('physics');
    const o = this.rigOverride;
    const f = p.free;
    if (f && (f.yaw || f.pitch)) {
      cam.rotation.order = 'YXZ';
      cam.rotation.y += f.yaw;
      cam.rotation.x += f.pitch;
    }
    this._dir.set(0, 0, -1).applyQuaternion(cam.quaternion);
    this._right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    const ads = w.adsProgress;
    const want = o ? o.dist : this.emoting ? 3.4 : DIST + (DIST_ADS - DIST) * ads;
    const side = o || this.emoting ? 0 : SHOULDER;
    const eye = this._pivot.copy(cam.position);
    if (o?.height) eye.y += o.height;
    const back = this._v.copy(this._dir).multiplyScalar(-want).addScaledVector(this._right, side);
    back.y += o ? 0 : 0.16;
    const len = back.length();
    back.multiplyScalar(1 / len);
    // Pull in instantly, ease back out: a camera inside a wall is never right.
    const h = phys.raycast(eye.x, eye.y, eye.z, back.x, back.y, back.z, len + 0.25, phys.MASK.WORLD);
    const free = h.hit ? Math.max(0.15, eye.distanceTo(h.point) - 0.25) : len;
    this.dist = free < this.dist ? free : this.dist + (free - this.dist) * Math.min(1, dt * 7);
    cam.position.copy(eye).addScaledVector(back, this.dist);
    this.offset.copy(cam.position).sub(p.eyePosition);
    cam.updateMatrixWorld();
  }

  dispose() {
    for (const off of this._off) off();
    this.wheel.remove();
    this.sea?.remove();
    this.body?.dispose();
  }
}

export { EMOTES };
