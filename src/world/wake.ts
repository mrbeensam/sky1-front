import * as THREE from 'three';
import { clamp01, rng, smooth } from './kit';
import { waveHeight } from './waves';

const STEPS = 72, ACROSS = 6, AGE = 24;

/** Broken-up foam: soft dabs scattered over a tile that repeats along the trail. */
function foamMap() {
  const n = 128, a = new Float32Array(n * n), r = rng(31);
  for (let i = 0; i < 420; i++) {
    const cx = r() * n, cy = r() * n, rad = 1.5 + r() * r() * 7, s = 0.25 + r() * 0.6;
    for (let y = Math.floor(cy - rad); y <= cy + rad; y++) for (let x = Math.floor(cx - rad); x <= cx + rad; x++) {
      const d = Math.hypot(x - cx, y - cy) / rad;
      if (d < 1) a[((y + n) % n) * n + ((x + n) % n)] += s * (1 - d * d);
    }
  }
  const data = new Uint8Array(n * n * 4);
  a.forEach((v, i) => data.fill(Math.round(255 * clamp01(0.55 + v * 1.1)), i * 4, i * 4 + 4));
  const map = new THREE.DataTexture(data, n, n);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/**
 * Foam trail built from where a boat has just been: it widens as it ages, thins out, and is
 * stronger where the boat was moving faster. `path` gives the boat's x/z at any time.
 */
export function wake(path: (t: number) => [number, number], stern: number, beam: number, fullSpeed: number) {
  const count = (STEPS + 1) * (ACROSS + 1);
  const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const col = new THREE.BufferAttribute(new Float32Array(count * 4).fill(1), 4);
  const uv = new THREE.BufferAttribute(new Float32Array(count * 2), 2);
  const index: number[] = [];
  for (let i = 0; i < STEPS; i++) for (let j = 0; j < ACROSS; j++) {
    const a = i * (ACROSS + 1) + j, b = a + ACROSS + 1;
    index.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', pos).setAttribute('color', col).setAttribute('uv', uv);
  g.setIndex(index);
  const material = new THREE.MeshBasicMaterial({ alphaMap: foamMap(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;

  const update = (t: number) => {
    // Samples are taken at fixed moments, so each patch of foam stays where it was laid
    const step = AGE / STEPS, first = Math.floor(t / step) * step;
    for (let i = 0; i <= STEPS; i++) {
      const born = i === 0 ? t : first - (i - 1) * step, age = Math.min(AGE, t - born);
      const [x, z] = path(born), [x2, z2] = path(born + 0.1);
      const speed = Math.hypot(x2 - x, z2 - z) / 0.1;
      const fx = (x2 - x) / (speed * 0.1 || 1), fz = (z2 - z) / (speed * 0.1 || 1);
      const strength = smooth(0.1, 1, speed / fullSpeed) * Math.pow(1 - age / AGE, 1.1);
      const width = beam * 1.5 + age * 0.34;
      // The water is near enough straight across the wash, so measure its two edges and join them
      const ex = x - fx * stern, ez = z - fz * stern, half = width / 2;
      const left = waveHeight(ex + fz * half, ez - fx * half, t), right = waveHeight(ex - fz * half, ez + fx * half, t);
      for (let j = 0; j <= ACROSS; j++) {
        const u = j / ACROSS, side = (u - 0.5) * width, k = i * (ACROSS + 1) + j;
        const px = x - fx * stern - fz * side, pz = z - fz * stern + fx * side;
        pos.setXYZ(k, px, -1 + left + (right - left) * u + 0.09, pz);
        // Soft at both edges, with the two edges of the wash brighter than its middle once it spreads
        const edge = smooth(0, 0.22, u) * smooth(0, 0.22, 1 - u);
        const arms = 1 - 0.55 * smooth(1, 7, age) * (1 - Math.abs(u - 0.5) * 2);
        col.setW(k, clamp01(strength * edge * arms * 4));
        uv.setXY(k, side * 0.28, born * 0.22);
      }
    }
    pos.needsUpdate = col.needsUpdate = uv.needsUpdate = true;
  };
  return { mesh, material, update };
}
