/**
 * Leaves, needles and grass from the atlas tools/blender/foliage.py renders.
 *
 * Trees are drawn three ways: every leaf cluster up close, a thinned version in
 * the middle distance and a picture of the tree far away. All three are
 * instanced, and each tree picks its own version on the GPU by distance.
 */
import * as THREE from 'three';
import { loadTexture } from '../core/models.js';

let _map = null;
export async function loadFoliage() {
  if (_map) return _map;
  _map = await loadTexture('foliage.webp', { srgb: true, aniso: 2 });
  _map.minFilter = THREE.LinearMipmapLinearFilter;
  _map.generateMipmaps = true;
  return _map;
}

export const WIND = { value: 0 };

/**
 * @param {{near?:number, far?:number, wind?:number, fade?:number}} o only instances whose distance lies in
 *        near..far are drawn; `fade` metres of shrinking before `far` instead of a pop;
 *        `shade` darkens the far picture by what its leaves would hide from each other
 */
export function foliageMaterial({ near = 0, far = 1e4, wind = 1, fade = 0, shade = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: _map, color: new THREE.Color(shade, shade, shade), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.78, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.fRange = { value: new THREE.Vector4(near, far, wind, fade) };
    sh.uniforms.fTime = WIND;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 leaf; varying vec4 vLeaf; uniform vec4 fRange; uniform float fTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLeaf = leaf;
        vec3 fAt = vec3( 0.0 );
        #ifdef USE_INSTANCING
          fAt = instanceMatrix[3].xyz;
        #endif
        float fD = distance( fAt, cameraPosition );
        transformed *= step( fRange.x, fD ) * ( fRange.w > 0.0 ? clamp( ( fRange.y - fD ) / fRange.w, 0.0, 1.0 ) : step( fD, fRange.y ) );
        float fH = max( position.y, 0.0 );
        float fP = fTime * 1.3 + fAt.x * 0.21 + fAt.z * 0.17;
        transformed.xz += fRange.z * ( vec2( sin( fP ), cos( fP * 0.83 ) ) * fH * fH * 0.0011
          + vec2( sin( fTime * 3.1 + position.x * 2.3 + position.y * 1.7 + fAt.x ), cos( fTime * 2.7 + position.z * 2.1 + fAt.z ) ) * min( fH, 1.5 ) * 0.014 );`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vLeaf;')
      .replace('#include <map_fragment>', `
        vec4 fT = texture2D( map, vMapUv );
        // distant mips lose their thin parts: give the coverage back
        vec2 fS = vMapUv * 2048.0; float fM = 0.5 * log2( max( dot( dFdx( fS ), dFdx( fS ) ), dot( dFdy( fS ), dFdy( fS ) ) ) + 1e-6 );
        fT.a *= 1.0 + max( fM, 0.0 ) * 0.28;
        diffuseColor.rgb *= fT.rgb * mix( vec3( 0.62, 0.72, 0.52 ), vec3( 0.80, 0.84, 0.92 ), smoothstep( 0.0, 0.10, fT.b - fT.r ) ) * vLeaf.rgb * 2.0 * vLeaf.a; diffuseColor.a = fT.a;
        #ifdef USE_INSTANCING_COLOR
          diffuseColor.rgb *= vColor;
        #endif`)
      .replace('#include <color_fragment>', '')
      // both sides of a card face the way the crown does
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;')
      // leaves are matt: without this every crown turns white against the sun
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.35; material.specularF90 = 0.06;')
      // sunlight through the leaves, seen from the far side
      .replace('#include <emissivemap_fragment>', `
        #if NUM_DIR_LIGHTS > 0
          float fBack = pow( clamp( dot( -normalize( vViewPosition ), directionalLights[ 0 ].direction ), 0.0, 1.0 ), 3.0 );
          totalEmissiveRadiance += diffuseColor.rgb * vec3( 1.05, 1.1, 0.55 ) * directionalLights[ 0 ].color * ( fBack * 0.12 + 0.015 ) * vLeaf.a;
        #endif`);
  };
  m.customProgramCacheKey = () => 'ow-foliage';
  m.name = 'ow-foliage';
  return m;
}

export function foliageGeometry(p, lod = 0) {
  const g = new THREE.BufferGeometry();
  const nrm = new Float32Array(p.count * 3);
  for (let i = 0; i < nrm.length; i++) nrm[i] = p.nrm[i] / 127;
  g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2, true));
  g.setAttribute('leaf', new THREE.BufferAttribute(p.col, 4, true));
  g.setIndex(new THREE.BufferAttribute(p.lods[lod], 1));
  g.computeBoundingSphere();
  return g;
}
