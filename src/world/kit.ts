import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Shared colours for every model, so the whole world reads as one set. */
export const C = {
  ocean: '#071A2B', maritime: '#102D40', teal: '#087F8C', cyan: '#67DDE5',
  silver: '#AAB8C2', pearl: '#F4F7F9', graphite: '#17232D', steel: '#64748B',
  gold: '#D4AF70', orange: '#FF7849', rubber: '#0d141a', concrete: '#8d9ca7',
  asphalt: '#34444f', kraft: '#b98f5e', window: '#ffd9a0',
};

export type MatKey = 'paint' | 'metal' | 'glow';

export const mats = {
  paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.04 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.55 }),
  /** Lit windows, lamps and beacons. Tinted by the day/night cycle. */
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
};

type Opt = { m?: MatKey; rx?: number; ry?: number; rz?: number };
const tmp = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const one = new THREE.Vector3(1, 1, 1);
const up = new THREE.Vector3(0, 1, 0);

/** Small modelling kit: adds primitives, then merges them into one mesh per material. */
export class Kit {
  parts: Record<MatKey, THREE.BufferGeometry[]> = { paint: [], metal: [], glow: [] };

  geo(g: THREE.BufferGeometry, color: string, m: MatKey = 'paint', matrix?: THREE.Matrix4) {
    const n = g.index ? g.toNonIndexed() : g;
    if (matrix) n.applyMatrix4(matrix);
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
    if (!n.attributes.normal) n.computeVertexNormals();
    const c = new THREE.Color(color);
    const count = n.attributes.position.count;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) c.toArray(arr, i * 3);
    n.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.parts[m].push(n);
    return this;
  }

  private place(g: THREE.BufferGeometry, x: number, y: number, z: number, color: string, o: Opt) {
    q.setFromEuler(e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0));
    return this.geo(g, color, o.m, tmp.compose(new THREE.Vector3(x, y, z), q, one));
  }

  /** Box centred on x/z with its base at y. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: string, o: Opt = {}) {
    return this.place(new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, color, o);
  }

  /** Box with chamfered edges, for hero bodywork that should catch the light. */
  bevel(w: number, h: number, d: number, x: number, y: number, z: number, color: string, b = 0.06, o: Opt = {}) {
    const s = new THREE.Shape();
    const hw = w / 2 - b, hh = h / 2 - b;
    s.moveTo(-hw, -hh).lineTo(hw, -hh).lineTo(hw, hh).lineTo(-hw, hh).closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 1, steps: 1 });
    g.translate(0, 0, -(d - 2 * b) / 2);
    return this.place(g, x, y + h / 2, z, color, o);
  }

  /** Cylinder centred on its own middle. axis picks the direction it runs. */
  cyl(r1: number, r2: number, h: number, x: number, y: number, z: number, color: string, axis: 'x' | 'y' | 'z' = 'y', seg = 14, m: MatKey = 'paint') {
    const o: Opt = { m };
    if (axis === 'x') o.rz = Math.PI / 2;
    if (axis === 'z') o.rx = Math.PI / 2;
    return this.place(new THREE.CylinderGeometry(r1, r2, h, seg), x, y, z, color, o);
  }

  /** Square-section member between two points: crane legs, braces, rails. */
  beam(a: [number, number, number], b: [number, number, number], t: number, color: string, m: MatKey = 'paint') {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const dir = B.clone().sub(A);
    const g = new THREE.BoxGeometry(t, dir.length(), t);
    return this.geo(g, color, m, new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()), one));
  }

  /** Extruded outline in x/y, thickness along z. */
  extrude(pts: [number, number][], depth: number, x: number, y: number, z: number, color: string, o: Opt = {}) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth, bevelEnabled: false });
    g.translate(0, 0, -depth / 2);
    return this.place(g, x, y, z, color, o);
  }

  private merged() {
    return (Object.keys(this.parts) as MatKey[])
      .filter(k => this.parts[k].length)
      .map(k => [k, mergeGeometries(this.parts[k])] as const);
  }

  build(cast = true) {
    const group = new THREE.Group();
    for (const [k, g] of this.merged()) {
      const mesh = new THREE.Mesh(g, mats[k]);
      mesh.castShadow = cast && k !== 'glow';
      mesh.receiveShadow = k !== 'glow';
      group.add(mesh);
    }
    return group;
  }

  instances(matrices: THREE.Matrix4[], cast = true, tints?: THREE.Color[]) {
    const group = new THREE.Group();
    for (const [k, g] of this.merged()) {
      const mesh = new THREE.InstancedMesh(g, mats[k], matrices.length);
      matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
        if (tints && k !== 'glow') mesh.setColorAt(i, tints[i]);
      });
      mesh.castShadow = cast && k !== 'glow';
      mesh.receiveShadow = k !== 'glow';
      group.add(mesh);
    }
    return group;
  }
}

export const at = (x: number, y: number, z: number, ry = 0, s = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, ry), new THREE.Vector3(s, s, s));

/** Seeded random, so the world is identical on every visit. */
export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export * from './math';
