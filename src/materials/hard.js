/**
 * One material for every Blender-made hard-surface model (tools/blender/hard.py).
 *
 * The model carries its own surface per vertex: colour with baked shade, paint
 * mask in the colour's alpha, roughness and metalness in the uv slot. Dust, grain
 * and paint chips come from one small tiling noise sampled in object space.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const N = 128;
let _noise = null;
function noise() {
  if (_noise) return _noise;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const layer = (cells) => {
    const g = Float32Array.from({ length: cells * cells }, rnd);
    return (x, y) => {
      const u = (x / N) * cells, v = (y / N) * cells, i = u | 0, j = v | 0;
      const s = (t) => t * t * (3 - 2 * t), a = s(u - i), b = s(v - j);
      const q = (m, n) => g[(m % cells) + (n % cells) * cells];
      return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
    };
  };
  const L = [4, 8, 16, 32, 64].map(layer);
  const px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    px[i] = 255 * (L[0](x, y) * 0.5 + L[1](x, y) * 0.3 + L[2](x, y) * 0.2); // stains
    px[i + 1] = 255 * (L[4](x, y) * 0.55 + rnd() * 0.45); // grain
    px[i + 2] = 255 * (L[2](x, y) * 0.45 + L[3](x, y) * 0.35 + L[4](x, y) * 0.2); // chips
    px[i + 3] = 255;
  }
  _noise = new THREE.DataTexture(px, N, N);
  _noise.wrapS = _noise.wrapT = THREE.RepeatWrapping;
  _noise.magFilter = THREE.LinearFilter;
  _noise.minFilter = THREE.LinearMipmapLinearFilter;
  _noise.generateMipmaps = true;
  _noise.anisotropy = 4;
  _noise.needsUpdate = true;
  return _noise;
}

/** @param {{dust?:number[], mud?:number, height?:number, scale?:number}} o dust colour (linear), how much, how high it climbs (0 = an even film); noise repeats per metre; grain: cast and moulded texture for things seen from arm's length */
export function hardMaterial({ dust = [0.23, 0.18, 0.12], mud = 0.7, height = 1.1, scale = 1, grain = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.hNoise = { value: noise() };
    sh.uniforms.hDust = { value: new THREE.Vector4(...dust, mud) };
    sh.uniforms.hHigh = { value: height };
    sh.uniforms.hScale = { value: scale };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 surf; varying vec2 vSurf; varying vec3 vObj; varying vec3 vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf; vObj = position; vObjN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vSurf; varying vec3 vObj; varying vec3 vObjN; uniform sampler2D hNoise; uniform vec4 hDust; uniform float hHigh; uniform float hScale; ${grain ? 'uniform mat3 normalMatrix;' : ''} float hRough; float hMetal;`)
      .replace('#include <color_fragment>', `
        vec3 hA = abs(vObjN);
        vec2 hUv = hA.x > max(hA.y, hA.z) ? vObj.zy : hA.y > hA.z ? vObj.xz : vObj.xy;
        vec3 hBig = texture2D(hNoise, hUv * 0.55 * hScale).rgb, hFine = texture2D(hNoise, hUv * 3.1 * hScale).rgb;
        diffuseColor.rgb *= vColor.rgb;
        hRough = vSurf.x; hMetal = vSurf.y;
        float hSkin = smoothstep(0.08, 0.3, vSurf.x); // glass and lamps stay clean
        diffuseColor.rgb *= 1.0 + hSkin * ((hBig.r - 0.5) * 0.34 + (hFine.g - 0.5) * 0.16);
        float hChip = vColor.a * smoothstep(0.66, 0.70, hFine.b * 0.6 + hBig.b * 0.4 + (1.0 - vObjN.y * 0.15) * 0.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.07, 0.065), hChip * 0.8);
        float hD = hDust.w * hSkin * clamp((hHigh > 0.1 ? smoothstep(hHigh, 0.1, vObj.y) : 0.12) * (0.35 + hBig.r * 0.9) + max(vObjN.y, 0.0) * hBig.r * 0.28, 0.0, 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, hDust.rgb * (0.7 + hFine.g * 0.6), hD);
        hRough = mix(clamp(hRough + (hFine.g - 0.5) * 0.22 * hSkin + (hBig.r - 0.5) * 0.2 * hSkin, 0.03, 1.0), 0.95, max(hD, hChip * 0.4));
        hMetal *= 1.0 - hD;`)
      .replace('#include <normal_fragment_maps>', !grain ? '#include <normal_fragment_maps>' : `#include <normal_fragment_maps>
        { // moulded plastic is pebbled, blasted metal finer; both fade out before they would shimmer
          vec2 gU = hUv * hScale * 2.6; float gE = 1.0 / 256.0, gSee = 1.0 - smoothstep(0.004, 0.011, max(fwidth(gU.x), fwidth(gU.y)));
          if (gSee > 0.01) {
            float g0 = texture2D(hNoise, gU).g; vec2 gD = vec2(texture2D(hNoise, gU + vec2(gE, 0.0)).g, texture2D(hNoise, gU + vec2(0.0, gE)).g) - g0;
            vec3 gO = hA.x > max(hA.y, hA.z) ? vec3(0.0, gD.y, gD.x) : hA.y > hA.z ? vec3(gD.x, 0.0, gD.y) : vec3(gD, 0.0);
            normal = normalize(normal - normalMatrix * gO * gSee * hSkin * (vSurf.y < 0.3 && vSurf.x > 0.6 ? 0.8 : 0.22));
          }
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = hMetal;');
  };
  m.customProgramCacheKey = () => `ow-hard${grain ? '-grain' : ''}`;
  m.name = 'ow-hard';
  return m;
}

/** Geometry of one pack part. `paint` is the body colour (hex). */
export function hardGeometry(p, lod = 0, paint = 0xffffff) {
  const g = new THREE.BufferGeometry();
  const c = new THREE.Color(paint);
  const rgb = [c.r, c.g, c.b];
  const col = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const w = p.col[i * 4 + 3] / 255;
    for (let k = 0; k < 3; k++) col[i * 4 + k] = (p.col[i * 4 + k] / 255) ** 2 * 2 * (1 + (rgb[k] - 1) * w);
    col[i * 4 + 3] = w;
  }
  const nrm = new Float32Array(p.count * 3);
  for (let i = 0; i < nrm.length; i++) nrm[i] = p.nrm[i] / 127;
  const surf = new Float32Array(p.count * 2);
  for (let i = 0; i < surf.length; i++) surf[i] = p.uv[i] / 65535;
  g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  g.setAttribute('surf', new THREE.BufferAttribute(surf, 2));
  g.setIndex(new THREE.BufferAttribute(p.lods[lod], 1));
  return g;
}

export const hardMerge = (list) => mergeGeometries(list, false);
