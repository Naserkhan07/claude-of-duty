import { Assembly, box, blob, extrude, roundRect, latheZ, rodZ, mergeAll } from '../geometry.js';
import {
  addBarrel,
  addSuppressor,
  addHandguard,
  addUpperReceiver,
  addLowerReceiver,
  addBoltCarrier,
  addRail,
  addPistolGrip,
  addFrontSight,
  addRearSight,
  addRollmark,
  addQdSocket,
  addPin,
  buildMagazine,
  buildOptic,
  chargingHandlePart,
  selectorPart,
  triggerPart,
  cartridge,
} from '../parts.js';

/**
 * MCX-SD .300 BLK — integrally suppressed stealth carbine in two-tone Coyote
 * FDE / anodised black with a recessed baffle suppressor emerging from a wider
 * monolithic M-LOK shroud, folding PDW strut stock and tube red dot.
 */
export function buildSuppressed() {
  const bore = 0.075;
  const rUpper = 0.0195;
  const railTop = bore + 0.0286;
  const zUpperRear = 0.056;
  const zUpperFront = -0.142;
  const portZ = -0.052;
  const magZ = -0.058;
  const magTilt = 0.08;
  const hgZ0 = -0.144;
  const hgZ1 = -0.34;
  const hgR = 0.0258;
  const zBarrelEnd = -0.27;
  const opticY = bore + 0.067;
  const opticZ = -0.02;

  const body = new Assembly('suppressed-body');

  // ---- two-tone FDE upper & lower receivers ------------------------------
  addUpperReceiver(body, 'polymer_tan', 'steel', 'cavity', {
    zRear: zUpperRear,
    zFront: zUpperFront,
    bore,
    r: rUpper,
    portZ,
    railTop,
  });

  addLowerReceiver(body, 'polymer_tan', 'steel', {
    bore,
    zRear: zUpperRear + 0.004,
    zFront: -0.088,
    w: 0.0248,
    magW: 0.0292,
    magD: 0.0672,
    magTop: 0.049,
    magBottom: 0.008,
    magZ,
    magTilt,
    triggerZ: -0.012,
    gripAngle: 0.38,
  });

  addPin(body, 'steel', 0, 0.0555, -0.083, 0.0028, 0.026);
  addPin(body, 'steel', 0, 0.0555, 0.0455, 0.0028, 0.026);
  addRollmark(body, 'cavity', { x: -0.015, y: 0.0355, z: -0.031, h: 0.0036 });

  // ---- recessed suppressor tucked inside the wide M-LOK handguard --------
  addBarrel(body, 'steel', 'cavity', {
    y: bore,
    zBreech: -0.1,
    zMuzzle: zBarrelEnd,
    rChamber: 0.0112,
    rBarrel: 0.008,
    rGas: 0.0098,
    gasAt: -0.23,
  });
  const muzzle = addSuppressor(body, 'steel_black', 'steel', 'cavity', {
    y: bore,
    zRear: zBarrelEnd + 0.015,
    len: 0.175,
    r: 0.0195,
    rBore: 0.0052,
  });

  // ---- wide monolithic handguard + continuous top rail -------------------
  const handZ = -0.232;
  addHandguard(body, 'alu', {
    matPanel: 'polymer',
    y: bore,
    z0: hgZ0,
    z1: hgZ1,
    r: hgR,
    sides: 8,
    slatW: 0.0175,
    slatT: 0.0036,
    slots: 4,
    braces: 3,
    topFrom: handZ + 0.048,
    topTo: hgZ1 + 0.048,
  });
  addRail(body, 'alu', hgZ1 + 0.004, hgZ0 - 0.002, railTop);
  addQdSocket(body, 'alu', 'steel', -hgR + 0.001, bore - 0.008, hgZ0 - 0.035, 'x', 0.005);

  // ---- furniture: pistol grip + PDW sliding-rod stock --------------------
  addPistolGrip(body, 'polymer', 'rubber', { y: 0.035, z: 0.015, angle: 0.38, len: 0.108, w: 0.031 });

  const stockRear = 0.225;
  const stockMount = box(0.034, 0.034, 0.026, 0.002, 2);
  body.add(stockMount, 'alu', { y: bore - 0.012, z: zUpperRear + 0.01 });
  stockMount.dispose();
  for (const sx of [-1, 1]) {
    const rod = rodZ(0.0048, 0.0048, stockRear - zUpperRear, 12, 0.0004);
    body.add(rod, 'steel_black', { x: sx * 0.014, y: bore - 0.012, z: (zUpperRear + stockRear) * 0.5 });
    rod.dispose();
  }
  const butt = box(0.036, 0.072, 0.018, 0.003, 2);
  body.add(butt, 'polymer', { y: bore - 0.022, z: stockRear });
  butt.dispose();
  const pad = blob(0.038, 0.07, 0.012, 0.004, 3);
  body.add(pad, 'rubber', { y: bore - 0.022, z: stockRear + 0.01 });
  pad.dispose();

  // ---- sights ------------------------------------------------------------
  const optic = buildOptic(body, {
    rTube: 0.0155,
    len: 0.052,
    hood: 0.007,
    y: opticY,
    z: opticZ,
    railTop,
    matBody: 'alu_fine',
    matSteel: 'steel',
  });
  addFrontSight(body, 'polymer', 'alu', 0, railTop, -0.32, false);
  addRearSight(body, 'polymer', 'alu', 0, railTop, -0.112, false);

  // ---- moving parts ------------------------------------------------------
  const magazine = new Assembly('suppressed-mag');
  const mag = buildMagazine(magazine, null, {
    w: 0.0255,
    d: 0.0655,
    len: 0.212,
    curve: 0.028,
    segs: 8,
    witness: 4,
    caseLen: 0.035,
    rimR: 0.00495,
    bulletLen: 0.023,
    poly: 'polymer_tan',
  });

  const charging = new Assembly('suppressed-charging');
  const chG = chargingHandlePart();
  charging.add(chG, 'alu', {});
  chG.dispose();

  const bolt = new Assembly('suppressed-bolt');
  addBoltCarrier(bolt, 'steel_bright', { r: 0.0152, len: 0.092, z: 0 });
  const chamberRound = cartridge(0.035, 0.00495, 0.023);
  bolt.add(chamberRound.brass, 'brass', { z: -0.09, ry: Math.PI, y: 0 });
  chamberRound.brass.dispose();
  chamberRound.bullet.dispose();

  const trigger = new Assembly('suppressed-trigger');
  const trg = triggerPart('steel_bright');
  trigger.add(trg.geo, 'steel_bright', {});
  trg.geo.dispose();

  const selector = new Assembly('suppressed-selector');
  const sel = selectorPart('alu', 'steel');
  selector.add(sel.geo, 'alu', {});
  sel.geo.dispose();
  const selR = selectorPart('alu', 'steel');
  selector.add(selR.geo, 'alu', { sx: -1 });
  selR.geo.dispose();

  return {
    id: 'suppressed',
    label: 'MCX-SD',
    fxClass: 'suppressed',
    body,
    moving: { magazine, charging, bolt, trigger, selector },
    nodes: {
      muzzle: [0, bore, muzzle.crownZ],
      chamber: [0, bore, portZ],
      eject: [rUpper + 0.008, bore + 0.003, portZ],
      ejectDir: [0.86, 0.44, 0.26],
      sight: [0, opticY, optic.lensZ],
      sightAxis: [0, 0, -1],
      ironSight: [0, railTop + 0.026, 0.038],
      gripR: {
        pos: [0.0251, 0.06, 0.1223],
        finger: [0.05, -0.55, -0.833],
        back: [1, 0.03, 0.04],
      },
      gripL: {
        pos: [-0.102, 0.0734, handZ + 0.0252],
        finger: [0.8977, -0.3267, -0.2955],
        back: [-0.2784, -0.7648, 0.581],
      },
      handguard: {
        axis: [0, bore, 0],
        dir: [0, 0, 1],
        r: hgR + 0.0036,
        z0: hgZ0,
        z1: hgZ1,
      },
      magSeat: { pos: [0, 0.061, magZ], rot: [magTilt, 0, 0] },
      magDrop: [0, -0.4, 0.02],
      chargeRest: { pos: [0, bore + rUpper - 0.0075, zUpperRear - 0.024], rot: [0, 0, 0] },
      chargePull: [0, 0, 0.082],
      boltRest: { pos: [0, bore, 0.021], rot: [0, 0, 0] },
      boltTravel: [0, 0, 0.062],
      triggerPivot: { pos: [0, 0.0455, -0.0055], rot: [0, 0, 0] },
      triggerPull: -0.34,
      selectorPivot: { pos: [0, 0.0525, 0.0205], rot: [0, 0, 0] },
      opticGlass: optic,
    },
    shell: { caseLen: 0.035, rimR: 0.00495 },
    magSize: { len: mag.len, w: mag.w, d: mag.d },
  };
}
