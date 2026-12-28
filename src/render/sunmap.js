/**
 * Which ground is indoors, for a world that does not move: the roofs are drawn
 * once from straight above when the level loads.
 */
import * as THREE from 'three';

const _v = new THREE.Vector3();
const _box = new THREE.Box3();

function depthTarget(size) {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true, format: THREE.RedFormat, type: THREE.UnsignedByteType });
  rt.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
  rt.depthTexture.compareFunction = THREE.LessEqualCompare;
  rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.LinearFilter;
  return rt;
}

export class SunMap {
  constructor(renderer) {
    this.renderer = renderer;
    this.top = depthTarget(8);
    this.uniforms = {
      owTopMap: { value: this.top.depthTexture },
      owTopMat: { value: new THREE.Matrix4() },
      owSunInfo: { value: new THREE.Vector4() }, // x on
    };
    this.solid = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
    this.camera = new THREE.OrthographicCamera();
  }

  /**
   * @param {THREE.Object3D} root the level; meshes with `userData.owRoof` count
   * @param {THREE.Box3} bounds the playable area
   */
  bake(root, bounds) {
    const span = Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z);
    this._draw('top', root, bounds, _v.set(0, 1, 0), span > 220 ? 2048 : 1024, this.uniforms.owTopMat.value);
    this.uniforms.owSunInfo.value.x = 1;
  }

  _draw(name, root, bounds, dir, size, matrix) {
    let rt = this[name];
    if (rt.width !== size) {
      rt.depthTexture.dispose();
      rt.dispose();
      rt = this[name] = depthTarget(size);
      this.uniforms.owTopMap.value = rt.depthTexture;
    }
    const cam = this.camera;
    const d = dir.clone();
    const centre = bounds.getCenter(new THREE.Vector3());
    cam.up.set(0, Math.abs(d.y) > 0.98 ? 0 : 1, Math.abs(d.y) > 0.98 ? -1 : 0);
    cam.position.copy(centre).addScaledVector(d, 400);
    cam.lookAt(centre);
    cam.updateMatrixWorld(true);
    _box.makeEmpty();
    for (let i = 0; i < 8; i++) {
      _v.set(i & 1 ? bounds.max.x : bounds.min.x, i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z).applyMatrix4(cam.matrixWorldInverse);
      _box.expandByPoint(_v);
    }
    cam.left = _box.min.x; cam.right = _box.max.x; cam.bottom = _box.min.y; cam.top = _box.max.y;
    cam.near = -_box.max.z - 120; cam.far = -_box.min.z + 5;
    cam.updateProjectionMatrix();

    // only roofs, whatever the culling last hid
    const back = [];
    root.traverse((o) => {
      if (!o.isMesh) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      const skip = !m || !o.userData.owRoof;
      back.push([o, o.visible, o.material, o.count]);
      o.visible = !skip;
      if (o.isInstancedMesh && o.userData.owCount) o.count = o.userData.owCount;
      o.material = m?.userData.owDepth ?? this.solid;
    });
    const scene = new THREE.Scene();
    scene.matrixWorldAutoUpdate = false;
    scene.children = [root];
    const r = this.renderer;
    const auto = r.autoClear;
    r.autoClear = true;
    r.setRenderTarget(rt);
    r.render(scene, cam);
    r.setRenderTarget(null);
    r.autoClear = auto;
    scene.children = [];
    for (const [o, vis, mat, n] of back) { o.visible = vis; o.material = mat; if (o.isInstancedMesh) o.count = n; }
    // clip space to texture space
    matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  }

  dispose() {
    this.top.dispose();
    this.solid.dispose();
  }
}

/**
 * There are no cast shadows. What stays is one lookup that knows whether a point
 * is under a building's roof, so rooms are not lit like the street outside.
 */
export const SUNMAP_GLSL = () => /* glsl */ `
uniform highp sampler2DShadow owTopMap;
uniform mat4 owTopMat;
uniform vec4 owSunInfo;

/** 1 in the open, 0 inside a building. */
float owSkySeen( vec3 worldPos, vec3 wN ) {
  if ( owSunInfo.x < 0.5 ) return 1.0;
  vec3 p = worldPos + wN * 0.45;
  vec3 c = ( owTopMat * vec4( p.x, p.y + 0.3, p.z, 1.0 ) ).xyz;
  return texture( owTopMap, vec3( c.xy, min( c.z, 0.9999 ) ) );
}
`;
