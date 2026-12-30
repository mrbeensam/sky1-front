import * as THREE from 'three';
import { C, Kit } from '../kit';

const wheels = (k: Kit, xs: number[], w: number, r = 0.15) => {
  for (const x of xs) for (const z of [-1, 1]) {
    k.cyl(r, r, 0.14, x, r, z * w, C.rubber, 'z', 20);
    k.cyl(r * 0.5, r * 0.5, 0.15, x, r, z * w, C.silver, 'z', 14, 'metal');
  }
};

/** Tractor unit, front towards +x. */
/** A single wheel, hub marked so that its turning can be seen. */
export function wheelKit() {
  const k = new Kit();
  k.cyl(0.15, 0.15, 0.12, 0, 0, 0, C.rubber, 'z', 14);
  k.cyl(0.075, 0.075, 0.125, 0, 0, 0, C.silver, 'z', 10, 'metal');
  k.box(0.12, 0.024, 0.13, 0, -0.012, 0, C.graphite);
  return k;
}

export function cabKit(shod = true) {
  const k = new Kit();
  k.box(1.25, 0.12, 0.5, -0.1, 0.18, 0, C.graphite);
  k.extrude([[-0.38, 0], [0.4, 0], [0.42, 0.34], [0.3, 0.72], [0.18, 0.86], [-0.38, 0.86]], 0.62, 0.2, 0.2, 0, C.pearl);
  k.extrude([[-0.3, 0], [0.14, 0], [-0.26, 0.2]], 0.56, 0.22, 1.05, 0, C.pearl);
  const glass: [number, number][] = [[0.435, 0.36], [0.322, 0.72], [0.312, 0.7], [0.42, 0.35]];
  k.extrude(glass, 0.54, 0.2, 0.2, 0, '#0b1d2a', { m: 'metal' });
  k.box(0.26, 0.24, 0.64, 0.33, 0.6, 0, '#0b1d2a', { m: 'metal' });
  k.box(0.82, 0.07, 0.64, 0.21, 0.36, 0, C.teal);
  k.box(0.04, 0.12, 0.5, 0.62, 0.22, 0, C.graphite);
  for (const z of [-0.24, 0.24]) k.box(0.03, 0.07, 0.1, 0.635, 0.3, z, '#fff2d2', { m: 'glow' });
  if (shod) wheels(k, [0.36, -0.42, -0.72], 0.27);
  return k;
}

/** Skeletal container trailer. */
export function trailerKit(shod = true) {
  const k = new Kit();
  k.box(3.05, 0.1, 0.34, 0, 0.3, 0, C.graphite);
  for (const x of [-1.4, 0, 1.4]) k.box(0.1, 0.06, 0.6, x, 0.36, 0, C.steel);
  for (const z of [-0.2, 0.2]) k.box(0.03, 0.05, 0.1, -1.54, 0.3, z, C.orange, { m: 'glow' });
  if (shod) wheels(k, [-0.6, -0.95, -1.3], 0.27);
  return k;
}

export function locomotive() {
  const k = new Kit();
  k.box(4.6, 0.2, 0.7, 0, 0.32, 0, C.graphite);
  k.bevel(4.4, 0.86, 0.74, 0, 0.5, 0, '#0f5a6d', 0.08);
  k.bevel(0.7, 1.06, 0.76, 1.85, 0.5, 0, C.pearl, 0.1);
  k.box(0.2, 0.26, 0.62, 2.14, 1.14, 0, '#0b1d2a', { m: 'metal' });
  k.box(3.6, 0.09, 0.76, -0.3, 0.72, 0, C.gold);
  for (let i = 0; i < 4; i++) k.box(0.5, 0.05, 0.5, -1.6 + i * 0.8, 1.36, 0, C.steel);
  for (const z of [-0.22, 0.22]) k.box(0.04, 0.08, 0.1, 2.21, 0.66, z, '#fff2d2', { m: 'glow' });
  for (const x of [-1.5, 1.5]) for (const d of [-0.36, 0.36]) for (const z of [-0.26, 0.26]) k.cyl(0.18, 0.18, 0.08, x + d, 0.18, z, C.rubber, 'z', 12);
  return k;
}

export function wagon() {
  const k = new Kit();
  k.box(3.3, 0.13, 0.56, 0, 0.34, 0, '#3b505d');
  k.box(3.7, 0.06, 0.12, 0, 0.34, 0, C.graphite);
  for (const x of [-1.15, 1.15]) for (const d of [-0.2, 0.2]) for (const z of [-0.26, 0.26]) k.cyl(0.14, 0.14, 0.07, x + d, 0.14, z, C.rubber, 'z', 10);
  return k;
}

