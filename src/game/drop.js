import * as THREE from 'three';
import { partGeometry, sharedWorldMaterial } from '../materials/world.js';

/** A model of tools/blender/gear.py, ready to draw with the world's material. */
export const gear = (ctx, name, lod = 0) => partGeometry(ctx.get('world').parts.get(name), lod);

const PLANE_SPEED = 36;
const FALL = 25; // m/s, belly down
const DIVE = 42;
const CHUTE_FALL = 6.2;
const AUTO_OPEN = 34; // metres above ground
const ROLL_OUT = 7.5; // landing speed handed to the dust/thump effects

/**
 * Everything between the plane and the ground. Takes over the player's capsule
 * through `player.driver`; the driver's `pose` tells the avatar what to play.
 */
export class AirDrop {
  constructor(ctx) {
    this.ctx = ctx;
    this.stage = null; // 'plane' | 'fall' | 'chute'
    /** Where to come down, {x, z}: picked on the map. Steers itself there while no key is held. */
    this.goal = null;
    this.onLand = null;
    const mat = sharedWorldMaterial();
    this.plane = new THREE.Mesh(gear(ctx, 'plane'), mat);
    this.chute = new THREE.Mesh(gear(ctx, 'chute'), mat);
    for (const m of [this.plane, this.chute]) {
      m.visible = false;
      m.frustumCulled = false;
      ctx.scene.add(m);
    }
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.dir = new THREE.Vector3();
    this.driver = { pose: null, hideBody: false, fixed: (h, p) => this._fixed(h, p) };
    this._open = 0;
  }

  get active() {
    return !!this.stage;
  }

  startPlane({ x, z, half, height = 165, heading, onLand }) {
    this.onLand = onLand;
    this.stage = 'plane';
    this.dir.set(-Math.sin(heading), 0, -Math.cos(heading));
    const reach = half * 1.18;
    this.left = (reach * 2) / PLANE_SPEED;
    this.pos.set(x, height, z).addScaledVector(this.dir, -reach);
    this.planePos = this.pos.clone();
    this.planeLeft = this.left + 8;
    this.plane.visible = true;
    this.plane.rotation.y = heading;
    this._take(heading, -0.42);
    this.ctx.get('avatar').rigOverride = { dist: 30, height: 5 };
  }

  /** Straight into freefall (redeploy), or under canopy with `chute`. */
  startFall(x, y, z, onLand, chute = false) {
    this.onLand = onLand;
    this.pos.set(x, y, z);
    this.vel.set(0, -8, 0);
    this._take(null, null);
    this.jump(chute);
  }

  _take(yaw, pitch) {
    const p = this.ctx.get('player');
    p.teleport({ x: this.pos.x, y: this.pos.y + 1.7, z: this.pos.z }, yaw ?? p.yaw);
    if (pitch !== null) p.movement.pitch = pitch;
    p.driver = this.driver;
  }

  jump(chute = false) {
    if (this.stage === 'plane') {
      this.vel.copy(this.dir).multiplyScalar(PLANE_SPEED * 0.45);
      this.vel.y = -6;
      this.pos.y -= 6;
      this.ctx.peek('audio')?.play?.('cloth', null, { level: 1 });
    }
    this.stage = 'fall';
    if (chute) this.openChute();
    this.ctx.get('avatar').rigOverride = { dist: 5.2, height: 0.7 };
  }

  openChute() {
    if (this.stage !== 'fall') return;
    this.stage = 'chute';
    this._open = 0;
    this.chute.visible = true;
    this.ctx.get('player').addTrauma(0.35);
    this.ctx.peek('audio')?.play?.('cloth', null, { level: 1.6 });
  }

  /** Metres of air below. */
  get height() {
    return this.pos.y - this.ground();
  }

