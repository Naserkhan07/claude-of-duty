import * as THREE from 'three';
import { Batch, finish, partGeometry, sharedWorldMaterial } from '../materials/world.js';
import { foliageGeometry, foliageMaterial } from '../materials/foliage.js';
import { SoldierBody, gunGeometry, operatorVariant } from '../avatar/body.js';
import { STANCES } from '../avatar/poses.js';
import { bodyGeometry, loadVehicles, wheelGeometry, VEHICLES } from '../vehicles/models.js';
import { hardMaterial } from '../materials/hard.js';

const X0 = 2400; // a yard of its own, far outside every map
const LINE = [[0, 0, 0], [-1.35, -0.75, 0.16], [1.35, -0.8, -0.16], [2.75, -1.6, -0.3]];
const MATE_GUNS = ['ak', 'lmg', 'sniper'];
const Z1 = X0 + 400; // the armoury, a room of its own
/** Set, camera position, target, lens. Lists fill the left, so the subject stands right of centre. */
const SHOTS = {
  line: ['yard', [0.62, 1.3, 8.6], [0.62, 1.22, 0], 32],
  solo: ['room', [-0.42, 1.36, 4.5], [-0.42, 1.08, 0], 32],
  shop: ['room', [-0.62, 1.36, 4.4], [-0.62, 1.10, 0], 32],
  gun: ['room', [-0.60, 1.46, 2.9], [-0.60, 1.26, 0], 32],
  wide: ['room', [-1.35, 1.5, 5.4], [-1.05, 1.32, 0], 34],
  smith: ['room', [0, 1.5, 3.3], [0, 1.42, 0], 30],
  item: ['room', [-0.62, 1.5, 4.1], [-0.62, 1.42, 0], 30],
};
const GUN_AT = [0, 1.42, 1.55]; // where the gunsmith's gun hangs
const WALL = [['rifle', 'ak', 'suppressed'], ['lmg', 'sniper', 'shotgun'], ['smg', 'pistol']];

/** Pools of light under the ceiling strips and beside the wall strips, written into the vertices. */
function lightRoom(geo) {
  const lamps = [];
  for (const x of [-3.4, 0, 3.4]) for (let z = -3.4; z < 2.6; z += 1.4) lamps.push([x, 3.9, z, 1]);
  for (let x = -0.9; x < 3.4; x += 0.7) lamps.push([x, 2.8, -4.05, 0.42]);
  for (let x = -3.8; x < -1.9; x += 0.6) lamps.push([x, 1.62, -3.9, 0.3]);
  for (const s of [-1, 1]) for (let z = -4; z < 5; z += 1.5) lamps.push([s * 6.9, 2.72, z, 0.35]);
  const { position: p, normal: n, tint } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    let v = 0.13;
    for (const [x, y, z, k] of lamps) {
      const dx = x - p.getX(i), dy = y - p.getY(i), dz = z - p.getZ(i), d = Math.hypot(dx, dy, dz) + 1e-3;
      v += (k * 0.62 * Math.max(0, (dx * n.getX(i) + dy * n.getY(i) + dz * n.getZ(i)) / d + 0.12)) / (0.5 + d * d);
    }
    tint.setW(i, tint.getW(i) * Math.min(1, v));
  }
}

/** The squad in front of a truck on a floodlit apron, drawn by the game's own renderer. */
export class LobbyStage {
  constructor(ctx) {
    this.ctx = ctx;
    this.group = null;
    this.t = 0;
    this.men = [];
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this._v = new THREE.Vector3();
    this.yaw = 0;
    this.tilt = 0;
    this.shot = 'line';
    this.bench = null; // the gun being worked on, as its own object
    this._snap = true;
  }

