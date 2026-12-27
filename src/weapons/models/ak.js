import { Assembly, box, blob, extrude, roundRect, latheZ, rodZ, tubeZ, mergeAll } from '../geometry.js';
import {
  addBarrel,
  addAkBrake,
  addHandguard,
  addRail,
  addPistolGrip,
  addFrontSight,
  addRearSight,
  addRollmark,
  addQdSocket,
  addSlingLoop,
  addPin,
  buildMagazine,
  buildOptic,
  selectorPart,
  triggerPart,
  cartridge,
} from '../parts.js';

/**
 * AK-103 — 7.62x39mm stamped-receiver assault rifle with ribbed dust cover,
 * side optics dovetail mount, hooded front sight post, two-chamber AK brake,
 * polymer handguard, deep-curved 30-round magazine and folding polymer stock.
 */
export function buildAk() {
  const bore = 0.075;
  const rTube = 0.0195;
  const zRecRear = 0.068;
  const zRecFront = -0.145;
  const magZ = -0.078;
  const magTilt = 0.18;
  const hgZ0 = -0.148;
  const hgZ1 = -0.345;
  const hgR = 0.0238;
  const zBarrelEnd = -0.455;
  const railTop = bore + 0.034;
  const opticY = bore + 0.071;
  const opticZ = -0.012;

  const body = new Assembly('ak-body');

  // ---- stamped lower receiver + ribbed dust cover ------------------------
  const recLen = zRecRear - zRecFront;
  const recCz = (zRecRear + zRecFront) * 0.5;
  const lower = box(0.031, 0.038, recLen, 0.0018, 2);
  body.add(lower, 'steel_black', { y: bore - 0.008, z: recCz });
  lower.dispose();

  // Ribbed top dust cover.
  const cover = extrude(
    [
      [-0.0155, 0],
      [0.0155, 0],
      [0.0145, 0.014],
      [0.009, 0.021],
      [-0.009, 0.021],
      [-0.0145, 0.014],
    ],
    recLen - 0.004,
    { bevel: 0.001 }
  );
  body.add(cover, 'steel_black', { y: bore + 0.004, z: recCz });
  cover.dispose();

  for (let i = 0; i < 5; i++) {
    const rib = box(0.025, 0.0022, 0.006, 0.0006, 1);
    body.add(rib, 'steel_black', { y: bore + 0.0245, z: zRecRear - 0.032 - i * 0.028 });
    rib.dispose();
  }

  // Receiver trunnion rivets + selector markings + rollmark on left flank.
  for (const rz of [zRecRear - 0.016, zRecRear - 0.032, zRecFront + 0.018, zRecFront + 0.036]) {
    addPin(body, 'steel', 0, bore - 0.004, rz, 0.0022, 0.033);
  }
  addRollmark(body, 'cavity', { x: -0.0158, y: bore - 0.008, z: -0.028, h: 0.0034 });

  // Ejection port recess (right side) + rear recoil spring button.
  const portZ = -0.048;
  const cav = box(0.01, 0.016, 0.068, 0.0008, 1);
  body.add(cav, 'cavity', { x: 0.013, y: bore + 0.004, z: portZ });
  cav.dispose();
  const recButton = box(0.008, 0.009, 0.007, 0.001, 1);
  body.add(recButton, 'steel', { y: bore + 0.011, z: zRecRear + 0.001 });
  recButton.dispose();

  // Trigger guard + AK paddle mag release.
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
  const guard = extrude(guardOuter, 0.016, { bevel: 0.0009, holes: [guardInner] });
  guard.rotateY(Math.PI / 2);
  body.add(guard, 'steel_black', { y: bore - 0.027, z: -0.012 });
  guard.dispose();

  const magLatch = box(0.01, 0.018, 0.012, 0.001, 1);
  body.add(magLatch, 'steel', { y: bore - 0.034, z: -0.038, rx: 0.25 });
  magLatch.dispose();

  // Side-rail optics mount (clamped to left receiver flank, sweeping up over cover).
  const sideBase = box(0.0065, 0.016, 0.092, 0.001, 1);
  body.add(sideBase, 'alu', { x: -0.0185, y: bore - 0.004, z: -0.018 });
  sideBase.dispose();
  const arm = extrude(
    [
      [-0.019, bore - 0.002],
      [-0.024, bore + 0.015],
      [-0.022, railTop],
      [0.012, railTop],
      [0.012, railTop - 0.0055],
      [-0.014, railTop - 0.0055],
      [-0.016, bore + 0.012],
      [-0.014, bore - 0.002],
    ],
    0.088,
    { bevel: 0.0008 }
  );
  body.add(arm, 'alu', { z: -0.016 });
  arm.dispose();
  addRail(body, 'alu', -0.068, 0.038, railTop);

  // ---- barrel, AK gas tube, front sight tower & brake --------------------
  addBarrel(body, 'steel', 'cavity', {
    y: bore,
    zBreech: zRecFront + 0.01,
    zMuzzle: zBarrelEnd,
    rChamber: 0.0115,
    rBarrel: 0.0082,
    rGas: 0.0102,
    gasAt: -0.352,
  });
  // Elevated AK gas tube running from rear sight block to angled gas block.
  const gasTube = rodZ(0.0088, 0.0088, 0.215, 14, 0.0006);
  body.add(gasTube, 'steel_black', { y: bore + 0.018, z: -0.245 });
  gasTube.dispose();
  const gasCollar = extrude(
    [
      [-0.009, -0.012],
      [0.009, -0.012],
      [0.008, 0.024],
      [-0.008, 0.024],
    ],
    0.024,
    { bevel: 0.001 }
  );
  body.add(gasCollar, 'steel', { y: bore + 0.004, z: -0.356, rx: -0.32 });
  gasCollar.dispose();

  // Hooded AK front sight tower.
  const fsBase = box(0.018, 0.034, 0.028, 0.0012, 1);
  body.add(fsBase, 'steel', { y: bore + 0.012, z: zBarrelEnd + 0.024 });
  fsBase.dispose();
  const fsHood = tubeZ(0.0085, 0.0068, 0.018, 16, 0.0004);
  body.add(fsHood, 'steel', { y: bore + 0.032, z: zBarrelEnd + 0.024 });
  fsHood.dispose();

  const muzzle = addAkBrake(body, 'steel_soot', 'cavity', zBarrelEnd, 0.0082, bore);

  // ---- polymer handguard + sling hardware --------------------------------
  const handZ = -0.228;
  addHandguard(body, 'alu', {
    matPanel: 'polymer',
    y: bore + 0.002,
    z0: hgZ0,
    z1: hgZ1,
    r: hgR,
    sides: 8,
    slatW: 0.0168,
    slatT: 0.0038,
    slots: 3,
    braces: 2,
    topFrom: handZ + 0.045,
    topTo: hgZ1 + 0.04,
  });
  addQdSocket(body, 'alu', 'steel', -hgR + 0.001, bore - 0.006, hgZ0 - 0.03, 'x', 0.005);
  addSlingLoop(body, 'steel', -0.017, bore - 0.006, zRecRear - 0.012, 0.0075, { ry: Math.PI / 2 });

  // ---- furniture: AK pistol grip & folding polymer stock -----------------
  addPistolGrip(body, 'polymer', 'rubber', { y: 0.035, z: 0.015, angle: 0.38, len: 0.108, w: 0.031 });

  const stockLen = 0.185;
  const stockOutline = [
    [0, bore + 0.012],
    [stockLen, bore + 0.004],
    [stockLen, bore - 0.072],
    [stockLen - 0.02, bore - 0.072],
    [0.01, bore - 0.026],
    [0, bore - 0.024],
  ];
  const stock = extrude(stockOutline, 0.036, { bevel: 0.003, bevelSegments: 2 });
  stock.rotateY(-Math.PI / 2);
  body.add(stock, 'polymer', { z: zRecRear + 0.002 });
  stock.dispose();
  const pad = blob(0.038, 0.074, 0.012, 0.004, 3);
  body.add(pad, 'rubber', { y: bore - 0.034, z: zRecRear + stockLen + 0.004 });
  pad.dispose();

  // ---- optic + rear tangent sight ----------------------------------------
  const optic = buildOptic(body, {
    rTube: 0.015,
    len: 0.052,
    hood: 0.007,
    y: opticY,
    z: opticZ,
    railTop,
    matBody: 'alu_fine',
    matSteel: 'steel',
  });
  addRearSight(body, 'polymer', 'alu', 0, railTop, -0.115, false);
  addFrontSight(body, 'polymer', 'alu', 0, bore + 0.025, -0.34, false);

  // ---- moving parts ------------------------------------------------------
  const magazine = new Assembly('ak-mag');
  const mag = buildMagazine(magazine, null, {
    w: 0.026,
    d: 0.07,
    len: 0.228,
    curve: 0.044,
    segs: 9,
    witness: 3,
    caseLen: 0.039,
    rimR: 0.0056,
    bulletLen: 0.02,
    poly: 'polymer',
  });

  // Right-side reciprocating bolt carrier + hooked charging handle.
  const bolt = new Assembly('ak-bolt');
  const carrier = box(0.012, 0.016, 0.086, 0.0014, 1);
  bolt.add(carrier, 'steel_bright', { x: 0.0125, y: bore + 0.003, z: -0.048 });
  carrier.dispose();
  const chHandle = rodZ(0.0038, 0.0046, 0.024, 12, 0.0005);
  bolt.add(chHandle, 'steel_bright', { x: 0.024, y: bore + 0.002, z: -0.026, ry: Math.PI / 2 });
  chHandle.dispose();
  const chamberRound = cartridge(0.039, 0.0056, 0.02);
  bolt.add(chamberRound.brass, 'brass', { z: -0.082, ry: Math.PI });
  chamberRound.brass.dispose();
  chamberRound.bullet.dispose();

  const charging = new Assembly('ak-charging');
  const chKnob = rodZ(0.0042, 0.0048, 0.022, 12, 0.0005);
  charging.add(chKnob, 'steel_bright', { x: 0.012, y: 0, z: 0, ry: Math.PI / 2 });
  chKnob.dispose();

  const trigger = new Assembly('ak-trigger');
  const trg = triggerPart('steel_bright');
  trigger.add(trg.geo, 'steel_bright', {});
  trg.geo.dispose();

  const selector = new Assembly('ak-selector');
  const sel = selectorPart('steel', 'steel');
  selector.add(sel.geo, 'steel', {});
  sel.geo.dispose();

  return {
    id: 'ak',
    label: 'AK-103',
    fxClass: 'rifle',
    body,
    moving: { magazine, charging, bolt, trigger, selector },
    nodes: {
      muzzle: [0, bore, muzzle.crownZ],
      chamber: [0, bore, portZ],
      eject: [0.022, bore + 0.006, portZ],
      ejectDir: [0.88, 0.45, 0.24],
      sight: [0, opticY, optic.lensZ],
      sightAxis: [0, 0, -1],
      ironSight: [0, bore + 0.035, 0.035],
      gripR: {
        pos: [0.0251, 0.06, 0.1223],
        finger: [0.05, -0.55, -0.833],
        back: [1, 0.03, 0.04],
      },
      gripL: {
        pos: [-0.1, 0.0754, handZ + 0.0252],
        finger: [0.8977, -0.3267, -0.2955],
        back: [-0.2784, -0.7648, 0.581],
      },
      handguard: {
        axis: [0, bore + 0.002, 0],
        dir: [0, 0, 1],
        r: hgR + 0.0038,
        z0: hgZ0,
        z1: hgZ1,
      },
      magSeat: { pos: [0, 0.054, magZ], rot: [magTilt, 0, 0] },
      magDrop: [0, -0.4, 0.02],
      chargeRest: { pos: [0.016, bore + 0.002, -0.026], rot: [0, 0, 0] },
      chargePull: [0, 0, 0.078],
      boltRest: { pos: [0, 0, 0], rot: [0, 0, 0] },
      boltTravel: [0, 0, 0.068],
      triggerPivot: { pos: [0, 0.0455, -0.0055], rot: [0, 0, 0] },
      triggerPull: -0.34,
      selectorPivot: { pos: [0, 0.0525, 0.0205], rot: [0, 0, 0] },
      opticGlass: optic,
    },
    shell: { caseLen: 0.039, rimR: 0.0056 },
    magSize: { len: mag.len, w: mag.w, d: mag.d },
  };
}
