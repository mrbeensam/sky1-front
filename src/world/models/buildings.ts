import * as THREE from 'three';
import { C, Kit, at, rng } from '../kit';
import { lettering } from '../textures';
import { forklift } from './vehicles';

/** Window grid on the +z and +x faces, which are the ones the camera sees. */
function windows(k: Kit, r: () => number, w: number, h: number, d: number, x: number, y: number, z: number, floorH = 0.95, lit = 0.6) {
  const floors = Math.floor((h - 0.4) / floorH);
  for (let f = 0; f < floors; f++) {
    const fy = y + 0.42 + f * floorH;
    const nx = Math.max(2, Math.floor(w / 0.8)), nz = Math.max(2, Math.floor(d / 0.8));
    for (let i = 0; i < nx; i++) k.box((w / nx) * 0.74, floorH * 0.55, 0.04, x - w / 2 + (i + 0.5) * (w / nx), fy, z + d / 2, r() < lit ? C.window : '#2b4757', { m: 'glow' });
    for (let i = 0; i < nz; i++) k.box(0.04, floorH * 0.55, (d / nz) * 0.74, x + w / 2, fy, z - d / 2 + (i + 0.5) * (d / nz), r() < lit ? C.window : '#2b4757', { m: 'glow' });
  }
}

const label = (text: string, w: number, h: number, color: string, tw = 1024, th = 160) =>
  new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: lettering(text, color, tw, th), transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));

export const WAREHOUSE = { w: 40, d: 18, h: 4.6, low: 1.9 };

