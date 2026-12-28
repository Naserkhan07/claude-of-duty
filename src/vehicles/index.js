import * as THREE from 'three';
import { VEHICLES, bodyGeometry, loadVehicles, mainRotor, tailRotor, wheelGeometry } from './models.js';
import { hardMaterial } from '../materials/hard.js';
import { LAKES, WATER_Y, lakeAt } from '../world/terrain.js';

/**
 * VEHICLES — cars, a helicopter and a boat the player can drive.
 *
 *   F  get in / out      W S A D  drive      SPACE  handbrake / climb
 *   C  descend (helicopter)
 *
 * Arcade handling: a heading, a velocity split into forward and sideways, and
 * grip pulling the sideways part to zero. The body rests on one ground ray per
 * wheel; walls are felt with rays around two or three circles along its length.
 * The player hands over their capsule through `player.driver`, as with the drop.
 */
const { sin, cos, abs, max, min, hypot, PI } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const RAYS = 8;
const _o = new THREE.Vector3();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');

class Vehicle {
  constructor(sys, type, x, z, yaw, colour) {
    this.sys = sys;
    this.type = type;
    this.spec = VEHICLES[type];
    const s = this.spec;
    this.position = new THREE.Vector3(x, 0, z);
    this.velocity = new THREE.Vector3();
    this.yaw = yaw;
    this.pitch = 0;
    this.roll = 0;
    this.steer = 0;
    this.spin = 0;
    this.rotor = 0;
    this.health = s.hp;
    this.alive = true;
    this.throttle = 0;
    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    this.shapes = bodyGeometry(type, colour);
    this.body = new THREE.Mesh(this.shapes.near, sys.paint);
    this.body.castShadow = this.body.receiveShadow = true;
    this.group.add(this.body);
    this.wheels = s.wheels.map(([wx, wz]) => {
      const w = new THREE.Mesh(sys.wheel(type), sys.paint);
      w.rotation.order = 'YXZ';
      w.position.set(wx, s.r, wz);
      w.castShadow = true;
      this.group.add(w);
      return w;
    });
    if (s.fly) {
      this.main = new THREE.Mesh(sys.rotorGeo, sys.paint);
      this.main.position.set(0, 3.0, 0.2);
      this.tail = new THREE.Mesh(sys.tailGeo, sys.paint);
      this.tail.position.set(0.16, 2.35, 5.6);
      this.group.add(this.main, this.tail);
    }
    this.group.traverse((o) => { o.userData.collision = false; });
    sys.ctx.scene.add(this.group);
    const phys = sys.phys;
    this.collider = phys.addCollider({ shape: 'box', layer: phys.LAYER.ACTOR, surface: 'metal', owner: this, part: 'body', hx: s.hw, hy: s.h / 2, hz: s.hl });
    this.position.y = this.floor(x, z, 60);
    this._pose(1);
    this.sync();
  }

  floor(x, z, from = this.position.y + 1.6) {
    if (this.spec.water) return WATER_Y - 0.08;
    const y = this.sys.phys.groundHeight(x, z, from);
    return Number.isFinite(y) ? y : 0;
  }

  get speed() { return hypot(this.velocity.x, this.velocity.z); }
  /** Signed speed along the bonnet. */
  get forward() { return -this.velocity.x * sin(this.yaw) - this.velocity.z * cos(this.yaw); }

  /** Offset in the vehicle's frame to world space. */
  at(x, y, z, out) {
    return out.set(x, y, z).applyEuler(_e.set(this.pitch, this.yaw, this.roll)).add(this.position);
  }

  step(h, c) {
    if (this.spec.fly) this._fly(h, c);
    else this._drive(h, c);
    this._walls(h);
    this.position.addScaledVector(this.velocity, h);
    if (!this.spec.fly) this._pose(min(1, h * 11), h);
  }

