import * as THREE from 'three';
import { C, Kit, mats } from './kit';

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

export function ribbon(c: THREE.Curve<THREE.Vector3>, width: number, y: number, color: string, offset = 0, dash = 0) {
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

