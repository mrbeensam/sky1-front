/**
 * The working rules of the freight lines: how trucks drive, queue and stop, and how a gantry takes a box
 * off a trailer and sets it on a stack. Plain numbers only, so it can be run and checked without a screen.
 */
import * as THREE from 'three';

export type State =
  | 'LOADED_ENTRY' | 'SECURITY_CHECK' | 'CUSTOMS_CLEARANCE' | 'TRAVEL_TO_YARD' | 'WAIT_FOR_UNLOADING' | 'POSITION_TRUCK'
  | 'CRANE_ATTACHMENT' | 'CONTAINER_LIFT' | 'CONTAINER_TRANSFER' | 'CONTAINER_PLACEMENT' | 'EMPTY_TRUCK_DEPARTURE' | 'PORT_EXIT';

export type Point = [number, number];
export type Checkpoint = { at: Point; kind: 'security' | 'customs' | 'exit'; wait: number; /** barrier pivot, reaching towards the lane */ arm?: Point };
export type Station = {
  /** Where the middle of the trailer stops. */
  at: Point;
  /** Stack positions, filled in order: x, height, z. */
  slots: [number, number, number][];
  /** Stack positions already occupied when the day begins. Anything above this is sent onwards. */
  stocked: number;
  /** A wagon that carries boxes on from the stack, into a shed and back. */
  transfer: { at: Point; into: Point };
};
export type LineConfig = {
  curve: THREE.Curve<THREE.Vector3>;
  trucks: number;
  speed: number;
  /** Cab position, inside a shed, where an empty trailer is loaded. */
  load: Point;
  checkpoints?: Checkpoint[];
  /** Unload under a gantry, or out of sight inside the shed at this cab position. */
  station?: Station;
  unload?: Point;
  /** One truck carries the orange box. */
  hero?: boolean;
};

export type Box = { livery: number; x: number; y: number; z: number; yaw: number; where: 'free' | 'truck' | 'crane' | 'stack' | 'wagon' };
export type Truck = {
  /** Distance travelled along the route, ever increasing. */
  s: number; v: number; accel: number; box: Box | null; state: State;
  /** Checkpoints passed this lap. */
  done: boolean[]; unloaded: boolean; wait: number; lap: number; sinceUnload: number;
};

/** Cab centre to trailer centre, and the least room between one cab and the next. */
export const TRAILER = 1.95, GAP = 5.2;
const ACCEL = 0.6, BRAKE = 0.8;
/** Height of the bed a box rides on, and the height boxes are carried at. */
export const BED = 0.47, CARRY = 3;

type Phase = 'wait' | 'approach' | 'attach' | 'lock' | 'lift' | 'transfer' | 'place' | 'release' | 'raise' | 'return';
type Spot = [number, number, number];
export type Wagon = { x: number; z: number; box: Box | null; phase: 'ready' | 'out' | 'back'; t: number };
export type Crane = {
  /** Where the foot of a box held by the spreader is, or would be. */
  x: number; y: number; z: number; phase: Phase; t: number; dur: number; from: [number, number, number]; to: [number, number, number];
  box: Box | null; truck: Truck | null; busy: boolean; src: Spot; dst: Spot; slot: number;
};

const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const STEPS = 800;

export class Line {
  readonly config: LineConfig;
  readonly length: number;
  trucks: Truck[] = [];
  /** The route sampled every few centimetres, as x/z pairs: the curve itself is too dear to ask each frame. */
  private path: Float32Array;
  boxes: Box[] = [];
  crane?: Crane;
  wagon?: Wagon;
  stack: (Box | null)[] = [];
  private limits = new Float32Array(STEPS);
  private checkAt: number[];
  private p = new THREE.Vector3();
  private q = new THREE.Vector3();
  private loadAt: number;
  /** Where the cab stops to be unloaded, or passes to be emptied. */
  private unloadAt: number;

