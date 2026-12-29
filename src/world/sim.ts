import * as THREE from 'three';
import { waterline } from './models/ship';

/**
 * The harbour basin as a height field on the GPU. A swell is driven in from the open side; the quay wall,
 * fenders and the berthed hull are solid, so the wave equation itself reflects and bends the waves round them.
 * Each texel holds height, previous height and foam.
 */
export const AREA = { x: -64, z: 18, w: 128, l: 48 };
export const BERTH = { x: -2, z: 22, len: 42 };
const STEP = 1 / 30;
/** Wave speed in world units a second. */
const SPEED = 3;
/** Distance stored in the mask, in world units. */
export const REACH = 4;

/** Distance from a point on the water to the nearest solid; negative inside one. */
function solidDistance(x: number, z: number) {
  let d = z - AREA.z - 0.05;
  const fender = ((x + 60) % 3.08 + 3.08) % 3.08;
  if (Math.abs(x) < 62) d = Math.min(d, Math.hypot(Math.min(fender, 3.08 - fender), z - 18.26) - 0.24);
  const u = (x - BERTH.x) / BERTH.len + 0.5, c = Math.min(1, Math.max(0, u));
  const beyond = Math.abs(u - c) * BERTH.len, across = Math.abs(z - BERTH.z) - waterline(c);
  return Math.min(d, beyond > 0 ? Math.hypot(beyond, Math.max(0, across)) : across);
}

function maskMap(nx: number, nz: number) {
  const data = new Uint8Array(nx * nz * 4);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const d = solidDistance(AREA.x + ((i + 0.5) / nx) * AREA.w, AREA.z + ((j + 0.5) / nz) * AREA.l);
    data.set([d <= 0 ? 255 : 0, Math.round(255 * Math.min(1, Math.max(0, d / REACH))), 0, 255], (j * nx + i) * 4);
  }
  const map = new THREE.DataTexture(data, nx, nz);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** Places along the hull and quay where an impact can throw spray: [x, z, outward z]. */
function probePoints() {
  const out: [number, number][] = [];
  for (let u = 0.03; u < 0.98; u += 0.047) out.push([BERTH.x + (u - 0.5) * BERTH.len, BERTH.z + waterline(u) + 0.3]);
  for (let x = -58; x < 60; x += 2.9) if (Math.abs(x - BERTH.x) > 22) out.push([x, AREA.z + 0.45]);
  return out;
}

const VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export function harbourSim(high: boolean) {
  const nx = high ? 512 : 256, nz = high ? 192 : 96, cell = AREA.w / nx;
  const options = { type: THREE.HalfFloatType, depthBuffer: false };
  let from = new THREE.WebGLRenderTarget(nx, nz, options), to = from.clone();
  const mask = maskMap(nx, nz);
  const uniforms = {
    uState: { value: from.texture }, uMask: { value: mask }, uTime: { value: 0 }, uHeave: { value: 0 },
    uTexel: { value: new THREE.Vector2(1 / nx, 1 / nz) },
  };
  const step = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D uState, uMask; uniform float uTime, uHeave; uniform vec2 uTexel;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      /* A solid neighbour answers with our own height, which sends the wave back */
      float near(vec2 o, float own){
        vec2 uv = vUv + o * uTexel;
        return (uv.y < 0.0 || texture2D(uMask, uv).r > 0.5) ? own : texture2D(uState, uv).r;
      }
      void main(){
        vec2 p = vec2(${AREA.x.toFixed(1)}, ${AREA.z.toFixed(1)}) + vUv * vec2(${AREA.w.toFixed(1)}, ${AREA.l.toFixed(1)});
        vec4 s = texture2D(uState, vUv), m = texture2D(uMask, vUv);
        if (m.r > 0.5) { gl_FragColor = vec4(0.0); return; }
        float h = s.r, d = m.g * ${REACH.toFixed(1)};
        float lap = near(vec2(1,0), h) + near(vec2(-1,0), h) + near(vec2(0,1), h) + near(vec2(0,-1), h) - 4.0 * h;
        float next = h + (h - s.g) * 0.996 + lap * ${((SPEED * STEP / cell) ** 2).toFixed(5)};
        // Incoming swell: three unrelated lengths, their strength drifting so no two sets match
        float band = smoothstep(56.0, 58.0, p.y) * (1.0 - smoothstep(60.0, 62.0, p.y));
        float set = 0.45 + 1.1 * noise(vec2(p.x * 0.07 - uTime * 0.09, uTime * 0.13));
        float bend = noise(p * 0.11 + uTime * 0.05) * 6.0 + noise(p * 0.31 - uTime * 0.07) * 2.5;
        float swell = sin(dot(p, vec2(0.55, 0.84)) * 1.90 + uTime * ${(SPEED * 2.01).toFixed(3)} + bend)
                    + sin(dot(p, vec2(-0.72, 0.7)) * 2.75 + uTime * ${(SPEED * 3.10).toFixed(3)} - bend) * 0.6
                    + sin(dot(p, vec2(0.93, 0.37)) * 2.21 + uTime * ${(SPEED * 2.38).toFixed(3)} + bend * 1.3) * 0.45
                    + sin(dot(p, vec2(0.11, 1.0)) * 1.12 + uTime * ${(SPEED * 1.127).toFixed(3)}) * 0.8;
        next = mix(next, swell * 0.027 * set, band * 0.2);
        // The open edges swallow waves so nothing bounces back off nowhere
        float edge = max(smoothstep(52.0, 64.0, abs(p.x)), smoothstep(61.0, 66.0, p.y));
        next *= 1.0 - edge * 0.08;
        // A rising and falling hull pushes its own rings out
        next -= uHeave * (1.0 - smoothstep(0.0, 0.5, d));
        float speed = (next - h) * ${(1 / STEP).toFixed(1)};
        float wall = 1.0 - smoothstep(0.1, 1.6, d);
        // Broken water where it strikes
        float hit = wall * smoothstep(0.1, 0.3, abs(speed)) + smoothstep(0.012, 0.03, -lap / ${(cell * cell * 16).toFixed(5)}) * 0.25;
        next += (hash(p * 7.0 + fract(uTime)) - 0.5) * hit * 0.004;
        // Foam drifts with the water, spreads a little and dies away
        vec2 drift = vec2(0.10, -0.16) + (vec2(noise(p * 0.6 + uTime * 0.2), noise(p * 0.6 - uTime * 0.2)) - 0.5) * 0.7;
        vec2 back = vUv - drift * ${STEP.toFixed(5)} / vec2(${AREA.w.toFixed(1)}, ${AREA.l.toFixed(1)});
        float foam = texture2D(uState, back).b * 0.978 + hit * ${(STEP * 2.3).toFixed(5)};
        gl_FragColor = vec4(clamp(next, -0.2, 0.2), h, min(foam, 1.0), 1.0);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), step);
  quad.frustumCulled = false;
  const scene = new THREE.Scene().add(quad), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let owed = 0, clock = 0, cleared = false;

  function run(renderer: THREE.WebGLRenderer, count: number, heave: number) {
    const before = renderer.getRenderTarget(), shadows = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    if (!cleared) {
      for (const t of [from, to]) { renderer.setRenderTarget(t); renderer.clear(); }
      cleared = true;
    }
    quad.material = step;
    for (let i = 0; i < count; i++) {
      clock += STEP;
      uniforms.uTime.value = clock;
      uniforms.uHeave.value = heave;
      uniforms.uState.value = from.texture;
      renderer.setRenderTarget(to);
      renderer.render(scene, camera);
      [from, to] = [to, from];
    }
    uniforms.uState.value = from.texture;
    renderer.setRenderTarget(before);
    renderer.shadowMap.needsUpdate = shadows;
  }

  return {
    mask,
    get texture() { return from.texture; },
    /** How far between the previous and current step the picture stands. */
    get blend() { return owed / STEP; },
    /** Fixed steps, however fast frames arrive. `heave` is how far the hull rose this frame. */
    update(renderer: THREE.WebGLRenderer, dt: number, heave: number) {
      owed += Math.min(dt, STEP * 3);
      const n = Math.floor(owed / STEP);
      owed -= n * STEP;
      if (n) run(renderer, n, Math.max(-0.004, Math.min(0.004, heave * 0.5)));
    },
    /** Lets the basin fill with waves before anyone sees it, a slice at a time. */
    prime(renderer: THREE.WebGLRenderer, steps: number) { run(renderer, steps, 0); },
    dispose() {
      from.dispose(); to.dispose(); mask.dispose(); step.dispose(); quad.geometry.dispose();
    },
  };
}

/**
 * Droplets thrown where the water has just struck hard. Each one's flight is worked out in the vertex
 * shader from the simulation's foam, so nothing is ever read back and the processor does no work.
 */
export function spray(each: number) {
  const probes = probePoints(), count = probes.length * each;
  const position = new Float32Array(count * 3), seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const p = Math.floor(i / each), [x, z] = probes[p];
    position.set([x, -0.96, z - 0.15], i * 3);
    seed.set([(p * 0.618) % 1, Math.random(), Math.random(), Math.random()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const uniforms = { uState: { value: null as THREE.Texture | null }, uTime: { value: 0 }, uColor: { value: new THREE.Color('#dfe9ee') }, uScale: { value: 1000 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec4 seed; uniform sampler2D uState; uniform float uTime, uScale; varying float vA;
      void main(){
        // Foam lingers for a second or so after an impact, long enough for a droplet to rise and fall
        vec2 uv = (position.xz - vec2(${AREA.x.toFixed(1)}, ${AREA.z.toFixed(1)})) / vec2(${AREA.w.toFixed(1)}, ${AREA.l.toFixed(1)});
        float hit = smoothstep(0.3, 0.75, textureLod(uState, uv, 0.0).b);
        float age = fract(uTime / 1.7 + seed.x + seed.y * 0.12) * 1.7;
        vec3 v0 = vec3((seed.y - 0.5) * 0.45, 0.35 + seed.z * hit * 0.9, (seed.w - 0.3) * 0.35);
        vec3 p = position + vec3((seed.w - 0.5) * 0.9, 0.0, 0.0) + v0 * age + vec3(0.0, -1.225 * age * age, 0.0);
        vec4 v = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * v;
        vA = hit * clamp((0.8 - age) * 3.0, 0.0, 1.0) * step(-1.05, p.y);
        gl_PointSize = vA > 0.0 ? clamp(0.11 * uScale / -v.z, 1.0, 9.0) : 0.0;
      }`,
    fragmentShader: `uniform vec3 uColor; varying float vA;
      void main(){
        float r = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(uColor, (1.0 - smoothstep(0.3, 1.0, r)) * vA * 0.55);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(g, material);
  points.frustumCulled = false;
  return { points, uniforms, dispose() { g.dispose(); material.dispose(); } };
}