  ground() {
    const y = this.ctx.get('ai').groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5);
    return Number.isFinite(y) ? y : 0;
  }

  _fixed(h, p) {
    const m = p.movement;
    const input = this.ctx.input;
    if (this.stage === 'plane') {
      this.pos.addScaledVector(this.dir, PLANE_SPEED * h);
      this.left -= h;
      const g = this.goal;
      const over = g && (g.x - this.pos.x) * this.dir.x + (g.z - this.pos.z) * this.dir.z < 22;
      if (this.left <= 0 || over) this.jump();
    } else if (this.stage) {
      const f = (input.action('forward') ? 1 : 0) - (input.action('back') ? 1 : 0);
      const r = (input.action('right') ? 1 : 0) - (input.action('left') ? 1 : 0);
      const s = Math.sin(m.yaw);
      const c = Math.cos(m.yaw);
      const chute = this.stage === 'chute';
      // Looking down trades glide for speed, exactly as leaning into it would.
      const dive = !chute && f > 0 ? Math.min(1, Math.max(0, (-m.pitch - 0.35) / 0.8)) : 0;
      this.driver.pose = chute ? 'chute' : dive > 0.45 ? 'dive' : 'fall';
      const glide = chute ? (f > 0 ? 14 : f < 0 ? 2.5 : 8) : 19 * (1 - dive * 0.55) * Math.abs(f || 0);
      const fx = chute ? 1 : Math.sign(f);
      const side = chute ? 4 : 13;
      let tx = -s * glide * fx + c * r * side;
      let tz = -c * glide * fx - s * r * side;
      if (this.goal && !f && !r) {
        const dx = this.goal.x - this.pos.x;
        const dz = this.goal.z - this.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        const v = Math.min(chute ? 14 : 24, d * 0.9);
        tx = (dx / d) * v;
        tz = (dz / d) * v;
      }
      const ty = chute ? -(CHUTE_FALL + (f > 0 ? 2.2 : 0)) : -(FALL + (DIVE - FALL) * dive);
      const k = Math.min(1, h * (chute ? 2.4 : 1.7));
      this.vel.x += (tx - this.vel.x) * k;
      this.vel.z += (tz - this.vel.z) * k;
      this.vel.y += (ty - this.vel.y) * Math.min(1, h * (chute ? 4.5 : 1.3));
      this._slideOnWalls(h);
      this.pos.addScaledVector(this.vel, h);
      const g = this.ground();
      if (this.stage === 'fall' && this.pos.y - g < AUTO_OPEN) this.openChute();
      if (this.pos.y <= g + 0.06) {
        this._land(p, g);
        return;
      }
    }
    m.prevPosition.copy(m.position);
    m.position.copy(this.pos);
    m.velocity.set(0, 0, 0);
    m.horizontalSpeed = 0;
    m.grounded = false;
  }

  /** Keep clear of buildings and the edge of the map on the way down. */
  _slideOnWalls(h) {
    const phys = this.ctx.get('physics');
    const v = Math.hypot(this.vel.x, this.vel.z);
    if (v > 0.1 && this.pos.y < 40) {
      const dx = this.vel.x / v;
      const dz = this.vel.z / v;
      const hit = phys.raycast(this.pos.x, this.pos.y + 0.9, this.pos.z, dx, 0, dz, v * h + 0.7, phys.MASK.WORLD);
      if (hit.hit) {
        const into = this.vel.x * hit.normal.x + this.vel.z * hit.normal.z;
        this.vel.x -= hit.normal.x * (into - 0.6);
        this.vel.z -= hit.normal.z * (into - 0.6);
      }
    }
    const b = this.ctx.get('world').bounds;
    if (!b) return;
    const edge = 4;
    if (this.stage === 'plane') return;
    if (this.pos.x < b.min.x + edge) this.vel.x = Math.max(this.vel.x, 6);
    if (this.pos.x > b.max.x - edge) this.vel.x = Math.min(this.vel.x, -6);
    if (this.pos.z < b.min.z + edge) this.vel.z = Math.max(this.vel.z, 6);
    if (this.pos.z > b.max.z - edge) this.vel.z = Math.min(this.vel.z, -6);
  }

  _land(p, g) {
    this.stage = null;
    this.driver.pose = null;
    p.driver = null;
    p.movement.teleport(this.pos.x, g + 0.03, this.pos.z);
    this.chute.visible = false;
    this.ctx.get('avatar').rigOverride = null;
    p.rig.onLand(ROLL_OUT);
    p.addTrauma(0.25);
    this.ctx.events.emit('player:land', { velocity: ROLL_OUT, surface: 'dirt', position: p.feetPosition.clone() });
    const done = this.onLand;
    this.onLand = null;
    done?.();
  }

  update(dt) {
    const input = this.ctx.input;
    const p = this.ctx.get('player');
    if (this.plane.visible) {
      this.planePos.addScaledVector(this.dir, PLANE_SPEED * dt);
      this.plane.position.copy(this.stage === 'plane' ? p.position : this.planePos);
      if (this.stage === 'plane') this.planePos.copy(p.position);
      this.planeLeft -= dt;
      if (this.planeLeft <= 0) this.plane.visible = false;
    }
    this.driver.hideBody = this.stage === 'plane';
    const k = this.stage ? Math.min(1, Math.max(0, (this.height - 12) / 80)) : 0;
    if (k !== this._k) this.ctx.get('world').setAltitudeView((this._k = k));
    if (!this.stage) return;
    if (input.pressed('Space')) {
      if (this.stage === 'plane') this.jump();
      else if (this.stage === 'fall') this.openChute();
      else if (this.height > 14) {
        this.stage = 'fall'; // cut away
        this.chute.visible = false;
      }
    }
    if (this.chute.visible) {
      this._open = Math.min(1, this._open + dt * 2.6);
      const o = 1 - (1 - this._open) ** 3;
      this.chute.position.copy(p.position);
      this.chute.rotation.set(0, p.yaw, Math.sin(this.ctx.time.elapsed * 1.3) * 0.05);
      this.chute.scale.set(0.15 + 0.85 * o, 0.5 + 0.5 * o, 0.15 + 0.85 * o);
    }
  }

  dispose() {
    if (this._k) this.ctx.get('world').setAltitudeView(0);
    const p = this.ctx.peek('player');
    if (p?.driver === this.driver) p.driver = null;
    const a = this.ctx.peek('avatar');
    if (a) a.rigOverride = null;
    for (const m of [this.plane, this.chute]) {
      m.removeFromParent();
      m.geometry.dispose();
    }
  }
}
