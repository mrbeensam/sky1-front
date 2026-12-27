import * as THREE from 'three';
import { C, Kit, at, mats } from './kit';
import { brandedInstances } from './models/containers';
import { cabKit, trailerKit } from './models/vehicles';

type P = [number, number];

/** Road centrelines in x/z. They link every facility, so freight can really travel between scenes. */
export const ROADS: Record<string, P[]> = {
  portToWarehouse: [[0, -24], [0, -34], [0, -44], [0, -54], [7, -62], [13, -70], [5, -79], [-9, -84], [-8, -93], [4, -100], [20, -101]],
  warehouseToCity: [[27, -101], [38, -104], [50, -113], [64, -115], [80, -115], [96, -115]],
  cityToAirport: [[104, -114], [113, -110], [120, -101], [126, -92], [128, -86], [140, -83]],
  portToRail: [[-11, -29], [-30, -30], [-50, -26], [-61, -16], [-82, -14.4], [-108, -14.4]],
  portToAirport: [[11, -28], [30, -28], [48, -31], [60, -42], [74, -50], [92, -48]],
  quay: [[-56, 10.4], [-20, 10.4], [20, 10.4], [56, 10.4]],
};

/** Short static pieces that close the junctions between loops. */
const JOINS: P[][] = [[[18, -101], [23, -100.9], [29, -101.2]], [[94, -115], [100, -114.8], [106, -113.4]], [[-13, -29.1], [-6, -28.8], [0, -28.4]], [[13, -28], [6, -28], [0, -28.4]], [[137, -83.8], [146, -81.6]], [[88, -48.2], [96, -48]], [[0, -27], [0, -20]]];

const curve = (pts: P[]) => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal');

/** Sample points used to flatten the terrain under every road. */
export const roadSamples: P[] = Object.values(ROADS).flatMap(p => curve(p).getSpacedPoints(60).map(v => [v.x, v.z] as P));

