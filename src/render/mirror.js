/**
 * Planar reflections for lakes, ice and puddles. The world is drawn once more
 * from below the surface, small and with the distant models only, and not every
 * frame: the ground samples it with the matrix it was drawn with, so a skipped
 * frame does not swim.
 */
import * as THREE from 'three';
import { MIRROR } from '../materials/world.js';
import { LAKES, WATER_Y } from '../world/terrain.js';

export const MIRROR_LAYER = 3;
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Vector4(), _pl = new THREE.Vector4();
const _plane = new THREE.Plane(), _m = new THREE.Matrix4(), _sph = new THREE.Sphere();

export class Mirror {
  /** @param {{scale:number, every:number, reach:number}} o */
  constructor({ scale = 0.35, every = 3, reach = 110 } = {}) {
    Object.assign(this, { scale, every, reach });
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: false });
    this.cam = new THREE.PerspectiveCamera();
    this.cam.matrixAutoUpdate = false;
    this.cam.layers.set(MIRROR_LAYER);
    this.frustum = new THREE.Frustum();
    this.seen = [];
    this.key = null;
    this.tick = 0;
  }

  resize(w, h) {
    this.rt.setSize(Math.max(16, Math.round(w * this.scale)), Math.max(16, Math.round(h * this.scale)));
  }

  /** Height of the surface worth reflecting from here, or null. */
  _pick(camera, world) {
    this.frustum.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let best = null, bd = 150;
    if (world.water) for (const l of LAKES) {
      const d = Math.hypot(_p.x - l.x, _p.z - l.z) - Math.max(l.rx, l.rz);
      if (d < bd && this.frustum.intersectsSphere(_sph.set(_d.set(l.x, 0, l.z), Math.max(l.rx, l.rz) * 1.15))) { bd = d; best = l.frozen ? 0.03 : WATER_Y; }
    }
    if (best !== null && _p.y > best + 0.05 && _p.y < 90) return best;
    camera.getWorldDirection(_d);
    if (_p.y > 0.2 && _p.y < 9 && _d.y < 0.5 && Math.abs(world.groundHeight(_p.x, _p.z)) < 0.4) return 0;
    return null;
  }

  render(renderer, scene, camera, world) {
    _p.setFromMatrixPosition(camera.matrixWorld);
    const batches = world?.A?._occMeshes;
    const y = batches ? this._pick(camera, world) : null;
    if (y === null) { MIRROR.info.value.w = 0; this.key = null; return; }
    if (this.key === y && ++this.tick % this.every) return;
    this.key = y;

    // the eye under the floor, looking up at the same things
    const c = this.cam;
    c.matrixWorld.extractRotation(camera.matrixWorld);
    _d.set(0, 0, -1).applyMatrix4(c.matrixWorld);
    const look = _d.clone().add(_p); look.y = 2 * y - look.y;
    c.up.set(0, 1, 0).applyMatrix4(c.matrixWorld); c.up.y *= -1;
    c.position.set(_p.x, 2 * y - _p.y, _p.z);
    c.lookAt(look);
    c.updateMatrix();
    c.matrixWorld.copy(c.matrix);
    c.matrixWorldInverse.copy(c.matrix).invert();
    c.projectionMatrix.copy(camera.projectionMatrix);
    // a little wider than the view, so turning does not outrun the last drawing
    c.projectionMatrix.elements[0] *= 0.88;
    c.projectionMatrix.elements[5] *= 0.88;
    MIRROR.vp.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(MIRROR.vp.value);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); // the sky wants the plain one
    // cut everything below the surface: lean the near plane onto it
    _plane.set(_d.set(0, 1, 0), -y - 0.01).applyMatrix4(c.matrixWorldInverse);
    _pl.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const e = c.projectionMatrix.elements;
    _q.set((Math.sign(_pl.x) + e[8]) / e[0], (Math.sign(_pl.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    _pl.multiplyScalar(2 / _pl.dot(_q));
    e[2] = _pl.x; e[6] = _pl.y; e[10] = _pl.z + 1; e[14] = _pl.w;

    const seen = this.seen;
    for (let i = 0; i < batches.length; i++) {
      const m = batches[i], ud = m.userData;
      seen[i] = m.visible;
      const v = !ud.owNear && m.name !== 'decals' && ud.owWorldBox.distanceToPoint(_p) < this.reach && this.frustum.intersectsBox(ud.owWorldBox);
      m.visible = v;
      if (v) m.layers.enable(MIRROR_LAYER);
    }
    for (const o of world.A.meshes) if (o.userData.owAlways) o.layers.enable(MIRROR_LAYER);
    scene.getObjectByName('sky-dome')?.layers.enable(MIRROR_LAYER);
    MIRROR.map.value = null; // the hills are ground too, and must not read what they are drawn into
    renderer.setRenderTarget(this.rt);
    renderer.clear(true, true, false);
    renderer.render(scene, c);
    for (let i = 0; i < batches.length; i++) batches[i].visible = seen[i];
    MIRROR.map.value = this.rt.texture;
    MIRROR.info.value.set(0, 0, y, 1);
  }

  dispose() { this.rt.dispose(); MIRROR.map.value = null; MIRROR.info.value.w = 0; }
}
