import * as THREE from 'three';

/** [seconds waiting, seconds closing, next radius as a fraction of the first, damage/s] */
const PHASES = {
  br: [[55, 40, 0.52, 4], [40, 35, 0.3, 6], [35, 30, 0.16, 9], [28, 25, 0.07, 14], [18, 25, 0, 20]],
  resurgence: [[45, 35, 0.48, 5], [35, 30, 0.24, 8], [28, 25, 0.1, 13], [16, 22, 0, 20]],
};

/** The closing gas circle: its schedule, who it is hurting, and the visible wall. */
export class GasZone {
  constructor(ctx, { x, z, r, schedule = 'br', rng }) {
    this.ctx = ctx;
    this.rng = rng;
    this.phases = PHASES[schedule];
    this.r0 = r;
    this.phase = 0;
    this.closing = false;
    this.done = false;
    this.cur = { x, z, r };
    this.from = { x, z, r };
    this.next = { x, z, r };
    this.t = this.phases[0][0];
    this._pickNext();

    const geo = new THREE.CylinderGeometry(1, 1, 60, 96, 1, true);
    // Dense at the ground, gone at the top: density is in the vertex alpha.
    const n = geo.attributes.position.count;
    const c = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      c.set([0.62, 0.07, 0.05, geo.attributes.position.getY(i) < 0 ? 0.42 : 0.0], i * 4);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 4));
    this.wall = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false })
    );
    this.wall.name = 'gas-wall';
    this.wall.frustumCulled = false;
    ctx.scene.add(this.wall);
    this._place();
  }

  get damage() {
    return this.phases[Math.min(this.phase, this.phases.length - 1)][3];
  }

  _pickNext() {
    const p = this.phases[this.phase];
    if (!p) return;
    const r = this.r0 * p[2];
    const room = Math.max(0, this.cur.r - r) * (this.phase === 0 ? 0.35 : 0.8);
    const a = this.rng.range(0, Math.PI * 2);
    const d = Math.sqrt(this.rng.float()) * room;
    this.next = { x: this.cur.x + Math.cos(a) * d, z: this.cur.z + Math.sin(a) * d, r };
    this.from = { ...this.cur };
  }

  /** Returns 'closing' or 'waiting' on the frame that state begins. */
  update(dt) {
    if (this.done) return null;
    this.t -= dt;
    let event = null;
    const p = this.phases[this.phase];
    if (this.closing) {
      const k = 1 - Math.max(0, this.t) / p[1];
      this.cur.x = this.from.x + (this.next.x - this.from.x) * k;
      this.cur.z = this.from.z + (this.next.z - this.from.z) * k;
      this.cur.r = this.from.r + (this.next.r - this.from.r) * k;
      if (this.t <= 0) {
        this.closing = false;
        this.phase++;
        if (this.phase >= this.phases.length) this.done = true;
        else {
          this.t = this.phases[this.phase][0];
          this._pickNext();
          event = 'waiting';
        }
      }
    } else if (this.t <= 0) {
      this.closing = true;
      this.t = p[1];
      event = 'closing';
    }
    this._place();
    return event;
  }

  _place() {
    const r = Math.max(0.01, this.cur.r);
    this.wall.position.set(this.cur.x, 29, this.cur.z);
    this.wall.scale.set(r, 1, r);
    this.wall.visible = r > 0.5;
  }

  /** Metres past the edge; negative while safe. */
  outside(x, z) {
    return Math.hypot(x - this.cur.x, z - this.cur.z) - this.cur.r;
  }

  dispose() {
    this.wall.removeFromParent();
    this.wall.geometry.dispose();
    this.wall.material.dispose();
  }
}
