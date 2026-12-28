import { Assembly } from '../geometry.js';
import { buildMiniReflex, buildScope } from '../parts.js';
import { sightOn } from './sights.js';

/**
 * Pistol, pump shotgun and bolt rifle: public/models/sidearms.owm, modelled from
 * nothing by tools/blender/sidearms.py. The nodes say where the hands, the sight
 * and the moving parts go; they and the Blender file share one set of measures.
 */
class SideAssembly extends Assembly {
  constructor(name, kit, part, sy = 1) {
    super(name);
    this.ready = [['gun:paint', kit.side(part, sy)]];
  }

  build() { return [...super.build(), ...this.ready]; }
}

const MAGS = { std: 1, fast: 0.74, ext: 1.34 };
const LONG_GRIP = { pos: [0.0251, 0.06, 0.1223], finger: [0.05, -0.55, -0.833], back: [1, 0.03, 0.04] };

export function buildSide(id, kit, build) {
  const mag = MAGS[build.mag] ?? 1;
  const asm = (part, sy) => new SideAssembly(`${id}-${part}`, kit, `${id}_${part}`, sy);
  const body = asm('body');
  const bolt = (name, x, y, z, roll, scale) => body.ready.push(['gun:hard', kit.addon(name, x, y, z, roll, scale)]);
  const muzzleAt = (bore, z) => {
    if (build.muzzle === 'none') return z;
    bolt(build.muzzle, 0, bore, z + 0.006, 0, id === 'pistol' ? 0.82 : 1);
    return z - (build.muzzle === 'silencer' ? 0.15 : 0.052) * (id === 'pistol' ? 0.82 : 1);
  };

  if (id === 'pistol') {
    const bore = 0.036, rear = 0.052, rake = 0.32;
    const slide = asm('slide');
    let optic = null;
    let sight = [0, bore + 0.0166, rear - 0.012];
    if (build.optic === 'mini' && kit.lod) slide.ready.push(['gun:hard', kit.addon('dot', 0, 0.008, rear - 0.034, 0, 0.72)]);
    else if (build.optic === 'mini') {
      optic = buildMiniReflex(slide, { w: 0.0246, h: 0.021, len: 0.0455, y: 0.0142, z: rear - 0.038, matBody: 'alu_fine' });
      sight = [0, bore + 0.0142 + 0.021 * 0.56, rear - 0.038 + 0.0455 * 0.14];
    }
    const front = muzzleAt(bore, -0.1335);
    if (build.laser === 'laser') bolt('laser', 0, bore - 0.0245, -0.088, Math.PI, 0.62);
    return {
      id, label: 'P-19', fxClass: 'pistol', body,
      moving: { magazine: asm('mag', mag), trigger: asm('trigger'), slide },
      nodes: {
        muzzle: [0, bore, front], chamber: [0, bore, 0.002], eject: [0.017, bore + 0.005, 0.002], ejectDir: [0.82, 0.52, 0.24],
        sight, sightAxis: [0, 0, -1], ironSight: [0, bore + 0.0189, rear - 0.012],
        gripR: { pos: [0.028, 0.003, 0.07], finger: [0, -0.315, -0.949], back: [0.98, 0, -0.2] },
        gripL: { pos: [-0.03, -0.012, 0.076], finger: [0.34, -0.28, -0.9], back: [0.15, 0.93, -0.33] },
        magSeat: { pos: [0, bore - 0.03, 0.019], rot: [-rake, 0, 0] }, magDrop: [0, -0.42, 0.05],
        slideRest: { pos: [0, bore, 0], rot: [0, 0, 0] }, slideTravel: [0, 0, 0.0225],
        triggerPivot: { pos: [0, bore - 0.0135, -0.0165], rot: [0, 0, 0] }, triggerPull: -0.3, opticGlass: optic,
      },
      shell: { caseLen: 0.0192, rimR: 0.00478 }, magSize: { len: 0.098 * mag, w: 0.0212, d: 0.0295 },
    };
  }

  const gun = id === 'shotgun'
    ? { label: 'M870 TAC', bore: 0.074, port: -0.045, rail: 0.0985, z: -0.02, end: -0.495, pump: [0, 0, 0.055], pull: -0.34, trig: 0.042, magR: 0.05, mag: 0.142, w: 0.027, d: 0.072, laser: [-0.0175, -0.105], eject: [0.022, 0.076, -0.045], shell: { caseLen: 0.065, rimR: 0.0088 } }
    : { label: 'AX-MC .338', bore: 0.075, port: -0.048, rail: 0.1035, z: -0.045, end: -0.59, pull: -0.32, trig: 0.043, magR: 0.02, mag: 0.104, w: 0.028, d: 0.088, laser: [-0.0235, -0.375], eject: [0.024, 0.079, -0.048], shell: { caseLen: 0.068, rimR: 0.0074 } };
  const handZ = -0.245;
  let sight;
  if (kit.lod) sight = sightOn(body, kit, bolt, build.optic === 'mini' ? 'dot' : build.optic, gun.rail, gun.z);
  else if (build.optic === 'mini') {
    const g = buildMiniReflex(body, { w: 0.028, h: 0.024, len: 0.048, y: gun.rail + 0.002, z: gun.z, matBody: 'alu_fine' });
    sight = { optic: g, at: [0, gun.rail + 0.002 + 0.024 * 0.56, gun.z + 0.048 * 0.14] };
  } else if (build.optic === 'scope') {
    const y = 0.142;
    const g = buildScope(body, { rTube: 0.0165, len: 0.142, y, z: gun.z, railTop: gun.rail, matBody: 'alu_fine', matSteel: 'steel' });
    sight = { optic: g, at: [0, y, g.lensZ] };
  } else sight = sightOn(body, kit, bolt, build.optic, gun.rail, gun.z);
  if (build.laser === 'laser') bolt('laser', gun.laser[0], gun.bore, gun.laser[1], Math.PI / 2);
  const front = id === 'sniper' ? muzzleAt(gun.bore, gun.end) : gun.end;
  if (id === 'sniper' && build.under && build.under !== 'none') bolt(build.under, 0, gun.bore - 0.0245, build.under === 'bipod' ? -0.395 : -0.29);
  const moving = { magazine: asm('mag', mag), bolt: asm('bolt'), trigger: asm('trigger') };
  if (gun.pump) moving.pump = asm('pump');
  return {
    id, label: gun.label, fxClass: id, body, moving,
    nodes: {
      muzzle: [0, gun.bore, front - 0.004], chamber: [0, gun.bore, gun.port], eject: gun.eject, ejectDir: [0.88, 0.45, 0.25],
      sight: sight.at, sightAxis: [0, 0, -1], ironSight: [0, gun.rail + 0.018, 0.035],
      gripR: LONG_GRIP,
      gripL: id === 'shotgun'
        ? { pos: [-0.098, 0.0465, handZ + 0.0252], finger: [0.8977, -0.3267, -0.2955], back: [-0.2784, -0.7648, 0.581] }
        : { pos: [-0.1, 0.0734, handZ + 0.0252], finger: [0.8977, -0.3267, -0.2955], back: [-0.2784, -0.7648, 0.581] },
      magSeat: { pos: [0, 0.046, -0.068], rot: [gun.magR, 0, 0] }, magDrop: [0, -0.4, 0.02],
      ...(id === 'sniper' ? { chargeRest: { pos: [0.036, 0.06, 0.014], rot: [0, 0, 0] }, chargePull: [0, 0, 0.085] } : { pumpRest: { pos: [0, 0, 0], rot: [0, 0, 0] }, pumpTravel: gun.pump }),
      boltRest: { pos: [0, 0, 0], rot: [0, 0, 0] }, boltTravel: [0, 0, id === 'sniper' ? 0.085 : 0.066],
      triggerPivot: { pos: [0, gun.trig, -0.0055], rot: [0, 0, 0] }, triggerPull: gun.pull, opticGlass: sight.optic,
    },
    shell: gun.shell, magSize: { len: gun.mag * mag, w: gun.w, d: gun.d },
  };
}
