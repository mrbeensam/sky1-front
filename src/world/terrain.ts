import * as THREE from 'three';
import { smooth } from './kit';
import { roadSamples } from './roads';

/** Flat building plots: [centre x, centre z, half width, half depth]. */
export const ZONES: [number, number, number, number][] = [
  [0, -6, 62, 24], [-134, -20, 72, 14], [129, -50, 67, 34], [0, -112, 34, 18], [92, -132, 31, 22], [0, -42, 20, 9],
];

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
function noise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
const fbm = (x: number, y: number) => noise(x, y) * 0.6 + noise(x * 2.1 + 9, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3 + 5) * 0.13;

const sdf = (x: number, z: number, [cx, cz, hw, hd]: number[]) => {
  const dx = Math.abs(x - cx) - hw, dz = Math.abs(z - cz) - hd;
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
};

const ISLANDS = [[-150, 120, 34, 13], [190, 150, 44, 17], [-60, 250, 40, 12], [30, 330, 60, 20], [250, 60, 40, 14]];

/** Distance to the nearest plot or road; 0 or less means built-up ground. */
export function clearance(x: number, z: number) {
  let d = 1e9;
  for (const zone of ZONES) d = Math.min(d, sdf(x, z, zone));
  let r = 1e9;
  for (const p of roadSamples) r = Math.min(r, (p[0] - x) ** 2 + (p[1] - z) ** 2);
  return Math.min(d, Math.sqrt(r) - 2.4);
}

export function height(x: number, z: number, d = clearance(x, z)) {
  const n = fbm(x * 0.021 + 3, z * 0.021);
  let h = smooth(1, 38, d) * (n * 26 - 3) + smooth(1, 12, d) * noise(x * 0.09, z * 0.09) * 1.6;
  h += smooth(-120, -230, z) * n * 26;
  // Coastline
  const shore = 9 + noise(x * 0.035, 4) * 16;
  const land = Math.abs(x) < 62 ? 1 - smooth(16.5, 17.5, z) : 1 - smooth(shore - 14, shore + 12, z);
  h = h * land - (1 - land) * 5;
  for (const [ix, iz, r, top] of ISLANDS) {
    const q = Math.hypot(x - ix, (z - iz) * 1.5) / r + (n - 0.5) * 0.7;
    h = Math.max(h, (1 - q) * top - 1.8);
  }
  return h - 0.06;
}

/** Concrete with slab joints and light wear, laid out in world space. */
export function groundMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vG;
      float gh(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
      float gn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y); }`).replace('#include <color_fragment>', `#include <color_fragment>
      vec2 g = vG.xz / 4.0; vec2 gw = fwidth(g) + 1e-4;
      vec2 gl = 1.0 - smoothstep(gw*0.7, gw*1.5 + 0.004, abs(fract(g-0.5)-0.5));
      float joint = max(gl.x, gl.y) * (1.0 - smoothstep(0.08, 0.3, max(gw.x, gw.y)));
      float slab = gh(floor(g)) - 0.5;
      float wear = gn(vG.xz*0.16)*0.6 + gn(vG.xz*0.7)*0.4;
      float streak = gn(vec2(vG.x*0.09, vG.z*1.4));
      diffuseColor.rgb *= (0.8 + wear*0.3 + slab*0.07 + streak*0.06) * (1.0 - joint*0.17);`);
  };
  return m;
}

export function terrain(lite: boolean) {
  const W = 760, D = 640, cz = 10;
  const nx = lite ? 150 : 250, nz = lite ? 126 : 210;
  const g = new THREE.PlaneGeometry(W, D, nx, nz).rotateX(-Math.PI / 2).translate(0, 0, cz);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const low = new THREE.Color('#2c6467'), mid = new THREE.Color('#4a807c'), high = new THREE.Color('#a9bab9'), sand = new THREE.Color('#b9ab8a'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), h = height(x, z);
    p.setY(i, h);
    c.copy(low).lerp(mid, smooth(0.5, 9, h)).lerp(high, smooth(9, 26, h + noise(x * 0.1, z * 0.1) * 5));
    if (z > -8 && Math.abs(x) > 60) c.lerp(sand, (1 - smooth(-0.6, 0.9, h)) * 0.9);
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  // Survey contours: the landscape reads like a chart brought to life
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <color_fragment>', `#include <color_fragment>
      float cl = vH / 1.6;
      float cw = fwidth(cl);
      float ln = 1.0 - smoothstep(cw * 0.4, cw * 1.2, abs(fract(cl - 0.5) - 0.5));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.95, 0.94), ln * 0.13 * smoothstep(0.4, 1.4, vH) * (1.0 - smoothstep(0.25, 0.6, cw)));`);
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  return mesh;
}
