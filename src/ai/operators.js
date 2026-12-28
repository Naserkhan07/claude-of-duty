/**
 * AI — builds an operator from the Blender-made soldier parts.
 *
 * All operators share two texture sheets and one shader program. What differs is
 * which parts are merged, a tint per vertex, and four camouflage colours, so a
 * new operator costs one small geometry and no textures.
 */
import * as THREE from 'three';
import { dropPack, loadPack, loadTexture } from '../core/models.js';
import { ROSTER, ALIAS, OUTFITS, CAMO, slotOf } from './roster.js';
import { RIG } from './rig.js';
import { loadGuns } from '../weapons/gunkit.js';
import { RIFLE_WRISTS, seatGun } from '../weapons/grips.js';

const RIG_INVERSES = RIG.bindPos.map((p, b) => new THREE.Matrix4().compose(p, RIG.bindQuat[b], new THREE.Vector3(1, 1, 1)).invert());
const _v = new THREE.Vector3();
const FOREARMS = ['R', 'L'].map((z) => { const at = RIG.bindPos[RIG.index('Forearm' + z)], d = RIG.bindPos[RIG.index('Hand' + z)].clone().sub(at), len = d.length(); return { bone: RIG.index('Forearm' + z), at, d: d.divideScalar(len), len }; });
const STEPS = 4, FROM = 0.5; // the forearm from its middle to the wrist
const onArm = (ji, jw, i, F) => { let w = 0; for (let c = 0; c < 4; c++) if (ji[i * 4 + c] === F.bone) w += jw[i * 4 + c]; return w >= 128; };
/** Where the middle of a sleeve runs beside the bone, at a few places along each forearm. */
function sleeveLine(pos, ji, jw, from, count) {
  return FOREARMS.map((F) => {
    const box = Array.from({ length: STEPS }, () => new THREE.Box3());
    for (let i = from; i < from + count; i++) if (onArm(ji, jw, i, F)) {
      const along = _v.fromArray(pos, i * 3).sub(F.at).dot(F.d), n = Math.floor((along / F.len - FROM) * 10);
      if (n >= 0 && n < STEPS) box[n].expandByPoint(_v.addScaledVector(F.d, -along));
    }
    return box.map((b) => (b.isEmpty() ? new THREE.Vector3() : b.getCenter(new THREE.Vector3())));
  });
}
/** Brings the ends of the sleeves round the wrist, where they were modelled flaring over a bent hand. */
function cuffs(pos, ji, jw, from, count, line, wrist) {
  for (let i = from; i < from + count; i++) FOREARMS.forEach((F, a) => {
    if (!onArm(ji, jw, i, F)) return;
    const along = _v.fromArray(pos, i * 3).sub(F.at).dot(F.d), t = along / F.len;
    if (t < FROM) return;
    const at = Math.min(STEPS - 1, Math.max(0, (t - FROM) * 10 - 0.5)), n = Math.min(STEPS - 2, Math.floor(at)), k = Math.min(1, (t - FROM) / 0.35), e = k * (2 - k);
    _v.addScaledVector(F.d, -along).sub(_mid.copy(line[a][n]).lerp(line[a][n + 1], at - n).multiplyScalar(e));
    const most = 0.1 + (wrist - 0.1) * e, r = _v.length();
    if (r > most) _v.multiplyScalar(most / r);
    _v.addScaledVector(F.d, Math.min(t, 0.96) * F.len).add(F.at).toArray(pos, i * 3);
  });
}
const _mid = new THREE.Vector3();
const CUFF = new Map(['R', 'L'].flatMap((z) => ['Hand', 'Fingers'].map((b) => [RIG.index(b + z), RIG.index('Forearm' + z)])));
const GAIN = 2;
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const enc = (v) => Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, v))));
/** Neutral cloth in the sheets averages this much; dividing by it makes a tint land on its own colour. */
const CLOTH_MEAN = 0.3;
/** What a part is made of, carried in the tint's alpha: 255 camouflaged cloth, 32 cloth, 64 skin, 96 painted armour, 140 lens, 0 the rest. */
const clothTile = new Set(['uniform', 'boots', 'pouch', 'mask', 'gloves', 'suit', 'pocket', 'flecktarn', 'weave', 'net']);
const stuffOf = (p) => (/^(visor|goggles|shades)$/.test(p.name) ? 140 : clothTile.has(p.tile) ? 32 : p.tile === 'face' ? 64 : p.tile === 'hard' || p.tile === 'helmet' || p.tile === 'skull' ? 96 : 0);
const NEUTRAL = /^(jacket|trouser|vest|pouch|boot|balaclava)/;