  _drive(h, c) {
    const s = this.spec;
    const sy = sin(this.yaw);
    const cy = cos(this.yaw);
    let f = this.forward;
    let side = this.velocity.x * cy - this.velocity.z * sy;
    const grounded = this.position.y - (this._ground ?? 0) < 0.25;
    this.throttle = c.drive;
    if (grounded) {
      const back = c.drive < 0 && f <= 0.5;
      const top = back ? s.vmax * 0.35 : s.vmax;
      if (c.drive) {
        const braking = c.drive * f < -0.5;
        f += c.drive * h * (braking ? s.accel * 2.4 : s.accel * max(0, 1 - abs(f) / top));
      } else f -= clamp(f, -1, 1) * h * 2.2;
      if (c.brake) f -= clamp(f, -1, 1) * h * 9;
      f *= 1 - h * 0.06;
      const grip = c.brake ? s.grip * 0.22 : s.grip;
      side *= Math.exp(-grip * h);
      // wading: water drags
      if (!s.water && this.position.y < WATER_Y - 0.3) f *= 1 - h * 1.6;
    }
    const want = c.steer * s.turn / (1 + abs(f) * 0.05);
    this.steer += (want - this.steer) * min(1, h * 7);
    const base = s.hl * 1.25;
    const rate = clamp((f / base) * Math.tan(this.steer), -1.7, 1.7) * (c.brake ? 1.35 : 1);
    this.turned = grounded ? rate * h : 0;
    this.yaw += this.turned;
    this.spin += (f * h) / (s.r || 1);
    const ny = sin(this.yaw);
    const nc = cos(this.yaw);
    // momentum keeps pointing where it was: the tail steps out, then grip catches it
    side += f * -this.turned * (c.brake ? 0.9 : 0.35);
    this.velocity.x = -ny * f + nc * side;
    this.velocity.z = -nc * f - ny * side;
    this.slip = grounded ? abs(side) : 0;
    if (!grounded) this.velocity.y -= 14 * h;
    if (s.water) {
      const l = LAKES.find((k) => !k.frozen);
      const e = 0.6;
      const v = lakeAt(l, this.position.x, this.position.z);
      if (v < 0.16) { // beaching: the shore pushes back
        const gx = lakeAt(l, this.position.x + e, this.position.z) - v;
        const gz = lakeAt(l, this.position.x, this.position.z + e) - v;
        const g = hypot(gx, gz) || 1;
        const out = (this.velocity.x * gx + this.velocity.z * gz) / g;
        const push = max(0, -out) + (0.16 - v) * 12;
        this.velocity.x += (gx / g) * push;
        this.velocity.z += (gz / g) * push;
      }
    }
  }

  _fly(h, c) {
    const s = this.spec;
    this.rotor = clamp(this.rotor + h * (c.on ? 0.55 : -0.25), 0, 1);
    const g = this.floor(this.position.x, this.position.z, this.position.y + 1.5);
    this._ground = g;
    const high = this.position.y - g;
    const lift = this.rotor > 0.7 ? 1 : 0;
    this.turned = 0;
    if (c.on && lift && high > 0.4) {
      let d = c.heading - this.yaw;
      d = Math.atan2(sin(d), cos(d));
      this.turned = d * min(1, h * 2.6);
      this.yaw += this.turned;
    }
    const sy = sin(this.yaw);
    const cy = cos(this.yaw);
    const air = high > 0.3 ? lift : 0;
    const fx = (-sy * c.drive - cy * c.steer) * s.accel * air;
    const fz = (-cy * c.drive + sy * c.steer) * s.accel * air;
    const drag = s.accel / s.vmax;
    this.velocity.x += (fx - this.velocity.x * drag) * h;
    this.velocity.z += (fz - this.velocity.z * drag) * h;
    const climb = c.on && lift ? (c.up - c.down) * 9 : -7 * (1 - this.rotor * 0.4);
    const ceiling = this.position.y > 95 ? min(0, climb) : climb;
    this.velocity.y += (ceiling - this.velocity.y) * h * 1.8;
    if (high <= 0.02 && this.velocity.y < 0) {
      if (this.velocity.y < -7.5) this.sys.damage(this, -this.velocity.y * 28, null);
      this.velocity.set(this.velocity.x * 0.9, 0, this.velocity.z * 0.9);
      this.position.y = g;
    }
    const k = min(1, h * 3);
    const f = this.forward;
    const side = this.velocity.x * cy - this.velocity.z * sy;
    this.pitch += ((air ? -f * 0.013 : 0) - this.pitch) * k;
    this.roll += ((air ? -side * 0.016 - this.turned * 6 : 0) - this.roll) * k;
    this.throttle = this.rotor;
  }