  _build() {
    const parts = this.ctx.get('world').parts;
    const g = (this.group = new THREE.Group());
    g.position.set(X0, 0, X0);
    const near = new Batch({ ground: 0 });
    const M = (x, z, ry = 0, y = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    const put = (id, x, z, ry = 0, tint = null, y = 0, lod = 0) => {
      const p = parts.get(id);
      if (p) near.add(p, lod, M(x, z, ry, y), tint ? { TINT: finish(['paint', tint]) } : null);
    };
    near.poly([[-190, 0, 60], [190, 0, 60], [190, 0, -190], [-190, 0, -190]], finish(['gravel', 0.8]));
    for (let i = -3; i <= 3; i++) for (let j = -5; j < 3; j++) near.box(i * 5 - 2.48, i * 5 + 2.48, -0.2, 0.03, j * 5 - 2.48, j * 5 + 2.48, finish(['concrete', 0.72 + 0.1 * ((i * i + j * 3) & 1)]), 'b');
    put('hangar', -13, -25, 0.32);
    put('container', 9.8, -13.5, 0.5, '#7d3f2a'); put('container', 10.2, -13.8, 0.62, '#44606e', 2.6); put('container', 13.5, -9.5, 0.2, '#5a6340');
    put('ctower', 27, -46, 0.3, null, 0, 1); put('watertower', -38, -58, 0, null, 0, 1); put('floodlight', 17, -30, -0.5); put('floodlight', -27, -20, 0.6);
    put('stack', 6, -92, 0, null, 0, 1); put('stack', 14, -98, 0, null, 0, 1); put('cooltower', 46, -120, 0, null, 0, 1); put('gasball', -14, -78, 0, null, 0, 1);
    for (let i = 0; i < 9; i++) put('jersey', -10.2 + i * 2.05 + (i > 3 ? 4 : 0), -8.6 - (i % 3) * 0.12, Math.PI / 2 + (i % 2) * 0.05, null, 0, 1);
    for (let i = 0; i < 16; i++) put('fence', -24 + i * 3, -38, 0, null, 0, 1);
    put('milbox', -3.3, -2.9, 0.3); put('milbox', -3.25, -2.95, 0.15, null, 0.5); put('crate_b', -4.9, -4.1, 0.4); put('crate_c', -4.5, -2.7, -0.2);
    put('barrel_rust', 5.4, -3.4); put('barrel_blue', 6.0, -3.0, 1); put('barrel_red', 5.9, -3.9, 2); put('tyres', 4.7, -4.4); put('generator', -7.4, -5.6, 0.5);
    put('sandbags', -6.3, -2.0, 0.9); put('sandbags', 7.4, -1.6, -0.8); put('hesco', 8.6, -3.4, 0.2); put('hesco', 8.9, -4.7, 0.2);
    put('mast', -24, -44, 0, null, 0, 1); put('powerpole', 20, -20, 0.4);
    const set = new THREE.Mesh(near.build(), sharedWorldMaterial());
    g.add(set);

    // the tree line that closes the yard off
    const pine = parts.get('pine');
    if (pine) {
      const rows = 74;
      const m = new THREE.InstancedMesh(foliageGeometry(pine, 1), foliageMaterial({ far: 1e4 }), rows);
      const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), mat = new THREE.Matrix4();
      const c = new THREE.Color();
      for (let i = 0; i < rows; i++) {
        const a = -1.75 + (3.5 * i) / rows;
        const r = 52 + ((i * 37) % 23);
        const s = 1.0 + ((i * 13) % 7) / 9;
        mat.compose(new THREE.Vector3(Math.sin(a) * r, -0.1, -Math.cos(a) * r - 4), q.setFromAxisAngle(up, i * 2.4), new THREE.Vector3(s, s, s));
        m.setMatrixAt(i, mat);
        m.setColorAt(i, c.setScalar(0.8 + ((i * 7) % 5) * 0.08));
      }
      m.frustumCulled = false;
      const w = new THREE.InstancedMesh(partGeometry(parts.get('pine_wood'), 1), sharedWorldMaterial(), rows);
      w.instanceMatrix = m.instanceMatrix;
      w.frustumCulled = false;
      g.add(m, w);
    }

    // the truck, three-quarter on
    loadVehicles().then(() => {
      const spec = VEHICLES.truck;
      const paint = hardMaterial();
      const t = new THREE.Group();
      t.position.set(2.3, 0.03, -5.0);
      t.rotation.y = -2.2;
      t.add(new THREE.Mesh(bodyGeometry('truck', 0).near, paint));
      for (const [x, z] of spec.wheels) {
        const w = new THREE.Mesh(wheelGeometry('truck'), paint);
        w.position.set(x, spec.r, z);
        t.add(w);
      }
      g.add(t);
    });
    this.ctx.scene.add(g);
  }

