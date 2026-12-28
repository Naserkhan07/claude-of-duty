/**
 * What the first-person arms wear (tools/blender/arms.py): a jacket sleeve, a
 * sleeve rolled above a bare forearm with a watch, or a steel guard strapped
 * over the sleeve. One sheet, dyed to the operator: cloth colour or camouflage,
 * skin tone, glove colour.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadPack, loadTexture } from '../core/models.js';
import { hardGeometry, hardMaterial } from '../materials/hard.js';

const CLOTH = 0.46; // the sheet's average cloth and skin, which a colour is divided by
const SKIN = [0.5, 0.285, 0.195];
const AROUND = { fore: 0.3, upper: 0.42, cuff: 0.235, roll: 0.33, band: 0.35, bare: 0.26 };
const STYLES = {
  jacket: { fore: ['fore', 'cuff'], hard: [] },
  guard: { fore: ['fore', 'cuff'], hard: ['guard'] },
  rolled: { fore: ['bare', 'roll', 'band'], hard: ['watch'] },
};

let _kit = null;
export const loadArms = () => (_kit ??= new ArmKit().load());

class ArmKit {
  async load() {
    const [pack, map, normalMap, orm] = await Promise.all([
      loadPack('arms.owm'),
      loadTexture('arm_base.webp', { srgb: true, aniso: 8 }),
      loadTexture('arm_normal.webp', { aniso: 8 }),
      loadTexture('arm_orm.webp', { aniso: 4 }),
    ]);
    this.parts = pack.parts;
    this.cache = new Map();
    this.hard = hardMaterial({ mud: 0.35, height: 0, scale: 14, grain: 1 });
    this.uni = {
      sCloth: { value: new THREE.Color(0.1, 0.1, 0.1) },
      sSkin: { value: new THREE.Vector3(1, 1, 1) },
      sCamo: { value: [0, 1, 2, 3].map(() => new THREE.Color()) },
      sCamoSet: { value: new THREE.Vector3(1, 0, 0) }, // scale, pattern, on
      sPattern: { value: blank() },
    };
    const m = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, roughness: 1, metalness: 0 });
    m.normalScale.set(1, -1);
    m.name = 'arm_sleeve';
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uni);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aLay; varying vec3 vLay;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLay = aLay;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          precision highp sampler2DArray;
          varying vec3 vLay; uniform vec3 sCloth; uniform vec3 sSkin; uniform vec3 sCamo[4]; uniform vec3 sCamoSet; uniform sampler2DArray sPattern;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          if (vLay.z > 0.5) diffuseColor.rgb *= sSkin;
          else {
            vec3 dye = sCloth;
            if (sCamoSet.z > 0.5) {
              vec3 f = texture(sPattern, vec3(vLay.xy * sCamoSet.x, sCamoSet.y)).rgb;
              dye = mix(mix(mix(sCamo[0], sCamo[1], smoothstep(0.52, 0.56, f.r)), sCamo[2], smoothstep(0.57, 0.61, f.g)), sCamo[3], smoothstep(0.63, 0.67, f.b));
            }
            diffuseColor.rgb *= dye * ${(1 / CLOTH).toFixed(3)};
          }`)
        .replace('#include <lights_fragment_begin>', `
          // light in the loose fibres at the edge of cloth, blood under the edge of skin
          float sEdge = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
          material.diffuseColor *= vLay.z > 0.5 ? vec3(1.0) + vec3(0.30, 0.05, 0.0) * sEdge : vec3(1.0 + 0.55 * sEdge);
          #include <lights_fragment_begin>`);
    };
    m.customProgramCacheKey = () => 'ow-sleeve';
    this.material = m;
    return this;
  }

  /** Parts merged into one mesh, each vertex knowing where it lies on the cloth in metres. */
  _merge(names) {
    const key = names.join();
    if (this.cache.has(key)) return this.cache.get(key);
    const g = mergeGeometries(names.map((n) => {
      const p = this.parts.get(n);
      const o = new THREE.BufferGeometry();
      const lay = new Float32Array(p.count * 3);
      const us = [], turn = AROUND[n];
      for (let i = 0; i < p.count; i++) us.push(p.uv[i * 2] / 65535);
      const lo = Math.min(...us), hi = Math.max(...us);
      for (let i = 0; i < p.count; i++) lay.set([((us[i] - lo) / (hi - lo)) * turn + turn * 7, p.pos[i * 3 + 2], n === 'bare' ? 1 : 0], i * 3);
      o.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(p.pos), 3));
      o.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(p.nrm, (v) => v / 127), 3));
      o.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(p.uv, (v) => v / 65535), 2));
      o.setAttribute('aLay', new THREE.BufferAttribute(lay, 3));
      o.setIndex([...p.lods[0]]);
      return o;
    }));
    this.cache.set(key, g);
    return g;
  }

  /** @returns {{ upper, fore, hard, material, metal }} geometry for one style of sleeve; shared, never dispose it */
  dress(style) {
    const s = STYLES[style] ?? STYLES.jacket;
    return { upper: this._merge(['upper']), fore: this._merge(s.fore), hard: s.hard[0] ? hardGeometry(this.parts.get(s.hard[0]), 0) : null, material: this.material, metal: this.hard };
  }

  /** @param {{ cloth, skin, camo, pattern }} look colours as hex; camo is roster.js's CAMO entry or null */
  dye(look) {
    const u = this.uni;
    u.sCloth.value.set(look.cloth);
    const k = new THREE.Color(look.skin);
    u.sSkin.value.set(k.r / SKIN[0], k.g / SKIN[1], k.b / SKIN[2]);
    if (look.camo && look.pattern) {
      look.camo.c.forEach((c, i) => u.sCamo.value[i].set(c));
      u.sPattern.value = look.pattern;
    }
    u.sCamoSet.value.set((look.camo?.scale ?? 1) * 2.4, // seen from half a metre: the pattern as printed on the cloth
      look.camo?.kind ?? 0, look.camo && look.pattern ? 1 : 0);
  }
}

/** The shader wants an array texture even when nobody wears camouflage. */
function blank() {
  const t = new THREE.DataArrayTexture(new Uint8Array(4), 1, 1, 1);
  t.needsUpdate = true;
  return t;
}
