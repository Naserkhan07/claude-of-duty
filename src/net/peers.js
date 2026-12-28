import * as THREE from 'three';
import { SoldierBody, operatorVariant } from '../avatar/body.js';
import { HITBOXES } from '../ai/agent.js';
import { OUTFITS, ROSTER } from '../ai/roster.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();

/** Another player's name, over the heads of your own side only. */
function nameTag(text) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 48;
  const g = c.getContext('2d');
  g.font = '700 30px "Roboto Condensed","Arial Narrow",sans-serif';
  g.textAlign = 'center';
  g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.7)'; g.fillStyle = '#6fc6ff';
  g.strokeText(text, 128, 34); g.fillText(text, 128, 34);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthWrite: false, transparent: true }));
  s.scale.set(1.3, 0.244, 1);
  return s;
}

/** Someone else's player: a body that follows the network, and hit capsules a bullet can find. */
export class Peer {
  constructor(ctx, id, name, clan) {
    this.ctx = ctx;
    this.id = id;
    this.name = name || 'OPERATOR';
    this.clan = clan || '';
    this.isPeer = true;
    this.team = 1; // 0 is always our own side, as with the soldiers
    this.alive = false;
    this.position = new THREE.Vector3();
    this.eye = new THREE.Vector3();
    this.target = new THREE.Vector3();
    this.yaw = 0;
    this.state = null;
    this.body = null;
    this.colliders = [];
    this.lastShot = -99;
    this.look = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, stance: 'stand', sliding: false, airborne: false, air: null, aim: new THREE.Vector3(), aimWeight: 0.8, reloading: false, dead: false, lean: 0, swim: false, dolphin: false };
  }

  get pos() { return this.position; }

  set(s) {
    const first = !this.state || !this.alive;
    this.state = s;
    this.target.set(s.x, s.y, s.z);
    if (first || this.position.distanceTo(this.target) > 7) { this.position.copy(this.target); this.yaw = s.yaw; }
    if (this.body) this._dress();
  }

  _dress() {
    const s = this.state;
    const v = operatorVariant(Object.hasOwn(ROSTER, s.op) ? s.op : 'p9', Object.hasOwn(OUTFITS, s.fit) ? s.fit : 'base');
    if (v !== this._variant) { this._variant = v; this.body.setVariant(v); }
    this.body.setWeapon(s.weaponId);
  }

  /** On the field, with full health. */
  spawn(team) {
    this.team = team;
    this.alive = true;
    this.look.dead = false;
    this.state = null; // the next position is where they are, not somewhere to walk to
    if (!this.body) this.body = new SoldierBody(this.ctx, operatorVariant('p9', 'base'));
    this.body.visible = false;
    this.tag?.removeFromParent();
    this.tag = null;
    if (team === 0) { this.tag = nameTag(this.name); this.ctx.scene.add(this.tag); }
    this._hitboxes(team !== 0); // rounds pass through your own side
  }

  _hitboxes(on) {
    const phys = this.ctx.peek('physics');
    if (!on) { for (const c of this.colliders) phys?.removeCollider(c); this.colliders.length = 0; return; }
    if (this.colliders.length || !phys) return;
    for (const [part, a, b, radius, damageScale] of HITBOXES) {
      const c = phys.addCollider({ shape: 'capsule', layer: phys.LAYER.ACTOR, surface: 'flesh', owner: this, part, radius, damageScale });
      c.userData = { a, b };
      c.setSegment(0, -500, 0, 0, -500, 0);
      this.colliders.push(c);
    }
  }

  /** @param from where the shot came from, so the fall suits it */
  die(from) {
    this.look.shotFromFront = !from || (from.x - this.position.x) * -Math.sin(this.yaw) + (from.z - this.position.z) * -Math.cos(this.yaw) > 0;
    this.alive = false;
    this.look.dead = true;
    this._hitboxes(false);
    this.tag?.removeFromParent();
    this.tag = null;
  }

  update(dt) {
    const s = this.state;
    if (!this.body || !s) return;
    if (!this.body.visible) { this._dress(); this.body.visible = true; }
    const k = Math.min(1, dt * 14);
    const L = this.look;
    if (this.alive) {
      this.position.lerp(this.target, k);
      this.yaw += Math.atan2(Math.sin(s.yaw - this.yaw), Math.cos(s.yaw - this.yaw)) * k;
      L.speed += (s.speed - L.speed) * Math.min(1, dt * 10);
    } else L.speed = 0;
    L.x = this.position.x; L.y = this.position.y; L.z = this.position.z; L.yaw = this.yaw;
    L.stance = s.stance; L.sliding = s.slide; L.airborne = s.air; L.reloading = s.reload; L.lean = s.lean; L.swim = s.swim; L.dolphin = s.dive;
    L.aimWeight = 0.6 + 0.4 * s.ads;
    this.eye.set(L.x, L.y + (s.stance === 'prone' ? 0.4 : s.stance === 'crouch' ? 1.1 : 1.62), L.z);
    const c = Math.cos(s.pitch);
    L.aim.set(-Math.sin(this.yaw) * c, Math.sin(s.pitch), -Math.cos(this.yaw) * c).multiplyScalar(20).add(this.eye);
    this.body.update(dt, L);
    if (this.tag) this.tag.position.set(L.x, this.eye.y + 0.45, L.z);
    for (const col of this.colliders) {
      this.body.animator.bonePos(col.userData.a, _a);
      this.body.animator.bonePos(col.userData.b, _b);
      col.setSegment(_a.x, _a.y, _a.z, _b.x, _b.y, _b.z);
    }
  }

  /** Off the field, still in the room. */
  away() {
    this.die();
    this.body?.dispose();
    this.body = this.state = this._variant = null;
  }
}