/** Distribution centre. setOpen(0..1) lifts the roof away in sections. */
export function warehouse() {
  const { w, d, h, low } = WAREHOUSE;
  const root = new THREE.Group();
  const k = new Kit();
  const wall = C.pearl;
  k.box(w + 1, 0.12, d + 1, 0, 0, 0, '#a9b7c0');
  k.box(w, h, 0.25, 0, 0, -d / 2, wall);
  k.box(0.25, h, d, -w / 2, 0, 0, wall);
  k.box(0.25, low, d, w / 2, 0, 0, wall);
  k.box(w, low, 0.25, 0, 0, d / 2, wall);
  k.box(w + 0.05, 0.22, 0.3, 0, low - 0.22, d / 2, C.teal);
  k.box(0.3, 0.22, d, w / 2, low - 0.22, 0, C.teal);
  // Dock doors
  for (let i = 0; i < 9; i++) {
    const x = -16.5 + i * 3.1;
    k.box(1.3, 1.36, 0.1, x, 0.24, d / 2 + 0.14, '#2a4a5b');
    k.box(1.55, 0.14, 0.4, x, 1.6, d / 2 + 0.25, C.graphite);
    for (const s of [-1, 1]) k.box(0.14, 1.36, 0.22, x + s * 0.74, 0.24, d / 2 + 0.2, C.graphite);
    k.box(0.12, 0.12, 0.06, x + 0.95, 1.3, d / 2 + 0.16, i % 3 ? C.cyan : C.orange, { m: 'glow' });
  }
  // Floor markings
  for (let i = 0; i < 5; i++) k.box(26, 0.015, 0.07, -3, 0.12, -6.3 + i * 2.9, C.gold);
  // Office mezzanine
  k.box(6, 2.6, 5, 16, 0.12, -6, '#d5dee3');
  for (let i = 0; i < 6; i++) k.box(0.8, 0.8, 0.04, 13.5 + i * 0.98, 1.3, -3.48, C.window, { m: 'glow' });
  // Conveyor
  k.box(11, 0.1, 0.8, 12, 0.62, 2, C.graphite);
  for (let i = 0; i < 8; i++) k.box(0.08, 0.5, 0.7, 7 + i * 1.42, 0.12, 2, C.teal);
  for (const x of [6.6, 17.4]) k.bevel(1.4, 1.5, 1.4, x, 0.12, 2, C.teal, 0.06);
  // Packing tables and pallets
  const r = rng(77);
  for (let i = 0; i < 20; i++) {
    const x = 6 + (i % 7) * 1.7, z = 4.4 + Math.floor(i / 7) * 1.4;
    k.box(0.95, 0.1, 0.8, x, 0.12, z, '#8a6a45');
    const n = 1 + Math.floor(r() * 3);
    for (let j = 0; j < n; j++) k.box(0.84, 0.36, 0.7, x, 0.22 + j * 0.37, z, r() > 0.25 ? C.kraft : C.pearl);
  }
  root.add(k.build());

  // Racking
  const rk = new Kit();
  for (const x of [-1.4, 1.4]) for (const z of [-0.42, 0.42]) rk.box(0.07, 3.6, 0.07, x, 0, z, C.teal);
  for (let t = 0; t < 4; t++) {
    for (const z of [-0.42, 0.42]) rk.box(2.8, 0.09, 0.06, 0, 0.1 + t * 0.9, z, C.orange);
    let x = -1.25;
    while (x < 0.95) {
      const bw = 0.42 + r() * 0.24, bh = 0.4 + r() * 0.3;
      if (r() > 0.12) rk.box(bw, bh, 0.72, x + bw / 2, 0.19 + t * 0.9, 0, r() > 0.8 ? C.pearl : r() > 0.5 ? C.kraft : '#a47c4d');
      x += bw + 0.06;
    }
  }
  const racks: THREE.Matrix4[] = [];
  for (let row = 0; row < 5; row++) for (let i = 0; i < 7; i++) racks.push(at(-17.6 + i * 2.9, 0.12, -7.4 + row * 2.9, i % 2 ? Math.PI : 0));
  root.add(rk.instances(racks));

  // Moving parcels
  const pk = new Kit();
  pk.box(0.46, 0.36, 0.46, 0, 0, 0, C.kraft);
  const parcels = pk.instances(Array.from({ length: 9 }, () => new THREE.Matrix4()));
  root.add(parcels);

  const lifts = [0, 1, 2].map(() => forklift().build());
  root.add(...lifts);

  // Roof sections, each carrying its strip of upper wall
  const N = 5, sw = w / N;
  const roof = Array.from({ length: N }, (_, i) => {
    const s = new Kit();
    const x = -w / 2 + (i + 0.5) * sw;
    s.box(sw - 0.04, 0.3, d + 0.5, x, h, 0, '#c4d0d7');
    s.box(sw - 0.04, h - low, 0.25, x, low, d / 2, wall);
    s.box(sw - 0.04, 0.34, 0.36, x, h - 0.02, d / 2 + 0.08, C.teal);
    if (i === N - 1) s.box(0.25, h - low, d, w / 2, low, 0, wall);
    for (let j = 0; j < 3; j++) {
      s.box(sw * 0.62, 0.12, 1.5, x, h + 0.3, -5.6 + j * 5, C.window, { m: 'glow' });
      s.box(sw * 0.68, 0.1, 1.7, x, h + 0.27, -5.6 + j * 5, C.steel);
    }
    if (i % 2) s.bevel(1.7, 0.9, 1.4, x, h + 0.3, -3, C.silver);
    const g = s.build();
    root.add(g);
    return g;
  });
  const sign = label('Sky Bliss Container Line', 15, 1.5, '#0f3f58', 1536, 150);
  sign.position.set(4, low + 1.25, d / 2 + 0.14);
  roof[2].add(sign);

  const m = new THREE.Matrix4();
  return {
    group: root,
    setOpen(o: number) {
      roof.forEach((g, i) => {
        const t = Math.min(1, Math.max(0, o * 1.8 - (N - 1 - i) * 0.2));
        const lift = t * t * (3 - 2 * t);
        g.position.set(0, lift * 46, -lift * 10);
        g.rotation.x = -lift * 0.12;
        g.visible = lift < 0.995;
      });
    },
    update(t: number) {
      for (const mesh of parcels.children as THREE.InstancedMesh[]) {
        for (let i = 0; i < 9; i++) mesh.setMatrixAt(i, m.makeTranslation(6.8 + ((i * 1.2 + t * 0.9) % 10.4), 0.72, 2));
        mesh.instanceMatrix.needsUpdate = true;
      }
      lifts.forEach((f, i) => {
        // Drive an aisle, turn, and come back
        const T = 17 + i * 3, p = ((t + i * 6) % T) / T;
        const leg = p < 0.46 ? p / 0.46 : p < 0.5 ? 1 : p < 0.96 ? 1 - (p - 0.5) / 0.46 : 0;
        const e = leg * leg * (3 - 2 * leg);
        const turn = p < 0.46 ? 0 : p < 0.5 ? (p - 0.46) / 0.04 : p < 0.96 ? 1 : 1 + (p - 0.96) / 0.04;
        f.position.set(-18 + e * 21, 0.12, -5.95 + i * 2.9);
        f.rotation.y = turn * Math.PI;
      });
    },
  };
}

