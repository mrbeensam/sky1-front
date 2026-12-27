import * as THREE from 'three';
import { C, Kit, clamp01, lerp, rng } from '../kit';
import { lettering } from '../textures';
import { ContainerField } from './containers';

export const SHIP = { length: 42, beam: 6.6, deck: 2.5 };

function hull(kit: Kit) {
  const { length: L, beam: B, deck: D } = SHIP;
  const N = 56;
  const sheer = (u: number) => D + 1.1 * Math.pow(clamp01((u - 0.8) / 0.2), 1.6);
  const deckPlan = (u: number) => (u < 0.06 ? lerp(0.84, 1, u / 0.06) : u < 0.76 ? 1 : 1 - Math.pow((u - 0.76) / 0.24, 2.3));
  const waterPlan = (u: number) => (u < 0.14 ? lerp(0.5, 1, Math.sqrt(u / 0.14)) : u < 0.68 ? 1 : 1 - Math.pow(clamp01((u - 0.68) / 0.27), 1.7));
  const bands: [number, number, string][] = [
    [-0.6, 0.32, '#c2593c'], [0.32, 0.46, C.pearl], [0.46, 1.4, '#0d5266'], [1.4, 2.1, '#0d5266'], [2.1, 9, '#0f6072'],
  ];
  const half = (u: number, y: number) => (B / 2) * lerp(waterPlan(u), deckPlan(u), Math.pow(clamp01(y / sheer(u)), 1.4));
  const X = (u: number) => (u - 0.5) * L;

  for (const [y0, y1, color] of bands) {
    const p: number[] = [];
    for (let i = 0; i < N; i++) {
      const a = i / N, b = (i + 1) / N;
      const ta = Math.min(y1, sheer(a)), tb = Math.min(y1, sheer(b));
      for (const s of [1, -1]) {
        const v = [
          [X(a), y0, s * half(a, y0)], [X(b), y0, s * half(b, y0)],
          [X(b), tb, s * half(b, tb)], [X(a), ta, s * half(a, ta)],
        ];
        for (const k of s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) p.push(...v[k]);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    kit.geo(g, color);
  }
  const deck: number[] = [];
  for (let i = 0; i < N; i++) {
    const a = i / N, b = (i + 1) / N;
    const ya = sheer(a) - 0.22, yb = sheer(b) - 0.22;
    const ha = half(a, 9), hb = half(b, 9);
    deck.push(X(a), ya, ha, X(b), yb, hb, X(b), yb, -hb, X(a), ya, ha, X(b), yb, -hb, X(a), ya, -ha);
  }
  const d = new THREE.BufferGeometry();
  d.setAttribute('position', new THREE.Float32BufferAttribute(deck, 3));
  kit.geo(d, '#4d6470');
  kit.box(0.1, D + 0.5, B * 0.84, -L / 2, -0.6, 0, '#0d5266');
}

/** Container vessel, waterline at y = 0, bow towards +x. openBay leaves a working gap for the cranes. */
export function ship(seed: number, openBay = -1) {
  const kit = new Kit();
  const r = rng(seed);
  const { deck: D, beam: B } = SHIP;
  hull(kit);

  // Superstructure
  const sx = -10.4;
  kit.bevel(2.3, 5.2, 5.4, sx, D - 0.2, 0, C.pearl, 0.08);
  kit.bevel(2.5, 0.9, 7, sx, D + 5, 0, C.pearl, 0.08);
  kit.box(2.54, 0.4, 6.7, sx, D + 5.28, 0, '#0b1d2a', { m: 'metal' });
  kit.box(2.2, 0.12, 6.2, sx, D + 5.9, 0, C.silver);
  for (let f = 0; f < 5; f++) for (let i = 0; i < 9; i++) {
    const lit = r() > 0.35;
    kit.box(0.03, 0.26, 0.26, sx + 1.16, D + 0.35 + f * 0.94, -2.2 + i * 0.55, lit ? C.window : '#27414f', { m: 'glow' });
    if (i < 4) kit.box(0.26, 0.26, 0.03, sx - 0.75 + i * 0.5, D + 0.35 + f * 0.94, 2.71, lit ? C.window : '#27414f', { m: 'glow' });
  }
  kit.cyl(0.06, 0.09, 2.6, sx, D + 7.2, 0, C.pearl);
  kit.box(0.1, 0.1, 1.6, sx, D + 7.6, 0, C.pearl);
  kit.cyl(0.09, 0.09, 0.14, sx, D + 8.55, 0, C.orange, 'y', 8, 'glow');
  // Funnel
  kit.bevel(1.6, 3.6, 2.2, sx - 2.5, D, 0, C.teal, 0.12);
  kit.box(1.64, 0.5, 2.24, sx - 2.5, D + 2.6, 0, C.gold);
  for (const z of [-0.5, 0, 0.5]) kit.cyl(0.13, 0.13, 0.7, sx - 2.5, D + 3.8, z, C.graphite);
  // Lifeboats
  for (const z of [-3, 3]) kit.bevel(1.5, 0.5, 0.5, sx, D + 1.9, z, C.orange, 0.14);

  // Hatch covers, lashing bridges and cargo
  const field = new ContainerField(seed + 1);
  const bays = [-17.4, -6.9, -3.5, -0.1, 3.3, 6.7, 10.1, 13.5];
  bays.forEach((x, i) => {
    const rows = i === 7 ? 7 : 9;
    const width = rows * 0.67;
    kit.box(3.05, 0.35, width, x, D - 0.22, 0, '#5d7683');
    for (const s of [-1, 1]) {
      kit.beam([x + s * 1.62, D, -width / 2], [x + s * 1.62, D + 2, -width / 2], 0.09, C.silver);
      kit.beam([x + s * 1.62, D, width / 2], [x + s * 1.62, D + 2, width / 2], 0.09, C.silver);
      kit.beam([x + s * 1.62, D + 2, -width / 2], [x + s * 1.62, D + 2, width / 2], 0.09, C.silver);
    }
    const max = i === openBay ? 1 : i === 7 ? 3 : 5;
    field.block(x, -width / 2 + 0.335, 1, rows, max, D + 0.13, i === openBay ? 1 : Math.max(2, max - 2), 0.2, 0.05);
  });
  // Foredeck gear and mast
  kit.cyl(0.05, 0.08, 2.4, 18, D + 1.6, 0, C.pearl);
  kit.cyl(0.08, 0.08, 0.12, 18, D + 2.85, 0, C.pearl, 'y', 8, 'glow');
  for (const z of [-0.7, 0.7]) kit.cyl(0.24, 0.24, 0.5, 17, D + 0.75, z, C.steel, 'z');
  kit.box(0.16, 0.7, 4.4, 15.6, D + 0.1, 0, C.pearl);

  const g = kit.build();
  g.add(field.build());
  const name = new THREE.MeshStandardMaterial({ map: lettering('SKY BLISS', C.pearl, 1024, 150), transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const s of [1, -1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 1.35), name);
    p.position.set(1, 1.42, s * (B / 2 + 0.02));
    if (s < 0) p.rotation.y = Math.PI;
    g.add(p);
  }
  return g;
}

/** Harbour tug. */
export function tug() {
  const k = new Kit();
  k.extrude([[-1.3, -0.4], [1.1, -0.4], [1.7, 0.55], [0.4, 0.42], [-1.4, 0.36]], 1.2, 0, 0, 0, C.orange);
  k.box(2.7, 0.12, 1.32, 0, 0.3, 0, C.graphite);
  k.bevel(1, 0.6, 0.8, 0.2, 0.4, 0, C.pearl);
  k.bevel(0.66, 0.44, 0.66, 0.3, 1, 0, C.pearl);
  k.box(0.68, 0.18, 0.68, 0.3, 1.12, 0, C.window, { m: 'glow' });
  k.cyl(0.12, 0.12, 0.6, -0.5, 0.9, 0, C.teal);
  k.cyl(0.025, 0.025, 0.8, 0.3, 1.8, 0, C.silver);
  return k.build();
}
