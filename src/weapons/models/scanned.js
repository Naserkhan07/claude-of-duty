import { Assembly, box } from '../geometry.js';
import { sightOn } from './sights.js';
import { SCANNED } from '../gunkit.js';

/** An Assembly that also carries ready-made, textured geometry. */
class PackAssembly extends Assembly {
  constructor(name, kit, groups, shade = 1, sy = 1) {
    super(name);
    // on the floor and in other people's hands (kit.lod): the middle model where there is one
    const parts = groups.flatMap((g) => {
      const mid = kit.lod ? kit.pieces(`${g}~`) : [];
      return mid.length ? mid.map((p) => [p, 0]) : kit.pieces(g).map((p) => [p, kit.lod]);
    });
    this.ready = parts.map(([p, lod]) => [`gun:${p.mat}`, kit.geometry(p, lod, shade, sy)]);
  }

  build() {
    return [...super.build(), ...this.ready];
  }
}

const NAMES = { rifle: ['M4A1', 'carbine'], suppressed: ['M4-SD', 'suppressed'], smg: ['AKS-74U', 'smg'], ak: ['AK-12', 'rifle'], lmg: ['RPK-12', 'lmg'] };
const SHELL = { rifle: [0.0446, 0.00495], suppressed: [0.035, 0.00495], smg: [0.0395, 0.005], ak: [0.039, 0.0056], lmg: [0.0446, 0.00495] };

/** Where things mount: foregrip and laser (z along the left rail, clear of the sight). */
const MOUNT = { rifle: [-0.235, -0.365], suppressed: [-0.235, -0.365], smg: [-0.17, -0.165], ak: [-0.26, -0.33], lmg: [-0.26, -0.33] };
/** How much of the magazine there is. */
const MAGS = { std: 1, fast: 0.72, ext: 1.32 };
/** Support hand round a vertical post, and against a wedge. */
const POST = { finger: [0.34, -0.12, -0.93], back: [-0.93, 0, -0.34], base: [-0.05, -0.35, -1.0] };
const WEDGE = { finger: [0.3, 0.3, -0.9], back: [-0.72, -0.66, -0.2], base: [-0.05, -0.6, -0.9] };

export function buildScanned(id, kit, build) {
  const d = SCANNED[id];
  const m = kit.meta[d.meta];
  const bore = 0.075;
  const compact = id === 'smg';
  const body = new PackAssembly(`${id}-body`, kit, d.body, d.shade);
  const railTop = compact ? 0.112 : m.rail;
  const opticZ = compact ? -0.05 : -0.02;
  if (compact) {
    // the short AK has no top rail, so its sight sits on a bolt-on mount
    const mount = box(0.018, 0.012, 0.075, 0.002, 2);
    body.add(mount, 'alu', { y: railTop + 0.002, z: opticZ });
    mount.dispose();
  }
  const bolt = (name, x, y, z, roll) => body.ready.push(['gun:hard', kit.addon(name, x, y, z, roll)]);
  if (d.meta === 'ak12' || d.meta === 'lmg') bolt('cover', 0, railTop, 0);
  const { optic, at: sight } = sightOn(body, kit, bolt, build.optic, railTop + (compact && build.optic !== 'tube' ? 0.008 : 0), opticZ, compact);
  const handZ = compact ? -0.145 : -0.2;
  const [gripZ, laserZ] = MOUNT[id];
  const grip = build.under !== 'none' && build.under;
  const under = grip ? kit.reach(d.body, 1, -1, gripZ - 0.02, gripZ + 0.02) : 0;
  if (grip) bolt(grip, 0, under + 0.001, gripZ);
  if (build.laser === 'laser') bolt('laser', kit.reach(d.body, 0, -1, laserZ - 0.03, laserZ + 0.03) + 0.001, bore, laserZ, Math.PI / 2);
  const front = !['none', 'can'].includes(build.muzzle);
  if (front) bolt(build.muzzle, 0, bore, m.muzzle + 0.006);
  const post = grip === 'grip' || grip === 'stubby';
  const drum = d.mag === 'drum' && build.mag === 'fast'; // the machine gun's light option is a rifle magazine
  const magPart = drum ? 'ak12_mag' : d.mag;
  const magK = drum ? 1.15 : MAGS[build.mag] ?? 1;
  const magazine = new PackAssembly(`${id}-mag`, kit, magPart === 'ak12_mag' ? [] : [magPart], d.shade, magK);
  if (magPart === 'ak12_mag') magazine.ready.push(['gun:hard', kit.addon('akmag', 0, 0, 0).scale(1, magK, 1)]); // the scan's own is in pieces
  const portZ = m.mag[2] + 0.02;
  return {
    id,
    label: NAMES[id][0],
    fxClass: NAMES[id][1],
    body,
    moving: { magazine, trigger: new PackAssembly(`${id}-trigger`, kit, [d.trigger], d.shade) },
    nodes: {
      muzzle: [0, bore, m.muzzle - (front ? (build.muzzle === 'silencer' ? 0.152 : 0.05) : 0)],
      chamber: [0, bore, portZ],
      eject: [0.024, bore + 0.008, portZ],
      ejectDir: [0.88, 0.45, 0.24],
      sight,
      sightAxis: [0, 0, -1],
      ironSight: [0, railTop + 0.026, 0.038],
      gripR: {
        anchor: [0, m.trigger[1] - 0.034, 0.034],
        local: [0.0092, -0.03, -0.074],
        finger: [-0.12, -0.42, -0.9],
        back: [0.97, -0.02, 0.2],
        base: [-0.1, -0.35, -1.1],
        trigger: [0.002, m.trigger[1] - 0.02, m.trigger[2] - 0.006],
      },
      gripL: grip && grip !== 'bipod'
        ? { anchor: [0, under - (grip === 'grip' ? 0.046 : grip === 'stubby' ? 0.032 : 0.024), gripZ + (post ? 0 : 0.012)], local: [0.006, -0.03, -0.076], ...(post ? POST : WEDGE) }
        : { anchor: [0, bore, handZ], local: [0.004, -0.045, -0.072], finger: [0.42, 0.2, -0.885], back: [-0.35, -0.93, -0.1], base: [-0.1, -0.7, -0.9] },
      magSeat: { pos: m.mag, rot: [0, 0, 0] },
      magDrop: [0, -0.4, 0.02],
      chargeRest: { pos: [0.02, bore + 0.018, portZ + 0.03], rot: [0, 0, 0] },
      chargePull: [0, 0, 0.078],
      triggerPivot: { pos: m.trigger, rot: [0, 0, 0] },
      triggerPull: -0.34,
      opticGlass: optic,
    },
    shell: { caseLen: SHELL[id][0], rimR: SHELL[id][1] },
    magSize: { len: (d.mag === 'drum' && !drum ? 0.145 : 0.18) * magK, w: 0.024, d: 0.06 },
  };
}