/** Customs checkpoint: canopy, lanes, barriers, scanner and documentation office. Road runs along z. */
export function customs() {
  const g = new THREE.Group();
  const k = new Kit();
  k.box(26, 0.08, 15, 0, 0, 0, '#5a6d79');
  for (const x of [-6.6, -4.4, -1.6, 1.6, 4.4, 6.6]) k.box(0.05, 0.01, 13, x, 0.08, 0, C.pearl);
  // Canopy
  k.bevel(17, 0.5, 5.2, 0, 3.7, 0, C.pearl, 0.1);
  k.box(17.1, 0.16, 5.3, 0, 3.84, 0, C.gold);
  k.box(15.6, 0.04, 4, 0, 3.67, 0, '#fff2d2', { m: 'glow' });
  for (const x of [-7.6, -2.6, 2.6, 7.6]) for (const z of [-1.8, 1.8]) k.beam([x, 0, z], [x * 1.02, 3.7, z], 0.24, C.steel, 'metal');
  // Booths
  for (const x of [-2.6, 2.6, -7.6, 7.6]) {
    k.box(1, 0.2, 3.4, x, 0.06, 0, C.gold);
    k.bevel(0.8, 1.5, 1.3, x, 0.24, 0, C.pearl);
    k.box(0.84, 0.55, 1.1, x, 0.95, 0, C.window, { m: 'glow' });
  }
  // Scanner portal
  for (const x of [3.7, 6.5]) k.bevel(0.5, 2.3, 1, x, 0.06, -5, C.teal);
  k.bevel(3.3, 0.5, 1, 5.1, 2.3, -5, C.teal);
  // Documentation office
  k.bevel(5.4, 3.2, 5, -14.2, 0, -1, C.pearl, 0.08);
  k.box(5.6, 0.2, 5.2, -14.2, 3.2, -1, C.teal);
  windows(k, rng(9), 5.4, 3.2, 5, -14.2, 0.1, -1, 1.45, 0.85);
  k.bevel(6.6, 2.4, 6, 14.4, 0, -1.5, '#d5dee3', 0.08);
  windows(k, rng(12), 6.6, 2.4, 6, 14.4, 0, -1.5, 1.9, 0.4);
  g.add(k.build());
  const sign = label('CUSTOMS', 6.4, 0.95, '#0f3f58', 512, 96);
  sign.position.set(0, 4.02, 2.66);
  const plate = new Kit();
  plate.box(7, 1.2, 0.1, 0, 3.42, 2.6, C.pearl);
  g.add(plate.build(), sign);

  const arms = [-5, 5].map(x => {
    const a = new Kit();
    a.box(2.3, 0.09, 0.07, 1.15, -0.04, 0, C.pearl);
    for (let i = 0; i < 3; i++) a.box(0.34, 0.1, 0.08, 0.4 + i * 0.75, -0.045, 0, C.orange);
    const m = a.build();
    m.position.set(x - 1.6, 1, 2.4);
    g.add(m);
    return m;
  });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.9, 0.03), new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(beam);
  return {
    group: g,
    update(t: number) {
      arms.forEach((a, i) => { a.rotation.z = Math.max(0, Math.min(1, Math.sin(t * 0.5 + i * 2.4) * 2.4)) * 1.25; });
      beam.position.set(5.1, 1.15, -5 + Math.sin(t * 0.9) * 0.42);
    },
  };
}

