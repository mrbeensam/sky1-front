/** Everything that moves freight by road and across the yards, drawn from the rules in ops.ts. */
import * as THREE from 'three';
import { C, Kit, at } from './kit';
import { HERO, brandedInstances, contactShade } from './models/containers';
import { yardGantry } from './models/cranes';
import { cabKit, trailerKit, wheelKit } from './models/vehicles';
import { BED, Line, TRAILER, type Box, type LineConfig, type Truck } from './ops';
import { ROADS, ribbon } from './roads';
import { YARD_SHEDS, endShed, portLine, railLine, roadLine, type Shed } from './routes';

export type Parked = { x: number; z: number; ry: number; loaded?: boolean; hero?: boolean };

const CAB_AXLES = [0.36, -0.42, -0.72], TRAILER_AXLES = [-0.6, -0.95, -1.3];
const WHEELS = (CAB_AXLES.length + TRAILER_AXLES.length) * 2, R = 0.15;
/** Lamps per truck: two brake, then an indicator front and rear on each side. */
const LAMPS = 6;
const tone = (hex: string, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const BRAKE_ON = tone('#ff2418', 1.8), BRAKE_OFF = tone('#3d0a08'), TURN_ON = tone('#ffae1a', 1.8), TURN_OFF = tone('#3a2a0c');

/** Gantry over one yard: where it stands and how it is built. */
const GANTRIES = {
  port: { x: -4.6, z: -11.3, height: 5.2, span: 4.6, over: 1.2 },
  rail: { x: -83.6, z: -20, height: 7.4, span: 8.4, over: 3 },
};

function shed(all: Kit, { at: [x, z], ry, len, wide }: Shed) {
  const k = new Kit(), h = wide < 2 ? 1.8 : 2.1, l = len / 2, w = wide / 2;
  for (const s of [-w, w]) {
    k.box(len, h, 0.14, 0, 0, s, '#c9d3d9');
    k.box(len + 0.02, 0.12, 0.16, 0, 0.55, s, C.teal);
  }
  k.box(0.14, h, wide, -l, 0, 0, '#c9d3d9');
  k.box(len + 0.3, 0.14, wide + 0.3, 0, h, 0, '#5d6f7a', { m: 'metal' });
  k.box(0.12, 0.26, wide + 0.3, l + 0.1, h - 0.16, 0, C.gold);
  // Wall pilasters and roof ribs
  for (let x = -l + 0.1; x <= l; x += 1.15) {
    for (const z of [-w - 0.08, w + 0.08]) k.box(0.09, h, 0.05, x, 0, z, C.steel);
    k.box(0.07, 0.05, wide + 0.34, x, h + 0.13, 0, '#72838d', { m: 'metal' });
  }
  const m = at(x, 0, z, ry);
  for (const key of ['paint', 'metal', 'glow'] as const) for (const g of k.parts[key]) all.parts[key].push(g.applyMatrix4(m));
}

function wagon() {
  const k = new Kit();
  k.box(3.05, 0.1, 0.6, 0, BED - 0.11, 0, C.steel, { m: 'metal' });
  for (const x of [-1.42, 1.42]) k.box(0.1, 0.14, 0.66, x, BED - 0.13, 0, C.orange);
  for (const x of [-1.15, -0.75, 0.75, 1.15]) for (const z of [-0.26, 0.26]) k.cyl(0.14, 0.14, 0.08, x, 0.2, z, C.rubber, 'z', 12);
  return k.build();
}

export class Freight {
  group = new THREE.Group();
  private lines: Line[];
  private bodies: { cab: THREE.InstancedMesh[]; trailer: THREE.InstancedMesh[] };
  private wheels: THREE.InstancedMesh[];
  private lamps: THREE.InstancedMesh;
  private boxes: THREE.InstancedMesh[];
  private cranes: { line: Line; gantry: ReturnType<typeof yardGantry>; home: typeof GANTRIES.port; wagon: THREE.Group; angle: number; rate: number; z: number; speed: number }[] = [];
  private arms: { line: Line; k: number; arm: THREE.Object3D; open: number }[] = [];
  private moving: number;
  private last = 0;
  private counts = [0, 0, 0, 0];
  private m = { cab: new THREE.Matrix4(), trailer: new THREE.Matrix4(), wheel: new THREE.Matrix4(), part: new THREE.Matrix4(), roll: new THREE.Matrix4() };
  private a = new THREE.Vector3();
  private b = new THREE.Vector3();

  constructor(lite: boolean, parked: Parked[]) {
    const n = (full: number, small: number) => (lite ? small : full);
    const roads: [LineConfig, [number, number][]][] = [
      [roadLine(ROADS.portToWarehouse.slice(4), n(3, 2)), ROADS.portToWarehouse.slice(4)],
      [roadLine(ROADS.warehouseToCity, n(3, 2)), ROADS.warehouseToCity],
      [roadLine(ROADS.cityToAirport, n(2, 1), 2.2), ROADS.cityToAirport],
      [roadLine(ROADS.portToAirport, n(3, 2)), ROADS.portToAirport],
      [roadLine(ROADS.quay, 2, 2.2), ROADS.quay],
    ];
    const port = new Line(portLine(n(4, 3))), rail = new Line(railLine(n(3, 2)));
    this.lines = [port, ...roads.map(r => new Line(r[0])), rail];

    // Yard lanes, barriers and sheds
    const lanes = new Kit();
    for (const line of [port, rail]) {
      const { g, color } = ribbon(line.config.curve, 0.9, 0.024, C.asphalt);
      lanes.geo(g, color);
    }
    const track = port.config.station!.transfer;
    for (const d of [-0.26, 0.26]) lanes.box(Math.abs(track.at[0] - track.into[0]) + 3, 0.05, 0.05, (track.at[0] + track.into[0]) / 2, 0.04, track.at[1] + d, C.silver, { m: 'metal' });
    this.group.add(lanes.build(false));
    const built = new Kit();
    const sheds: Shed[] = [...YARD_SHEDS, ...roads.flatMap(([, p]) => [endShed(p[0], p[1]), endShed(p[p.length - 1], p[p.length - 2])])];
    for (const s of sheds) shed(built, s);
    port.config.checkpoints!.forEach((c, k) => {
      built.box(0.18, 1.1, 0.18, c.arm![0], 0, c.arm![1], c.kind === 'customs' ? C.teal : C.graphite);
      const a = new Kit();
      a.box(2.2, 0.09, 0.07, 1.1, -0.04, 0, C.pearl);
      for (let i = 0; i < 3; i++) a.box(0.32, 0.1, 0.08, 0.45 + i * 0.7, -0.045, 0, C.orange);
      const pivot = new THREE.Group(), arm = a.build();
      pivot.position.set(c.arm![0], 1, c.arm![1]);
      pivot.rotation.y = c.at[0] < c.arm![0] ? Math.PI : 0;
      pivot.add(arm);
      this.group.add(pivot);
      this.arms.push({ line: port, k, arm, open: 0 });
    });
    this.group.add(built.build());
    for (const [line, home] of [[port, GANTRIES.port], [rail, GANTRIES.rail]] as const) {
      const gantry = yardGantry(home.height, home.span, home.over);
      gantry.group.position.set(home.x, 0, home.z);
      const car = wagon();
      this.group.add(gantry.group, car);
      this.cranes.push({ line, gantry, home, wagon: car, angle: 0, rate: 0, z: line.crane!.z, speed: 0 });
    }

    // Trucks
    this.moving = this.lines.reduce((s, l) => s + l.trucks.length, 0);
    const total = this.moving + parked.length;
    const blank = Array.from({ length: total }, () => new THREE.Matrix4());
    const cab = cabKit(false).instances(blank), trailer = trailerKit(false).instances(blank);
    const wheel = wheelKit().instances(Array.from({ length: total * WHEELS }, () => new THREE.Matrix4()));
    this.bodies = { cab: cab.children as THREE.InstancedMesh[], trailer: trailer.children as THREE.InstancedMesh[] };
    this.wheels = wheel.children as THREE.InstancedMesh[];
    for (const m of this.wheels) m.castShadow = false;
    this.lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.07, 0.09), new THREE.MeshBasicMaterial({ toneMapped: false }), total * LAMPS);
    for (let i = 0; i < total * LAMPS; i++) this.lamps.setColorAt(i, i % LAMPS < 2 ? BRAKE_OFF : TURN_OFF);
    const stock = [0, 0, 0, 0];
    for (const l of this.lines) for (const b of l.boxes) stock[b.livery]++;
    parked.forEach((p, i) => { if (p.loaded !== false) stock[p.hero ? HERO : i % 3]++; });
    this.boxes = stock.map((count, i) => brandedInstances(i, Math.max(1, count)));
    for (const m of [...this.bodies.cab, ...this.bodies.trailer, ...this.wheels, this.lamps]) m.frustumCulled = false;
    this.group.add(cab, trailer, wheel, this.lamps, ...this.boxes);

    const f = new THREE.Vector3();
    parked.forEach((p, i) => {
      const j = this.moving + i;
      f.set(Math.cos(p.ry), 0, -Math.sin(p.ry));
      const c = at(p.x + f.x * TRAILER, 0.05, p.z + f.z * TRAILER, p.ry), t = at(p.x, 0.05, p.z, p.ry);
      this.place(j, c, t, 0, 0);
      for (let s = 0; s < LAMPS; s++) this.lamp(j, s, s < 2 ? BRAKE_OFF : TURN_OFF, c, t);
    });
    this.group.add(contactShade(parked.map(p => at(p.x + Math.cos(p.ry) * 0.5, 0.02, p.z - Math.sin(p.ry) * 0.5, p.ry)), 5, 1.3));
    this.parked = parked;
    this.update(0);
  }

  private parked: Parked[];

  /** Bodies and wheels of truck `j`: rolled by the distance covered, front pair steered. */
  private place(j: number, cab: THREE.Matrix4, trailer: THREE.Matrix4, travelled: number, steer: number) {
    this.bodies.cab.forEach(m => m.setMatrixAt(j, cab));
    this.bodies.trailer.forEach(m => m.setMatrixAt(j, trailer));
    const roll = this.m.roll.makeRotationZ(-travelled / R), turn = this.m.part, w = this.m.wheel;
    let i = j * WHEELS;
    for (let k = 0; k < CAB_AXLES.length + TRAILER_AXLES.length; k++) {
      const front = k < CAB_AXLES.length, body = front ? cab : trailer, x = front ? CAB_AXLES[k] : TRAILER_AXLES[k - CAB_AXLES.length];
      for (let side = -1; side <= 1; side += 2) {
        const z = side * 0.27;
        w.copy(body).multiply(turn.makeTranslation(x, R, z));
        if (x > 0 && steer) w.multiply(turn.makeRotationY(steer));
        w.multiply(roll);
        for (const m of this.wheels) m.setMatrixAt(i, w);
        i++;
      }
    }
  }

  private lamp(j: number, s: number, color: THREE.Color, cab: THREE.Matrix4, trailer: THREE.Matrix4) {
    // Right of the truck is +z
    const [body, x, y, z] = s < 2 ? [trailer, -1.57, 0.36, s ? 0.11 : -0.11]
      : s < 4 ? [cab, 0.62, 0.31, s === 2 ? -0.32 : 0.32]
        : [trailer, -1.57, 0.36, s === 4 ? -0.26 : 0.26];
    const i = j * LAMPS + s;
    this.lamps.setMatrixAt(i, this.m.part.makeTranslation(x, y, z).premultiply(body));
    this.lamps.setColorAt(i, color);
  }

  private truck(j: number, line: Line, t: Truck, clock: number) {
    const a = this.a, b = this.b;
    const heading = (s: number, reach: number) => {
      line.point(s + reach, a);
      line.point(s - reach, b);
      return Math.atan2(-(a.z - b.z), a.x - b.x);
    };
    const pose = (m: THREE.Matrix4, s: number, reach: number, y: number, pitch: number) => {
      const yaw = heading(s, reach);
      m.makeRotationY(yaw).multiply(this.m.part.makeRotationZ(pitch)).setPosition((a.x + b.x) / 2, y, (a.z + b.z) / 2);
      return yaw;
    };
    // Nose dips under braking and lifts pulling away; the trailer springs up as the box leaves it
    const pitch = THREE.MathUtils.clamp(t.accel * 0.018, -0.03, 0.02);
    const spring = t.sinceUnload < 2 ? Math.exp(-3 * t.sinceUnload) * Math.sin(t.sinceUnload * 14) * 0.04 : 0;
    const { cab, trailer } = this.m;
    const yaw = pose(cab, t.s, 0.45, 0.05, pitch);
    pose(trailer, t.s - TRAILER, 1.3, 0.05 + spring, pitch * 0.4);
    const turn = heading(t.s + 1, 0.45) - yaw;
    const bend = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.place(j, cab, trailer, t.s, THREE.MathUtils.clamp(bend * 0.8, -0.55, 0.55));
    const brake = t.accel < -0.08 || t.v < 0.02;
    const blink = Math.floor(clock * 2.6) % 2 === 0 && Math.abs(bend) > 0.18;
    for (let s = 0; s < LAMPS; s++) {
      const left = s === 2 || s === 4;
      this.lamp(j, s, s < 2 ? (brake ? BRAKE_ON : BRAKE_OFF) : blink && left === bend > 0 ? TURN_ON : TURN_OFF, cab, trailer);
    }
  }

  private box(b: Box, lean = 0) {
    this.boxes[b.livery].setMatrixAt(this.counts[b.livery]++, this.m.part.makeRotationY(b.yaw).setPosition(b.x, b.y, b.z + lean));
  }

  update(clock: number) {
    const dt = Math.min(0.1, Math.max(0, clock - this.last));
    this.last = clock;
    for (const line of this.lines) line.update(dt);

    this.counts.fill(0);
    let j = 0;
    for (const line of this.lines) {
      for (const t of line.trucks) this.truck(j++, line, t, clock);
      for (const b of line.boxes) if (b.where !== 'free' && b.where !== 'crane') this.box(b);
    }
    for (const c of this.cranes) {
      const s = c.line.crane!, w = c.line.wagon!;
      // The load hangs on cables: it lags as the trolley starts and swings a little after it stops
      const drop = c.home.height - 0.1 - (s.y + 0.66);
      if (dt > 0) {
        const v = (s.z - c.z) / dt, accel = (v - c.speed) / dt;
        c.z = s.z;
        c.speed = v;
        c.rate += (-THREE.MathUtils.clamp(accel, -2, 2) * 0.12 - c.angle * 6 - c.rate * 1.8) * dt;
        c.angle += c.rate * dt;
      }
      // Guided true as it comes down, so it lands square
      const angle = c.angle * THREE.MathUtils.clamp((s.y - 1) / 1.6, 0, 1);
      c.gantry.set(s.x - c.home.x, s.z - c.home.z, drop, angle, s.y);
      if (s.box) this.box(s.box, -drop * Math.sin(angle));
      c.wagon.position.set(w.x, 0, w.z);
    }
    let parked = 0;
    for (const p of this.parked) {
      const i = parked++;
      if (p.loaded === false) continue;
      const livery = p.hero ? HERO : i % 3;
      this.boxes[livery].setMatrixAt(this.counts[livery]++, at(p.x, BED, p.z, p.ry));
    }
    this.boxes.forEach((m, i) => { m.count = this.counts[i]; m.instanceMatrix.needsUpdate = true; });

    for (const a of this.arms) {
      // Up once this truck is cleared, and until its trailer is through
      const at_ = a.line.nearestOf(a.k);
      const open = a.line.trucks.some(t => t.done[a.k] && (((t.s - at_) % a.line.length) + a.line.length) % a.line.length < 4.6);
      a.open = THREE.MathUtils.clamp(a.open + (open ? dt : -dt) * 1.6, 0, 1);
      a.arm.rotation.z = a.open * 1.35;
    }

    for (const m of [...this.bodies.cab, ...this.bodies.trailer, ...this.wheels, this.lamps]) m.instanceMatrix.needsUpdate = true;
    this.lamps.instanceColor!.needsUpdate = true;
  }
}
