import * as THREE from 'three';
import { box } from '../geometry.js';
import { buildOptic, buildScope } from '../parts.js';

/** Put a sight on a top rail. Gives back its glass and the point the eye lines up with. */
export function sightOn(body, kit, bolt, kind, rail, z, compact = false) {
  if (kind === 'holo' || kind === 'holo3' || kind === 'dot') {
    const part = kind === 'dot' ? 'dot' : 'holo';
    const { eye, half } = kit.attach.get(part);
    const at = z - 0.012;
    bolt(part, 0, rail, at);
    if (kind === 'holo3') bolt('magnifier', 0, rail, at + 0.092);
    const pane = box(half[0] * 2 + 0.002, half[1] * 2 + 0.004, 0.0012, 0.0002, 1);
    body.add(pane, 'glass', { y: rail + eye[1], z: at + eye[2] });
    pane.dispose();
    const p = [0, rail + eye[1], at + eye[2]];
    return { optic: { center: p, apertureR: half[1], lensZ: p[2], kind: 'holo' }, at: p };
  }
  if (kind === 'iron') return { optic: null, at: [0, rail + 0.0145, 0.035] };
  const y = Math.max(0.142, rail + 0.03);
  const railTop = rail + (compact ? 0.007 : 0);
  if (kit.lod) { // seen from metres away: a tube on a foot
    const [r, len] = kind === 'scope' ? [0.019, 0.15] : [0.0185, 0.056];
    const t = new THREE.CylinderGeometry(r, r, len, 10).rotateX(Math.PI / 2);
    const foot = box(0.02, y - rail, 0.03, 0.001, 1);
    body.add(t, 'alu', { y, z });
    body.add(foot, 'alu', { y: (y + rail) / 2, z });
    return { optic: null, at: [0, y, z] };
  }
  const optic = kind === 'scope'
    ? buildScope(body, { rTube: 0.0145, len: 0.118, y, z, railTop, matBody: 'alu_fine', matSteel: 'steel' })
    : buildOptic(body, { rTube: 0.0155, len: 0.05, hood: 0.007, y, z, railTop, matBody: 'alu_fine', matSteel: 'steel' });
  return { optic, at: [0, optic.center?.[1] ?? y, optic.lensZ] };
}