export function forklift() {
  const k = new Kit();
  k.bevel(0.5, 0.26, 0.32, -0.05, 0.1, 0, C.orange, 0.04);
  k.box(0.16, 0.2, 0.32, -0.26, 0.2, 0, C.graphite);
  for (const x of [-0.18, 0.16]) for (const z of [-0.14, 0.14]) k.beam([x, 0.34, z], [x, 0.72, z], 0.025, C.graphite);
  k.box(0.42, 0.03, 0.34, -0.01, 0.72, 0, C.graphite);
  for (const z of [-0.09, 0.09]) {
    k.beam([0.24, 0.05, z], [0.24, 0.86, z], 0.035, C.steel, 'metal');
    k.box(0.34, 0.02, 0.05, 0.42, 0.13, z, C.steel, { m: 'metal' });
  }
  k.box(0.3, 0.26, 0.3, 0.44, 0.16, 0, C.kraft);
  for (const x of [-0.2, 0.14]) for (const z of [-0.16, 0.16]) k.cyl(0.075, 0.075, 0.06, x, 0.075, z, C.rubber, 'z', 10);
  return k;
}

/** Freighter aircraft, nose towards +x, wheels at y = 0. */
export function aircraft(openDoor = false) {
  const k = new Kit();
  const Y = 1.5;
  const prof: [number, number][] = [[0, -7.6], [0.16, -7.4], [0.4, -6.4], [0.66, -5.1], [0.84, -3.4], [0.86, 0], [0.86, 4.2], [0.8, 5.4], [0.64, 6.3], [0.4, 6.95], [0.18, 7.25], [0, 7.32]];
  const body = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(...p)), 28).rotateZ(-Math.PI / 2).translate(0, Y, 0);
  k.geo(body, C.pearl);
  k.cyl(0.868, 0.868, 9.4, 0.1, Y, 0, C.pearl, 'x', 28);
  k.box(9.4, 0.12, 1.745, 0.1, Y - 0.32, 0, C.teal);
  k.box(9.4, 0.05, 1.735, 0.1, Y - 0.42, 0, C.gold);
  // Cockpit glazing
  k.box(0.3, 0.16, 0.86, 6.2, Y + 0.34, 0, '#0b1d2a', { m: 'metal', rz: -0.45 });
  const wing = (side: number, root: number, tip: number, span: number, sweep: number, x: number, y: number, th: number, color: string, dihedral: number) => {
    const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(root, 0), new THREE.Vector2(root - sweep, span), new THREE.Vector2(root - sweep - tip, span)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }).rotateX((side * Math.PI) / 2 - side * dihedral).translate(x, y, 0);
    k.geo(g, color);
  };
  for (const s of [1, -1]) {
    wing(s, 2.7, 0.8, 6.9, 3.4, -0.7, Y - 0.4, 0.13, '#cfd9df', 0.08);
    wing(s, 1.3, 0.5, 2.6, 1.4, -6.9, Y + 0.32, 0.08, '#cfd9df', 0.06);
    k.cyl(0.4, 0.33, 1.5, 1.15, Y - 0.8, s * 2.7, C.pearl, 'x', 18);
    k.cyl(0.33, 0.33, 0.06, 1.9, Y - 0.8, s * 2.7, C.graphite, 'x', 18, 'metal');
    k.cyl(0.42, 0.42, 0.16, 1.8, Y - 0.8, s * 2.7, C.teal, 'x', 18);
    k.box(0.8, 0.4, 0.09, 0.8, Y - 0.6, s * 2.7, C.pearl);
    k.cyl(0.24, 0.24, 0.2, -0.5, 0.24, s * 0.9, C.rubber, 'z', 12);
    k.cyl(0.24, 0.24, 0.2, -1.05, 0.24, s * 0.9, C.rubber, 'z', 12);
    k.box(0.1, 0.8, 0.1, -0.78, 0.3, s * 0.8, C.silver, { m: 'metal' });
  }
  k.cyl(0.18, 0.18, 0.26, 5.2, 0.18, 0, C.rubber, 'z', 12);
  k.box(0.1, 0.7, 0.1, 5.2, 0.2, 0, C.silver, { m: 'metal' });
  // Fin
  k.extrude([[-7.3, 0.5], [-4.6, 0.6], [-6.5, 3.5], [-7.7, 3.5]], 0.13, 0, Y, 0, C.teal);
  k.extrude([[-6.34, 2.6], [-5.86, 2.6], [-6.16, 3.05], [-6.56, 3.05]], 0.15, -0.6, Y - 0.35, 0, C.gold);
  if (openDoor) {
    k.box(1.7, 1.06, 0.06, 3, Y - 0.4, 0.85, C.graphite);
    k.box(1.7, 0.06, 1.05, 3, Y + 0.86, 1.22, C.pearl, { rx: -0.62 });
  }
  return k.build();
}

