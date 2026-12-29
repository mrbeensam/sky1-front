import { smooth } from './math';

/**
 * Five Gerstner waves of unrelated lengths, crossing one another, shared by the sea shader and by everything that floats on it, so hulls and
 * foam sit on exactly the water that is drawn. 1 world unit is about 4 m, so gravity is 9.81 / 4.
 */
const WAVES = [
  // direction x, direction z, wavelength, amplitude
  [0.35, -0.94, 29, 0.105],
  [-0.62, -0.78, 17.3, 0.065],
  [0.91, -0.42, 11.9, 0.042],
  [-0.12, -0.99, 8.3, 0.027],
  [0.74, -0.67, 6.1, 0.016],
].map(([x, z, length, amp]) => {
  const l = Math.hypot(x, z), k = (2 * Math.PI) / length;
  return { dx: x / l, dz: z / l, k, amp, w: Math.sqrt(2.45 * k) };
});
/** How far crests are pinched sideways. 0 is a plain sine. */
const PINCH = 0.75;

/** The harbour is sheltered: the swell builds with distance from the quay. */
const open = (z: number) => 0.3 + 0.7 * smooth(18, 75, z);

function displace(x: number, z: number, t: number) {
  const s = open(z);
  let ox = 0, oy = 0, oz = 0;
  for (const v of WAVES) {
    const a = v.amp * s, f = v.k * (v.dx * x + v.dz * z) - v.w * t, c = Math.cos(f) * PINCH * a;
    ox += v.dx * c;
    oz += v.dz * c;
    oy += a * Math.sin(f);
  }
  return [ox, oy, oz] as const;
}

/** Height of the water above its still level at a world position. */
export function waveHeight(x: number, z: number, t: number) {
  // The surface moves sideways too, so find the point that ends up here
  let px = x, pz = z;
  for (let i = 0; i < 2; i++) {
    const [ox, , oz] = displace(px, pz, t);
    px = x - ox;
    pz = z - oz;
  }
  return displace(px, pz, t)[1];
}

/** Where a floating hull of this size sits: height, pitch (bow up) and roll, in its own frame. */
export function buoyancy(x: number, z: number, yaw: number, length: number, beam: number, t: number) {
  const fx = Math.cos(yaw), fz = -Math.sin(yaw);
  const at = (f: number, s: number) => waveHeight(x + fx * f - fz * s, z + fz * f + fx * s, t);
  const h = [-0.4, -0.2, 0, 0.2, 0.4].map(u => at(u * length, 0));
  const half = beam / 2;
  return {
    y: h.reduce((a, b) => a + b, 0) / h.length,
    pitch: Math.atan2((h[3] + h[4] - h[0] - h[1]) / 2, length * 0.6),
    // Side to side, averaged along the hull
    roll: -Math.atan2([-0.3, 0, 0.3].reduce((a, u) => a + at(u * length, half) - at(u * length, -half), 0) / 3, beam),
  };
}

const f = (n: number) => n.toFixed(5);

/** The same waves for the vertex shader. Adds the offset to `p` and writes the surface normal. */
export const WAVE_GLSL = `
  vec3 gerstner(vec2 p, float time, out vec3 normal) {
    float s = 0.3 + 0.7 * smoothstep(18.0, 75.0, p.y);
    vec3 o = vec3(0.0); vec3 tx = vec3(1.0, 0.0, 0.0), tz = vec3(0.0, 0.0, 1.0);
    ${WAVES.map(v => `{
      vec2 d = vec2(${f(v.dx)}, ${f(v.dz)}); float a = ${f(v.amp)} * s, k = ${f(v.k)};
      float ph = k * dot(d, p) - ${f(v.w)} * time; float c = cos(ph), n = sin(ph);
      o += vec3(d.x * ${f(PINCH)} * a * c, a * n, d.y * ${f(PINCH)} * a * c);
      float q = ${f(PINCH)} * a * k * n, h = a * k * c;
      tx += vec3(-d.x * d.x * q, d.x * h, -d.x * d.y * q);
      tz += vec3(-d.x * d.y * q, d.y * h, -d.y * d.y * q);
    }`).join('\n')}
    normal = normalize(cross(tz, tx));
    return o;
  }`;
