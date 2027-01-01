import * as THREE from 'three';
import { rng } from './kit';

/** A soft, uneven streak: dense at one end, ragged and fading towards the other. */
function streakMap() {
  const w = 32, h = 128, r = rng(77), data = new Uint8Array(w * h * 4);
  const lanes = Array.from({ length: w }, () => 0.35 + r() * 0.65);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const across = Math.sin((Math.PI * (x + 0.5)) / w), along = Math.pow(y / (h - 1), 0.8);
    const a = Math.round(255 * across * along * lanes[x] * (0.75 + r() * 0.25));
    data.fill(a, (y * w + x) * 4, (y * w + x) * 4 + 4);
  }
  const map = new THREE.DataTexture(data, w, h);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** Signs of use on the quay: rust weeping below the fittings and rubber left where trucks work. */
export function wear() {
  const r = rng(9), map = streakMap(), group = new THREE.Group();
  const layer = (geometry: THREE.PlaneGeometry, color: string, opacity: number, list: THREE.Matrix4[]) => {
    const material = new THREE.MeshStandardMaterial({ color, alphaMap: map, opacity, roughness: 0.95, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  // Hanging from the quay edge (top of the plane at y = 0): long runs with shorter weeps beside them
  const rust: THREE.Matrix4[] = [];
  const streak = (x: number, drop: number, width: number) => rust.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, 18.02), new THREE.Quaternion(), new THREE.Vector3(width, drop, 1)));
  for (let i = 0; i < 40; i++) {
    const x = -58.4 + i * 3.08 + (r() - 0.5) * 1.2;
    streak(x, 0.75 + r() * 0.25, 0.6 + r() * 0.7);
    for (let n = 0; n < 3; n++) streak(x + (r() - 0.5) * 1.6, 0.3 + r() * 0.55, 0.14 + r() * 0.3);
  }
  layer(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0), '#a4481a', 1, rust);
  group.add(tyreMarks(r));
  return group;
}

type Path = [number, number][];

/** Where trucks really brake, turn or back in, following the freight routes. Nowhere else. */
const BRAKING: Path[] = [
  // Security, customs and the way out of the port yard
  [[0.75, -53.4], [0.75, -50.3]], [[0.75, -44.6], [0.75, -41.7]], [[-0.75, -40.8], [-0.75, -43.7]],
  // Stopping under the rail terminal gantry
  [[-78.6, -13.7], [-82.6, -13.7]],
  // Arriving at the two bays beside the quay road
  [[-33.6, 6.6], [-30.8, 6.6]], [[20.4, 6.6], [23.2, 6.6]],
  // Backing into the warehouse docks
  ...[0, 1, 3, 4, 6, 8].map((i): Path => [[-16.5 + i * 3.1, -104], [-16.5 + i * 3.1, -106.4]]),
];
const TURNING: Path[] = [
  // The tight corners of the port yard loop
  [[0.75, -20], [0.6, -14.5], [-0.6, -10.3], [-3, -9]],
  [[-7.5, -9], [-10.5, -9.8], [-12.6, -13.5], [-10.8, -17.2], [-7.5, -18.4]],
  // Turning round beyond the rail yard
  [[-103, -13.6], [-106.8, -12.4], [-109.2, -14.5], [-106.8, -16.6], [-103, -15.2]],
];

/** Pairs of rubber tracks: firm and straight under braking, fainter round a corner. */
function tyreMarks(r: () => number) {
  const position: number[] = [], color: number[] = [];
  const STEPS = 24, WIDTH = 0.12;
  const lay = (points: Path, strength: number, braking: boolean) => {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    for (const side of [-0.27, 0.27]) {
      const dark = strength * (0.8 + r() * 0.2);
      for (let k = 0; k < STEPS; k++) {
        const corner = (j: number, edge: number) => {
          const u = j / STEPS, p = curve.getPointAt(u), t = curve.getTangentAt(u), o = side + edge * WIDTH / 2;
          position.push(p.x - t.z * o, 0.055, p.z + t.x * o);
          // Braking bites harder the nearer the truck comes to a stop
          color.push(1, 1, 1, dark * Math.sin(Math.PI * (braking ? u ** 1.7 : u)) ** 0.6);
        };
        corner(k, -1); corner(k, 1); corner(k + 1, -1);
        corner(k, 1); corner(k + 1, 1); corner(k + 1, -1);
      }
    }
  };
  BRAKING.forEach(p => lay(p, 0.8, true));
  TURNING.forEach(p => lay(p, 0.45, false));
  const g = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    .setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  g.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: '#05080a', vertexColors: true, roughness: 0.9, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  return mesh;
}
