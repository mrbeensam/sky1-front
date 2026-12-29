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

/** Signs of use on the quay: rust weeping below the fittings and rubber left where trucks brake. */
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

/** Curved pairs of rubber tracks on the pale concrete either side of the quay road. */
function tyreMarks(r: () => number) {
  const position: number[] = [], color: number[] = [];
  const STEPS = 20, WIDTH = 0.3;
  for (let i = 0; i < 100; i++) {
    const apron = i % 2 === 0;
    let x = -55 + r() * 108, z = apron ? 13.2 + r() * 2.8 : 4 + r() * 3.6, heading = (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.5;
    const step = (2.5 + r() * 5) / STEPS, turn = ((r() - 0.5) * 0.9) / STEPS, dark = 0.75 + r() * 0.25;
    const path: [number, number, number, number][] = [];
    for (let k = 0; k <= STEPS; k++) {
      // Faint where the tyre starts to bite, heaviest past the middle
      path.push([x, z, -Math.sin(heading), Math.cos(heading)]);
      x += Math.cos(heading) * step;
      z += Math.sin(heading) * step;
      heading += turn;
    }
    for (const side of [-0.3, 0.3]) for (let k = 0; k < STEPS; k++) {
      const corner = (j: number, edge: number) => {
        const [px, pz, nx, nz] = path[j], o = side + edge * WIDTH / 2;
        position.push(px + nx * o, 0.055, pz + nz * o);
        color.push(1, 1, 1, dark * Math.sin(Math.PI * Math.pow(j / STEPS, 0.8)) ** 0.6);
      };
      corner(k, -1); corner(k, 1); corner(k + 1, -1);
      corner(k, 1); corner(k + 1, 1); corner(k + 1, -1);
    }
  }
  const g = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    .setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  g.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: '#05080a', vertexColors: true, roughness: 0.9, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  return mesh;
}