function ribbon(c: THREE.Curve<THREE.Vector3>, width: number, y: number, color: string, offset = 0, dash = 0) {
  const len = c.getLength();
  const n = dash ? Math.floor(len / (dash * 2)) * 4 : Math.ceil(len / 1.2);
  const pts = c.getSpacedPoints(n);
  const v: number[] = [];
  const side = (i: number) => {
    const t = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
    const nx = -t.z, nz = t.x, p = pts[i];
    return [
      [p.x + nx * (offset - width / 2), y, p.z + nz * (offset - width / 2)],
      [p.x + nx * (offset + width / 2), y, p.z + nz * (offset + width / 2)],
    ];
  };
  for (let i = 0; i < n; i++) {
    if (dash && i % 4 > 1) continue;
    const [a, b] = side(i), [d, e] = side(i + 1);
    v.push(...a, ...b, ...d, ...b, ...e, ...d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  const normals = new Float32Array(v.length);
  for (let i = 1; i < v.length; i += 3) normals[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return { g, color };
}

export function roadMesh() {
  const k = new Kit();
  for (const pts of [...JOINS, ...Object.values(ROADS)]) {
    const joint = JOINS.includes(pts);
    const c = curve(pts);
    for (const { g, color } of [
      ribbon(c, 3.1, joint ? 0.028 : 0.03, C.asphalt),
      ...(joint ? [] : [
      ribbon(c, 0.07, 0.045, C.pearl, 0, 0.8),
      ribbon(c, 0.06, 0.045, C.silver, 1.42),
      ribbon(c, 0.06, 0.045, C.silver, -1.42),
      ]),
    ]) k.geo(g, color);
  }
  const m = k.build(false);
  mats.paint.side = THREE.DoubleSide;
  return m;
}

/** Closed loop: out on the left lane (as in India), back on the other side. */
function loop(pts: P[]) {
  const c = curve(pts);
  const n = Math.max(6, Math.round(c.getLength() / 5));
  const lane = 0.72;
  const out: THREE.Vector3[] = [], back: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const p = c.getPointAt(i / n), t = c.getTangentAt(i / n);
    out.push(new THREE.Vector3(p.x + t.z * lane, 0, p.z - t.x * lane));
    back.unshift(new THREE.Vector3(p.x - t.z * lane, 0, p.z + t.x * lane));
  }
  const turn = (u: number, dir: number) => {
    const p = c.getPointAt(u), t = c.getTangentAt(u).multiplyScalar(dir);
    const l = new THREE.Vector3(t.z, 0, -t.x);
    return [p.clone().addScaledVector(t, 2.2).addScaledVector(l, 1.7), p.clone().addScaledVector(t, 4), p.clone().addScaledVector(t, 2.2).addScaledVector(l, -1.7)];
  };
  const cl = new THREE.CatmullRomCurve3([...out, ...turn(1, 1), ...back, ...turn(0, -1)], true, 'centripetal');
  cl.arcLengthDivisions = 600;
  return cl;
}

const FLEET: [keyof typeof ROADS, number, number][] = [
  ['portToWarehouse', 7, 4], ['warehouseToCity', 4, 2], ['cityToAirport', 2, 1],
  ['portToRail', 4, 2], ['portToAirport', 3, 2], ['quay', 3, 2],
];

/** Instanced trucks driving the loops, plus parked ones at docks and gates. */
export class Fleet {
  group = new THREE.Group();
  private cabs: THREE.InstancedMesh[];
  private trailers: THREE.InstancedMesh[];
  private boxes: THREE.InstancedMesh[];
  private runs: { curve: THREE.CatmullRomCurve3; len: number; phase: number; livery: number; slot: number }[] = [];
  private speed = 2.9;
  lead = { pos: new THREE.Vector3(), curve: null as THREE.CatmullRomCurve3 | null };

  constructor(lite: boolean, parked: { x: number; z: number; ry: number; loaded?: boolean }[]) {
    const slots = [0, 0, 0];
    for (const [road, full, small] of FLEET) {
      const c = loop(ROADS[road]);
      const n = lite ? small : full;
      for (let i = 0; i < n; i++) {
        const livery = this.runs.length % 3;
        this.runs.push({ curve: c, len: c.getLength(), phase: i / n, livery, slot: slots[livery]++ });
      }
    }
    const total = this.runs.length + parked.length;
    const blank = Array.from({ length: total }, () => new THREE.Matrix4());
    const cab = cabKit().instances(blank), trailer = trailerKit().instances(blank);
    this.cabs = cab.children as THREE.InstancedMesh[];
    this.trailers = trailer.children as THREE.InstancedMesh[];
    const moving = [...slots];
    parked.forEach((p, i) => { if (p.loaded !== false) slots[i % 3]++; });
    this.boxes = slots.map((n, i) => brandedInstances(i, Math.max(1, n)));
    for (const m of [...this.cabs, ...this.trailers]) m.frustumCulled = false;
    this.group.add(cab, trailer, ...this.boxes);

    const f = new THREE.Vector3();
    parked.forEach((p, i) => {
      const idx = this.runs.length + i;
      f.set(Math.cos(p.ry), 0, -Math.sin(p.ry));
      this.cabs.forEach(m => m.setMatrixAt(idx, at(p.x + f.x * 1.95, 0.05, p.z + f.z * 1.95, p.ry)));
      this.trailers.forEach(m => m.setMatrixAt(idx, at(p.x, 0.05, p.z, p.ry)));
      if (p.loaded !== false) this.boxes[i % 3].setMatrixAt(moving[i % 3]++, at(p.x, 0.47, p.z, p.ry));
    });
  }

  update(t: number) {
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    const wrap = (v: number) => ((v % 1) + 1) % 1;
    const pose = (c: THREE.CatmullRomCurve3, len: number, s: number, reach: number, y: number) => {
      c.getPointAt(wrap(s + reach / len), a);
      c.getPointAt(wrap(s - reach / len), b);
      return at((a.x + b.x) / 2, y, (a.z + b.z) / 2, Math.atan2(-(a.z - b.z), a.x - b.x));
    };
    this.runs.forEach((r, i) => {
      const s = r.phase + (t * this.speed) / r.len;
      const cab = pose(r.curve, r.len, s, 0.45, 0.05);
      const trailer = pose(r.curve, r.len, s - 1.95 / r.len, 1.3, 0.05);
      this.cabs.forEach(m => m.setMatrixAt(i, cab));
      this.trailers.forEach(m => m.setMatrixAt(i, trailer));
      const box = trailer.clone();
      box.elements[13] = 0.47;
      this.boxes[r.livery].setMatrixAt(r.slot, box);
    });
    for (const m of [...this.cabs, ...this.trailers, ...this.boxes]) m.instanceMatrix.needsUpdate = true;
  }
}