  /** The armoury: tools/blender/lobby.py, lit by hand because nothing in the game casts shadows. */
  _buildRoom() {
    const parts = this.ctx.get('world').parts;
    const g = (this.room = new THREE.Group());
    g.position.set(X0, 0, Z1);
    const b = new Batch();
    const put = (id, x, z, ry = 0) => { const p = parts.get(id); if (p) b.add(p, 0, new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z)); };
    put('armoury', 0, 0); put('gunwall', 1.15, -4.36); put('workbench', -2.9, -3.75); put('lockers', 5.2, -3.85); put('podium', 0, 0);
    put('milbox', -5.3, -3.3, 0.25); put('crate_c', -6.0, -1.9, -0.3); put('crate_b', 5.9, -1.6, 0.5);
    const geo = b.build();
    lightRoom(geo);
    g.add(new THREE.Mesh(geo, sharedWorldMaterial()));
    this.hung = [];
    WALL.forEach((row, j) => row.forEach((id, i) => {
      const m = new THREE.Mesh();
      m.rotation.y = Math.PI / 2;
      m.position.set(1.15 - 1.48 + i * 1.48, 2.26 - j * 0.6, -4.27);
      m.userData.id = id;
      this.hung.push(m);
      g.add(m);
    }));
    this.bench = new THREE.Group();
    this.bench.position.set(...GUN_AT);
    g.add(this.bench);
    this.ctx.scene.add(g);
  }

  /** Hang the full-detail model of a gun, parts and all, in front of the camera. */
  showGun(id) {
    if (!this.room) this._buildRoom();
    const e = this.ctx.get('weapons').viewmodel.weapons.get(id);
    this.gunId = id;
    if (!e || this._shown === e) return;
    this._shown = e;
    this.bench.clear();
    const inner = new THREE.Group();
    e.group.updateMatrixWorld(true);
    const inv = e.group.matrixWorld.clone().invert();
    const box = new THREE.Box3(), one = new THREE.Box3();
    for (const m of e.meshes) {
      const c = new THREE.Mesh(m.geometry, m.material);
      c.matrixAutoUpdate = false;
      c.matrix.multiplyMatrices(inv, m.matrixWorld);
      c.renderOrder = m.renderOrder;
      m.geometry.computeBoundingBox();
      box.union(one.copy(m.geometry.boundingBox).applyMatrix4(c.matrix));
      inner.add(c);
    }
    const size = box.getSize(new THREE.Vector3());
    const k = Math.min(1.25, 0.86 / size.z, 0.42 / size.y);
    inner.scale.setScalar(k);
    inner.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-k);
    this.bench.add(inner);
  }

  _hang() {
    for (const m of this.hung ?? []) {
      const gun = gunGeometry(this.ctx.get('weapons'), m.userData.id);
      if (!gun || m.geometry === gun.geometry) continue;
      m.geometry = gun.geometry;
      m.material = gun.plain;
    }
  }

  _man(i, variant, stance, gun) {
    let o = this.men[i];
    const fresh = !o;
    if (!o) {
      o = this.men[i] = { B: new SoldierBody(this.ctx, variant), t: i * 1.9, aim: new THREE.Vector3() };
    }
    o.B.setVariant(variant);
    o.B.stance = STANCES[stance];
    o.gun = gun;
    if (fresh) o.lead = i * 1.7; // nobody breathes in step
    return o;
  }

  /** @param {{operator:string, outfit:string, gun:string, squad:string[]}} s */
  dress(s) {
    if (!this.group) this._build();
    if (!this.room) this._buildRoom();
    this.state = s;
    this._man(0, operatorVariant(s.operator, s.outfit), this.stance ?? 'ready', s.gun);
    s.squad.forEach((id, i) => this._man(i + 1, operatorVariant(id, 'base'), 'ready', MATE_GUNS[i]));
    if (this._set === 'room') this._hang();
    if (this.gunId) this.showGun(this.gunId);
  }

  setShot(name, stance = 'ready') {
    this.shot = SHOTS[name] ? name : 'line';
    this.stance = stance;
    this.yaw = this.tilt = 0;
    this._enter(SHOTS[this.shot][0]);
    if (this.men[0]) this.men[0].B.stance = STANCES[stance];
  }

  emote(id) { this.men[0]?.B.playEmote(id); }

  /** Dragging turns whatever is on show. */
  turn(dx, dy) {
    this.yaw += dx * 0.008;
    this.tilt = Math.max(-0.7, Math.min(0.7, this.tilt + dy * 0.006));
  }

  _enter(set) {
    if (this._set === set) return;
    this._set = set;
    this._snap = true;
    if (!this.group) return;
    this.group.visible = set === 'yard';
    this.room.visible = set === 'room';
    if (set === 'room') this._hang();
    this._light(set === 'room');
  }

  /** The room has its own key light and a darker exposure; the sun gets its place back afterwards. */
  _light(on) {
    const sun = this.ctx.peek('sky')?.sunLight;
    const render = this.ctx.peek('render');
    if (!sun || !!this._sun === on) return;
    if (on) {
      this._sun = { p: sun.position.clone(), t: sun.target.position.clone(), c: sun.color.clone(), bias: render.settings.exposureBias, env: this.ctx.scene.environmentIntensity };
      render.settings.exposureBias = this._sun.bias + 1.1;
    } else {
      sun.position.copy(this._sun.p);
      sun.target.position.copy(this._sun.t);
      sun.color.copy(this._sun.c);
      render.settings.exposureBias = this._sun.bias;
      this.ctx.scene.environmentIntensity = this._sun.env;
      this._sun = null;
    }
  }

  show(on) {
    if (!this.group) return;
    const set = SHOTS[this.shot][0];
    this.group.visible = on && set === 'yard';
    this.room.visible = on && set === 'room';
    if (on && set === 'room') this._hang();
    this._set = on ? set : null;
    this._light(on && set === 'room');
    const grass = this.ctx.peek('world')?.tufts?.root; // it follows the camera, even onto concrete
    if (grass) grass.visible = !on;
    for (const o of this.men) o.B.visible = on;
    this._snap = true;
    if (!on) { this.bench?.clear(); this._shown = null; }
  }

  update(dt) {
    if (!this.group) return;
    this.t += dt;
    const room = this._set === 'room', zz = room ? Z1 : X0, floor = room ? 0.076 : 0.03;
    const smith = this.shot === 'smith' || this.shot === 'item';
    this.men.forEach((o, i) => {
      const [x, z, ry] = LINE[i];
      o.B.visible = !!this._set && !smith && this.shot !== 'wide' && (i === 0 || this.shot === 'line');
      if (!o.B.visible) return;
      const yaw = Math.PI + ry + (i ? 0 : this.yaw) + (this.shot === 'line' ? 0 : 0.28);
      const wx = X0 + x, wz = zz + z;
      o.aim.set(wx - Math.sin(yaw) * 20, 1.4, wz - Math.cos(yaw) * 20);
      o.B.setWeapon(o.gun, i === 0); // the finish is the player's own
      o.B.update(dt, { x: wx, y: floor, z: wz, yaw, speed: 0, stance: 'stand', sliding: false, airborne: false, air: null, aim: o.aim, aimWeight: 0, reloading: false });
      if (o.lead) { o.B._stateT += o.lead; o.lead = 0; }
    });
    if (this.bench) {
      this.bench.visible = smith;
      for (const m of this.hung) m.visible = !smith; // one gun to look at
      this.bench.rotation.set(0, 0, 0);
      this.bench.rotateX(this.tilt);
      this.bench.rotateY(Math.PI / 2 + 0.22 + this.yaw + Math.sin(this.t * 0.4) * 0.03);
    }
    const [, p, l, fov] = SHOTS[this.shot];
    const k = this._snap ? 1 : 1 - Math.exp(-dt * 5);
    this._snap = false;
    this.pos.lerp(this._v.set(p[0] + Math.sin(this.t * 0.25) * 0.06, p[1] + Math.sin(this.t * 0.31) * 0.02, p[2]), k);
    this.look.lerp(this._v.set(...l), k);
    this.fov = fov;
  }

  /** Called by the renderer just before it draws. */
  place(camera) {
    const z = this._set === 'room' ? Z1 : X0;
    camera.position.set(X0 + this.pos.x, this.pos.y, z + this.pos.z);
    camera.up.set(0, 1, 0);
    camera.lookAt(X0 + this.look.x, this.look.y, z + this.look.z);
    if (this._sun) {
      const sun = this.ctx.get('sky').sunLight;
      sun.target.position.set(X0, 1, Z1);
      sun.position.set(X0 - 42, 62, Z1 + 58);
      sun.target.updateMatrixWorld();
      sun.updateMatrixWorld();
      sun.color.setRGB(1, 0.95, 0.88);
      sun.intensity = 2.4;
      this.ctx.scene.environmentIntensity = 0.5;
    }
    // keep the line-up in frame on narrow screens
    camera.fov = 2 * Math.atan(Math.tan((this.fov * Math.PI) / 360) * Math.max(1, 1.7 / camera.aspect)) * (180 / Math.PI);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    this.ctx.viewScene.visible = false;
  }

  /** Where a man's name goes, in 0..1 screen space. */
  label(i, camera, out) {
    const [x, z] = LINE[i];
    return out.set(X0 + x, 2.0, X0 + z).project(camera);
  }

  dispose() {
    this._light(false);
    this.group?.removeFromParent();
    this.room?.removeFromParent();
    for (const o of this.men) o.B.dispose();
  }
}

