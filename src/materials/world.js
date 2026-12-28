/**
 * One PBR material for the whole built world.
 *
 * tools/blender/surfaces.py bakes 24 seamless surfaces into sheets; here they
 * become two texture arrays (colour + roughness, normal + shade + metal), and
 * every vertex names the layer it wants. So a building with brick, steel, glass
 * and lamps is one mesh and one draw call, and instanced props share the shader.
 */
import * as THREE from 'three';
import { loadPack, loadTexture } from '../core/models.js';

export const LAYERS = 'stucco stucco_worn brick concrete precast block corrugated paint rust steel roofing rooftile planks asphalt pavers tiles grass dirt rock snow gravel tread canvas bark glass matte gloss lamp leaf glassin WALL TRIM INNER TINT'.split(' ');
export const LAYER = Object.fromEntries(LAYERS.map((n, i) => [n, i]));
/** Metres one tile covers. */
const SIZE = [2.4, 2.4, 1.92, 3, 3, 1.6, 1.2, 1.6, 1.6, 1.6, 3, 1.6, 1.6, 3, 2, 1.2, 3, 3, 4, 4, 2, 0.8, 0.9, 1];
const N = 24;
const PX = 512;

let _ready = null;
let _tex = null;

/** Load the surface sheets once. Must resolve before a world is built. */
export function loadWorldSurfaces() {
  return (_ready ??= (async () => {
    const [base, nrm, orm] = await Promise.all(['world_base.webp', 'world_nrm.webp', 'world_orm.webp'].map((n) => loadTexture(n)));
    const cv = new OffscreenCanvas(PX, PX);
    const g = cv.getContext('2d', { willReadFrequently: true });
    const read = (t, i) => {
      g.clearRect(0, 0, PX, PX);
      const w = t.image.width / 6;
      g.drawImage(t.image, (i % 6) * w, Math.floor(i / 6) * w, w, w, 0, 0, PX, PX);
      return g.getImageData(0, 0, PX, PX).data;
    };
    const A = new Uint8Array(PX * PX * 4 * N);
    const B = new Uint8Array(PX * PX * 4 * N);
    for (let i = 0; i < N; i++) {
      const o = i * PX * PX * 4;
      const c = read(base, i);
      A.set(c, o);
      const n = read(nrm, i);
      B.set(n, o);
      const m = read(orm, i);
      for (let k = 0; k < PX * PX * 4; k += 4) {
        A[o + k + 3] = m[k];
        B[o + k + 3] = m[k + 1];
      }
      if (i % 4 === 3) await new Promise((r) => setTimeout(r));
    }
    for (const t of [base, nrm, orm]) t.image.close?.();
    const make = (data, srgb) => {
      const t = new THREE.DataArrayTexture(data, PX, PX, N);
      t.format = THREE.RGBAFormat;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
      t.anisotropy = 4;
      t.needsUpdate = true;
      return t;
    };
    _tex = { a: make(A, true), b: make(B, false) };
    return _tex;
  })());
}

/** Soft tiling noise, for the variation that keeps tiles from reading as tiles. */
let _noise = null;
export function macroNoise() {
  if (_noise) return _noise;
  const n = 128;
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const layer = (c) => {
    const g = Float32Array.from({ length: c * c }, rnd);
    const s = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const u = (x / n) * c, v = (y / n) * c, i = u | 0, j = v | 0, a = s(u - i), b = s(v - j);
      const q = (p, r) => g[(p % c) + (r % c) * c];
      return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
    };
  };
  const L = [4, 9, 20, 41].map(layer);
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4;
    px[i] = 255 * (L[0](x, y) * 0.5 + L[1](x, y) * 0.3 + L[2](x, y) * 0.2);
    px[i + 1] = 255 * (L[1](y, x) * 0.5 + L[2](y, x) * 0.3 + L[3](y, x) * 0.2);
    px[i + 2] = 255 * (L[3](x, y) * 0.6 + L[2](y, x) * 0.4);
    px[i + 3] = 255;
  }
  _noise = new THREE.DataTexture(px, n, n);
  _noise.wrapS = _noise.wrapT = THREE.RepeatWrapping;
  _noise.magFilter = THREE.LinearFilter;
  _noise.minFilter = THREE.LinearMipmapLinearFilter;
  _noise.generateMipmaps = true;
  _noise.needsUpdate = true;
  return _noise;
}

