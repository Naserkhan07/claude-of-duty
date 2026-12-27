import { Assembly, box, blob, extrude, roundRect, latheZ, rodZ, tubeZ, mergeAll } from '../geometry.js';
import {
  addRail,
  addPistolGrip,
  addPin,
  addQdSocket,
  addSlingLoop,
  buildMagazine,
  buildMiniReflex,
  triggerPart,
  cartridge,
} from '../parts.js';

/**
 * M870 Tactical — 12-gauge pump-action combat shotgun with heavy-walled barrel,
 * underbarrel tubular magazine + barrel clamp, reciprocating ribbed pump
 * forend, side-saddle 4-shell carrier, detachable box mag conversion for fast
 * reloads, mini reflex optic and rugged synthetic stock.
 */
export function buildShotgun() {
  const bore = 0.074;
  const rBarrel = 0.0112;
  const rTube = 0.0124;
  const tubeY = bore - 0.0255;
  const zRecRear = 0.062;
  const zRecFront = -0.135;
  const zBarrelEnd = -0.495;
  const portZ = -0.045;
  const magZ = -0.068;
  const railTop = bore + 0.022;
  const pumpZ0 = -0.175;
  const pumpZ1 = -0.345;
  const pumpR = 0.0245;

  const body = new Assembly('shotgun-body');

  // ---- slab-sided shotgun receiver ---------------------------------------
  const recLen = zRecRear - zRecFront;
  const recCz = (zRecRear + zRecFront) * 0.5;
  const rec = box(0.036, 0.056, recLen, 0.0032, 3);
  body.add(rec, 'steel_black', { y: bore - 0.006, z: recCz });
  rec.dispose();
  addRail(body, 'alu', zRecFront + 0.004, zRecRear - 0.008, railTop);

  // Side-saddle shell carrier on the left receiver flank (4 visible 12ga shells).
  const saddle = box(0.006, 0.032, 0.105, 0.0012, 1);
  body.add(saddle, 'alu', { x: -0.021, y: bore - 0.008, z: -0.036 });
  saddle.dispose();
  for (let i = 0; i < 4; i++) {
    const sz = -0.004 - i * 0.022;
    const hull = rodZ(0.0084, 0.0084, 0.048, 14, 0.0008);
    body.add(hull, 'polymer_tan', { x: -0.025, y: bore - 0.004, z: sz, rx: Math.PI / 2 });
    hull.dispose();
    const head = rodZ(0.0088, 0.0088, 0.014, 14, 0.0006);
    body.add(head, 'brass', { x: -0.025, y: bore - 0.026, z: sz, rx: Math.PI / 2 });
    head.dispose();
  }

  // Trigger guard + receiver cross-pins.
  const guardOuter = [
    [-0.024, 0],
    [0.026, 0],
    [0.028, -0.006],
    [0.024, -0.022],
    [0.014, -0.027],
    [-0.016, -0.027],
    [-0.024, -0.021],
  ];
  const guardInner = [
    [-0.019, -0.003],
    [0.02, -0.003],
    [0.021, -0.008],
    [0.018, -0.02],
    [0.011, -0.023],
    [-0.013, -0.023],
    [-0.018, -0.019],
  ];
  const guard = extrude(guardOuter, 0.016, { bevel: 0.0009, holes: [guardInner] });
  guard.rotateY(Math.PI / 2);
  body.add(guard, 'polymer', { y: bore - 0.032, z: -0.012 });
  guard.dispose();
  addPin(body, 'steel', 0, bore - 0.018, -0.012, 0.0024, 0.038);
  addPin(body, 'steel', 0, bore - 0.018, -0.048, 0.0024, 0.038);

  // Ejection port recess (right).
  const cav = box(0.012, 0.021, 0.072, 0.001, 1);
  body.add(cav, 'cavity', { x: 0.015, y: bore - 0.001, z: portZ });
  cav.dispose();

  // ---- heavy 12ga barrel + underbarrel mag tube + clamp ------------------
  const barrelLen = zRecFront - zBarrelEnd;
  const barrel = latheZ(
    [
      [0, rBarrel * 1.18],
      [0.06, rBarrel * 1.05],
      [barrelLen - 0.025, rBarrel],
      [barrelLen, rBarrel * 1.1],
      [barrelLen, rBarrel * 0.72],
      [barrelLen - 0.02, rBarrel * 0.68],
    ],
    22
  );
  body.add(barrel, 'steel', { y: bore, z: zRecFront, ry: Math.PI });
  barrel.dispose();

  const boreDark = tubeZ(rBarrel * 0.74, rBarrel * 0.45, 0.035, 16, 0.0002);
  body.add(boreDark, 'cavity', { y: bore, z: zBarrelEnd + 0.0175 });
  boreDark.dispose();

  // Underbarrel magazine tube + knurled cap.
  const magTube = latheZ(
    [
      [0, rTube],
      [barrelLen - 0.04, rTube],
      [barrelLen - 0.035, rTube * 1.12],
      [barrelLen - 0.015, rTube * 1.12],
      [barrelLen - 0.012, 0],
    ],
    18
  );
  body.add(magTube, 'steel_black', { y: tubeY, z: zRecFront, ry: Math.PI });
  magTube.dispose();

  // Barrel-to-tube clamp with sling stud.
  const clamp = box(0.028, 0.048, 0.018, 0.002, 2);
  body.add(clamp, 'alu', { y: (bore + tubeY) * 0.5, z: zBarrelEnd + 0.055 });
  clamp.dispose();
  addSlingLoop(body, 'steel', -0.016, tubeY, zBarrelEnd + 0.055, 0.007, { ry: Math.PI / 2 });

  // ---- furniture: pistol grip + tactical stock ---------------------------
  addPistolGrip(body, 'polymer', 'rubber', { y: 0.035, z: 0.015, angle: 0.38, len: 0.108, w: 0.031 });
  const stockLen = 0.185;
  const stockOutline = [
    [0, bore + 0.006],
    [stockLen, bore - 0.004],
    [stockLen, bore - 0.082],
    [stockLen - 0.022, bore - 0.082],
    [0.012, bore - 0.032],
    [0, bore - 0.028],
  ];
  const stock = extrude(stockOutline, 0.038, { bevel: 0.0035, bevelSegments: 2 });
  stock.rotateY(-Math.PI / 2);
  body.add(stock, 'polymer', { z: zRecRear - 0.002 });
  stock.dispose();
  const pad = blob(0.042, 0.078, 0.014, 0.0045, 3);
  body.add(pad, 'rubber', { y: bore - 0.042, z: zRecRear + stockLen + 0.002 });
  pad.dispose();
  addQdSocket(body, 'alu', 'steel', -0.02, bore - 0.034, zRecRear + 0.12, 'x', 0.005);

  // ---- sights: mini reflex + front bead ramp -----------------------------
  const reflex = buildMiniReflex(body, {
    w: 0.028,
    h: 0.024,
    len: 0.048,
    y: railTop + 0.002,
    z: -0.02,
    matBody: 'alu_fine',
  });
  const opticY = railTop + 0.002 + 0.024 * 0.56;
  const opticZ = -0.02 + 0.048 * 0.14;

  const frontPost = box(0.005, 0.013, 0.016, 0.001, 1);
  body.add(frontPost, 'steel', { y: bore + rBarrel + 0.0055, z: zBarrelEnd + 0.028 });
  frontPost.dispose();

  // ---- moving parts ------------------------------------------------------
  // Ribbed pump forend that cycles on every shot.
  const pump = new Assembly('shotgun-pump');
  const pumpLen = pumpZ0 - pumpZ1;
  const pumpCz = (pumpZ0 + pumpZ1) * 0.5;
  const pumpBody = latheZ(
    [
      [0, rTube + 0.002],
      [0.008, pumpR],
      [pumpLen - 0.01, pumpR],
      [pumpLen, rTube + 0.003],
    ],
    18
  );
  pump.add(pumpBody, 'polymer', { y: tubeY, z: pumpZ0, ry: Math.PI });
  pumpBody.dispose();
  for (let i = 0; i < 8; i++) {
    const gz = pumpZ0 - 0.024 - i * 0.016;
    const rib = latheZ(
      [
        [0, pumpR - 0.001],
        [0.002, pumpR + 0.0018],
        [0.006, pumpR + 0.0018],
        [0.008, pumpR - 0.001],
      ],
      18
    );
    pump.add(rib, 'rubber', { y: tubeY, z: gz });
    rib.dispose();
  }
  // Dual action bars linking pump to receiver.
  for (const sx of [-1, 1]) {
    const bar = box(0.0035, 0.006, 0.11, 0.0006, 1);
    pump.add(bar, 'steel', { x: sx * 0.0155, y: tubeY + 0.006, z: pumpZ0 + 0.048 });
    bar.dispose();
  }

  // Detachable tactical 12ga box mag (cleanly supports mag-swap animations).
  const magazine = new Assembly('shotgun-mag');
  const mag = buildMagazine(magazine, null, {
    w: 0.027,
    d: 0.072,
    len: 0.145,
    curve: 0.006,
    segs: 5,
    witness: 3,
    caseLen: 0.052,
    rimR: 0.0086,
    bulletLen: 0.01,
    poly: 'polymer',
  });

  const bolt = new Assembly('shotgun-bolt');
  const boltBlock = box(0.018, 0.02, 0.076, 0.0018, 1);
  bolt.add(boltBlock, 'steel_bright', { x: 0.008, y: bore - 0.001, z: portZ });
  boltBlock.dispose();
  const chamberRound = cartridge(0.052, 0.0086, 0.01);
  bolt.add(chamberRound.brass, 'brass', { z: -0.078, ry: Math.PI });
  chamberRound.brass.dispose();
  chamberRound.bullet.dispose();

  const trigger = new Assembly('shotgun-trigger');
  const trg = triggerPart('steel_bright');
  trigger.add(trg.geo, 'steel_bright', {});
  trg.geo.dispose();

  const handZ = -0.245;
  return {
    id: 'shotgun',
    label: 'M870 TAC',
    fxClass: 'shotgun',
    body,
    moving: { magazine, bolt, trigger, pump },
    nodes: {
      muzzle: [0, bore, zBarrelEnd - 0.004],
      chamber: [0, bore, portZ],
      eject: [0.022, bore + 0.002, portZ],
      ejectDir: [0.9, 0.42, 0.25],
      sight: [0, opticY, opticZ],
      sightAxis: [0, 0, -1],
      ironSight: [0, railTop + 0.018, 0.035],
      gripR: {
        pos: [0.0251, 0.06, 0.1223],
        finger: [0.05, -0.55, -0.833],
        back: [1, 0.03, 0.04],
      },
      gripL: {
        pos: [-0.098, tubeY - 0.002, handZ + 0.0252],
        finger: [0.8977, -0.3267, -0.2955],
        back: [-0.2784, -0.7648, 0.581],
      },
      handguard: {
        axis: [0, tubeY, 0],
        dir: [0, 0, 1],
        r: pumpR + 0.0018,
        z0: pumpZ0,
        z1: pumpZ1,
      },
      magSeat: { pos: [0, 0.046, magZ], rot: [0.05, 0, 0] },
      magDrop: [0, -0.4, 0.02],
      boltRest: { pos: [0, 0, 0], rot: [0, 0, 0] },
      boltTravel: [0, 0, 0.068],
      pumpRest: { pos: [0, 0, 0], rot: [0, 0, 0] },
      pumpTravel: [0, 0, 0.055],
      triggerPivot: { pos: [0, 0.042, -0.0055], rot: [0, 0, 0] },
      triggerPull: -0.34,
      opticGlass: reflex,
    },
    shell: { caseLen: 0.065, rimR: 0.0088 },
    magSize: { len: mag.len, w: mag.w, d: mag.d },
  };
}
