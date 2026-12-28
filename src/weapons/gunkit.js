/**
 * The Blender-made guns: public/models/guns.owm plus two texture sheets.
 * One kit serves the first-person view, third person, enemies and loot.
 */
import * as THREE from 'three';
import { hardGeometry, hardMaterial } from '../materials/hard.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadPack, loadTexture } from '../core/models.js';
import { BORE_ORIGIN, BORE_DIR } from '../ai/rig.js';

/** What each weapon is assembled from. `body` parts never move. */
export const SCANNED = {
  rifle: { meta: 'm4', body: ['m4_body'], mag: 'm4_mag', trigger: 'm4_trigger' },
  suppressed: { meta: 'sd', body: ['m4_body', 'can'], mag: 'm4_mag', trigger: 'm4_trigger', shade: 0.72 },
  smg: { meta: 'aks', body: ['aks_body'], mag: 'aks_mag', trigger: 'aks_trigger', shade: 1.2 },
  ak: { meta: 'ak12', body: ['ak12_body'], mag: 'ak12_mag', trigger: 'ak12_trigger', shade: 1.45 },
  lmg: { meta: 'lmg', body: ['ak12_body', 'heavy'], mag: 'drum', trigger: 'ak12_trigger', shade: 1.2 },
};

/** The finishes: one flat colour, running marble, or squares; three colours each. */
const PATTERN = `float gWave(vec3 p) { return sin(p.z * 46.0 + sin(p.y * 70.0 + p.z * 21.0) * 1.7) + sin(p.y * 90.0 - p.z * 33.0 + sin(p.z * 60.0) * 1.3); }
          vec3 gFinish(vec3 p) {
            float w = gWave(p);
            if (gSkinSet.y < 0.5) return gSkin[0];
            if (gSkinSet.y < 1.5) return mix(mix(gSkin[0], gSkin[1], smoothstep(-0.12, 0.12, w)), gSkin[2], smoothstep(1.02, 1.12, w));
            return mix(mix(gSkin[0], gSkin[1], step(0.5, fract(sin(dot(floor(p.zy * 130.0), vec2(12.99, 78.2))) * 43758.5))), gSkin[2], step(0.86, fract(sin(dot(floor(p.zy * 65.0), vec2(39.3, 11.1))) * 24634.6)));
          }`;

/** Flat stand-ins for the viewmodel's own materials, for the simplified gun: colour, then roughness and metalness. */
const PLAIN = [[/glass|lens/, [0.012, 0.03, 0.04, 0], [0.06, 0.3]], [/brass/, [0.4, 0.22, 0.05, 0], [0.35, 1]], [/bright/, [0.35, 0.36, 0.37, 0], [0.3, 1]], [/./, [0.02, 0.021, 0.023, 0], [0.55, 0.4]]];
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _one = new THREE.Vector3(1, 1, 1);

let _kit = null;
export const loadGuns = () => (_kit ??= new GunKit().load());

/** Third-person seat: puts the middle of the firing hand on the middle of the grip. */
export function gunToBind(gripPoint) {
  const bore = new THREE.Vector3(...BORE_DIR).normalize();
  const x = new THREE.Vector3().crossVectors(bore, new THREE.Vector3(0, 1, 0)).normalize();
  const y = new THREE.Vector3().crossVectors(x, bore).normalize();
  const m = new THREE.Matrix4().makeBasis(x, y, bore.clone().negate());
  const hand = new THREE.Vector3(...BORE_ORIGIN).addScaledVector(bore, 0.272).addScaledVector(y, -0.1);
  return m.setPosition(hand.sub(gripPoint.clone().applyMatrix4(m)));
}
export const SCANNED_GRIP = new THREE.Vector3(0, 0.021, 0.03);

class GunKit {
  async load() {
    const names = [0, 1].flatMap((n) => ['base', 'normal', 'orm'].map((k) => [`gun${n}_${k}.webp`, k === 'base']));
    const [pack, attach, side, ...tex] = await Promise.all([loadPack('guns.owm'), loadPack('attach.owm'), loadPack('sidearms.owm'), ...names.map(([f, srgb]) => loadTexture(f, { srgb, aniso: 8 }))]);
    this.pack = pack;
    this.attach = attach.parts;
    this.sideParts = side.parts;
    // dust settles in the pores of the coating, oil and fingerprints vary its shine
    this.hard = hardMaterial({ mud: 0.35, height: 0, scale: 14, grain: 1 });
    this.lod = 0;
    this.meta = pack.guns;
    this.tex = tex;
    this.materials = new Map();
    this.uni = {
      gSkin: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
      gSkinSet: { value: new THREE.Vector4(0, 0, 0, 0) }, // strength, pattern, shine, time
    };
    this.painted = this._painted(this.uni);
    return this;
  }