/** Three tiling patterns in one texture: soft blobs, square pixels, slanted stripes. */
function patternTexture(size = 256) {
  let s = 77;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const lattice = (n) => Float32Array.from({ length: n * n }, rnd);
  const noise = (L, n, u, v) => {
    const x = ((u % 1) + 1) % 1 * n, y = ((v % 1) + 1) % 1 * n;
    const i = Math.floor(x), j = Math.floor(y);
    const f = x - i, g = y - j;
    const a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g);
    const at = (p, q) => L[((q + n) % n) * n + ((p + n) % n)];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  const Ls = [5, 11, 23, 6, 13, 27, 7, 12, 25].map((n) => [lattice(n), n]);
  const field = (k, u, v) => noise(...Ls[k * 3], u, v) * 0.55 + noise(...Ls[k * 3 + 1], u, v) * 0.3 + noise(...Ls[k * 3 + 2], u, v) * 0.15;
  const data = new Uint8Array(size * size * 3 * 4);
  for (let kind = 0; kind < 3; kind++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let u = x / size, v = y / size;
        if (kind === 1) { u = Math.floor(u * 52) / 52; v = Math.floor(v * 52) / 52; }
        if (kind === 2) { const w = Math.sin((u + v) * Math.PI * 2) * 0.05; v = v * 3 + w; }
        const i = ((kind * size + y) * size + x) * 4;
        for (let k = 0; k < 3; k++) data[i + k] = Math.min(255, Math.max(0, (field(k, u, v) - 0.2) * 1.67 * 255));
        data[i + 3] = 255;
      }
    }
  }
  const t = new THREE.DataArrayTexture(data, size, size, 3);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export class OperatorKit {
  async load(quality = 'high') {
    const size = quality === 'low' ? 1024 : 2048;
    const sheet = (k, opt) => loadTexture(`soldier${k}.webp`, { size: size === 2048 ? 0 : size, ...opt });
    const [pack, ...tex] = await Promise.all([
      loadPack('soldiers.owm'),
      ...[0, 1].flatMap((n) => [sheet(`${n}_base`, { srgb: true }), sheet(`${n}_normal`), sheet(`${n}_orm`)]),
    ]);
    this.rich = quality !== 'low';
    this.pack = pack;
    this.guns = await loadGuns();
    this.tex = tex;
    this.pattern = patternTexture();
    this.materials = new Map();
    /** Operators with a body of their own (tools/blender/people.py), by id. The rest are put together from parts. */
    this.people = new Map();
    this._coming = new Map();
    this.made = new Set(await fetch(`${import.meta.env?.BASE_URL ?? '/'}models/people/index.json`).then((r) => (r.ok ? r.json() : []), () => []).catch(() => []));
    return this;
  }

  idOf(name) { return /^op:([^:]+)/.exec(name ?? '')?.[1] ?? ALIAS[name] ?? name; }
  waits(name) { const id = this.idOf(name); return this.made.has(id) && !this.people.has(id); }

  forget(id) {
    const p = this.people.get(id);
    if (!p) return;
    for (const t of [p.material.map, p.material.normalMap, p.material.roughnessMap]) { t.dispose(); t.image?.close?.(); }
    p.material.dispose();
    this.materials.delete(p.material.name);
    this.people.delete(id);
    dropPack(`people/${id}.owm`);
  }

  /** Fetch the bodies of these operators; anything already here, or without one, costs nothing. */
  async want(names) {
    const ids = new Set(names.map((n) => this.idOf(n)));
    await Promise.all([...ids].filter((id) => this.made.has(id) && !this.people.has(id)).map((id) => {
      if (this._coming.has(id)) return this._coming.get(id);
      const size = this.rich ? 0 : 512;
      const got = Promise.all([loadPack(`people/${id}.owm`), loadTexture(`people/${id}_base.webp`, { srgb: true, size }), loadTexture(`people/${id}_normal.webp`, { size }), loadTexture(`people/${id}_orm.webp`, { size: size && 256 })])
        .then(([pack, map, normalMap, orm]) => {
          const m = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, dithering: true });
          m.normalScale.set(1, -1);
          m.name = `person_${id}`;
          this.materials.set(m.name, m);
          const rest = pack.rest.map((q) => new THREE.Vector3(...q)), hand = RIG.index('HandR'); // this body's own joints
          const inverses = pack.bones.map((_, b) => new THREE.Matrix4().compose(rest[b], RIG.bindQuat[b], new THREE.Vector3(1, 1, 1)).invert().multiply(new THREE.Matrix4().fromArray(pack.toBind[b])));
          const joints = rest.map((q, b) => (RIG.parent[b] < 0 ? q.clone() : q.clone().sub(rest[RIG.parent[b]]).applyQuaternion(RIG.bindQuat[RIG.parent[b]].clone().invert())));
          this.people.set(id, { toBind: pack.toBind.map((m) => new THREE.Matrix4().fromArray(m)), part: pack.parts.get('body'), material: m, inverses, rest, joints, handBack: inverses[hand].clone().invert().multiply(RIG_INVERSES[hand]) });
        });
      const done = got.catch((e) => { this.made.delete(id); console.warn(`[operators] ${id}: ${e.message}`); }).finally(() => this._coming.delete(id));
      this._coming.set(id, done);
      return done;
    }));
  }

  resolve(name) {
    const m = /^op:([^:]+):([^:]+)$/.exec(name);
    const id = m ? m[1] : name;
    const base = ROSTER[id] ?? ROSTER[ALIAS[id]] ?? ROSTER.rook;
    const outfit = m ? OUTFITS[m[2]] : null;
    return {
      ...base,
      camo: outfit?.camo ?? base.camo,
      tint: { ...base.tint, ...outfit?.tint },
      weapon: base.weapon ?? 'carbine',
      scale: (base.scale ?? 1) * 1.03,
      unarmed: !!m,
    };
  }

  material(sheet, camoName) {
    const key = `${sheet}:${camoName ?? 'none'}`;
    if (this.materials.has(key)) return this.materials.get(key);
    const [map, normalMap, orm] = this.tex.slice(sheet * 3, sheet * 3 + 3);
    const m = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, metalnessMap: orm, aoMap: orm, roughness: 1, metalness: 1, dithering: true });
    m.normalScale.set(1, -1); // no tangents: same flip GLTFLoader applies
    m.name = `operator_${key}`;
    const c = CAMO[camoName] ?? CAMO.arid;
    const uni = {
      owPattern: { value: this.pattern },
      owCamo: { value: c.c.map((h) => new THREE.Color(h)) },
      owCamoSet: { value: new THREE.Vector2(c.scale, c.kind) },
    };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aTint;\nvarying vec4 vTint;\nvarying vec3 vBind;\nvarying vec3 vBindN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = vec4(aTint.rgb * aTint.rgb, aTint.a);\nvBind = position;\nvBindN = normal;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;\nvarying vec4 vTint;\nvarying vec3 vBind;\nvarying vec3 vBindN;\nuniform sampler2DArray owPattern;\nuniform vec3 owCamo[4];\nuniform vec2 owCamoSet;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec3 owTint = vTint.rgb * ${GAIN.toFixed(1)};
          float owKind = vTint.a * 255.0;
          float owCamoOn = step(200.0, owKind);
          vec2 cuv = abs(vBindN.x) > abs(vBindN.z) * 1.2 ? vBind.zy + 0.37 : vBind.xy;
          if (owCamoOn > 0.5) {
            vec3 f = texture(owPattern, vec3(cuv * owCamoSet.x, owCamoSet.y)).rgb;
            vec3 cc = owCamo[0];
            cc = mix(cc, owCamo[1], smoothstep(0.52, 0.56, f.r));
            cc = mix(cc, owCamo[2], smoothstep(0.57, 0.61, f.g));
            cc = mix(cc, owCamo[3], smoothstep(0.63, 0.67, f.b));
            owTint = cc * ${(1 / CLOTH_MEAN).toFixed(2)};
          }
          diffuseColor.rgb = min(diffuseColor.rgb * owTint, vec3(0.92));
          float owRoughAdd = 0.0;
          #ifdef OW_RICH
          float owCloth = max(owCamoOn, step(20.0, owKind) * step(owKind, 48.0));
          float owSkin = step(48.0, owKind) * step(owKind, 80.0);
          float owHard = step(80.0, owKind) * step(owKind, 120.0);
          vec3 owN1 = texture(owPattern, vec3(cuv * 3.1 + 0.2, 0.0)).rgb, owN2 = texture(owPattern, vec3(cuv * 17.0, 0.0)).rgb;
          float owLum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
          // cloth: sun-faded and soiled in patches, threads that differ a little
          vec2 owW = cuv * vec2(4600.0, 4750.0);
          float owFine = (1.0 - smoothstep(0.12, 0.34, max(fwidth(owW.x), fwidth(owW.y)) / 6.283)) * owCloth;
          vec2 owRip = abs(fract(cuv * 118.0) - 0.5);
          float owGrid = smoothstep(0.44, 0.48, max(owRip.x, owRip.y));
          diffuseColor.rgb *= 1.0 + owCloth * ((owN1.g - 0.5) * 0.45 + (owN2.r - 0.5) * 0.22) + owFine * (sin(owW.x) * sin(owW.y) * 0.13 - owGrid * 0.16);
          // painted armour: scuffs down to a lighter primer, long scratches
          float owScuff = owHard * smoothstep(0.60, 0.70, owN2.g * 0.62 + owN1.b * 0.42);
          float owLine = owHard * smoothstep(0.965, 0.99, sin(cuv.x * 210.0 + cuv.y * 95.0 + owN1.r * 22.0)) * step(0.55, owN1.g);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(owLum) * 1.7 + 0.022, clamp(owScuff * 0.55 + owLine * 0.4, 0.0, 0.7));
          diffuseColor.rgb *= 1.0 + owHard * (owN1.g - 0.5) * 0.35;
          // skin: uneven colour, dirt that has settled into it
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.84, 0.79, 0.75) * (0.93 + owN2.r * 0.14) * (1.0 - smoothstep(0.50, 0.85, owN1.b) * 0.28), owSkin);
          // the ground they have been crawling over
          float owDust = clamp(smoothstep(0.62, 0.02, vBind.y) * (0.25 + owN1.r * 0.75) + smoothstep(0.55, 0.8, owN1.b) * 0.22, 0.0, 0.62) * (1.0 - owSkin);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.135, 0.092) * (0.55 + owN2.g * 0.8), owDust * 0.62);
          owRoughAdd = owDust * 0.3 - owScuff * 0.18 - owSkin * (0.16 + owN2.g * 0.18) + owHard * (owN2.r - 0.5) * 0.3;
          #endif`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + owRoughAdd, 0.08, 1.0);\nif (owKind > 120.0 && owKind < 160.0) roughnessFactor = 0.1;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          #ifdef OW_RICH
          if (owFine + owSkin > 0.01) {
            mat3 owT = getTangentFrame(-vViewPosition, normal, cuv);
            vec2 owG = vec2(cos(owW.x) * sin(owW.y), sin(owW.x) * cos(owW.y)) * 0.30 * owFine;
            vec2 owP = (texture(owPattern, vec3(cuv * 130.0, 0.0)).rg - 0.5) * 0.16 * owSkin; // pores
            normal = normalize(normal + owT * vec3(owG + owP, 0.0));
          }
          #endif`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          #ifdef OW_RICH
          float owEdge = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 3.5);
          // loose fibres catch light at the outline
          reflectedLight.indirectDiffuse += owCloth * owEdge * (diffuseColor.rgb * 0.5 + 0.02) * ambientLightColor * 0.9;
          #if NUM_DIR_LIGHTS > 0
          // light that entered the skin comes out red just past the shadow line
          float owWrap = dot(geometryNormal, directionalLights[0].direction);
          reflectedLight.directDiffuse += owSkin * diffuseColor.rgb * directionalLights[0].color * vec3(0.040, 0.009, 0.004) * smoothstep(-0.45, 0.05, owWrap) * (1.0 - smoothstep(0.05, 0.7, owWrap));
          #endif
          #endif`);
    };
    if (this.rich) m.defines = { ...m.defines, OW_RICH: '' };
    m.customProgramCacheKey = () => `ow-operator${this.rich ? '-rich' : ''}`;
    this.materials.set(key, m);
    return m;
  }

  /** The rifle in an enemy's hands: the kit's sheet without the per-vertex shade. */
  gunMaterial(sheet) {
    const key = `gun${sheet}`;
    if (!this.materials.has(key)) {
      const m = this.guns.material(sheet).clone();
      m.vertexColors = false;
      m.onBeforeCompile = () => {};
      m.customProgramCacheKey = () => 'ow-gun-held';
      this.materials.set(key, m);
    }
    return this.materials.get(key);
  }

  /** Per-vertex colour (square-rooted, over GAIN) and kind of stuff for one part on operator V. */
  tintOf(p, V) {
    const out = new Uint8Array(p.count * 4);
    const slot = slotOf(p.name);
    const hex = V.tint?.[slot];
    const neutral = NEUTRAL.test(p.name);
    const t = hex ? lin(hex) : neutral ? lin('#4a4a48') : [1, 1, 1];
    const k = (neutral ? 1 / CLOTH_MEAN : 1) / GAIN;
    const kind = V.camo && slot === 'cloth' ? 255 : stuffOf(p);
    const flat = t.map((v) => enc(v * k));
    for (let i = 0; i < p.count; i++) {
      const o = i * 4;
      // gear modelled for the game: its tintable areas are stored as shades of mid grey
      const own = p.col && hex && p.col[o + 3] > 127;
      for (let c = 0; c < 3; c++) out[o + c] = !p.col ? flat[c] : own ? Math.min(255, (Math.sqrt(t[c] * 0.57) * p.col[o + c]) / 0.349) : p.col[o + c];
      out[o + 3] = kind;
    }
    return out;
  }

  /** What the operator's arms look like in first person, for weapons/sleeve.js. */
  arms(name) {
    const V = this.resolve(name), t = V.tint;
    const suit = !V.parts.includes('jacket'), camo = V.camo ?? (V.parts.includes('fleck_jacket') ? 'forest' : null);
    return {
      style: V.arms ?? (V.parts.includes('armour') ? 'guard' : 'jacket'),
      cloth: (suit ? t.suit ?? '#8a7a3c' : t.cloth) ?? '#4a4a48',
      camo: camo && !suit || camo && V.parts.includes('fleck_jacket') ? CAMO[camo] : null,
      skin: V.skin ?? '#a9775c', glove: t.gloves ?? t.boots ?? '#3a3b3c', pattern: this.pattern,
    };
  }

  /** @returns the same shape `buildSoldier` gave: geometry, materials, weapon, variant. */
  build(name) {
    const V = this.resolve(name);
    const person = this.people.get(this.idOf(name));
    const items = person ? [person.part] : V.parts.map((n) => this.pack.parts.get(n)).filter(Boolean).sort((a, b) => a.mat - b.mat);
    const meta = this.guns.meta[V.weapon === 'ak' ? 'aks' : 'm4'];
    const wrists = RIFLE_WRISTS[V.weapon === 'ak' ? 'smg' : 'rifle'], seat = seatGun(wrists.R);
    const at_ = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(seat).toArray();
    const weapon = { muzzle: at_(0, 0.075, meta.muzzle - 0.01), foregrip: at_(...wrists.L), butt: at_(0, 0.045, wrists.butt), magBottom: at_(0, -0.12, meta.mag[2]), ejection: at_(0.024, 0.083, meta.mag[2] + 0.02), stockTop: at_(0, 0.08, 0.3) };
    const guns = V.unarmed ? [] : [true, false].map((mid) => this.guns.low(V.weapon === 'ak' ? 'smg' : 'rifle', mid)), gun = guns[0]; // near, far
    const nv = items.reduce((s, p) => s + p.count, 0) + guns.reduce((s, g) => s + g.count, 0);
    const pos = new Float32Array(nv * 3), nrm = new Int8Array(nv * 3), uv = new Uint16Array(nv * 2);
    const tint = new Uint8Array(nv * 4), ji = new Uint8Array(nv * 4), jw = new Uint8Array(nv * 4);
    const lods = [[[], []], [[], []], [[], []]]; // [near, far, near without its gloves][sheet]
    let at = 0, line = null;
    const worn = [];
    for (const p of items) {
      pos.set(p.pos, at * 3); nrm.set(p.nrm, at * 3); uv.set(p.uv, at * 2); ji.set(p.ji, at * 4); jw.set(p.jw, at * 4);
      if (!person) tint.set(this.tintOf(p, V), at * 4);
      // a sleeve ends with the forearm: a hand that turns inside it must not wring it
      if (!person && !/^glove/.test(p.name)) {
        for (let i = at * 4, e = i + p.count * 4; i < e; i++) ji[i] = CUFF.get(ji[i]) ?? ji[i];
        const sleeve = /^(jacket|suit|fleck_jacket)$/.test(p.name);
        if (sleeve) line = sleeveLine(pos, ji, jw, at, p.count);
        worn.push([at, p.count, sleeve ? 0.041 : 0.056]);
      }
      for (let l = 0; l < 2; l++) { const out = lods[l][p.mat]; for (const i of p.lods[l]) out.push(at + i); }
      if (person) {
        const hand = (i) => { let w = 0; for (let c = 0; c < 4; c++) if (CUFF.has(p.ji[i * 4 + c])) w += p.jw[i * 4 + c]; return w > 150; }, L = p.lods[0];
        if (OperatorKit.gloveAll) for (let i = 0; i < L.length; i += 3) if (!(hand(L[i]) && hand(L[i + 1]) && hand(L[i + 2]))) lods[2][p.mat].push(at + L[i], at + L[i + 1], at + L[i + 2]);
      } else if (!/^glove[LR]$/.test(p.name)) for (const i of p.lods[0]) lods[2][p.mat].push(at + i);
      at += p.count;
    }
    if (line) for (const [from, count, wrist] of worn) cuffs(pos, ji, jw, from, count, line, wrist);
    const gunGroup = [[], []];
    guns.forEach((gun, l) => {
      const hand = RIG.index('HandR');
      const v = new THREE.Vector3();
      const put = person ? person.handBack.clone().multiply(seat) : seat; // so the hand's own matrix brings it home
      const turn = new THREE.Matrix3().setFromMatrix4(put);
      for (let i = 0; i < gun.count; i++) {
        const o = at + i;
        v.fromArray(gun.pos, i * 3).applyMatrix4(put).toArray(pos, o * 3);
        v.fromArray(gun.nrm, i * 3).applyMatrix3(turn).normalize();
        nrm[o * 3] = v.x * 127; nrm[o * 3 + 1] = v.y * 127; nrm[o * 3 + 2] = v.z * 127;
        uv[o * 2] = gun.uv[i * 2] * 65535; uv[o * 2 + 1] = gun.uv[i * 2 + 1] * 65535;
        ji[o * 4] = hand; jw[o * 4] = 255;
        gunGroup[l].push(o);
      }
      at += gun.count;
    });
    const attrs = {
      position: new THREE.BufferAttribute(pos, 3),
      normal: new THREE.BufferAttribute(nrm, 3, true),
      uv: new THREE.BufferAttribute(uv, 2, true),
      aTint: new THREE.BufferAttribute(tint, 4, true),
      skinIndex: new THREE.BufferAttribute(ji, 4),
      skinWeight: new THREE.BufferAttribute(jw, 4, true),
    };
    const used = [0, 1].filter((s) => lods[0][s].length);
    const geo = lods.map((L, l) => {
      const g = new THREE.BufferGeometry();
      for (const k in attrs) g.setAttribute(k, attrs[k]);
      const idx = [];
      used.forEach((s, k) => { g.addGroup(idx.length, L[s].length, k); for (const i of L[s]) idx.push(i); });
      if (gun) { g.addGroup(idx.length, gunGroup[l % 2].length, used.length); for (const i of gunGroup[l % 2]) idx.push(i); }
      g.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0.1), 1.35);
      g.boundingBox = new THREE.Box3(new THREE.Vector3(-0.7, -0.1, -0.7), new THREE.Vector3(0.7, 2.1, 0.9));
      return g;
    });
    return {
      geometry: geo[0], far: geo[1], bare: person && !OperatorKit.gloveAll ? null : geo[2], rest: person?.rest ?? null, glove: this.arms(name).glove, inverses: person?.inverses ?? null, joints: person?.joints ?? null, materials: [...used.map((s) => person?.material ?? this.material(s, V.camo)), ...(gun ? [this.gunMaterial(gun.groups[0].sheet)] : [])], weapon,
      stats: { vertices: nv, triangles: geo[0].index.count / 3, far: geo[1].index.count / 3 }, variant: V,
    };
  }

  /** Bodies made in one piece keep the hands they were made with; true gives them the sculpted gloves too. */
  static gloveAll = false;

  /** Give a skeleton the rest pose of the body it is about to move. */
  static fit(skeleton, def) {
    skeleton.boneInverses = def.inverses ?? RIG_INVERSES;
    skeleton.bones[0].userData.joints = def.joints ?? null; // the animator places the bones by these
    skeleton.boneTexture && (skeleton.boneTexture.needsUpdate = true);
  }

  dispose() {
    for (const m of this.materials.values()) m.dispose();
    for (const t of this.tex) t.dispose();
    this.pattern.dispose();
  }
}