/** Airport cargo terminal and hangar. */
export function airTerminal() {
  const k = new Kit();
  k.bevel(34, 5, 10, 0, 0, 0, C.pearl, 0.1);
  k.box(34.2, 0.5, 10.2, 0, 4.4, 0, C.teal);
  for (let i = 0; i < 8; i++) {
    k.box(2.9, 3.2, 0.12, -14.3 + i * 4.08, 0, 5.04, i % 3 === 1 ? '#17303f' : '#c6d2d9');
    k.box(2.6, 0.5, 0.06, -14.3 + i * 4.08, 3.4, 5.08, C.window, { m: 'glow' });
  }
  for (let i = 0; i < 5; i++) k.bevel(3, 0.7, 2.6, -13 + i * 6.4, 5, -1, C.silver, 0.08);
  // Control tower
  k.cyl(0.8, 1.1, 9, 23, 4.5, -1, C.pearl, 'y', 20);
  k.cyl(1.9, 1.2, 1.1, 23, 9.4, -1, C.silver, 'y', 20);
  k.cyl(2, 1.9, 1, 23, 10.4, -1, C.window, 'y', 20, 'glow');
  k.cyl(2.2, 2.1, 0.3, 23, 11.05, -1, C.pearl, 'y', 20);
  k.cyl(0.05, 0.05, 2, 23, 12.2, -1, C.silver);
  k.cyl(0.1, 0.1, 0.16, 23, 13.2, -1, C.orange, 'y', 8, 'glow');
  return k.build();
}

/** Destination district: offices, plaza and a receiving bay. */
export function city() {
  const k = new Kit();
  const r = rng(31);
  k.box(58, 0.1, 40, 0, 0, 0, '#74858f');
  k.box(16, 0.06, 9, 10, 0.1, 12, '#3f7f7c');
  const tower = (w: number, h: number, d: number, x: number, z: number, color: string, band: string) => {
    k.bevel(w, h, d, x, 0.1, z, color, 0.08);
    k.box(w + 0.1, 0.3, d + 0.1, x, h, z, band);
    k.box(w * 0.4, 0.6, d * 0.4, x - w * 0.1, h + 0.3, z, C.silver);
    windows(k, r, w, h, d, x, 0.2, z);
  };
  tower(7, 15, 6.4, 8, -4, '#24465a', C.gold);
  tower(5, 21, 5, 17, -9, '#1b3a4d', C.teal);
  tower(8, 8, 6, -3, -8, C.pearl, C.teal);
  tower(6, 11, 5, -12, -12, '#d5dee3', C.steel);
  tower(6, 6.4, 8, 22, 3, C.pearl, C.gold);
  tower(5, 9, 5, -20, -10, '#2f5469', C.silver);
  // Receiving bay
  k.bevel(15, 3.6, 7, -14, 0.1, 5, C.pearl, 0.08);
  k.box(15.2, 0.4, 7.2, -14, 3.5, 5, C.teal);
  for (let i = 0; i < 4; i++) {
    k.box(2, 2.1, 0.1, -19.2 + i * 3.45, 0.1, 8.54, i === 2 ? '#17303f' : '#9fb0bb');
    k.box(2.3, 0.14, 0.9, -19.2 + i * 3.45, 2.4, 8.9, C.graphite);
    k.box(1.6, 0.18, 0.05, -19.2 + i * 3.45, 2.75, 8.54, C.window, { m: 'glow' });
  }
  for (let i = 0; i < 6; i++) k.box(0.6, 0.5, 0.6, -10.5 + (i % 3) * 0.75, 0.1 + Math.floor(i / 3) * 0.52, 10, C.kraft);
  return k.build();
}