  /** `finished` guns wear the player's weapon skin; the others stay factory grey. */
  material(sheet, finished = false) {
    const key = `${sheet}${finished ? 's' : ''}`;
    if (this.materials.has(key)) return this.materials.get(key);
    const [map, normalMap, orm] = this.tex.slice(sheet * 3, sheet * 3 + 3);
    const m = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, vertexColors: true });
    m.normalScale.set(1, -1);
    m.name = `gun_${key}`;
    const uni = finished ? this.uni : { gSkin: this.uni.gSkin, gSkinSet: { value: new THREE.Vector4() } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uni);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGun = position;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vGun; uniform vec3 gSkin[3]; uniform vec4 gSkinSet; float gShine = 0.0;
          ${PATTERN}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          if (gSkinSet.x > 0.0) {
            float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
            vec3 c = gFinish(vGun);
            // scratches and grime survive the paint; the darkest parts stay bare
            float keep = smoothstep(0.004, 0.02, l);
            gShine = keep * gSkinSet.x;
            diffuseColor.rgb = mix(diffuseColor.rgb, c * clamp(0.35 + l * 7.0, 0.35, 1.25), gShine);
          }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, gSkinSet.z, gShine * 0.7);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, gSkinSet.w, gShine);');
    };
    m.customProgramCacheKey = () => 'ow-gun';
    this.materials.set(key, m);
    return m;
  }

  /** The hand-modelled guns: hard.js's surface, with the finish where the model is marked as paint. */
  _painted(uni) {
    const m = hardMaterial({ mud: 0.35, height: 0, scale: 14, grain: 1 });
    const base = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      base(sh, r);
      Object.assign(sh.uniforms, uni);
      sh.fragmentShader = sh.fragmentShader
        .replace('uniform sampler2D hNoise;', `uniform sampler2D hNoise; uniform vec3 gSkin[3]; uniform vec4 gSkinSet; ${PATTERN}`)
        .replace('float hChip = vColor.a *', `float gOn = vColor.a * gSkinSet.x;
        diffuseColor.rgb = mix(diffuseColor.rgb, gFinish(vObj) * clamp(0.45 + dot(vColor.rgb, vec3(12.0)), 0.45, 1.2), gOn);
        hRough = mix(hRough, gSkinSet.z, gOn * 0.75); hMetal = mix(hMetal, gSkinSet.w, gOn);
        float hChip = 0.35 * vColor.a *`);
    };
    m.customProgramCacheKey = () => 'ow-hard-gun';
    m.name = 'gun_paint';
    return m;
  }

  setSkin(sk) {
    const g = sk?.gun;
    this.uni.gSkinSet.value.set(g ? 1 : 0, g?.pattern ?? 0, g?.rough ?? 0.4, g?.metal ?? 0.2);
    (g?.colours ?? []).forEach((c, i) => this.uni.gSkin.value[i].set(c));
  }

  /** A bolted-on part (tools/blender/attach.py), moved to where it mounts. */
  addon(name, x, y, z, roll = 0, scale = 1, lod = this.lod) {
    const g = hardGeometry(this.attach.get(name), lod).clone();
    if (scale !== 1) g.scale(scale, scale, scale);
    return g.rotateZ(roll).translate(x, y, z);
  }

  /** A piece of the hand-modelled guns; `sy` stretches a magazine. */
  side(name, sy = 1, lod = this.lod) {
    const g = hardGeometry(this.sideParts.get(name), lod).clone();
    return sy === 1 ? g : g.scale(1, sy, 1);
  }

  /** How far the gun reaches along `axis` (0 x, 1 y; `sign` which way) inside a window. */
  reach(groups, axis, sign, z0, z1, other = 0.012) {
    let far = -Infinity;
    for (const g of groups) for (const p of this.pieces(g)) for (let i = 0; i < p.count; i++) {
      const v = [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]];
      if (v[2] < z0 || v[2] > z1 || Math.abs(axis ? v[0] : v[1] - 0.075) > other) continue;
      far = Math.max(far, v[axis] * sign);
    }
    return far * sign;
  }

  /** Pack parts of one group: { sheet, part }[] */
  pieces(group) {
    return [...this.pack.parts.values()].filter((p) => p.group === group);
  }

  geometry(p, lod = this.lod, shade = 1, sy = 1) {
    const g = new THREE.BufferGeometry();
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) for (let k = 0; k < 3; k++) col[i * 3 + k] = (p.col[i * 4 + k] / 255) ** 2 * 2 * shade;
    g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(p.nrm, 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2, true));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(p.lods[lod], 1));
    return sy === 1 ? g : g.clone().scale(1, sy, 1);
  }

  /** Flatten a built model into one geometry with a group per material. */
  merge(model) {
    const n = model.nodes;
    const rest = { magazine: n.magSeat, slide: n.slideRest, trigger: n.triggerPivot };
    const by = new Map();
    const put = (asm, at) => {
      for (const [key, geo] of asm.build()) {
        let g = geo.index ? geo.toNonIndexed() : geo;
        if (at) {
          g = g === geo ? g.clone() : g;
          g.applyMatrix4(_m.compose(_p.fromArray(at.pos), _q.setFromEuler(_e.fromArray([...(at.rot ?? [0, 0, 0]), 'XYZ'])), _one));
        }
        const count = g.attributes.position.count;
        const sheet = /^gun:(\d)$/.exec(key)?.[1];
        const mat = sheet ? +sheet : key === 'gun:paint' ? 'paint' : 'hard';
        const own = key.startsWith('gun:');
        const flat = own ? null : PLAIN.find(([re]) => re.test(key)) ?? PLAIN[PLAIN.length - 1];
        const src = g.attributes.color, sf = g.attributes.surf, uv = g.attributes.uv;
        const col = new Float32Array(count * 4), surf = new Float32Array(count * 2), tex = new Float32Array(count * 2);
        for (let i = 0; i < count; i++) {
          col.set(flat ? flat[1] : [src.getX(i), src.getY(i), src.getZ(i), src.itemSize > 3 ? src.getW(i) : 1], i * 4);
          if (flat) surf.set(flat[2], i * 2);
          else if (sf) surf.set([sf.getX(i), sf.getY(i)], i * 2);
          if (uv && sheet) tex.set([uv.getX(i), uv.getY(i)], i * 2);
        }
        const o = new THREE.BufferGeometry();
        const pos = new Float32Array(count * 3), nrm = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          pos.set(_p.fromBufferAttribute(g.attributes.position, i).toArray(), i * 3);
          nrm.set(_p.fromBufferAttribute(g.attributes.normal, i).toArray(), i * 3);
        }
        for (const [k, a, s] of [['position', pos, 3], ['normal', nrm, 3], ['uv', tex, 2], ['color', col, 4], ['surf', surf, 2]]) o.setAttribute(k, new THREE.BufferAttribute(a, s));
        if (!by.has(mat)) by.set(mat, []);
        by.get(mat).push(o);
      }
    };
    put(model.body, null);
    for (const [k, asm] of Object.entries(model.moving)) put(asm, rest[k]);
    const keys = [...by.keys()];
    const geometry = mergeGeometries(keys.map((k) => mergeGeometries(by.get(k))), true);
    geometry.computeBoundingSphere();
    const mats = (on) => keys.map((k) => (typeof k === 'number' ? this.material(k, on) : k === 'paint' && on ? this.painted : this.hard));
    return { geometry, plain: mats(false), skinned: mats(true) };
  }

  /** The whole gun, simplified and merged, for hands and floors; `mid` is the better one for people close by. */
  low(id, mid = false) {
    const at_ = mid && this.pieces(`${SCANNED[id].body[0]}~`).length ? ['~', 0] : ['', 1];
    const d = SCANNED[id];
    const seat = this.meta[d.meta].mag;
    const list = [...d.body.flatMap((b) => this.pieces(b + at_[0]).map((p) => [p, null])), ...this.pieces(d.mag + at_[0]).map((p) => [p, seat])].sort((a, b) => a[0].mat - b[0].mat);
    const n = list.reduce((s, [p]) => s + p.lods[at_[1]].length, 0);
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
    const groups = [];
    let at = 0;
    for (const [p, off] of list) {
      if (groups.at(-1)?.sheet !== p.mat) groups.push({ sheet: p.mat, start: at, count: 0 });
      for (const i of p.lods[at_[1]]) {
        for (let k = 0; k < 3; k++) {
          pos[at * 3 + k] = p.pos[i * 3 + k] + (off?.[k] ?? 0);
          nrm[at * 3 + k] = p.nrm[i * 3 + k] / 127;
          col[at * 3 + k] = (p.col[i * 4 + k] / 255) ** 2 * 2 * (d.shade ?? 1);
        }
        uv[at * 2] = p.uv[i * 2] / 65535; uv[at * 2 + 1] = p.uv[i * 2 + 1] / 65535;
        at++;
      }
      groups.at(-1).count = at - groups.at(-1).start;
    }
    return { pos, nrm, uv, col, count: n, groups };
  }
}
