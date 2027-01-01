/** Where the freight lines run, and where they check, unload and load. Numbers only, shared with the tests. */
import * as THREE from 'three';
import type { LineConfig, Point } from './ops';

const route = (pts: Point[]) => {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
  c.arcLengthDivisions = 800;
  return c;
};

/** Stack positions, bottom tier first and the far row first. */
const slots = (xs: number[], zs: number[], tiers: number) =>
  Array.from({ length: tiers }, (_, t) => zs.flatMap(z => xs.map(x => [x, t * 0.66, z] as [number, number, number]))).flat();

export type Shed = { at: Point; ry: number; len: number; wide: number };

/** Out on the left lane and back on the other, turning inside a shed at each end. */
export function roadLoop(pts: Point[], offset = 0.72) {
  const side = (a: Point, b: Point, k: number): Point => {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return [(dz / l) * k, (-dx / l) * k];
  };
  const out: Point[] = [], back: Point[] = [];
  pts.forEach((p, i) => {
    const [x, z] = side(pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)], offset);
    out.push([p[0] + x, p[1] + z]);
    back.unshift([p[0] - x, p[1] - z]);
  });
  const turn = (a: Point, b: Point): Point[] => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    return [[b[0] + dx * 1.2 + dz * offset, b[1] + dz * 1.2 - dx * offset], [b[0] + dx * 1.8, b[1] + dz * 1.8], [b[0] + dx * 1.2 - dz * offset, b[1] + dz * 1.2 + dx * offset]];
  };
  const n = pts.length;
  return route([...out, ...turn(pts[n - 2], pts[n - 1]), ...back, ...turn(pts[1], pts[0])]);
}

/** A shed over one end of a road, its door facing back along it. */
export function endShed(end: Point, next: Point): Shed {
  const l = Math.hypot(next[0] - end[0], next[1] - end[1]), dx = (next[0] - end[0]) / l, dz = (next[1] - end[1]) / l;
  return { at: [end[0] + dx * 1.1, end[1] + dz * 1.1], ry: Math.atan2(-dz, dx), len: 7, wide: 3.8 };
}

/** A plain haul: loaded in the shed at the first point, emptied in the shed at the last. */
export function roadLine(pts: Point[], trucks: number, speed = 2.6): LineConfig {
  const beyond = (a: Point, b: Point): Point => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [b[0] + ((b[0] - a[0]) / l) * 1.8, b[1] + ((b[1] - a[1]) / l) * 1.8];
  };
  return { curve: roadLoop(pts), trucks, speed, load: beyond(pts[1], pts[0]), unload: beyond(pts[pts.length - 2], pts[pts.length - 1]) };
}

/** Sheds of the two yards: where their trucks turn and load, and where the transfer wagons go. */
export const YARD_SHEDS: Shed[] = [
  { at: [0, -61], ry: -Math.PI / 2, len: 11, wide: 4.6 },
  { at: [-30, -30], ry: Math.PI, len: 11, wide: 4.6 },
  { at: [-10.3, -15.2], ry: 0, len: 4, wide: 1.3 },
  { at: [-92, -17.8], ry: 0, len: 4.2, wide: 1.5 },
];

/** Port yard: in from the inland depot, through security and customs, under the yard gantry and out again. */
export function portLine(trucks: number): LineConfig {
  return {
    curve: route([
      [0.75, -58], [0.75, -50], [0.75, -44], [0.75, -36], [0.75, -28], [0.75, -20], [0.6, -14.5], [-0.6, -10.3], [-3, -9], [-5, -9], [-7.5, -9],
      [-10.5, -9.8], [-12.6, -13.5], [-10.8, -17.2], [-7.5, -18.4], [-3.5, -18.8], [-1.4, -21.5], [-0.75, -26], [-0.75, -36], [-0.75, -44], [-0.75, -50],
      [-0.75, -58], [-0.8, -62.6], [0, -64.2], [0.8, -62.6],
    ]),
    trucks, speed: 2.2, hero: true,
    load: [0, -64.2],
    checkpoints: [
      { at: [0.75, -50], kind: 'security', wait: 2.2, arm: [2.1, -48.9] },
      { at: [0.75, -41.4], kind: 'customs', wait: 3.2, arm: [2.1, -40.2] },
      { at: [-0.75, -44], kind: 'exit', wait: 1.2, arm: [-2.1, -45.1] },
    ],
    station: { at: [-4.6, -9], slots: slots([-4.6], [-13.8, -13, -12.2, -11.4], 3), stocked: 4, transfer: { at: [-4.6, -15.2], into: [-10.3, -15.2] } },
  };
}

/** Rail terminal: loaded from the depot by the port road, unloaded beside the tracks, turning beyond the yard. */
export function railLine(trucks: number): LineConfig {
  return {
    curve: route([
      [-33, -29.2], [-42, -27.4], [-50, -25.2], [-54, -22.6], [-58.4, -19.4], [-63, -14.9], [-70, -13.8], [-76, -13.7], [-83, -13.7], [-90, -13.7], [-97, -13.7], [-103, -13.6],
      [-106.8, -12.4], [-109.2, -14.5], [-106.8, -16.6], [-103, -15.2], [-95, -15.1], [-83, -15.1], [-71, -15.2], [-64, -16.2], [-58, -20.6], [-51, -26.4],
      [-43, -29], [-33, -30.7], [-27.5, -30.6], [-26, -29.8], [-28, -29.1],
    ]),
    trucks, speed: 2.6,
    load: [-26, -29.8],
    station: { at: [-83.6, -13.7], slots: slots([-83.6], [-9.1, -9.85, -10.6], 3), stocked: 3, transfer: { at: [-83.6, -17.8], into: [-92, -17.8] } },
  };
}