/** Port operations building. */
export function portOffice() {
  const k = new Kit();
  k.bevel(9, 4.4, 5, 0, 0, 0, C.pearl, 0.08);
  k.bevel(5, 2.2, 4, -1.4, 4.4, 0, '#24465a', 0.08);
  k.box(9.2, 0.26, 5.2, 0, 4.3, 0, C.teal);
  windows(k, rng(5), 9, 4.4, 5, 0, 0, 0, 1.3, 0.7);
  windows(k, rng(6), 5, 2.2, 4, -1.4, 4.4, 0, 1.5, 0.95);
  k.cyl(0.05, 0.05, 2.6, 0.4, 7.8, 0, C.silver);
  return k.build();
}

export function lamp() {
  const k = new Kit();
  k.cyl(0.035, 0.06, 3.2, 0, 1.6, 0, C.steel, 'y', 6, 'metal');
  k.box(0.9, 0.05, 0.08, 0, 3.2, 0, C.steel);
  for (const x of [-0.42, 0.42]) k.box(0.26, 0.05, 0.13, x, 3.14, 0, '#ffe6bd', { m: 'glow' });
  return k;
}

export function palm() {
  const k = new Kit();
  for (let i = 0; i < 4; i++) k.beam([Math.pow(i, 1.6) * 0.045, i * 0.62, 0], [Math.pow(i + 1, 1.6) * 0.045, (i + 1) * 0.62, 0], 0.13 - i * 0.012, '#7d6a53');
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.2;
    const v: number[] = [];
    const pts = [[0, 0, 0.03], [0.45, 0.2, 0.15], [0.92, 0.08, 0.13], [1.3, -0.34, 0.015]];
    for (let j = 0; j < 3; j++) {
      const [x0, y0, w0] = pts[j], [x1, y1, w1] = pts[j + 1];
      for (const s of [1, -1]) {
        const tri = [[x0, y0, 0], [x1, y1, 0], [x1, y1 - 0.06, s * w1], [x0, y0, 0], [x1, y1 - 0.06, s * w1], [x0, y0 - 0.06, s * w0]];
        if (s > 0) v.push(...tri.flat()); else v.push(...[0, 2, 1, 3, 5, 4].flatMap(n => tri[n]));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    g.rotateY(a).translate(0.41, 2.46, 0);
    k.geo(g, i % 2 ? '#4a6b38' : '#5d7d42');
  }
  return k;
}

export function tree() {
  const k = new Kit();
  k.cyl(0.04, 0.08, 0.9, 0, 0.45, 0, '#5d4c3b', 'y', 5);
  const clumps: [number, number, number, number, string][] = [
    [0, 1.2, 0, 0.42, '#34503a'], [0.32, 1.0, 0.14, 0.3, '#425e3d'], [-0.3, 1.05, -0.1, 0.32, '#2c4633'], [0.08, 1.55, -0.12, 0.28, '#526b44'],
  ];
  clumps.forEach(([x, y, z, r, color], i) => {
    const g = new THREE.IcosahedronGeometry(r * 1.12, 0), p = g.attributes.position;
    // Ragged outline, the same for shared corners so the clump stays closed
    for (let v = 0; v < p.count; v++) {
      const a = Math.sin(p.getX(v) * 91.7 + p.getY(v) * 47.3 + p.getZ(v) * 63.1 + i * 5) * 43758.5;
      const s = 0.72 + (a - Math.floor(a)) * 0.56;
      p.setXYZ(v, p.getX(v) * s, p.getY(v) * s, p.getZ(v) * s);
    }
    g.computeVertexNormals();
    k.geo(g.translate(x, y, z), color);
  });
  return k;
}
