import * as THREE from 'three';
import { C, Kit, clamp01, lerp, rng } from '../kit';
import { lettering } from '../textures';
import { ContainerField } from './containers';

export const SHIP = { length: 42, beam: 6.6, deck: 2.5 };

/** Half-beam of a hull plan at position u along it, stern 0 to bow 1. */
const waterPlan = (u: number) => (u < 0.14 ? lerp(0.5, 1, Math.sqrt(u / 0.14)) : u < 0.68 ? 1 : 1 - Math.pow(clamp01((u - 0.68) / 0.27), 1.7));

/** Half-width of the hull where it meets the water. */
export const waterline = (u: number) => (SHIP.beam / 2) * waterPlan(u);

function hull(kit: Kit) {
  const { length: L, beam: B, deck: D } = SHIP;
  const N = 56;
  const sheer = (u: number) => D + 1.1 * Math.pow(clamp01((u - 0.8) / 0.2), 1.6);
  const deckPlan = (u: number) => (u < 0.06 ? lerp(0.84, 1, u / 0.06) : u < 0.76 ? 1 : 1 - Math.pow((u - 0.76) / 0.24, 2.3));
  const bands: [number, number, string][] = [
    [-0.6, 0.04, '#6e3528'], [0.04, 0.1, '#35201c'], [0.1, 0.32, '#a84c34'], [0.32, 0.46, '#c3c7c1'], [0.46, 1.4, '#0d5266'], [1.4, 2.1, '#0d5266'], [2.1, 9, '#0f6072'],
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
  // Guard rails round the deck edge
  const R = 64;
  for (const s of [1, -1]) for (let i = 0; i < R; i++) {
    const u = i / R, v = (i + 1) / R;
    const a: [number, number, number] = [X(u), sheer(u) - 0.02, s * half(u, 9) * 0.985];
    const b: [number, number, number] = [X(v), sheer(v) - 0.02, s * half(v, 9) * 0.985];
    kit.beam(a, [a[0], a[1] + 0.34, a[2]], 0.028, C.silver);
    for (const h of [0.18, 0.34]) kit.beam([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.022, C.silver);
  }
  // Anchors and draught marks at the bow, draught marks aft
  for (const s of [1, -1]) {
    const z = s * (half(0.9, 1.5) + 0.03);
    kit.box(0.12, 0.6, 0.06, X(0.9), 1.3, z, C.graphite);
    kit.box(0.46, 0.1, 0.07, X(0.9), 1.3, z, C.graphite);
    for (const u of [0.04, 0.88]) for (let n = 0; n < 5; n++) kit.box(0.2, 0.035, 0.02, X(u), 0.4 + n * 0.22, s * (half(u, 0.4 + n * 0.22) + 0.015), C.pearl);
  }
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
  // Deck floodlights along the lashing bridges and the white masthead light
  for (let x = -12; x <= 14; x += 4.3) for (const z of [-3.6, 3.6]) kit.box(0.12, 0.08, 0.08, x, D + 2.9, z, '#ffedc9', { m: 'glow' });
  kit.box(0.14, 0.14, 0.14, sx, D + 8.55, 0, '#fff6e0', { m: 'glow' });
  // Bridge wings carry the side lights: red to port, green to starboard
  for (const [z, color] of [[-3.55, '#ff3b30'], [3.55, '#35ff8a']] as const) {
    kit.box(0.24, 0.3, 0.14, sx + 0.9, D + 5.35, z, C.graphite);
    kit.box(0.14, 0.14, 0.1, sx + 1.04, D + 5.42, z + Math.sign(z) * 0.05, color, { m: 'glow' });
  }
  // Radar, antennas and the stays that hold the mast
  kit.box(0.14, 0.1, 1.1, sx + 0.25, D + 7.9, 0, C.pearl);
  kit.box(0.5, 0.06, 0.5, sx, D + 8.1, 0, C.graphite);
  for (const [dx, dz, h] of [[0.7, 2.4, 1.3], [-0.6, -2.5, 1.6], [-0.8, 1.6, 0.9]]) kit.cyl(0.018, 0.028, h, sx + dx, D + 6 + h / 2, dz, C.silver);
  kit.geo(new THREE.SphereGeometry(0.34, 10, 8), C.pearl, 'paint', new THREE.Matrix4().makeTranslation(sx - 0.6, D + 6.3, 1.2));
  for (const [ex, ez] of [[1, 2.9], [1, -2.9], [-1, 2.9], [-1, -2.9]]) kit.beam([sx, D + 8.4, 0], [sx + ex, D + 6, ez], 0.018, '#8d9aa3');
  for (const z of [-3, 3]) for (const dx of [-0.75, 0.75]) kit.beam([sx + dx, D + 1.6, z * 0.9], [sx + dx * 0.8, D + 3.1, z], 0.07, C.silver);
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
  // Winches, vents and cable runs on the working decks
  for (const [x, z] of [[16.4, 1.5], [16.4, -1.5], [-19.6, 1.6], [-19.6, -1.6]]) {
    kit.box(0.6, 0.2, 0.7, x, D - 0.1, z, '#54727f');
    kit.cyl(0.2, 0.2, 0.5, x, D + 0.34, z, C.graphite, 'z', 10, 'metal');
  }
  for (const [x, z] of [[-15.2, 2.6], [-15.2, -2.6], [15, 1.2]]) {
    kit.cyl(0.12, 0.12, 0.45, x, D + 0.15, z, C.pearl);
    kit.cyl(0.2, 0.2, 0.1, x, D + 0.42, z, C.pearl);
  }
  kit.beam([18, D + 2.8, 0], [20.4, D + 1, 0], 0.02, '#8d9aa3');
  kit.beam([18, D + 2.8, 0], [15.8, D + 0.6, 0], 0.02, '#8d9aa3');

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