/** Cargo scissor lift with unit load devices waiting to board. */
export function cargoLoader() {
  const k = new Kit();
  k.box(2.4, 0.2, 1.1, 0, 0.18, 0, C.orange);
  k.beam([-0.9, 0.4, -0.45], [0.9, 1.02, -0.45], 0.08, C.graphite);
  k.beam([0.9, 0.4, 0.45], [-0.9, 1.02, 0.45], 0.08, C.graphite);
  k.box(2.4, 0.08, 1.1, 0, 1.02, 0, C.silver);
  wheels(k, [-0.8, 0.8], 0.5);
  return k;
}

export function uld() {
  const k = new Kit();
  k.extrude([[-0.45, 0.2], [-0.3, 0], [0.45, 0], [0.45, 0.72], [-0.45, 0.72]], 0.8, 0, 0, 0, C.silver, { m: 'metal' });
  k.box(0.5, 0.5, 0.82, 0.06, 0.12, 0, C.pearl);
  return k;
}

/** A dock worker in hard hat, hi-vis vest and boots, facing +x. */
export function person(vest: string, hat: string = C.pearl) {
  const k = new Kit();
  const skin = '#b57b5a', shirt = '#3d5266', trousers = '#27384a', boots = '#15100d';
  // A rounded limb or trunk between two joints
  const limb = (a: [number, number, number], b: [number, number, number], r: number, color: string) => {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), dir = to.clone().sub(from);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    k.geo(new THREE.CapsuleGeometry(r, dir.length(), 3, 10), color, 'paint', new THREE.Matrix4().compose(from.add(to).multiplyScalar(0.5), turn, new THREE.Vector3(1, 1, 1)));
  };
  const ball = (r: number, x: number, y: number, z: number, color: string) => k.geo(new THREE.SphereGeometry(r, 14, 10).translate(x, y, z), color);
  for (const s of [-1, 1]) {
    // One foot a little ahead of the other, so nobody stands like a post
    const step = s * 0.016;
    k.bevel(0.07, 0.03, 0.038, step + 0.012, 0, s * 0.03, boots, 0.008);
    limb([step, 0.045, s * 0.03], [step * 0.5, 0.135, s * 0.028], 0.017, trousers);
    limb([step * 0.5, 0.135, s * 0.028], [0, 0.228, s * 0.026], 0.022, trousers);
    // Arms: sleeve to the elbow, bare forearm, hand
    limb([0, 0.385, s * 0.064], [-step * 0.6, 0.31, s * 0.078], 0.015, shirt);
    limb([-step * 0.6, 0.31, s * 0.078], [-step * 1.2, 0.238, s * 0.08], 0.012, skin);
    ball(0.015, -step * 1.3, 0.222, s * 0.08, skin);
  }
  k.bevel(0.064, 0.045, 0.098, 0, 0.215, 0, trousers, 0.014);
  // Vest: narrow at the waist, broad at the shoulders, with two reflective bands
  k.bevel(0.07, 0.07, 0.094, 0, 0.255, 0, vest, 0.018);
  k.bevel(0.078, 0.085, 0.118, 0, 0.315, 0, vest, 0.024);
  k.box(0.081, 0.012, 0.11, 0, 0.29, 0, '#dfe6e8', { m: 'metal' });
  k.box(0.081, 0.012, 0.11, 0, 0.342, 0, '#dfe6e8', { m: 'metal' });
  limb([0, 0.395, 0], [0, 0.42, 0], 0.016, skin);
  ball(0.038, 0.002, 0.452, 0, skin);
  ball(0.009, 0.039, 0.446, 0, skin);
  // Hard hat: dome and brim
  k.geo(new THREE.SphereGeometry(0.044, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.462, 0), hat);
  k.cyl(0.05, 0.052, 0.007, 0.006, 0.464, 0, hat, 'y', 16);
  return k;
}