const uniforms = (sh) => {
  sh.uniforms.wMapA = { value: _tex.a };
  sh.uniforms.wMapB = { value: _tex.b };
  sh.uniforms.wNoise = { value: macroNoise() };
};
const FRAME = /* glsl */ `
  // tangent frame from screen derivatives, so meshes carry no tangents
  vec3 wBend( vec3 n, vec2 uv, vec2 t ) {
    vec3 q0 = dFdx( vViewPosition ), q1 = dFdy( vViewPosition );
    vec2 s0 = dFdx( uv ), s1 = dFdy( uv );
    vec3 a = cross( q1, n ), b = cross( n, q0 );
    vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
    float d = max( dot( T, T ), dot( B, B ) );
    return d < 1e-12 ? n : normalize( n + ( T * -t.x + B * -t.y ) * inversesqrt( d ) );
  }`;

export function worldMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  m.onBeforeCompile = (sh) => {
    uniforms(sh);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 tint; attribute vec2 surf; attribute vec2 wuv;
        varying vec4 vTint; flat varying vec2 vSurf; varying vec2 vWuv; varying vec3 vWp;
        const float wSize[24] = float[24](${SIZE.map((v) => v.toFixed(2)).join(',')});`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTint = vec4( tint.rgb * tint.rgb * 2.0, tint.a ); vSurf = surf;
        vWuv = wuv / wSize[ int( min( surf.x, 23.0 ) ) ];
        vec4 wPos = vec4( position, 1.0 );
        #ifdef USE_INSTANCING
          wPos = instanceMatrix * wPos;
        #endif
        vWp = ( modelMatrix * wPos ).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray wMapA; uniform sampler2DArray wMapB; uniform sampler2D wNoise;
        varying vec4 vTint; flat varying vec2 vSurf; varying vec2 vWuv; varying vec3 vWp;
        float wRough; float wMetal; vec2 wN; vec3 wGlow;`)
      .replace('void main() {', `${FRAME}\nvoid main() {`)
      .replace('#include <color_fragment>', `
        vec3 wAt = vec3( vWuv.x, -vWuv.y, min( vSurf.x, 23.0 ) );
        vec4 wA = texture( wMapA, wAt ), wB = texture( wMapB, wAt );
        vec3 wBig = texture2D( wNoise, ( vWp.xz + vWp.yy * vec2( 0.7, 0.4 ) ) * 0.045 ).rgb;
        vec3 wCol = vTint.rgb;
        #ifdef USE_INSTANCING_COLOR
          wCol *= mix( vec3( 1.0 ), vColor, vSurf.y );
        #endif
        wGlow = vec3( 0.0 ); wN = vec2( 0.0 );
        // wear comes in big patches with clean stretches between, so the tile never shows
        float wOld = smoothstep( 0.46, 0.60, wBig.r * 0.62 + wBig.b * 0.38 );
        if ( vSurf.x > 0.5 && vSurf.x < 1.5 ) {
          vec3 wAt0 = vec3( wAt.xy, 0.0 );
          wA = mix( texture( wMapA, wAt0 ), wA, wOld ); wB = mix( texture( wMapB, wAt0 ), wB, wOld );
        } else if ( vSurf.x > 5.5 && vSurf.x < 7.5 ) {
          wA = mix( textureLod( wMapA, wAt, 7.0 ) * vec4( vec3( 1.12 ), 0.9 ), wA, wOld * 0.8 + 0.12 );
        }
        if ( vSurf.x < 23.5 ) {
          wCol *= wA.rgb * ( 0.74 + 0.52 * wBig.r ) * mix( 1.0, wB.b, 0.7 );
          wRough = clamp( wA.a + ( wBig.g - 0.5 ) * 0.25, 0.05, 1.0 );
          wMetal = wB.a;
          wN = wB.rg * 2.0 - 1.0;
        } else if ( vSurf.x < 24.5 ) { // window glass seen from the street
          wCol = mix( vec3( 0.30, 0.35, 0.37 ), vec3( 0.16, 0.14, 0.11 ), wBig.g * 0.6 );
          wRough = 0.05 + wBig.b * 0.09; wMetal = 0.72;
          wN = ( wBig.rg - 0.5 ) * 0.02;
        } else if ( vSurf.x < 25.5 ) { wRough = 0.88; wMetal = 0.0; }
        else if ( vSurf.x < 26.5 ) { wRough = 0.2; wMetal = 0.9; }
        else if ( vSurf.x < 27.5 ) { wRough = 0.3; wMetal = 0.0; wGlow = wCol * 1.4; }
        else if ( vSurf.x < 28.5 ) { wRough = 0.8; wMetal = 0.0; }
        else { // the same panes from indoors: bright, dirty daylight
          wGlow = vec3( 0.62, 0.72, 0.80 ) * ( 0.35 + 0.75 * wBig.g ) * ( 0.7 + 0.5 * wBig.b ); wCol = vec3( 0.05 ); wRough = 0.4; wMetal = 0.0;
        }
        diffuseColor.rgb = wCol * vTint.a;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = wRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = wMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = wBend( normal, vWuv, wN );')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += wGlow;');
  };
  m.customProgramCacheKey = () => 'ow-world';
  m.name = 'ow-world';
  return m;
}

let _shared = null;
export const sharedWorldMaterial = () => (_shared ??= worldMaterial());

/* ------------------------------------------------------------- batching -- */

const _c = new THREE.Color();
/** 'brick' | ['stucco', '#c8b48c'] | ['paint', 0.4] -> { layer, rgb } */
export function finish(v) {
  const [name, t = 1] = Array.isArray(v) ? v : [v];
  if (typeof t === 'number') return { layer: LAYER[name], rgb: [t, t, t] };
  _c.set(t);
  return { layer: LAYER[name], rgb: [_c.r, _c.g, _c.b] };
}

const AXIS_U = [[0, 0, 1], [1, 0, 0], [1, 0, 0]];
const AXIS_V = [[0, 1, 0], [0, 0, 1], [0, 1, 0]];

/** Collects transformed pack parts and loose quads, then builds one geometry. */
export class Batch {
  constructor({ ground = null } = {}) {
    this.items = [];
    this.loose = [];
    this.nv = 0;
    this.ni = 0;
    this.ground = ground; // darken what stands in the splash zone above this height
  }

  get empty() { return this.nv === 0; }

  /** @param subs { WALL, TRIM, INNER, TINT } -> finish() results */
  add(part, lod, matrix, subs = null) {
    this.items.push([part, lod, matrix.clone(), subs]);
    this.nv += part.count;
    this.ni += part.lods[lod].length;
    return this;
  }

  /** Flat polygon (3 or 4 points, counter-clockwise from its front). */
  poly(pts, fin, ao = 1) {
    this.loose.push([pts, fin, ao]);
    this.nv += pts.length;
    this.ni += (pts.length - 2) * 3;
    return this;
  }

  /** Axis-aligned box in the batch's space; `skip` leaves out faces by name. */
  box(x0, x1, y0, y1, z0, z1, fin, skip = '', top = fin) {
    const P = (x, y, z) => [x, y, z];
    if (!skip.includes('t')) this.poly([P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0)], top);
    if (!skip.includes('b')) this.poly([P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)], fin);
    if (!skip.includes('s')) {
      this.poly([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], fin);
      this.poly([P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0)], fin);
      this.poly([P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1)], fin);
      this.poly([P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0)], fin);
    }
    return this;
  }

  /** @param {THREE.Matrix4|null} outer applied last (level -> world) */
  build(outer = null) {
    const { nv, ni } = this;
    const pos = new Float32Array(nv * 3);
    const nrm = new Int8Array(nv * 4);
    const uv = new Float32Array(nv * 2);
    const tint = new Uint8Array(nv * 4);
    const surf = new Uint8Array(nv * 2);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v = 0;
    let k = 0;
    const shade = (y, a) => (this.ground === null ? a : a * (0.58 + 0.42 * Math.min(1, Math.max(0, (y - this.ground) / 0.9))));
    for (const [p, lod, m, subs] of this.items) {
      const e = m.elements;
      const S = [Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])];
      const dir = (a) => { // unit direction of a local axis after the placement
        const i = a.indexOf(1);
        return [e[i * 4] / S[i], e[i * 4 + 1] / S[i], e[i * 4 + 2] / S[i]];
      };
      const U = AXIS_U.map(dir);
      const V = AXIS_V.map(dir);
      const base = v;
      for (let i = 0; i < p.count; i++, v++) {
        const x = p.pos[i * 3], y = p.pos[i * 3 + 1], z = p.pos[i * 3 + 2];
        const px = e[0] * x + e[4] * y + e[8] * z + e[12];
        const py = e[1] * x + e[5] * y + e[9] * z + e[13];
        const pz = e[2] * x + e[6] * y + e[10] * z + e[14];
        pos[v * 3] = px; pos[v * 3 + 1] = py; pos[v * 3 + 2] = pz;
        const nx = p.nrm[i * 3] / S[0], ny = p.nrm[i * 3 + 1] / S[1], nz = p.nrm[i * 3 + 2] / S[2];
        const a = e[0] / S[0] * nx + e[4] / S[1] * ny + e[8] / S[2] * nz;
        const b = e[1] / S[0] * nx + e[5] / S[1] * ny + e[9] / S[2] * nz;
        const c = e[2] / S[0] * nx + e[6] / S[1] * ny + e[10] / S[2] * nz;
        const l = 127 / (Math.hypot(a, b, c) || 1);
        nrm[v * 4] = a * l; nrm[v * 4 + 1] = b * l; nrm[v * 4 + 2] = c * l;
        const ax = Math.round(p.uv[i * 2 + 1] / 257);
        const u3 = U[ax % 3], v3 = V[ax % 3];
        const uu = px * u3[0] + py * u3[1] + pz * u3[2], vv = px * v3[0] + py * v3[1] + pz * v3[2];
        uv[v * 2] = ax > 2 ? vv : uu;
        uv[v * 2 + 1] = ax > 2 ? uu : vv;
        let layer = Math.round(p.uv[i * 2] / 257);
        let paint = 0;
        const t = v * 4;
        tint[t] = p.col[i * 4]; tint[t + 1] = p.col[i * 4 + 1]; tint[t + 2] = p.col[i * 4 + 2];
        if (layer >= 30) {
          paint = layer === 33 ? 1 : 0;
          const f = subs?.[LAYERS[layer]];
          layer = f ? f.layer : 7;
          for (let q = 0; q < 3; q++) tint[t + q] = 255 * Math.sqrt(Math.min(1, (f ? f.rgb[q] : 1) / 2));
        }
        tint[t + 3] = shade(py, p.col[i * 4 + 3]);
        surf[v * 2] = layer; surf[v * 2 + 1] = paint;
      }
      for (const i of p.lods[lod]) idx[k++] = base + i;
    }
    for (const [pts, f, ao] of this.loose) {
      const [a, b, c] = pts;
      const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
      const l = Math.hypot(...n) || 1;
      const ax = Math.abs(n[1]) > Math.max(Math.abs(n[0]), Math.abs(n[2])) ? 1 : Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2;
      // on a slope, measure along the slope so tiles keep their size
      const rise = ax === 1 ? 1 / Math.max(0.3, Math.abs(n[1]) / l) : 1;
      const steepX = Math.abs(n[0]) > Math.abs(n[2]);
      const base = v;
      for (const q of pts) {
        pos.set(q, v * 3);
        for (let i = 0; i < 3; i++) nrm[v * 4 + i] = (n[i] / l) * 127;
        uv[v * 2] = ax === 0 ? q[2] : ax === 1 && steepX ? q[2] : q[0];
        uv[v * 2 + 1] = ax === 1 ? (steepX ? q[0] : q[2]) * rise : q[1];
        for (let i = 0; i < 3; i++) tint[v * 4 + i] = 255 * Math.sqrt(Math.min(1, f.rgb[i] / 2));
        tint[v * 4 + 3] = 255 * shade(q[1], ao);
        surf[v * 2] = f.layer;
        v++;
      }
      for (let i = 1; i < pts.length - 1; i++) { idx[k++] = base; idx[k++] = base + i; idx[k++] = base + i + 1; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true));
    g.setAttribute('wuv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('tint', new THREE.BufferAttribute(tint, 4, true));
    g.setAttribute('surf', new THREE.BufferAttribute(surf, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    if (outer) {
      const e = outer.elements;
      for (let i = 0; i < nv; i++) {
        const x = pos[i * 3], z = pos[i * 3 + 2], a = nrm[i * 4], c = nrm[i * 4 + 2];
        pos[i * 3] = e[0] * x + e[8] * z + e[12];
        pos[i * 3 + 2] = e[2] * x + e[10] * z + e[14];
        nrm[i * 4] = e[0] * a + e[8] * c;
        nrm[i * 4 + 2] = e[2] * a + e[10] * c;
      }
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
    this.items.length = this.loose.length = 0;
    return g;
  }
}

const I = new THREE.Matrix4();
/** Geometry for instancing one part. `subs` as in Batch.add. */
export function partGeometry(part, lod = 0, subs = null) {
  return new Batch().add(part, lod, I, subs).build();
}

/** All packs the world is made of: architecture, props, set pieces, match gear, plants. */
/** Ground paint worked out ahead of time by tools/bake-ground.mjs, by map. */
const PAINTED = new Map();
export async function loadGround(map) {
  if (globalThis.__BAKE_GROUND__ || PAINTED.has(map)) return;
  try {
    const res = await fetch(`${import.meta.env?.BASE_URL ?? '/'}models/ground-${map}.bin`);
    if (!res.ok || !res.body) return;
    const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    // two square RGBA images: the ground, then the hills around it
    const view = new DataView(buf);
    const a = view.getUint32(0, true) ** 2 * 4;
    PAINTED.set(map, new Uint8Array(buf, 8, a));
    PAINTED.set(`${map}_far`, new Uint8Array(buf, 8 + a, view.getUint32(4, true) ** 2 * 4));
  } catch { /* the map paints its own, slowly */ }
}

export async function loadWorldPacks() {
  const packs = await Promise.all(['kit.owm', 'props.owm', 'sets.owm', 'gear.owm', 'foliage.owm', 'lobby.owm'].map(loadPack));
  return new Map(packs.flatMap((p) => [...p.parts]));
}

/* --------------------------------------------------------------- ground -- */

/**
 * Terrain and yards: five of the surfaces blended by a painted map, with their
 * height noise deciding where one breaks through the other. Wet hollows shine
 * and mirror the planar reflection when there is one (render/mirror.js).
 * @param {{weights:THREE.Texture, x0:number, z0:number, size:number, layers:string[], tints?:number[][], wet?:number, inv?:THREE.Matrix4}} o
 *        layers: [base, r, g, b, a]
 */
export function groundMaterial({ weights, x0, z0, size, layers, tints = [], wet = 0.5, inv = new THREE.Matrix4() }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    uniforms(sh);
    sh.uniforms.gMap = { value: weights };
    sh.uniforms.gAt = { value: new THREE.Vector4(x0, z0, 1 / size, wet) };
    sh.uniforms.gInv = { value: inv };
    sh.uniforms.gMirror = MIRROR.map;
    sh.uniforms.gMirrorAt = MIRROR.info;
    sh.uniforms.gMirrorVP = MIRROR.vp;
    const L = layers.map((n) => LAYER[n]);
    const T = layers.map((_, i) => tints[i] ?? [1, 1, 1]);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = ( modelMatrix * vec4( position, 1.0 ) ).xyz; vWn = normal;');
    const one = (i, w) => `if ( ${w} > 0.03 ) {
          vec4 a = textureGrad( wMapA, vec3( gUv / ${SIZE[L[i]].toFixed(2)}, ${L[i]}.0 ), gDx / ${SIZE[L[i]].toFixed(2)}, gDy / ${SIZE[L[i]].toFixed(2)} );
          vec4 b = textureGrad( wMapB, vec3( gUv / ${SIZE[L[i]].toFixed(2)}, ${L[i]}.0 ), gDx / ${SIZE[L[i]].toFixed(2)}, gDy / ${SIZE[L[i]].toFixed(2)} );
          if ( gFar > 0.02 ) a = mix( a, textureLod( wMapA, vec3( gUv, ${L[i]}.0 ), 9.0 ), gFar * 0.85 );
          gA += vec4( a.rgb * vec3( ${T[i].map((v) => v.toFixed(3)).join(',')} ), a.a ) * ${w}; gB += b.rgb * ${w}; gSum += ${w};
        }`;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray wMapA; uniform sampler2DArray wMapB; uniform sampler2D wNoise; uniform sampler2D gMap; uniform vec4 gAt; uniform mat4 gInv;
        uniform sampler2D gMirror; uniform vec4 gMirrorAt; uniform mat4 gMirrorVP;
        varying vec3 vWp; varying vec3 vWn; float wRough; vec2 wN; float gWet; vec2 gUv;`)
      .replace('void main() {', `${FRAME}\nvoid main() {`)
      .replace('#include <color_fragment>', `
        vec3 gP = ( gInv * vec4( vWp, 1.0 ) ).xyz;
        vec3 nA = texture2D( wNoise, gP.xz * 0.021 ).rgb, nB = texture2D( wNoise, gP.zx * 0.19 ).rgb;
        vec3 nC = texture2D( wNoise, gP.zx * 0.0043 ).rgb;
        float gFar = smoothstep( 30.0, 170.0, length( vViewPosition ) );
        nB = mix( nB, nC.gbr, gFar ); nA = mix( nA, nC, gFar * 0.75 );
        gUv = gP.xz;
        if ( vWn.y < 0.62 ) gUv = abs( vWn.x ) > abs( vWn.z ) ? gP.zy : gP.xy;
        vec2 gDx = dFdx( gP.xz ), gDy = dFdy( gP.xz );
        if ( vWn.y < 0.62 ) { gDx = vec2( length( dFdx( gP ) ) ); gDy = vec2( length( dFdy( gP ) ) ); }
        vec4 gW = texture2D( gMap, ( gP.xz - gAt.xy ) * gAt.z );
        gW = clamp( ( gW - 0.5 + ( vec4( nB.b, nB.g, nB.r, nB.g ) - 0.5 ) * mix( 0.85, 0.5, gFar ) ) * mix( 3.2, 1.6, gFar ) + 0.5, 0.0, 1.0 ) * step( 0.02, gW );
        gW.r *= ( 1.0 - gW.g ) ; gW.rg *= 1.0 - gW.b; gW.rgb *= 1.0 - gW.a;
        float gBase = max( 0.0, 1.0 - gW.r - gW.g - gW.b - gW.a );
        vec4 gA = vec4( 0.0 ); vec3 gB = vec3( 0.0 ); float gSum = 0.0;
        ${one(0, 'gBase')} ${one(1, 'gW.r')} ${one(2, 'gW.g')} ${one(3, 'gW.b')} ${one(4, 'gW.a')}
        gA /= max( gSum, 0.001 ); gB /= max( gSum, 0.001 );
        gWet = gAt.w * smoothstep( 0.60, 0.68, nA.r * 0.72 + nB.r * 0.28 ) * step( 0.985, vWn.y ) * ( 1.0 - gW.b ) * ( 1.0 - gBase * ${layers[0] === 'grass' ? '0.92' : '0.0'} );
        float gDamp = gAt.w * smoothstep( 0.50, 0.66, nA.r * 0.72 + nB.r * 0.28 ) * ( 1.0 - gW.b );
        diffuseColor.rgb = gA.rgb * ( 0.70 + 0.42 * nA.g + 0.24 * nB.r ) * mix( 1.0, gB.b, 0.75 ) * mix( 1.0, 0.62, gDamp ) * mix( 1.0, 0.55, gWet );
        wRough = mix( clamp( gA.a + ( nB.g - 0.5 ) * 0.2, 0.2, 1.0 ) * mix( 1.0, 0.8, gDamp ), 0.05, gWet );
        wN = ( gB.rg * 2.0 - 1.0 ) * 1.25 * ( 1.0 - gWet * 0.97 );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = wRough;')
      .replace('#include <normal_fragment_maps>', 'normal = wBend( normal, gUv, wN );')
      .replace('#include <opaque_fragment>', `
        if ( gWet > 0.02 && gMirrorAt.w > 0.5 && abs( vWp.y - gMirrorAt.z ) < 0.25 ) {
          vec3 gV = normalize( vViewPosition );
          float gF = 0.03 + 0.97 * pow( 1.0 - clamp( dot( normal, gV ), 0.0, 1.0 ), 5.0 );
          vec4 gC = gMirrorVP * vec4( vWp, 1.0 );
          outgoingLight = mix( outgoingLight, texture2D( gMirror, gC.xy / gC.w * 0.5 + 0.5 + wN * 0.01 ).rgb, clamp( gF * gWet, 0.0, 1.0 ) );
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `ow-ground-${layers.join('-')}-${tints.flat().join(',')}`;
  m.name = 'ow-ground';
  return m;
}

/** Shared by everything that can mirror: set by render/mirror.js. info = (1/w, 1/h, plane height, on). */
export const MIRROR = { map: { value: null }, info: { value: new THREE.Vector4() }, vp: { value: new THREE.Matrix4() } };

/** Make a flat water or ice material reflect. `bend` is how far ripples pull the picture. */
export function reflective(mat, { bend = 0.03, base = 0.03, sky = [0.42, 0.5, 0.58] } = {}) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { gMirror: MIRROR.map, gMirrorAt: MIRROR.info, gMirrorVP: MIRROR.vp });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform sampler2D gMirror; uniform vec4 gMirrorAt; uniform mat4 gMirrorVP;')
      .replace('#include <opaque_fragment>', `
        vec3 gN = inverseTransformDirection( normal, viewMatrix );
        float gF = ${base.toFixed(3)} + ${(1 - base).toFixed(3)} * pow( 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ), 5.0 );
        vec3 gR = vec3( ${sky.join(',')} );
        if ( gMirrorAt.w > 0.5 && abs( vWp.y - gMirrorAt.z ) < 0.06 ) {
          vec4 gC = gMirrorVP * vec4( vWp, 1.0 );
          gR = texture2D( gMirror, gC.xy / gC.w * 0.5 + 0.5 + gN.xz * ${bend.toFixed(3)} ).rgb;
        }
        outgoingLight = mix( outgoingLight, gR, clamp( gF, 0.0, 1.0 ) );
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `ow-reflect-${bend}-${base}`;
  return mat;
}

/** Paint a blend map. fn(x, z, out) fills out[0..3] with 0..1 weights. */
export function paintWeights(n, x0, z0, size, fn, key) {
  const w = [0, 0, 0, 0];
  const texel = (i, j) => {
    w[0] = w[1] = w[2] = w[3] = 0;
    fn(x0 + ((i + 0.5) / n) * size, z0 + ((j + 0.5) / n) * size, w);
    for (let k = 0; k < 4; k++) w[k] = Math.floor(Math.max(0, Math.min(1, w[k])) * 255);
    return w;
  };
  let d = PAINTED.get(key);
  // painted for an older version of the map? a scatter of texels gives it away
  for (let s = 0; d && s < 96; s++) {
    const i = (s * 383 + 57) % n, j = (s * 211 + 19) % n;
    const o = (j * n + i) * 4;
    if (d.length !== n * n * 4 || texel(i, j).some((v, k) => Math.abs(v - d[o + k]) > 2)) {
      console.warn(`[world] ground "${key}" is out of date: run node tools/bake-ground.mjs`);
      d = null;
    }
  }
  if (!d) {
    d = new Uint8Array(n * n * 4);
    for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o += 4) d.set(texel(i, j), o);
  }
  if (globalThis.__BAKE_GROUND__) globalThis.__BAKE_GROUND__[key] = d;
  const t = new THREE.DataTexture(d, n, n);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  t.userData = { at: (x, z, k) => d[(Math.max(0, Math.min(n - 1, Math.floor(((z - z0) / size) * n))) * n + Math.max(0, Math.min(n - 1, Math.floor(((x - x0) / size) * n)))) * 4 + k] / 255 };
  return t;
}