  /** Push out of walls and lose the speed that went into them. */
  _walls(h) {
    const { hw, hl } = this.spec;
    if (this.speed < 0.02 && !this.turned) return;
    const phys = this.sys.phys;
    const n = hl > 3 ? 3 : 2;
    const sy = sin(this.yaw);
    const cy = cos(this.yaw);
    let hit = 0;
    const b = this.sys.ctx.get('world').bounds;
    for (let i = 0; i < n; i++) {
      const o = (hl - hw) * (1 - (2 * i) / (n - 1));
      const x = this.position.x - sy * o;
      const z = this.position.z - cy * o;
      const y = this.position.y + 0.75;
      const reach = hw + 0.06;
      for (let k = 0; k < RAYS; k++) {
        const a = this.yaw + (k / RAYS) * PI * 2;
        const dx = -sin(a);
        const dz = -cos(a);
        // only the side it is moving toward matters at speed
        if (this.speed > 3 && dx * this.velocity.x + dz * this.velocity.z < -0.5 * this.speed) continue;
        const r = phys.raycast(x, y, z, dx, 0, dz, reach + this.speed * h, phys.MASK.WORLD);
        if (!r.hit || r.collider || abs(r.normal.y) > 0.62) continue;
        const l = hypot(r.normal.x, r.normal.z) || 1;
        let nx = r.normal.x / l;
        let nz = r.normal.z / l;
        if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
        const into = -(this.velocity.x * nx + this.velocity.z * nz);
        const deep = reach - r.distance;
        if (deep > 0) {
          this.position.x += nx * min(deep, 0.12);
          this.position.z += nz * min(deep, 0.12);
        }
        if (into > 0) {
          this.velocity.x += nx * into * 1.15;
          this.velocity.z += nz * into * 1.15;
          hit = max(hit, into);
        }
      }
    }
    if (b) {
      this.position.x = clamp(this.position.x, b.min.x + 4, b.max.x - 4);
      this.position.z = clamp(this.position.z, b.min.z + 4, b.max.z - 4);
    }
    if (hit > 6 && this.sys.time - (this._crash ?? -9) > 0.35) {
      this._crash = this.sys.time;
      this.sys.crash(this, hit);
    }
  }

  /** Rest on the ground: height, pitch and roll from a ray under each corner. */
  _pose(k, h = 0) {
    const { hw, hl, water } = this.spec;
    const sy = sin(this.yaw);
    const cy = cos(this.yaw);
    const p = this.position;
    if (water) {
      const t = this.sys.time;
      p.y += (WATER_Y - 0.12 + sin(t * 1.7) * 0.05 - p.y) * k;
      this._ground = p.y;
      this.pitch += (this.forward * 0.012 + sin(t * 1.3) * 0.02 - this.pitch) * k * 0.4;
      this.roll += (-(this.turned ?? 0) * 14 + sin(t * 1.9) * 0.025 - this.roll) * k * 0.4;
      return;
    }
    const l = hl * 0.66;
    const w = hw * 0.8;
    const y = [];
    for (const [a, b] of [[-w, l], [w, l], [-w, -l], [w, -l]]) y.push(this.floor(p.x + cy * a - sy * b, p.z - sy * a - cy * b, p.y + 1.2));
    const mean = (y[0] + y[1] + y[2] + y[3]) / 4;
    this._ground = mean;
    if (p.y <= mean + 0.02 || k === 1) {
      const up = (mean - p.y) / max(h, 1 / 120);
      p.y += (mean - p.y) * max(k, 0.25);
      this.velocity.y = clamp(up, 0, 5) * 0.2;
    } else if (p.y - mean < 0.22 && this.velocity.y < 1.5) { // stay planted over crests
      p.y += (mean - p.y) * k;
      this.velocity.y = 0;
    }
    const f = this.forward;
    const acc = h ? clamp((f - (this._f ?? f)) / h, -12, 12) : 0;
    this._f = f;
    const pitch = Math.atan2((y[0] + y[1] - y[2] - y[3]) / 2, l * 2) + acc * 0.0045;
    const roll = Math.atan2((y[1] + y[3] - y[0] - y[2]) / 2, w * 2) + (this.turned ?? 0) * f * 0.6;
    this.pitch += (pitch - this.pitch) * k * 0.7;
    this.roll += (roll - this.roll) * k * 0.7;
  }

