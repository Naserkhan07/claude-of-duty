import { Assembly, box, blob, extrude, roundRect, latheZ, rodZ, mergeAll } from '../geometry.js';
import {
  addBarrel,
  addTankerBrake,
  addHandguard,
  addRail,
  addPistolGrip,
  addBipod,
  addRollmark,
  addQdSocket,
  addPin,
  buildMagazine,
  buildScope,
  triggerPart,
  cartridge,
} from '../parts.js';

/**
 * AX-MC .338 Lapua — long-range bolt-action precision sniper rifle on a Coyote
 * FDE aluminum chassis with a free-float octagonal handguard, fluted heavy
 * barrel, 3-chamber tanker brake, folded bipod, precision magnified scope and
 * adjustable cheek-riser buttstock.
 */
export function buildSniper() {
  const bore = 0.075;
  const rRec = 0.02;
  const railTop = bore + 0.0285;
  const zRecRear = 0.078;
  const zRecFront = -0.145;
  const portZ = -0.048;
  const magZ = -0.068;
  const hgZ0 = -0.148;
  const hgZ1 = -0.43;
  const hgR = 0.0245;
  const zBarrelEnd = -0.59;
  const opticY = bore + 0.067;
  const opticZ = -0.045;

  const body = new Assembly('sniper-body');

  // ---- cylindrical precision receiver + FDE chassis bedding block --------
  const recLen = zRecRear - zRecFront;
  const recCz = (zRecRear + zRecFront) * 0.5;
  const rec = latheZ(
    [
      [0, 0],
      [0, rRec],
      [recLen, rRec],
      [recLen, 0],
    ],
    22
  );
  body.add(rec, 'steel_black', { y: bore, z: zRecRear, ry: Math.PI });
  rec.dispose();

  const chassis = box(0.036, 0.034, recLen + 0.014, 0.0022, 2);
  body.add(chassis, 'polymer_tan', { y: bore - 0.02, z: recCz });
  chassis.dispose();
  addRollmark(body, 'cavity', { x: -0.0185, y: bore - 0.022, z: -0.022, h: 0.0036 });

  // Bolt handle slot + ejection port.
  const cav = box(0.012, 0.018, 0.078, 0.001, 1);
  body.add(cav, 'cavity', { x: 0.016, y: bore + 0.002, z: portZ });
  cav.dispose();

  // Trigger guard.
  const guardOuter = [
    [-0.026, 0],
    [0.028, 0],
    [0.03, -0.006],
    [0.026, -0.022],
    [0.016, -0.027],
    [-0.018, -0.027],
    [-0.026, -0.021],
  ];
  const guardInner = [
    [-0.021, -0.003],
    [0.022, -0.003],
    [0.023, -0.008],
    [0.02, -0.02],
    [0.013, -0.023],
    [-0.015, -0.023],
    [-0.02, -0.019],
  ];
  const guard = extrude(guardOuter, 0.017, { bevel: 0.001, holes: [guardInner] });
  guard.rotateY(Math.PI / 2);
  body.add(guard, 'polymer_tan', { y: bore - 0.032, z: -0.012 });
  guard.dispose();
  addPin(body, 'steel', 0, bore - 0.026, -0.04, 0.0026, 0.038);

  // Continuous monolithic top rail.
  addRail(body, 'alu', hgZ1 + 0.006, zRecRear - 0.008, railTop);

  // ---- heavy fluted barrel + 3-chamber tanker brake ----------------------
  addBarrel(body, 'steel', 'cavity', {
    y: bore,
    zBreech: zRecFront + 0.02,
    zMuzzle: zBarrelEnd,
    rChamber: 0.0145,
    rBarrel: 0.0102,
    rGas: 0.0106,
    gasAt: -0.45,
    knurl: false,
  });
  const muzzle = addTankerBrake(body, 'steel_soot', 'cavity', zBarrelEnd, 0.0102, bore);

  // ---- FDE chassis handguard + folded bipod -----------------------------
  const handZ = -0.245;
  addHandguard(body, 'polymer_tan', {
    matPanel: 'polymer_tan',
    y: bore,
    z0: hgZ0,
    z1: hgZ1,
    r: hgR,
    sides: 8,
    slatW: 0.0172,
    slatT: 0.0038,
    slots: 5,
    braces: 3,
    topFrom: handZ + 0.05,
    topTo: hgZ1 + 0.05,
  });
  addBipod(body, 'alu', 'rubber', { y: bore - hgR - 0.002, z: hgZ1 + 0.035, legLen: 0.165, forward: false });
  addQdSocket(body, 'alu', 'steel', -hgR + 0.001, bore - 0.008, hgZ0 - 0.04, 'x', 0.005);

  // ---- furniture: pistol grip + precision sniper buttstock ---------------
  addPistolGrip(body, 'polymer', 'rubber', { y: 0.035, z: 0.015, angle: 0.36, len: 0.108, w: 0.031 });

  const stockLen = 0.21;
  const stockBody = extrude(
    [
      [0, bore + 0.008],
      [stockLen, bore + 0.002],
      [stockLen, bore - 0.074],
      [stockLen - 0.025, bore - 0.074],
      [0.085, bore - 0.068],
      [0.015, bore - 0.038],
      [0, bore - 0.028],
    ],
    0.036,
    {
      bevel: 0.003,
      bevelSegments: 2,
      holes: [
        [
          [0.045, bore - 0.012],
          [0.145, bore - 0.014],
          [0.145, bore - 0.046],
          [0.045, bore - 0.038],
        ],
      ],
    }
  );
  stockBody.rotateY(-Math.PI / 2);
  body.add(stockBody, 'polymer_tan', { z: zRecRear - 0.004 });
  stockBody.dispose();

  // Adjustable black polymer cheek riser + rubber butt pad.
  const cheek = blob(0.042, 0.018, 0.105, 0.005, 3);
  body.add(cheek, 'polymer', { y: bore + 0.015, z: zRecRear + 0.1 });
  cheek.dispose();
  const pad = blob(0.044, 0.078, 0.016, 0.0045, 3);
  body.add(pad, 'rubber', { y: bore - 0.036, z: zRecRear + stockLen + 0.002 });
  pad.dispose();

  // ---- precision magnified scope -----------------------------------------
  const optic = buildScope(body, {
    rTube: 0.0165,
    len: 0.142,
    y: opticY,
    z: opticZ,
    railTop,
    matBody: 'alu_fine',
    matSteel: 'steel',
  });

  // ---- moving parts ------------------------------------------------------
  const magazine = new Assembly('sniper-mag');
  const mag = buildMagazine(magazine, null, {
    w: 0.028,
    d: 0.088,
    len: 0.135,
    curve: 0.004,
    segs: 5,
    witness: 3,
    caseLen: 0.068,
    rimR: 0.0074,
    bulletLen: 0.026,
    poly: 'polymer',
  });

  // Cylindrical precision bolt + swept bolt handle on right side.
  const bolt = new Assembly('sniper-bolt');
  const boltCyl = latheZ(
    [
      [0, 0.011],
      [0.095, 0.011],
      [0.105, 0.014],
      [0.118, 0.014],
      [0.118, 0],
    ],
    18
  );
  bolt.add(boltCyl, 'steel_bright', { y: bore, z: portZ - 0.035 });
  boltCyl.dispose();
  const handleStem = rodZ(0.0038, 0.0038, 0.032, 12, 0.0005);
  bolt.add(handleStem, 'steel_black', { x: 0.024, y: bore - 0.006, z: portZ + 0.056, ry: Math.PI / 2, rz: -0.45 });
  handleStem.dispose();
  const knob = blob(0.014, 0.014, 0.018, 0.005, 3);
  bolt.add(knob, 'steel_black', { x: 0.038, y: bore - 0.015, z: portZ + 0.062 });
  knob.dispose();
  const chamberRound = cartridge(0.068, 0.0074, 0.026);
  bolt.add(chamberRound.brass, 'brass', { y: bore, z: portZ - 0.055, ry: Math.PI });
  chamberRound.brass.dispose();
  chamberRound.bullet.dispose();

  const charging = new Assembly('sniper-charging');
  const chParts = box(0.012, 0.012, 0.016, 0.001, 1);
  charging.add(chParts, 'steel_black', {});
  chParts.dispose();

  const trigger = new Assembly('sniper-trigger');
  const trg = triggerPart('steel_bright');
  trigger.add(trg.geo, 'steel_bright', {});
  trg.geo.dispose();

  return {
    id: 'sniper',
    label: 'AX-MC .338',
    fxClass: 'sniper',
    body,
    moving: { magazine, charging, bolt, trigger },
    nodes: {
      muzzle: [0, bore, muzzle.crownZ],
      chamber: [0, bore, portZ],
      eject: [0.024, bore + 0.004, portZ],
      ejectDir: [0.85, 0.48, 0.25],
      sight: [0, opticY, optic.lensZ],
      sightAxis: [0, 0, -1],
      ironSight: [0, railTop + 0.02, 0.035],
      gripR: {
        pos: [0.0251, 0.06, 0.1223],
        finger: [0.05, -0.55, -0.833],
        back: [1, 0.03, 0.04],
      },
      gripL: {
        pos: [-0.1, 0.0734, handZ + 0.0252],
        finger: [0.8977, -0.3267, -0.2955],
        back: [-0.2784, -0.7648, 0.581],
      },
      handguard: {
        axis: [0, bore, 0],
        dir: [0, 0, 1],
        r: hgR + 0.0038,
        z0: hgZ0,
        z1: hgZ1,
      },
      magSeat: { pos: [0, 0.046, magZ], rot: [0.02, 0, 0] },
      magDrop: [0, -0.4, 0.02],
      chargeRest: { pos: [0.036, bore - 0.015, portZ + 0.062], rot: [0, 0, 0] },
      chargePull: [0, 0, 0.085],
      boltRest: { pos: [0, 0, 0], rot: [0, 0, 0] },
      boltTravel: [0, 0, 0.085],
      triggerPivot: { pos: [0, 0.043, -0.0055], rot: [0, 0, 0] },
      triggerPull: -0.32,
      opticGlass: optic,
    },
    shell: { caseLen: 0.068, rimR: 0.0074 },
    magSize: { len: mag.len, w: mag.w, d: mag.d },
  };
}
