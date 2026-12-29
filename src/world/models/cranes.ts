import * as THREE from 'three';
import { C, Kit, at, clamp01, smoother } from '../kit';
import { contactShade, container } from './containers';

/** Spreader, hoist cables and the box they carry. */
class Hoist {
  group = new THREE.Group();
  private cables: THREE.Mesh;
  private spreader: THREE.Group;
  /** Turns about the trolley, so cables and load swing together. */
  private swing = new THREE.Group();
  private shade = contactShade([at(0, 0, 0)], 3.3, 0.95);

  /** Without a livery the spreader is bare: whoever drives the crane draws the box. */
  constructor(livery?: number) {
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
    this.swing.add(this.spreader, this.cables);
    this.group.add(this.swing, this.shade);
    if (livery === undefined) return;
    const box = container(livery);
    box.position.y = -0.66;
    this.spreader.add(box);
  }

  /** drop: distance from trolley down to the spreader. */
  set(drop: number, angle: number, landing: number) {
    this.swing.rotation.x = angle;
    this.spreader.rotation.x = -angle; // twin cables keep the box level
    // Tight and dark as the box touches down, wider and fainter the higher it hangs
    const height = Math.max(0, landing - drop);
    const material = this.shade.material as THREE.MeshBasicMaterial;
    material.opacity = 0.6 * clamp01(1 - height / 3.2);
    this.shade.visible = material.opacity > 0.01;
    this.shade.position.set(0, -landing - 0.66, -drop * Math.sin(angle));
    this.shade.scale.set(1 + height * 0.14, 1, 1 + height * 0.45);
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

/**
 * Lean of the cables: back against the trolley's acceleration, plus a little left over to settle.
 * It dies away as the load is lowered, so every box still lands exactly in place.
 */
function sway(t: number, period: number, reach: number) {
  const x = (u: number) => cycle(u, period).travel * reach;
  const accel = (x(t + 0.2) - 2 * x(t) + x(t - 0.2)) / 0.04;
  return (accel * 0.032 + Math.sin(t * 1.9) * 0.012) * (1 - cycle(t, period).lowered);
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
  // Walkways with handrails along both girders
  for (const s of [-1, 1]) {
    const x = s * 1.18;
    k.box(0.34, 0.04, 19.4, x, H + 0.34, 4, '#7d8a92', { m: 'metal' });
    k.box(0.03, 0.03, 19.4, s * 1.34, H + 0.86, 4, '#d9a441');
    k.box(0.02, 0.02, 19.4, s * 1.34, H + 0.62, 4, '#d9a441');
    for (let z = -5.6; z <= 13.6; z += 0.96) k.box(0.03, 0.5, 0.03, s * 1.34, H + 0.37, z, '#d9a441');
  }
  // Caged ladders up the landward legs
  for (const x of [-2.4, 2.4]) {
    const side = Math.sign(x) * 0.3;
    for (const d of [-0.13, 0.13]) k.box(0.03, H - 0.6, 0.03, x + side, 0.4, -2.4 + d, C.graphite);
    for (let y = 0.6; y < H - 0.3; y += 0.3) k.box(0.02, 0.02, 0.26, x + side, y, -2.4, C.graphite);
    for (let y = 2.4; y < H - 0.4; y += 1.2) k.geo(new THREE.TorusGeometry(0.2, 0.014, 4, 10, Math.PI), C.graphite, 'metal', new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(new THREE.Matrix4().makeRotationY((-Math.sign(x) * Math.PI) / 2)).setPosition(x + side, y, -2.4));
  }
  // Sheaves at the boom tip and the apex, with the boom cables running over them
  for (const x of [-0.45, 0.45]) {
    k.cyl(0.26, 0.26, 0.09, x, H + 0.5, 13.7, C.graphite, 'x', 14, 'metal');
    k.cyl(0.22, 0.22, 0.09, x, H + 4.75, 1.4, C.graphite, 'x', 14, 'metal');
    k.beam([x, H + 4.95, 1.4], [x, H + 0.74, 13.7], 0.035, '#2b353c', 'metal');
  }
  // Floodlamps under the boom and on the portal, red aviation lights up high
  for (const z of [-1.4, 3.6, 8.6, 12.6]) for (const x of [-0.9, 0.9]) {
    k.box(0.22, 0.09, 0.3, x, H + 0.12, z, C.graphite);
    k.box(0.16, 0.03, 0.22, x, H + 0.06, z, '#fff1d6', { m: 'glow' });
  }
  for (const x of [-2.4, 2.4]) k.box(0.3, 0.16, 0.08, x, H - 1.1, 2.68, '#fff1d6', { m: 'glow' });
  for (const [y, z] of [[H + 5.3, 1.4], [H + 0.95, 13.8]]) k.box(0.16, 0.16, 0.16, 0, y, z, '#ff2a1f', { m: 'glow' });
  // Gusset plates where members meet, buffers and warning stripes on the bogies
  for (const x of [-2.4, 2.4]) for (const z of [-2.4, 2.4]) {
    k.box(0.5, 0.62, 0.5, x, 3.1, z, '#dde3e6');
    k.box(0.52, 0.5, 0.52, x, H - 0.5, z, '#dde3e6');
    for (let n = 0; n < 6; n++) k.box(0.22, 0.14, 0.54, x - 0.62 + n * 0.25, 0.42, z, n % 2 ? '#1c2329' : '#d9a441');
  }
  const g = k.build();
  const hoist = new Hoist(livery);
  g.add(hoist.group);
  return {
    group: g,
    update(t: number) {
      const { travel, lowered } = cycle(t + phase, 22);
      hoist.group.position.set(0, H - 0.1, -0.6 + travel * 8.4);
      const full = travel < 0.5 ? 7.74 : shipDrop;
      hoist.set(0.7 + lowered * full, sway(t + phase, 22, 8.4), 0.7 + full);
    },
  };
}

/** Yard gantry. Spans z, trolley moves along z. Driven from outside: it goes where the work is. */
export function yardGantry(H: number, S: number, over: number) {
  const k = new Kit();
  const T = C.teal;
  for (const x of [-2.2, 2.2]) {
    for (const z of [-S, S]) {
      k.beam([x, 0.4, z], [x * 0.86, H, z * 0.98], 0.32, T);
      k.box(0.9, 0.36, 0.5, x, 0.12, z, C.graphite);
    }
    k.box(0.4, 0.55, (S + over) * 2, x * 0.86, H, 0, T);
    for (const s of [-1, 1]) k.box(0.42, 0.57, Math.min(1.2, over), x * 0.86, H - 0.01, s * (S + over - Math.min(1.2, over) / 2), C.gold);
  }
  for (const z of [-S - over, -S, S, S + over]) k.beam([-1.9, H + 0.45, z], [1.9, H + 0.45, z], 0.18, T);
  for (const z of [-S, S]) k.box(0.2, 0.2, 0.2, 0, H + 0.6, z, '#fff1d6', { m: 'glow' });
  const g = k.build();
  const hoist = new Hoist();
  g.add(hoist.group);
  return {
    group: g,
    /** Offsets from the gantry's centre, drop from the trolley to the spreader, lean, and height of the box's foot. */
    set(x: number, z: number, drop: number, angle: number, foot: number) {
      hoist.group.position.set(x, H - 0.1, z);
      hoist.set(drop, angle, drop + foot);
    },
  };
}