  sync() {
    const g = this.group;
    g.position.copy(this.position);
    g.rotation.set(this.pitch, this.yaw, this.roll);
    this.wheels.forEach((w, i) => w.rotation.set(-this.spin, i < 2 ? this.steer : 0, 0));
    g.updateMatrixWorld(true);
    _m.copy(g.matrixWorld);
    _o.set(0, this.spec.h / 2 + 0.12, 0).applyMatrix4(_m);
    _m.setPosition(_o);
    this.collider.setMatrix(_m);
  }

  dispose() {
    this.group.removeFromParent();
    this.sys.phys.removeCollider(this.collider);
    if (this.smoke) this.sys.ctx.peek('fx')?.removeSmokeSource?.(this.smoke);
  }
}
const _m = new THREE.Matrix4();

const CSS = `.ow-veh{position:absolute;left:50%;bottom:34px;transform:translateX(-50%);display:flex;gap:18px;align-items:flex-end;font-family:var(--fm,monospace);color:#eef3f6;text-shadow:0 1px 3px #000;z-index:20;pointer-events:none}
.ow-veh[hidden]{display:none}.ow-veh b{font-size:34px;line-height:1;font-family:var(--fd,sans-serif)}.ow-veh small{font-size:11px;letter-spacing:.12em;opacity:.8;display:block}
.ow-veh i{display:block;width:170px;height:5px;background:rgba(255,255,255,.2);margin:5px 0}.ow-veh i u{display:block;height:100%;background:#e9eef0;transform-origin:left}`;

export class VehicleSystem {
  static id = 'vehicles';
  static deps = ['world', 'physics', 'player', 'ai', 'avatar'];

  async init(ctx) {
    this.ctx = ctx;
    await loadVehicles();
    this.phys = ctx.get('physics');
    this.list = [];
    this.current = null;
    this.time = 0;
    this._cmd = { drive: 0, steer: 0, brake: false, up: 0, down: 0, on: false, heading: 0 };
    this._idle = { ...this._cmd };
    this.driver = { pose: 'drive', hideBody: false, vulnerable: true, shield: 1, bodyYaw: 0, fixed: (h, p) => this._fixed(h, p) };
    this._off = [ctx.events.on('modes:changed', () => this.populate(ctx.rng.fork())), ctx.events.on('player:death', () => this.leave(true)), ctx.events.on('explosion', (e) => this._blast(e)), ctx.events.on('damage:dealt', (e) => this._shot(e))];
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    this.hud = document.createElement('div');
    this.hud.className = 'ow-veh';
    this.hud.hidden = true;
    this.hud.innerHTML = '<div><b></b><small>KM/H</small></div><div><small></small><i><u></u></i><small></small></div>';
    (document.getElementById('ui') ?? document.body).appendChild(this.hud);
    this._n = { v: this.hud.querySelector('b'), name: this.hud.querySelectorAll('small')[1], bar: this.hud.querySelector('u'), keys: this.hud.querySelectorAll('small')[2] };
  }

  wheel(type) {
    return wheelGeometry(type);
  }

  /** Put the map's vehicles in place. Maps without any stay empty. */
  populate(rng) {
    this.clear();
    const spots = this.ctx.get('world').vehicleSpots ?? [];
    if (!spots.length) return;
    this.paint ??= hardMaterial();
    this.burnt ??= new THREE.MeshStandardMaterial({ color: 0x0d0c0b, roughness: 0.95 });
    this.rotorGeo ??= mainRotor();
    this.tailGeo ??= tailRotor();
    // never on a roof: slide along until the sky and the street agree
    const open = (x, z) => abs(this.phys.groundHeight(x, z, 60) - this.phys.groundHeight(x, z, 2.6)) < 0.4;
    spots.forEach(([type, x, z, yaw], i) => {
      for (let k = 0; k < 40 && !VEHICLES[type].water && ![[0, 0], [2, 0], [-2, 0], [0, 3], [0, -3]].every(([a, b]) => open(x + a, z + b)); k++) {
        x += Math.sign(x) * (k % 2) * -1.5;
        z += (k % 2 ? 0 : 1.5) * -Math.sign(z);
      }
      this.list.push(new Vehicle(this, type, x, z, yaw, i + rng.int(0, 3)));
    });
  }

  clear() {
    this.leave(true);
    for (const v of this.list) v.dispose();
    this.list.length = 0;
  }

