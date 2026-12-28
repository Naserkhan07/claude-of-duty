/**
 * Reader for the .owm files that tools/blender/pack.py writes.
 * Parts come back as typed-array views, so nothing is copied until it is merged.
 */
import * as THREE from 'three';

const url = (name) => `${import.meta.env?.BASE_URL ?? '/'}models/${name}`;
const _files = new Map();

export function loadPack(name) {
  if (!_files.has(name)) _files.set(name, read(name));
  return _files.get(name);
}

/** Forget a pack, so that its memory can go. */
export const dropPack = (name) => _files.delete(name);

async function read(name) {
  const res = await fetch(url(name));
  if (!res.ok) throw new Error(`[models] ${name}: HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  if (new TextDecoder().decode(new Uint8Array(buf, 0, 4)) !== 'OWM1') throw new Error(`[models] ${name} is not a model pack`);
  const len = new Uint32Array(buf, 4, 1)[0];
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len)));
  const at = 8 + len;
  const parts = new Map();
  for (const p of head.parts) {
    const n = p.nv;
    const q = new Uint16Array(buf, at + p.pos, n * 3);
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) pos[i] = p.lo[i % 3] + (q[i] / 65535) * p.size[i % 3];
    parts.set(p.name, {
      ...p,
      count: n,
      pos,
      nrm: new Int8Array(buf, at + p.nrm, n * 3),
      uv: p.uv === undefined ? null : new Uint16Array(buf, at + p.uv, n * 2),
      col: p.col === undefined ? null : new Uint8Array(buf, at + p.col, n * 4),
      ji: p.ji === undefined ? null : new Uint8Array(buf, at + p.ji, n * 4),
      jw: p.jw === undefined ? null : new Uint8Array(buf, at + p.jw, n * 4),
      lods: p.lods.map(([o, c]) => new Uint16Array(buf, at + o, c)),
    });
  }
  return { ...head, parts };
}

export async function loadTexture(name, { srgb = false, size = 0, aniso = 4 } = {}) {
  const blob = await (await fetch(url(name))).blob();
  const opts = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
  if (size) Object.assign(opts, { resizeWidth: size, resizeHeight: size, resizeQuality: 'high' });
  const t = new THREE.Texture(await createImageBitmap(blob, opts));
  t.flipY = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}