/** Side-on pictures of the guns for the menu cards, drawn once each. */
export class GunShots {
  constructor(ctx, geometry) {
    this.ctx = ctx;
    this.geometry = geometry;
    this.done = new Map();
  }

  get(id) {
    const gun = this.geometry(this.ctx.peek('weapons'), id);
    if (!gun) return '';
    const key = `${id}:${gun.build}`;
    if (this.done.has(key)) return this.done.get(key);
    const W = 384, H = 160;
    const r = this.ctx.peek('render').renderer;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x3c444c, 2.1));
    const lamp = new THREE.DirectionalLight(0xffffff, 4);
    lamp.position.set(3, 4, -1);
    scene.add(lamp);
    const mats = [gun.plain ?? []].flat().map((m) => new THREE.MeshStandardMaterial({ map: m.map ?? null, normalMap: m.normalMap ?? null, vertexColors: true, roughness: 0.55, metalness: 0.15 }));
    const mesh = new THREE.Mesh(gun.geometry, mats);
    scene.add(mesh);
    gun.geometry.computeBoundingBox();
    const b = gun.geometry.boundingBox, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    const hw = Math.max(s.z / 2, (s.y / 2) * (W / H)) * 1.06, hh = hw * (H / W);
    const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 0.01, 10);
    cam.position.set(c.x + 3, c.y, c.z);
    cam.lookAt(c);
    const rt = new THREE.WebGLRenderTarget(W, H, { colorSpace: THREE.SRGBColorSpace, samples: 4 });
    const old = { rt: r.getRenderTarget(), a: r.getClearAlpha(), c: r.getClearColor(new THREE.Color()), tm: r.toneMapping };
    r.setRenderTarget(rt);
    r.setClearColor(0, 0);
    r.clear();
    r.render(scene, cam);
    const px = new Uint8Array(W * H * 4);
    r.readRenderTargetPixels(rt, 0, 0, W, H, px);
    r.setRenderTarget(old.rt);
    r.setClearColor(old.c, old.a);
    r.toneMapping = old.tm;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), im = g.createImageData(W, H);
    const enc = (v) => 255 * Math.min(1, (v / 255) ** 0.4545 * 1.05);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = ((H - 1 - y) * W + x) * 4, o = (y * W + x) * 4;
      for (let q = 0; q < 3; q++) im.data[o + q] = enc(px[i + q]);
      im.data[o + 3] = px[i + 3];
    }
    g.putImageData(im, 0, 0);
    rt.dispose();
    for (const m of mats) m.dispose();
    const url = cv.toDataURL();
    this.done.set(key, url);
    return url;
  }
}
