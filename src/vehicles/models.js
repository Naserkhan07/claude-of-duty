import * as THREE from 'three';
import { loadPack } from '../core/models.js';
import { hardGeometry, hardMerge } from '../materials/hard.js';

/** Vehicle bodies, wheels and rotors come from Blender: tools/blender/vehicles.py. */
let _pack = null;
export const loadVehicles = async () => (_pack ??= await loadPack('vehicles.owm'));

const four = (x, f, b) => [[-x, -f], [x, -f], [-x, b], [x, b]];

/**
 * hw/hl: half width and length. `seat`: driver's hips. `open`: the driver can be
 * hit. Speeds in m/s, acceleration in m/s2.
 */
export const VEHICLES = {
  quad: { name: 'QUAD', colors: [0x4f5b3a, 0x8a4a22], wheels: four(0.5, 0.68, 0.64), r: 0.3, ww: 0.24, hw: 0.62, hl: 1.05, h: 1.0, hp: 350, vmax: 23, accel: 12, turn: 0.62, grip: 6, seat: [0, 0.98, 0.18], astride: true, open: true, cam: 4.6 },
  buggy: { name: 'DUNE BUGGY', colors: [0xc8c9c4, 0xb08a4c], wheels: four(0.92, 1.45, 1.35), r: 0.44, ww: 0.32, hw: 1.05, hl: 2.05, h: 1.75, hp: 550, vmax: 27, accel: 12, turn: 0.56, grip: 5.5, seat: [-0.36, 0.86, 0.02], open: true, cam: 6.2 },
  jeep: { name: 'FIELD CAR', colors: [0x5a6340, 0x7d7452], wheels: four(0.82, 1.3, 1.26), r: 0.39, ww: 0.24, hw: 0.95, hl: 2.0, h: 1.9, hp: 700, vmax: 22, accel: 8.5, turn: 0.55, grip: 6, seat: [-0.38, 0.86, 0.05], cam: 6.4 },
  sedan: { name: 'SEDAN', colors: [0x39524c, 0x7c2420, 0xb9bcbc, 0x24364f], wheels: four(0.82, 1.42, 1.38), r: 0.33, ww: 0.21, hw: 0.92, hl: 2.3, h: 1.4, hp: 500, vmax: 28, accel: 9.5, turn: 0.5, grip: 7, seat: [-0.36, 0.56, 0.1], cam: 6.2 },
  rhino: { name: 'ARMOURED 4X4', colors: [0x7f8784, 0x8f8161], wheels: four(1.02, 1.74, 1.72), r: 0.55, ww: 0.34, hw: 1.22, hl: 2.85, h: 2.4, hp: 1500, vmax: 20, accel: 7, turn: 0.5, grip: 7, seat: [-0.45, 1.2, -0.2], cam: 7.6 },
  truck: { name: 'CARGO TRUCK', colors: [0x4c5638], wheels: [[-0.98, -2.6], [0.98, -2.6], [-0.98, 1.35], [0.98, 1.35], [-0.98, 2.6], [0.98, 2.6]], r: 0.56, ww: 0.36, hw: 1.18, hl: 3.6, h: 2.9, hp: 1700, vmax: 18, accel: 6, turn: 0.52, grip: 7, seat: [-0.5, 1.35, -1.5], cam: 9.6 },
  heli: { name: 'LIGHT HELICOPTER', colors: [0x3b4144, 0x4a5239], wheels: [], hw: 1.1, hl: 2.2, h: 2.7, hp: 800, vmax: 26, accel: 11, fly: true, seat: [-0.36, 1.0, -0.72], cam: 10.5 },
  boat: { name: 'PATROL BOAT', colors: [0x2f3437], wheels: [], hw: 1.1, hl: 2.4, h: 1.0, hp: 600, vmax: 15, accel: 6, turn: 0.7, grip: 1.6, water: true, open: true, seat: [0, 0.56, 0.95], cam: 7 },
};

const _cache = new Map();
const once = (key, f) => _cache.get(key) ?? _cache.set(key, f()).get(key);

export const wheelGeometry = (type) => once(`w:${type}`, () => hardGeometry(_pack.parts.get(`wheel_${type}`)));
export const mainRotor = () => once('rotor', () => hardGeometry(_pack.parts.get('rotor')));
export const tailRotor = () => once('tail', () => hardGeometry(_pack.parts.get('tail')).rotateZ(Math.PI / 2));

/** { near, far } for one paint job; the far one has its wheels built in. */
export function bodyGeometry(type, i) {
  const spec = VEHICLES[type];
  const hex = spec.colors[i % spec.colors.length];
  return once(`${type}:${hex}`, () => {
    const p = _pack.parts.get(type);
    const w = _pack.parts.get(`wheel_${type}`);
    const wheels = spec.wheels.map(([x, z]) => {
      const g = hardGeometry(w, 1);
      g.setAttribute('position', new THREE.BufferAttribute(w.pos.slice(), 3));
      return g.translate(x, spec.r, z);
    });
    return { near: hardGeometry(p, 0, hex), far: hardMerge([hardGeometry(p, 1, hex), ...wheels]) };
  });
}