  /** The vehicle the player could get into from `pos`. */
  near(pos) {
    if (this.current) return null;
    let best = null;
    let bd = 2.3;
    for (const v of this.list) {
      if (!v.alive || abs(v.position.y - pos.y) > 2) continue;
      const dx = pos.x - v.position.x;
      const dz = pos.z - v.position.z;
      const a = abs(dx * cos(v.yaw) - dz * sin(v.yaw)) - v.spec.hw;
      const b = abs(dx * sin(v.yaw) + dz * cos(v.yaw)) - v.spec.hl;
      const d = hypot(max(0, a), max(0, b));
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  enter(v) {
    const p = this.ctx.get('player');
    if (!v?.alive || p.driver || p.dead) return false;
    this.current = v;
    this._stamp = this.ctx.time.frame;
    p.driver = this.driver;
    this.driver.pose = v.spec.astride ? 'ride' : 'drive';
    this.driver.shield = v.spec.open ? 0.8 : 0.45;
    p.movement.yaw = v.yaw;
    p.movement.pitch = -0.12;
    this.ctx.get('avatar').rigOverride = { dist: v.spec.cam, height: v.spec.fly ? 1.6 : 0.9 };
    this.ctx.peek('audio')?.play?.('reload', v.position, { phase: 'magin', heavy: true });
    this._engine(true);
    this.hud.hidden = false;
    this._near = null;
    this.ctx.peek('ui')?.clearPrompt?.();
    this._n.name.textContent = v.spec.name;
    this._n.keys.textContent = v.spec.fly ? 'SPACE CLIMB  C DESCEND  F EXIT' : v.spec.water ? 'F EXIT' : 'SPACE HANDBRAKE  F EXIT';
    this.ctx.events.emit('vehicle:enter', { vehicle: v });
    return true;
  }

  leave(quiet = false) {
    const v = this.current;
    if (!v) return;
    this.current = null;
    const p = this.ctx.get('player');
    if (p.driver === this.driver) p.driver = null;
    this.ctx.get('avatar').rigOverride = null;
    this._engine(false);
    this.hud.hidden = true;
    // step out on whichever side has room
    const lo = new THREE.Vector3();
    const hi = new THREE.Vector3();
    let done = false;
    for (const [sx, sz] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) {
      v.at(sx * (v.spec.hw + 0.6), 0.3, sz * (v.spec.hl + 0.6), lo);
      const g = this.phys.groundHeight(lo.x, lo.z, v.position.y + 1.6);
      lo.y = (Number.isFinite(g) ? g : v.position.y) + 0.05;
      if (!this.phys.checkCapsule(_o.set(lo.x, lo.y + 0.5, lo.z), hi.set(lo.x, lo.y + 1.4, lo.z), 0.3)) continue;
      done = true;
      break;
    }
    if (!done) lo.copy(v.position).setY(v.position.y + v.spec.h + 0.1);
    if (v.spec.fly && v.position.y - v._ground > 6) lo.y = v.position.y; // bailing out
    p.movement.teleport(lo.x, lo.y, lo.z);
    if (!quiet) this.ctx.events.emit('vehicle:exit', { vehicle: v });
  }

  _fixed(h, p) {
    const v = this.current;
    const m = p.movement;
    if (!v) return;
    const i = this.ctx.input;
    const c = this._cmd;
    c.drive = (i.action('forward') ? 1 : 0) - (i.action('back') ? 1 : 0);
    c.steer = (i.action('left') ? 1 : 0) - (i.action('right') ? 1 : 0);
    c.brake = !v.spec.fly && i.down.has('Space');
    c.up = i.down.has('Space') ? 1 : 0;
    c.down = i.down.has('KeyC') || i.down.has('ControlLeft') ? 1 : 0;
    c.on = true;
    c.heading = m.yaw;
    v.step(h, c);
    if (!v.spec.fly) m.yaw += v.turned ?? 0; // the camera comes round with the car
    const s = v.spec.seat;
    v.at(s[0], s[1], s[2], _o);
    m.prevPosition.copy(m.position);
    m.position.set(_o.x, _o.y - 0.98, _o.z);
    m.velocity.copy(v.velocity);
    m.horizontalSpeed = 0;
    m.grounded = true;
    this.driver.bodyYaw = v.yaw;
    this._run(v);
  }

  /** Anyone on foot in front of a moving car. */
  _run(v) {
    if (v.speed < 4) return;
    for (const a of this.ctx.get('ai').agents) {
      if (!a.alive || a.team === 0 || this.time - (a._ranOver ?? -9) < 0.6) continue;
      if (!this._inside(v, a.position, 0.35)) continue;
      a._ranOver = this.time;
      this.ctx.events.emit('damage:dealt', { target: a, amount: v.speed * 16, headshot: false, killed: false, part: 'torso', point: a.position.clone().setY(a.position.y + 1), incident: v.velocity.clone().normalize() });
      v.velocity.multiplyScalar(0.93);
    }
  }

  _inside(v, p, pad) {
    if (p.y > v.position.y + v.spec.h || p.y < v.position.y - 1.4) return false;
    const dx = p.x - v.position.x;
    const dz = p.z - v.position.z;
    return abs(dx * cos(v.yaw) - dz * sin(v.yaw)) < v.spec.hw + pad && abs(dx * sin(v.yaw) + dz * cos(v.yaw)) < v.spec.hl + pad;
  }

  /** Bodies do not walk through parked cars. */
  _pushOut(p, pad, feet) {
    for (const v of this.list) {
      if (v === this.current || !this._inside(v, p, pad)) continue;
      const s = sin(v.yaw);
      const c = cos(v.yaw);
      const dx = p.x - v.position.x;
      const dz = p.z - v.position.z;
      const a = dx * c - dz * s;
      const b = dx * s + dz * c;
      const ox = v.spec.hw + pad - abs(a);
      const oz = v.spec.hl + pad - abs(b);
      const px = ox < oz ? ox * Math.sign(a || 1) : 0;
      const pz = ox < oz ? 0 : oz * Math.sign(b || 1);
      feet(px * c + pz * s, -px * s + pz * c);
    }
  }

  damage(v, amount, by) {
    if (!v.alive) return;
    v.health -= amount;
    v.lastBy = by;
    if (v.health <= 0) this._explode(v);
  }

  _shot(e) {
    if (!(e?.target instanceof Vehicle)) return;
    this.damage(e.target, e.amount, e.by ?? 'player');
    if (!e.target.alive) e.vehicle = true;
  }

  _blast(e) {
    if (!e?.position) return;
    const r = (e.radius ?? 6) + 1.5;
    for (const v of this.list) {
      if (!v.alive || v === e.vehicle) continue;
      const d = v.position.distanceTo(e.position);
      if (d < r) this.damage(v, (e.damage ?? 120) * 3 * (1 - d / r), e.source);
    }
  }

  crash(v, into) {
    this.damage(v, (into - 5) * 14, v.lastBy);
    if (v === this.current) this.ctx.get('player').addTrauma(min(0.8, into * 0.045));
    this.ctx.peek('audio')?.play?.('impact', v.position, { surface: 'metal', energy: 2, gain: 1.6 });
    this.ctx.events.emit('player:land', { velocity: 6, surface: 'metal', position: v.at(0, 0, -v.spec.hl, new THREE.Vector3()) });
  }

  _explode(v) {
    v.alive = false;
    v.health = 0;
    if (this.current === v) this.leave(true);
    v.body.material = this.burnt;
    for (const w of v.wheels) w.material = this.burnt;
    if (v.main) v.main.visible = v.tail.visible = false;
    v.velocity.multiplyScalar(0.3);
    const at = v.position.clone().setY(v.position.y + 0.8);
    this.ctx.events.emit('explosion', { position: at, radius: 7.5, damage: 170, source: v.lastBy === 'player' ? 'player' : undefined, vehicle: v });
    v.smoke = this.ctx.peek('fx')?.addSmokeSource?.(at, { tag: `veh${this.list.indexOf(v)}` }) ? `veh${this.list.indexOf(v)}` : null;
  }

  fixedUpdate(h) {
    for (const v of this.list) {
      if (v === this.current) continue;
      if (v.spec.water || v.speed > 0.05 || v.position.y - (v._ground ?? 0) > 0.05 || v.rotor > 0) v.step(h, this._idle);
    }
  }

  update(dt, ctx) {
    if (!this.list.length) return;
    this.time += dt;
    const p = ctx.get('player');
    const eye = ctx.camera.position;
    for (const q of this.list) {
      const d = hypot(q.position.x - eye.x, q.position.y - eye.y, q.position.z - eye.z);
      const far = q.isFar ? d > 34 : d > 40;
      if (far === q.isFar) continue;
      q.isFar = far;
      q.body.geometry = far ? q.shapes.far : q.shapes.near;
      for (const w of q.wheels) w.visible = !far;
    }
    const v = this.current;
    if (v && ctx.input.pressed('KeyF') && this._stamp !== ctx.time.frame) {
      this._stamp = ctx.time.frame;
      this.leave();
    } else if (!v && !p.driver && !p.dead) {
      const m = p.movement;
      // Battle royale has its own prompt line, shared with loot and buy stations.
      const brPrompt = ctx.peek('modes')?.match?.inv;
      const near = brPrompt ? null : this.near(p.feetPosition);
      if (near) ctx.peek('ui')?.setPrompt?.({ key: 'F', text: near.spec.name, sub: '', verb: 'to drive' });
      else if (this._near) ctx.peek('ui')?.clearPrompt?.();
      this._near = near;
      if (near && ctx.input.pressed('KeyF')) this.enter(near);
      this._pushOut(m.position, 0.32, (x, z) => { m.teleport(m.position.x + x, m.position.y, m.position.z + z); });
    }
    for (const a of ctx.get('ai').agents) {
      if (a.alive && !a.riding) this._pushOut(a.position, 0.3, (x, z) => { a.position.x += x; a.position.z += z; });
    }
    for (const o of this.list) {
      if (o.main && o.rotor > 0) {
        o.main.rotation.y += dt * 34 * o.rotor;
        o.tail.rotation.x += dt * 50 * o.rotor;
      }
      o.sync();
    }
    if (this.current) {
      const c = this.current;
      const n = String(Math.round(c.speed * 3.6));
      if (this._n.v.textContent !== n) this._n.v.textContent = n;
      this._n.bar.style.transform = `scaleX(${max(0, c.health / c.spec.hp).toFixed(3)})`;
      this._dust(c, dt);
      this._tone(c);
    }
  }

  _dust(v, dt) {
    if (v.spec.fly) {
      if (v.rotor < 0.6 || v.position.y - v._ground > 7) return;
    } else if (v.speed < 6 && v.slip < 2) return;
    this._dt = (this._dt ?? 0) - dt * (1 + v.slip * 0.4);
    if (this._dt > 0) return;
    this._dt = v.spec.fly ? 0.16 : 0.09;
    const at = v.at(0, 0, v.spec.hl * 0.8, new THREE.Vector3());
    at.y = v._ground;
    this.ctx.peek('fx')?.onLand?.({ velocity: v.spec.fly ? 9 : 3.4 + min(5, v.speed * 0.16 + v.slip * 0.4), position: at });
  }

  /* ------------------------------------------------------------ sound -- */

  _engine(on) {
    const au = this.ctx.peek('audio');
    const ac = au?.actx;
    if (!on) {
      const s = this._snd;
      this._snd = null;
      if (s) {
        s.gain.gain.setTargetAtTime(0, ac.currentTime, 0.12);
        for (const o of s.osc) o.stop(ac.currentTime + 0.8);
      }
      return;
    }
    if (!ac || !au.mixer?.buses?.foley || this._snd) return;
    const gain = ac.createGain();
    gain.gain.value = 0;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 400;
    lp.connect(gain);
    gain.connect(au.mixer.buses.foley.input);
    const osc = [['sawtooth', 1], ['square', 0.5], ['sawtooth', 1.51]].map(([type, k]) => {
      const o = ac.createOscillator();
      o.type = type;
      o.k = k;
      o.connect(lp);
      o.start();
      return o;
    });
    this._snd = { osc, gain, lp };
  }

  _tone(v) {
    const s = this._snd;
    if (!s) return;
    const t = this.ctx.peek('audio').actx.currentTime;
    const f = v.spec.fly ? 17 + v.rotor * 6 : 38 + ((v.speed * 5.2) % 62) + v.speed * 1.6; // the wrap reads as gear changes
    const load = abs(v.throttle);
    for (const o of s.osc) o.frequency.setTargetAtTime(f * o.k, t, 0.06);
    s.lp.frequency.setTargetAtTime(v.spec.fly ? 900 : 260 + load * 420 + v.speed * 22, t, 0.08);
    s.gain.gain.setTargetAtTime((v.spec.fly ? 0.2 * v.rotor : 0.09 + load * 0.08) * (this.ctx.time.scale ? 1 : 0), t, 0.08);
  }

  dispose() {
    for (const off of this._off) off?.();
    this.clear();
    this.hud.remove();
  }
}
