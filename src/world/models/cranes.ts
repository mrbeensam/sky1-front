import * as THREE from 'three';
import { C, Kit, smoother } from '../kit';
import { container } from './containers';

/** Spreader, hoist cables and the box they carry. */
class Hoist {
  group = new THREE.Group();
  private cables: THREE.Mesh;
  private spreader: THREE.Group;
  private box: THREE.Mesh;

  constructor(livery: number) {
    const trolley = new Kit();
    trolley.bevel(1.5, 0.36, 0.9, 0, -0.1, 0, C.orange);
    trolley.box(0.5, 0.5, 0.5, 0.75, -0.6, 0.55, C.pearl);
    trolley.box(0.52, 0.2, 0.52, 0.75, -0.42, 0.55, C.window, { m: 'glow' });
    this.group.add(trolley.build());
    const sp = new Kit();
    sp.box(2.9, 0.1, 0.14, 0, 0.1, 0, C.orange);
    for (const x of [-1.4, 1.4]) sp.box(0.14, 0.14, 0.6, x, 0.02, 0, C.orange);
    sp.box(0.8, 0.22, 0.4, 0, 0.16, 0, C.graphite);
    this.spreader = sp.build();
    const cb = new Kit();
    for (const x of [-0.5, 0.5]) for (const z of [-0.18, 0.18]) cb.box(0.025, 1, 0.025, x, 0, z, C.graphite);
    this.cables = cb.build() as unknown as THREE.Mesh;
    this.box = container(livery);
    this.group.add(this.spreader, this.cables);
    this.spreader.add(this.box);
    this.box.position.y = -0.66;
  }

  /** drop: distance from trolley down to the spreader. */
  set(drop: number) {
    this.spreader.position.y = -drop;
    this.cables.scale.y = Math.max(0.01, drop - 0.3);
    this.cables.position.y = -drop + 0.3;
  }
}

/**
 * Moves one container from A to B and back without ever swapping it,
 * so the loop has no visible reset. Returns travel 0..1 and hoist 0..1 (1 = lowered).
 */
function cycle(t: number, period: number) {
  let p = (t % period) / period;
  const back = p >= 0.5;
  p = (p % 0.5) * 2;
  const lowered = p < 0.22 ? 1 - smoother(p / 0.22) : p > 0.72 ? smoother(Math.min(1, (p - 0.72) / 0.22)) : 0;
  const move = smoother(Math.min(1, Math.max(0, (p - 0.2) / 0.54)));
  return { travel: back ? 1 - move : move, lowered };
}

/** Ship-to-shore crane. Boom reaches towards +z. */
export function stsCrane(livery: number, phase: number, shipDrop: number) {
  const k = new Kit();
  const W = '#e9eef1', H = 9.2;
  for (const x of [-2.4, 2.4]) {
    k.beam([x, 0.4, -2.4], [x, H, -2.4], 0.42, W);
    k.beam([x, 0.4, 2.4], [x, H, 2.4], 0.42, W);
    k.beam([x, 3.4, -2.4], [x, 3.4, 2.4], 0.34, W);
    k.beam([x, 3.4, 2.4], [x, H, -2.4], 0.2, W);
    k.beam([x * 0.36, H, 2.4], [x * 0.25, H + 4.6, 1.4], 0.3, W);
    k.beam([x * 0.36, H, -2.4], [x * 0.25, H + 4.6, 1.4], 0.2, W);
    k.beam([x * 0.25, H + 4.6, 1.4], [x * 0.36, H + 0.2, 12.6], 0.1, C.silver, 'metal');
    k.beam([x * 0.25, H + 4.6, 1.4], [x * 0.36, H + 0.2, 7.4], 0.1, C.silver, 'metal');
    k.beam([x * 0.25, H + 4.6, 1.4], [x * 0.36, H + 0.2, -5.6], 0.1, C.silver, 'metal');
    // Boom girders
    k.box(0.32, 0.55, 19.6, x * 0.36, H, 4, W);
    k.box(0.34, 0.57, 1.6, x * 0.36, H - 0.01, 13, C.orange);
    for (const z of [-2.4, 2.4]) {
      k.box(1.5, 0.36, 0.5, x, 0.12, z, C.teal);
      for (const d of [-0.5, 0, 0.5]) k.cyl(0.15, 0.15, 0.34, x + d, 0.15, z, C.rubber, 'z', 10);
    }
  }
  for (const z of [-2.4, 2.4]) {
    k.beam([-2.4, H - 0.2, z], [2.4, H - 0.2, z], 0.36, W);
    k.beam([-2.4, 3.4, z], [2.4, 3.4, z], 0.28, W);
  }
  for (let z = -5; z <= 13; z += 2) k.beam([-0.86, H + 0.45, z], [0.86, H + 0.45, z], 0.12, W);
  k.beam([-0.6, H + 4.6, 1.4], [0.6, H + 4.6, 1.4], 0.26, W);
  k.bevel(2.4, 1.3, 2.4, 0, H + 0.55, -4, C.teal, 0.08);
  k.cyl(0.1, 0.1, 0.16, 0, H + 4.85, 1.4, C.orange, 'y', 8, 'glow');
  // Access stair
  for (let i = 0; i < 6; i++) k.beam([2.75, 0.5 + i * 1.45, i % 2 ? -1 : -2.2], [2.75, 1.95 + i * 1.45, i % 2 ? -2.2 : -1], 0.1, C.gold);
  const g = k.build();
  const hoist = new Hoist(livery);
  g.add(hoist.group);
  return {
    group: g,
    update(t: number) {
      const { travel, lowered } = cycle(t + phase, 22);
      hoist.group.position.set(0, H - 0.1, -0.6 + travel * 8.4);
      hoist.set(0.7 + lowered * (travel < 0.5 ? 7.34 : shipDrop));
    },
  };
}

/** Rail-mounted gantry. Spans z, trolley moves along z, whole crane creeps along x. */
export function railGantry(livery: number) {
  const k = new Kit();
  const H = 7.4, S = 8.4, T = C.teal;
  for (const x of [-2.2, 2.2]) {
    for (const z of [-S, S]) {
      k.beam([x, 0.4, z], [x * 0.62, H, z * 0.96], 0.42, T);
      k.box(1.5, 0.36, 0.5, x, 0.12, z, C.graphite);
    }
    k.box(0.5, 0.7, S * 2 + 6, x * 0.62, H, 0, T);
    k.box(0.52, 0.72, 1.2, x * 0.62, H - 0.01, S + 2.5, C.gold);
    k.box(0.52, 0.72, 1.2, x * 0.62, H - 0.01, -S - 2.5, C.gold);
  }
  for (const z of [-S - 2.8, -S, 0, S, S + 2.8]) k.beam([-1.36, H + 0.6, z], [1.36, H + 0.6, z], 0.2, T);
  for (const z of [-S, S]) k.beam([-2.2, 1.6, z], [2.2, 1.6, z], 0.26, T);
  k.bevel(1.4, 1, 1.6, 0, H + 0.7, -S + 1, C.pearl);
  const g = k.build();
  const hoist = new Hoist(livery);
  g.add(hoist.group);
  return {
    group: g,
    update(t: number) {
      const { travel, lowered } = cycle(t, 20);
      hoist.group.position.set(0, H - 0.1, 5.6 - travel * 8.2);
      hoist.set(0.7 + lowered * (travel < 0.5 ? 5.3 : 5.04));
    },
  };
}
