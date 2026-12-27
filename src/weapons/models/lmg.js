import { Assembly, box, blob, extrude, roundRect, latheZ, rodZ, tubeZ, mergeAll } from '../geometry.js';
import {
  addBarrel,
  addGasBlock,
  addMuzzleDevice,
  addHandguard,
  addRail,
  addPistolGrip,
  addBipod,
  addRollmark,
  addQdSocket,
  addSlingLoop,
  addPin,
  buildOptic,
  triggerPart,
  cartridge,
} from '../parts.js';

/**
 * M249 SAW — 5.56x45mm light machine gun with heavy stamped steel receiver,
 * hinged feed tray cover with Picatinny rail, 100-round soft FDE ammo pouch
 * with a visible brass cartridge belt feeding into the tray, ventilated heat
 * shield, heavy fluted barrel, folded bipod and tubular para stock.
 */
export function buildLmg() {
  const bore = 0.075;
  const zRecRear = 0.078;
  const zRecFront = -0.155;
  const portZ = -0.055;
  const magZ = -0.068;
  const hgZ0 = -0.158;
  const hgZ1 = -0.375;
  const hgR = 0.0255;
  const zBarrelEnd = -0.495;
  const railTop = bore + 0.0315;
  const opticY = bore + 0.07;
  const opticZ = 0.015;

  const body = new Assembly('lmg-body');

  // ---- heavy stamped box receiver + hinged feed tray cover ---------------
  const recLen = zRecRear - zRecFront;
  const recCz = (zRecRear + zRecFront) * 0.5;
  const rec = box(0.044, 0.054, recLen, 0.0024, 2);
  body.add(rec, 'steel_black', { y: bore - 0.009, z: recCz });
  rec.dispose();

  // Feed tray cover on top.
  const feedCover = box(0.046, 0.016, 0.135, 0.0018, 2);
  body.add(feedCover, 'steel', { y: bore + 0.022, z: -0.022 });
  feedCover.dispose();
  addRail(body, 'alu', -0.085, 0.042, railTop);
  addRollmark(body, 'cavity', { x: -0.0224, y: bore - 0.01, z: -0.025, h: 0.0038 });

  // Feed chute + 4 visible linked brass rounds entering from the left side.
  const chute = box(0.016, 0.022, 0.054, 0.0015, 1);
  body.add(chute, 'steel', { x: -0.026, y: bore + 0.006, z: -0.068 });
  chute.dispose();
  for (let i = 0; i < 4; i++) {
    const r = cartridge(0.0446, 0.00495, 0.019);
    const dy = -i * 0.0105;
    const dx = -0.031 - Math.sin(i * 0.38) * 0.007;
    body.add(r.brass, 'brass', { x: dx, y: bore + 0.006 + dy, z: -0.04, ry: Math.PI });
    body.add(r.bullet, 'copper', { x: dx, y: bore + 0.006 + dy, z: -0.04, ry: Math.PI });
    r.brass.dispose();
    r.bullet.dispose();
  }

  // Trigger housing + guard + receiver pins.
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
  const guard = extrude(guardOuter, 0.018, { bevel: 0.001, holes: [guardInner] });
  guard.rotateY(Math.PI / 2);
  body.add(guard, 'polymer', { y: bore - 0.035, z: -0.012 });
  guard.dispose();
  addPin(body, 'steel', 0, bore - 0.02, 0.02, 0.0028, 0.046);
  addPin(body, 'steel', 0, bore - 0.02, -0.11, 0.0028, 0.046);

  // Ejection port recess (right).
  const cav = box(0.014, 0.02, 0.068, 0.001, 1);
  body.add(cav, 'cavity', { x: 0.018, y: bore, z: portZ });
  cav.dispose();

  // ---- heavy barrel, gas regulator, perforated shroud & flash hider ------
  addBarrel(body, 'steel', 'cavity', {
    y: bore,
    zBreech: -0.12,
    zMuzzle: zBarrelEnd,
    rChamber: 0.0128,
    rBarrel: 0.0088,
    rGas: 0.0112,
    gasAt: -0.36,
  });
  addGasBlock(body, 'steel_soot', {
    y: bore,
    z: -0.36,
    rBarrel: 0.0088,
    tubeTo: -0.16,
    w: 0.024,
    h: 0.022,
  });
  const muzzle = addMuzzleDevice(body, 'steel_soot', 'cavity', 'a2', zBarrelEnd, 0.0088, bore);

  // Perforated top barrel heat shield.
  const shield = extrude(
    [
      [-0.016, 0],
      [-0.013, 0.015],
      [0.013, 0.015],
      [0.016, 0],
      [0.012, 0],
      [0.009, 0.011],
      [-0.009, 0.011],
      [-0.012, 0],
    ],
    0.205,
    { bevel: 0.0006 }
  );
  body.add(shield, 'steel_black', { y: bore + 0.008, z: (hgZ0 + hgZ1) * 0.5 });
  shield.dispose();

  // ---- railed/ribbed handguard + folded bipod ---------------------------
  const handZ = -0.242;
  addHandguard(body, 'alu', {
    matPanel: 'polymer',
    y: bore - 0.003,
    z0: hgZ0,
    z1: hgZ1,
    r: hgR,
    sides: 8,
    slatW: 0.0175,
    slatT: 0.0038,
    slots: 4,
    braces: 3,
    topFrom: null,
    topTo: null,
  });
  addBipod(body, 'alu', 'rubber', { y: bore - hgR - 0.004, z: hgZ1 + 0.022, legLen: 0.165, forward: true });
  addQdSocket(body, 'alu', 'steel', -hgR + 0.001, bore - 0.008, hgZ0 - 0.03, 'x', 0.005);

  // ---- furniture: pistol grip + tubular para stock -----------------------
  addPistolGrip(body, 'polymer', 'rubber', { y: 0.035, z: 0.015, angle: 0.38, len: 0.108, w: 0.031 });

  const stockLen = 0.18;
  const hinge = box(0.038, 0.044, 0.024, 0.002, 2);
  body.add(hinge, 'steel', { y: bore - 0.008, z: zRecRear + 0.01 });
  hinge.dispose();
  for (const sy of [-0.005, -0.04]) {
    const strut = rodZ(0.0068, 0.0068, stockLen, 14, 0.0006);
    body.add(strut, 'steel_black', { x: 0, y: bore + sy, z: zRecRear + 0.012 + stockLen * 0.5 });
    strut.dispose();
  }
  const buttPlate = box(0.04, 0.082, 0.016, 0.003, 2);
  body.add(buttPlate, 'polymer', { y: bore - 0.024, z: zRecRear + stockLen + 0.012 });
  buttPlate.dispose();
  const pad = blob(0.042, 0.08, 0.014, 0.0045, 3);
  body.add(pad, 'rubber', { y: bore - 0.024, z: zRecRear + stockLen + 0.022 });
  pad.dispose();
  addSlingLoop(body, 'steel', -0.022, bore - 0.02, zRecRear + 0.02, 0.008, { ry: Math.PI / 2 });

  // ---- optic -------------------------------------------------------------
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

  // ---- moving parts: 100-round FDE SAW box/pouch magazine ----------------
  const magazine = new Assembly('lmg-mag');
  const pouchW = 0.088;
  const pouchH = 0.132;
  const pouchD = 0.095;
  const pouch = blob(pouchW, pouchH, pouchD, 0.008, 3);
  magazine.add(pouch, 'polymer_tan', { x: -0.014, y: -pouchH * 0.5 - 0.008, z: 0 });
  pouch.dispose();
  // Reinforcement ribs + top adapter latch.
  const adapter = box(0.044, 0.022, 0.068, 0.002, 2);
  magazine.add(adapter, 'polymer', { x: 0, y: -0.01, z: 0 });
  adapter.dispose();
  for (const sz of [-0.026, 0.026]) {
    const strap = box(pouchW + 0.003, pouchH * 0.85, 0.012, 0.0015, 1);
    magazine.add(strap, 'rubber', { x: -0.014, y: -pouchH * 0.5 - 0.008, z: sz });
    strap.dispose();
  }

  // Non-reciprocating charging handle on right flank.
  const charging = new Assembly('lmg-charging');
  const chKnob = rodZ(0.0045, 0.0052, 0.024, 12, 0.0005);
  charging.add(chKnob, 'steel_bright', { x: 0.01, y: 0, z: 0, ry: Math.PI / 2 });
  chKnob.dispose();

  const bolt = new Assembly('lmg-bolt');
  const boltBlock = box(0.02, 0.02, 0.085, 0.0018, 1);
  bolt.add(boltBlock, 'steel_bright', { x: 0.012, y: bore, z: portZ });
  boltBlock.dispose();

  const trigger = new Assembly('lmg-trigger');
  const trg = triggerPart('steel_bright');
  trigger.add(trg.geo, 'steel_bright', {});
  trg.geo.dispose();

  return {
    id: 'lmg',
    label: 'M249 SAW',
    fxClass: 'lmg',
    body,
    moving: { magazine, charging, bolt, trigger },
    nodes: {
      muzzle: [0, bore, muzzle.crownZ],
      chamber: [0, bore, portZ],
      eject: [0.026, bore, portZ],
      ejectDir: [0.9, 0.36, 0.22],
      sight: [0, opticY, optic.lensZ],
      sightAxis: [0, 0, -1],
      ironSight: [0, railTop + 0.022, 0.035],
      gripR: {
        pos: [0.0251, 0.06, 0.1223],
        finger: [0.05, -0.55, -0.833],
        back: [1, 0.03, 0.04],
      },
      gripL: {
        pos: [-0.102, 0.0704, handZ + 0.0252],
        finger: [0.8977, -0.3267, -0.2955],
        back: [-0.2784, -0.7648, 0.581],
      },
      handguard: {
        axis: [0, bore - 0.003, 0],
        dir: [0, 0, 1],
        r: hgR + 0.0038,
        z0: hgZ0,
        z1: hgZ1,
      },
      magSeat: { pos: [0, 0.038, magZ], rot: [0, 0, 0] },
      magDrop: [0, -0.4, 0.02],
      chargeRest: { pos: [0.026, bore - 0.004, -0.09], rot: [0, 0, 0] },
      chargePull: [0, 0, 0.08],
      boltRest: { pos: [0, 0, 0], rot: [0, 0, 0] },
      boltTravel: [0, 0, 0.065],
      triggerPivot: { pos: [0, 0.042, -0.0055], rot: [0, 0, 0] },
      triggerPull: -0.34,
      opticGlass: optic,
    },
    shell: { caseLen: 0.0446, rimR: 0.00495 },
    magSize: { len: 0.145, w: pouchW, d: pouchD },
  };
}