  constructor(config: LineConfig) {
    this.config = config;
    const c = config.curve;
    this.length = c.getLength();
    const count = Math.ceil(this.length / 0.12);
    const spaced = c.getSpacedPoints(count);
    this.path = new Float32Array(spaced.length * 2);
    spaced.forEach((p, i) => { this.path[i * 2] = p.x; this.path[i * 2 + 1] = p.z; });
    // Slower the tighter the bend
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i < STEPS; i++) {
      c.getTangentAt(i / STEPS, a);
      c.getTangentAt(((i + 4) / STEPS) % 1, b);
      const bend = a.angleTo(b) / ((4 / STEPS) * this.length);
      this.limits[i] = Math.min(config.speed, Math.max(0.9, Math.sqrt(0.55 / Math.max(bend, 1e-4))));
    }
    this.checkAt = (config.checkpoints ?? []).map(p => this.nearest(p.at));
    this.loadAt = this.nearest(config.load);
    const st = config.station;
    this.unloadAt = st ? (this.nearest(st.at) + TRAILER) % this.length : this.nearest(config.unload!);
    this.stack = st ? st.slots.map(() => null) : [];
    // Enough boxes of each colour that a full stack and every truck can be served
    const each = this.stack.length + config.trucks + 2;
    for (let livery = 0; livery < 4; livery++) for (let i = 0; i < (livery === 3 && !config.hero ? 0 : each); i++) this.boxes.push({ livery, x: 0, y: 0, z: 0, yaw: 0, where: 'free' });
    if (st) {
      for (let i = 0; i < st.stocked; i++) {
        const box = this.take(i % 3);
        const [x, y, z] = st.slots[i];
        Object.assign(box, { x, y, z, yaw: Math.PI, where: 'stack' });
        this.stack[i] = box;
      }
      this.crane = { x: st.at[0], y: CARRY, z: st.at[1], phase: 'wait', t: 0, dur: 1, from: [0, 0, 0], to: [0, 0, 0], box: null, truck: null, busy: false, src: [0, 0, 0], dst: [0, 0, 0], slot: -1 };
      this.wagon = { x: st.transfer.at[0], z: st.transfer.at[1], box: null, phase: 'ready', t: 0 };
    }
    // Spread round the route, starting inside the loading shed, in driving order
    const spacing = this.length / config.trucks;
    for (let i = config.trucks - 1; i >= 0; i--) {
      const s = this.loadAt + i * spacing;
      const passed = (at: number) => this.ahead(this.loadAt, at) < i * spacing;
      const truck: Truck = { s, v: 0, accel: 0, box: null, state: 'LOADED_ENTRY', done: this.checkAt.map(passed), unloaded: passed(this.unloadAt), wait: 0, lap: 0, sinceUnload: 99 };
      if (!truck.unloaded) truck.box = this.take(config.hero && i === 0 ? 3 : i % 3);
      this.trucks.push(truck);
    }
    this.trucks.reverse();
  }

  /** The place `s` along the route, written into `out`. */
  point(s: number, out: THREE.Vector3) {
    const n = this.path.length / 2 - 1;
    const u = (((s / this.length) % 1) + 1) % 1 * n;
    const i = Math.min(n - 1, Math.floor(u)), k = u - i, p = this.path;
    return out.set(p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * k, 0, p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * k);
  }

  /** Where along the route checkpoint `k` is. */
  nearestOf(k: number) { return this.checkAt[k]; }

  /** Distance along the route, from 0, of the point closest to a place on the ground. */
  nearest([x, z]: Point) {
    const p = new THREE.Vector3();
    let best = 0, d = Infinity;
    for (let i = 0; i < 2000; i++) {
      this.config.curve.getPointAt(i / 2000, p);
      const q = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (q < d) { d = q; best = (i / 2000) * this.length; }
    }
    return best;
  }

  /** How far forward `to` lies from `from`. */
  private ahead(from: number, to: number) { return (((to - from) % this.length) + this.length) % this.length; }

  private take(livery: number) {
    const box = this.boxes.find(b => b.where === 'free' && b.livery === livery) ?? this.boxes.find(b => b.where === 'free' && b.livery < 3)!;
    box.where = 'truck';
    return box;
  }

  update(dt: number) {
    const st = this.config.station, L = this.length;
    const n = this.trucks.length;
    this.trucks.forEach((truck, i) => {
      const lead = this.trucks[(i + 1) % n];
      // Room to the truck in front, counting round the loop
      const room = n > 1 ? this.ahead(truck.s, lead.s) - GAP : Infinity;
      let limit = Math.max(0, room > L - GAP ? 0 : room);
      // The next thing that requires a stop
      let stop = Infinity, check = -1, atStation = false;
      this.checkAt.forEach((at, k) => {
        if (truck.done[k]) return;
        const d = this.ahead(truck.s, at), dist = d > L - 0.3 ? 0 : d;
        if (dist < stop) { stop = dist; check = k; }
      });
      // Held at the gantry until its box is down on the stack
      if (st && !truck.unloaded && (truck.box || this.crane!.truck === truck)) {
        const d = this.ahead(truck.s, this.unloadAt), dist = d > L - 0.3 ? 0 : d;
        if (dist < stop) { stop = dist; check = -1; atStation = true; }
      }
      limit = Math.min(limit, stop);

      const here = Math.floor((((truck.s % L) + L) % L) / L * STEPS);
      let bend = this.limits[here];
      // Ease off before the corner, not in it
      for (let k = 6; k <= 30; k += 6) bend = Math.min(bend, Math.sqrt(this.limits[(here + k) % STEPS] ** 2 + 2 * BRAKE * ((k / STEPS) * L)));
      const target = Math.min(bend, Math.sqrt(2 * BRAKE * limit));
      const v = target > truck.v ? Math.min(target, truck.v + ACCEL * dt) : Math.max(target, truck.v - BRAKE * 2 * dt);
      truck.accel = dt > 0 ? (v - truck.v) / dt : 0;
      truck.v = v;
      // Creep the last few centimetres rather than approach for ever
      const step = Math.min(limit, Math.max(v, limit > 0 ? 0.08 : 0) * dt);
      const before = truck.s;
      truck.s += step;
      truck.sinceUnload += dt;

      const passed = (at: number) => { const d = this.ahead(before, at); return d > 0 && d <= step; };
      if (passed(this.loadAt)) {
        truck.lap++;
        truck.done.fill(false);
        truck.unloaded = false;
        if (!truck.box && this.boxes.some(b => b.where === 'free' && b.livery < 3)) truck.box = this.take(this.config.hero && i === n - 1 ? 3 : (truck.lap + i) % 3);
      }
      if (!st && passed(this.unloadAt) && truck.box) { truck.box.where = 'free'; truck.box = null; truck.unloaded = true; }

      const stopped = stop - step < 1e-6 && truck.v < 0.1;
      if (stopped && check >= 0) {
        truck.v = 0;
        truck.wait += dt;
        if (truck.wait >= this.config.checkpoints![check].wait) { truck.done[check] = true; truck.wait = 0; }
      }
      const c = this.crane;
      if (stopped && atStation && c) {
        truck.v = 0;
        const slot = this.stack.findIndex(b => !b);
        if (!c.busy && slot >= 0) { c.truck = truck; this.job(c, [st!.at[0], BED, st!.at[1]], st!.slots[slot], slot); }
      }
      truck.state = this.describe(truck, check, stop, atStation, stopped, room);
    });
    if (this.crane) { this.dispatch(); this.run(this.crane, dt); this.shuttle(this.wagon!, dt); }
    // Boxes riding on a trailer follow it
    const p = this.p, q = this.q;
    for (const t of this.trucks) if (t.box && t.box.where === 'truck') {
      this.point(t.s - TRAILER + 1.3, p);
      this.point(t.s - TRAILER - 1.3, q);
      Object.assign(t.box, { x: (p.x + q.x) / 2, y: BED, z: (p.z + q.z) / 2, yaw: Math.atan2(-(p.z - q.z), p.x - q.x) });
    }
  }

  private begin(c: Crane, phase: Phase, to: [number, number, number], dur: number) {
    c.phase = phase;
    c.from = [c.x, c.y, c.z];
    c.to = to;
    c.dur = Math.max(0.01, dur);
    c.t = 0;
  }

  private job(c: Crane, src: Spot, dst: Spot, slot: number) {
    Object.assign(c, { busy: true, src, dst, slot });
    this.begin(c, 'approach', [src[0], CARRY, src[2]], 0.4 + Math.hypot(src[0] - c.x, src[2] - c.z) / 1.6);
  }

  /** With no truck waiting, the gantry sends the top box of the stack onwards. */
  private dispatch() {
    const c = this.crane!, w = this.wagon!, st = this.config.station!;
    if (c.busy || w.phase !== 'ready' || this.stack.filter(Boolean).length <= st.stocked) return;
    // Slots fill lowest tier first, so the last one occupied has nothing on it
    let top = this.stack.length - 1;
    while (!this.stack[top]) top--;
    this.job(c, st.slots[top], [w.x, BED, w.z], top);
  }

  private shuttle(w: Wagon, dt: number) {
    if (w.phase === 'ready') return;
    const { at, into } = this.config.station!.transfer;
    w.t += dt;
    const k = ease(Math.min(1, w.t / 4));
    const [a, b] = w.phase === 'out' ? [at, into] : [into, at];
    w.x = a[0] + (b[0] - a[0]) * k;
    w.z = a[1] + (b[1] - a[1]) * k;
    if (w.box) Object.assign(w.box, { x: w.x, z: w.z });
    if (w.t < 4) return;
    w.t = 0;
    // Unloaded inside the shed, out of sight, then back for the next
    if (w.phase === 'out') { if (w.box) w.box.where = 'free'; w.box = null; w.phase = 'back'; }
    else w.phase = 'ready';
  }

  private run(c: Crane, dt: number) {
    if (c.phase === 'wait') return;
    c.t += dt;
    const k = ease(Math.min(1, c.t / c.dur));
    c.x = c.from[0] + (c.to[0] - c.from[0]) * k;
    c.y = c.from[1] + (c.to[1] - c.from[1]) * k;
    c.z = c.from[2] + (c.to[2] - c.from[2]) * k;
    if (c.box) Object.assign(c.box, { x: c.x, y: c.y, z: c.z });
    if (c.t < c.dur) return;
    const st = this.config.station!, here: Spot = [c.x, c.y, c.z], truck = c.truck;
    switch (c.phase) {
      case 'approach': this.begin(c, 'attach', c.src, 0.6 + (CARRY - c.src[1]) / 1.1); break;
      case 'attach': this.begin(c, 'lock', here, 0.9); break;
      case 'lock':
        // Twist locks home: from here the box belongs to the spreader
        if (truck) { c.box = truck.box!; truck.box = null; truck.sinceUnload = 0; }
        else { c.box = this.stack[c.slot]!; this.stack[c.slot] = null; }
        c.box.where = 'crane';
        c.box.yaw = Math.PI;
        this.begin(c, 'lift', [c.x, CARRY, c.z], 0.8 + (CARRY - c.y) / 1.2);
        break;
      case 'lift': this.begin(c, 'transfer', [c.dst[0], CARRY, c.dst[2]], 1.6 + Math.hypot(c.dst[0] - c.x, c.dst[2] - c.z) / 1.4); break;
      case 'transfer': this.begin(c, 'place', c.dst, 1 + (CARRY - c.dst[1]) / 1.1); break;
      case 'place': this.begin(c, 'release', here, 0.9); break;
      case 'release': {
        const box = c.box!;
        c.box = null;
        if (truck) {
          box.where = 'stack';
          this.stack[c.slot] = box;
          // Only now may the truck leave
          truck.unloaded = true;
        } else {
          box.where = 'wagon';
          this.wagon!.box = box;
          this.wagon!.phase = 'out';
        }
        this.begin(c, 'raise', [c.x, CARRY, c.z], 1.8);
        break;
      }
      case 'raise': c.truck = null; this.begin(c, 'return', [st.at[0], CARRY, st.at[1]], 2); break;
      case 'return': c.phase = 'wait'; c.busy = false;
    }
  }

  private describe(t: Truck, check: number, stop: number, atStation: boolean, stopped: boolean, room: number): State {
    const c = this.crane;
    if (c && c.truck === t && !t.unloaded) {
      return c.phase === 'lift' ? 'CONTAINER_LIFT' : c.phase === 'transfer' ? 'CONTAINER_TRANSFER' : c.phase === 'place' || c.phase === 'release' ? 'CONTAINER_PLACEMENT' : 'CRANE_ATTACHMENT';
    }
    const kinds = this.config.checkpoints?.map(p => p.kind) ?? [];
    if (check >= 0 && stopped) return kinds[check] === 'security' ? 'SECURITY_CHECK' : kinds[check] === 'customs' ? 'CUSTOMS_CLEARANCE' : 'PORT_EXIT';
    if (t.unloaded || !t.box) {
      const exit = kinds.indexOf('exit');
      return exit >= 0 && t.done[exit] ? 'PORT_EXIT' : 'EMPTY_TRUCK_DEPARTURE';
    }
    if (atStation && stop < 7) return room < stop ? 'WAIT_FOR_UNLOADING' : 'POSITION_TRUCK';
    if (atStation && room < 0.5) return 'WAIT_FOR_UNLOADING';
    return check >= 0 && kinds[check] !== 'exit' ? 'LOADED_ENTRY' : 'TRAVEL_TO_YARD';
  }
}
