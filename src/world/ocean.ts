import * as THREE from 'three';
import { rng } from './kit';
import type { Sky } from './sky';
import { AREA, REACH, harbourSim } from './sim';
import { height } from './terrain';
import { WAVE_GLSL } from './waves';

export type Hull = { x: number; z: number; len: number; beam: number; wake: number };

/** Still water level in world units. */
const LEVEL = -1;
/** Area covered by the baked water depth: x from, z from, width, length. Beyond it the sea is deep. */
const BED = { x: -380, z: -30, w: 760, l: 390 };
const MAX_DEPTH = 6;

/**
 * Seamlessly tiling slopes of a wind-ruffled surface: many short waves travelling roughly one way,
 * each fitting the tile a whole number of times. Red and green hold the slope along x and z.
 */
function rippleMap(anisotropy: number) {
  const n = 256, r = rng(17), sx = new Float32Array(n * n), sz = new Float32Array(n * n);
  const cu = new Float64Array(n), su = new Float64Array(n), cv = new Float64Array(n), sv = new Float64Array(n);
  for (let i = 0; i < 46; i++) {
    const angle = (r() - 0.5) * 2.6 + (r() < 0.18 ? Math.PI / 2 : 0), f = 3 + r() * r() * 26;
    const kx = Math.round(Math.cos(angle) * f), kz = Math.round(Math.sin(angle) * f);
    const len = Math.hypot(kx, kz);
    if (!len) continue;
    const phase = r() * 6.2832, a = 1 / Math.pow(len, 0.6);
    // cos(A + B) from the two axes alone: a few hundred cosines a wave instead of one for every texel
    for (let i = 0; i < n; i++) {
      const u = ((kx * i) / n) * 6.2832 + phase, v = ((kz * i) / n) * 6.2832;
      cu[i] = Math.cos(u); su[i] = Math.sin(u); cv[i] = Math.cos(v); sv[i] = Math.sin(v);
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const c = (cu[x] * cv[y] - su[x] * sv[y]) * a;
      sx[y * n + x] += c * (kx / len);
      sz[y * n + x] += c * (kz / len);
    }
  }
  let peak = 0;
  for (let i = 0; i < n * n; i++) peak = Math.max(peak, Math.abs(sx[i]), Math.abs(sz[i]));
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) data.set([128 + (sx[i] / peak) * 127, 128 + (sz[i] / peak) * 127, 255, 255], i * 4);
  const map = new THREE.DataTexture(data, n, n);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = anisotropy;
  map.needsUpdate = true;
  return map;
}

/** Random values for smooth noise. Reading them is far cheaper than working them out per pixel. */
function noiseMap() {
  const n = 256, r = rng(91), data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) data.fill(r() * 256, i * 4, i * 4 + 4);
  const map = new THREE.DataTexture(data, n, n);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** How deep the water is, read from the same ground the port stands on. */
function depthMap() {
  const w = 192, l = 112, data = new Uint8Array(w * l * 4);
  for (let j = 0; j < l; j++) for (let i = 0; i < w; i++) {
    const edge = i === 0 || i === w - 1 || j === l - 1;
    const depth = edge ? MAX_DEPTH : LEVEL - height(BED.x + ((i + 0.5) / w) * BED.w, BED.z + ((j + 0.5) / l) * BED.l);
    data.fill(Math.round(255 * Math.min(1, Math.max(0, depth / MAX_DEPTH))), (j * w + i) * 4, (j * w + i) * 4 + 4);
  }
  const map = new THREE.DataTexture(data, w, l);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** Draws the port upside down into a texture, so the water can show ships, cranes and lights where they are. */
function mirrorPass(samples: number) {
  const target = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType, samples, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4,
  });
  const eye = new THREE.PerspectiveCamera();
  const matrix = new THREE.Matrix4();
  const dir = new THREE.Vector3(), up = new THREE.Vector3(), aim = new THREE.Vector3();
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), clear = new THREE.Color();

  function render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, hidden: THREE.Object3D[], w: number, h: number) {
    if (camera.position.y <= LEVEL) return;
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    camera.getWorldDirection(dir);
    aim.copy(camera.position).addScaledVector(dir, 100);
    aim.y = 2 * LEVEL - aim.y;
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    eye.position.set(camera.position.x, 2 * LEVEL - camera.position.y, camera.position.z);
    eye.up.set(up.x, -up.y, up.z);
    eye.lookAt(aim);
    eye.updateMatrixWorld();
    const p = eye.projectionMatrix.copy(camera.projectionMatrix).elements;
    p[9] = -p[9]; // the picture is flipped, so an off-centre frame flips with it
    matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    // Tilt the near plane onto the water, so nothing below the surface shows in the reflection
    plane.set(up.set(0, 1, 0), -LEVEL).applyMatrix4(eye.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();

    const shown = hidden.map(o => o.visible);
    hidden.forEach(o => { o.visible = false; });
    const before = renderer.getRenderTarget(), shadows = renderer.shadowMap.needsUpdate, alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    renderer.shadowMap.needsUpdate = false;
    renderer.setClearColor(0x000000, 0); // empty pixels are sky, which the water fills in itself
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, eye);
    renderer.setRenderTarget(before);
    renderer.setClearColor(clear, alpha);
    renderer.shadowMap.needsUpdate = shadows;
    hidden.forEach((o, i) => { o.visible = shown[i]; });
  }
  return { target, matrix, render };
}

/** Harbour water: Gerstner swell, wind ripples, mirrored port, depth and absorption, foam around whatever it touches. */
export function ocean(hulls: Hull[], quality: 0 | 1 | 2, anisotropy = 1, simulate = true) {
  const lite = quality === 0;
  const mirror = lite ? null : mirrorPass(quality === 2 ? 4 : 0);
  const sim = lite || !simulate ? null : harbourSim(quality === 2);
  const ripples = rippleMap(Math.min(8, anisotropy)), depth = depthMap(), noise = noiseMap();
  const uniforms = {
    uTime: { value: 0 },
    uDeep: { value: new THREE.Color() },
    uShallow: { value: new THREE.Color() },
    uSky: { value: new THREE.Color() },
    uSunColor: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uGlint: { value: 1 },
    uFog: { value: new THREE.Color() },
    uFogNear: { value: 100 },
    uFogFar: { value: 400 },
    uHull: { value: hulls.map(h => new THREE.Vector4(h.x, h.z, h.len, h.beam)) },
    uWake: { value: hulls.map(h => h.wake) },
    uDaySky: { value: null as THREE.Texture | null },
    uNightSky: { value: null as THREE.Texture | null },
    uMix: { value: 0 },
    uHasSky: { value: 0 },
    uTurn: { value: 0 },
    uRipples: { value: ripples },
    uDepth: { value: depth },
    uNoise: { value: noise },
    uMirror: { value: mirror?.target.texture ?? null },
    uMirrorMatrix: { value: mirror?.matrix ?? new THREE.Matrix4() },
    uPlanar: { value: 0 },
    uSim: { value: sim?.texture ?? null },
    uSolid: { value: sim?.mask ?? null },
    uSimOn: { value: sim ? 1 : 0 },
    uBlend: { value: 0 },
  };
  /** Hand over the photographed skies. Either may still be on its way. */
  const reflect = (day: Sky | undefined, night: Sky | undefined, n: number, turn: number) => {
    const a = day ?? night, b = night ?? day;
    if (!a || !b) return;
    uniforms.uDaySky.value = a.equirect;
    uniforms.uNightSky.value = b.equirect;
    uniforms.uMix.value = n;
    uniforms.uTurn.value = turn;
    uniforms.uHasSky.value = 1;
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform float uTime, uSimOn, uBlend; uniform sampler2D uSim;
      varying vec3 vW, vN; varying float vD;
      ${WAVE_GLSL}
      void main(){
        vec4 w = modelMatrix * vec4(position,1.0);
        vec2 at = w.xz;
        w.xyz += gerstner(at, uTime, vN);
        // The simulated harbour waves lift the surface itself
        vec2 su = (at - vec2(${AREA.x.toFixed(1)}, ${AREA.z.toFixed(1)})) / vec2(${AREA.w.toFixed(1)}, ${AREA.l.toFixed(1)});
        if (uSimOn > 0.5 && su.x > 0.0 && su.x < 1.0 && su.y > 0.0 && su.y < 1.0) {
          vec4 s = textureLod(uSim, su, 0.0);
          w.y += mix(s.g, s.r, uBlend);
        }
        vW = w.xyz; vec4 v = viewMatrix * w; vD = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `
      #define N ${hulls.length}
      varying vec3 vW, vN; varying float vD;
      uniform float uTime, uGlint, uFogNear, uFogFar, uPlanar; uniform vec3 uDeep, uShallow, uSky, uSunColor, uSunDir, uFog;
      uniform vec4 uHull[N]; uniform float uWake[N];
      uniform sampler2D uDaySky, uNightSky, uRipples, uDepth, uMirror, uNoise; uniform float uMix, uHasSky, uTurn;
      uniform mat4 uMirrorMatrix;
      uniform sampler2D uSim, uSolid; uniform float uSimOn, uBlend;
      float simHeight(vec2 uv){ vec4 s = texture2D(uSim, uv); return mix(s.g, s.r, uBlend); }
      const vec2 WIND = vec2(0.24, -0.97);
      float vn(vec2 p){ vec2 f = fract(p); return textureLod(uNoise, (floor(p) + f*f*(3.0-2.0*f) + 0.5) / 256.0, 0.0).r; }
      vec2 turn(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c*p.x - s*p.y, s*p.x + c*p.y); }
      /* Slope of one layer of ripples: tile size, heading and speed all differ, so no pattern comes round again */
      vec2 layer(vec2 p, float size, float a, float speed){
        vec2 uv = turn(p - WIND * uTime * speed, a) / size;
        return turn(texture2D(uRipples, uv).rg * 2.0 - 1.0, -a);
      }
      /* Lacy, broken foam */
      float lace(vec2 p){
        float a = vn(p * 2.3 + vec2(uTime * 0.21, -uTime * 0.17)), b = vn(p * 5.1 - vec2(uTime * 0.29, uTime * 0.11));
        return smoothstep(0.42, 0.9, 1.0 - abs(a + b - 1.0)) * smoothstep(0.25, 0.75, vn(p * 0.8 + uTime * 0.05));
      }
      /* Light focused by the ripples onto a shallow bed */
      float caustic(vec2 p){
        float a = vn(p * 1.7 + uTime * 0.35), b = vn(turn(p, 1.1) * 1.9 - uTime * 0.31);
        return pow(1.0 - abs(a - b), 9.0);
      }
      void main(){
        vec2 p = vW.xz;
        vec3 toEye = cameraPosition - vW; vec3 V = normalize(toEye);
        float near = 1.0 - smoothstep(70.0, 420.0, vD);

        // Wind arrives in patches: glassy here, ruffled there
        float gust = vn(p * 0.022 - WIND * uTime * 0.07) * 0.65 + vn(p * 0.071 - WIND * uTime * 0.19) * 0.35;
        float ruffle = 0.35 + 1.3 * smoothstep(0.25, 0.8, gust);
        float lee = 1.0, contact = 1.0, foam = 0.0;
        vec2 rings = vec2(0.0);

        // Inside the simulated basin, waves, reflections off the walls and foam come from the height field
        vec2 su = (p - vec2(${AREA.x.toFixed(1)}, ${AREA.z.toFixed(1)})) / vec2(${AREA.w.toFixed(1)}, ${AREA.l.toFixed(1)});
        float basin = uSimOn * smoothstep(0.0, 0.08, su.x) * (1.0 - smoothstep(0.92, 1.0, su.x))
                    * step(0.0, su.y) * (1.0 - smoothstep(0.82, 1.0, su.y));
        float solidAt = ${REACH.toFixed(1)}, churn = 0.0;
        vec2 swellSlope = vec2(0.0);
        if (basin > 0.0) {
          vec2 e = vec2(0.3 / ${AREA.w.toFixed(1)}, 0.3 / ${AREA.l.toFixed(1)});
          swellSlope = vec2(simHeight(su + vec2(e.x, 0.0)) - simHeight(su - vec2(e.x, 0.0)),
                            simHeight(su + vec2(0.0, e.y)) - simHeight(su - vec2(0.0, e.y))) / 0.6 * basin * 2.5;
          churn = texture2D(uSim, su).b * basin;
          solidAt = texture2D(uSolid, su).g * ${REACH.toFixed(1)};
          swellSlope *= mix(0.25 + 0.3 * ruffle, 1.0, exp(-solidAt * 0.7));
        }

        // Ships: calm water and shade alongside, rings spreading off the plating, foam at the waterline
        for (int i = 0; i < N; i++) {
          vec2 q = p - uHull[i].xy; float L = uHull[i].z * 0.5, B = uHull[i].w * 0.5;
          float taper = 1.0 - 0.95 * pow(clamp((q.x/L - 0.3)/0.7, 0.0, 1.0), 1.8);
          vec2 d = vec2(max(abs(q.x) - L*0.97, 0.0), max(abs(q.y) - B*taper, 0.0));
          float dist = length(d);
          if (dist > 14.0 && uWake[i] == 0.0) continue;
          contact *= 1.0 - 0.6 * exp(-dist * 0.7);
          lee *= 1.0 - 0.55 * exp(-dist * 0.22) * (1.0 - uWake[i]);
          vec2 away = dist > 0.001 ? normalize(d * vec2(sign(q.x), sign(q.y))) : vec2(0.0);
          float here = i == 0 ? 1.0 - basin : 1.0;
          rings += away * sin(dist * 5.2 - uTime * 2.7 + vn(p * 0.6) * 5.0) * exp(-dist * 0.75) * 0.085 * here;
          float lap = 0.55 + 0.45 * sin(uTime * 1.3 + q.x * 0.9 + vn(p * 0.4) * 6.0);
          float br = (dist < 3.0 || uWake[i] > 0.0) ? lace(q * vec2(1.0, 1.3) + vec2(uTime * 1.2 * uWake[i], 0.0)) : 0.0;
          foam += exp(-dist * (2.8 - 1.3 * lap)) * br * (0.65 + 0.35 * uWake[i]) * (i == 0 ? 1.0 - basin * 0.85 : 1.0);
          // Only vessels under way trail a wake
          float back = -(q.x + L*0.9);
          float trail = smoothstep(0.0, 3.0, back) * exp(-back*0.018) * uWake[i];
          foam += trail * exp(-pow(abs(q.y)/(B*0.6 + back*0.03), 2.0)) * br * 0.9;
          float fwd = L*0.86 - q.x;
          float arm = abs(abs(q.y) - fwd*0.27 - 0.3);
          foam += uWake[i] * step(0.0, fwd) * exp(-arm*(1.5/(1.0+fwd*0.03))) * exp(-fwd*0.026) * br * 0.7;
        }

        // The quay wall: shaded at its foot, with water slapping the fenders
        float alongQuay = 1.0 - smoothstep(61.0, 63.0, abs(p.x));
        float off = max(p.y - 18.0, 0.0);
        float fender = exp(-pow((fract((p.x + 60.0) / 3.08 + 0.5) - 0.5) * 3.08, 2.0) * 3.0);
        contact *= 1.0 - 0.6 * alongQuay * exp(-off * 0.8);
        if (off < 4.0) foam += alongQuay * exp(-off * (3.2 - 1.6 * fender - 0.5 * sin(uTime * 1.7 + p.x * 1.4))) * lace(p * 1.4) * (0.55 + 0.6 * fender) * (1.0 - basin * 0.85);
        rings.y += alongQuay * sin(off * 4.6 - uTime * 2.4 + vn(p * 0.5) * 6.0) * exp(-off * 0.55) * 0.075 * (1.0 - basin);

        // Bubbly patches that open up and break apart as the foam thins
        if (churn > 0.01) {
          float grain = vn(p * 4.7 + vec2(uTime * 0.13, -uTime * 0.2)) * 0.55 + vn(p * 12.0 - uTime * 0.17) * 0.45;
          float cover = smoothstep(0.02, 0.85, churn);
          foam += smoothstep(0.8 - cover * 0.62, 0.96 - cover * 0.45, grain) * min(cover * 2.2, 0.95);
        }
        // Water piling against a wall catches less light right in the corner
        contact *= 1.0 - 0.3 * basin * exp(-solidAt * 2.5);

        // Water depth, and a surf line wherever the ground comes up to meet it
        vec2 bedUv = (p - vec2(${BED.x.toFixed(1)}, ${BED.z.toFixed(1)})) / vec2(${BED.w.toFixed(1)}, ${BED.l.toFixed(1)});
        float deep = (bedUv.x > 0.0 && bedUv.x < 1.0 && bedUv.y > 0.0 && bedUv.y < 1.0) ? texture2D(uDepth, bedUv).r * ${MAX_DEPTH.toFixed(1)} : ${MAX_DEPTH.toFixed(1)};
        deep = max(deep + vW.y - (${LEVEL.toFixed(1)}), 0.0);
        float surf = (1.0 - smoothstep(0.0, 0.85, deep)) * (1.0 - alongQuay * (1.0 - smoothstep(2.0, 6.0, off)));
        if (surf > 0.0) foam += surf * lace(p) * (0.55 + 0.45 * sin(deep * 11.0 + uTime * 1.5 + vn(p * 0.2) * 6.0));

        // Layered ripples riding on the swell
        vec2 slope = layer(p, 37.0, 0.0, 0.9) * 0.07
                   + layer(p, 15.3, 0.73, 0.75) * 0.085 * ruffle
                   + layer(p, 6.1, -0.51, 0.55) * 0.085 * ruffle * (0.3 + 0.7 * near)
                   + layer(p, 2.3, 1.94, 0.36) * 0.07 * ruffle * near;
        slope = slope * mix(lee, 0.7, basin * 0.7) + rings * near + swellSlope;
        vec3 n = normalize(vec3(vN.x / vN.y - slope.x, 1.0, vN.z / vN.y - slope.y));
        float ndv = max(dot(n, V), 0.04);
        float fr = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);

        // What lies below: light bends on entering, loses red first, and lights the bed where it is shallow
        vec3 bed = vec3(0.0), clear = vec3(0.0);
        if (deep < 4.0) {
          vec3 T = refract(-V, n, 0.752);
          float path = deep / max(-T.y, 0.25);
          vec2 hit = p + T.xz * path;
          clear = exp(-path * vec3(1.35, 0.5, 0.62)) * (1.0 - smoothstep(3.0, 4.0, deep));
          vec3 daylight = uSky * 1.15 + uSunColor * 0.3 * uGlint;
          bed = mix(vec3(0.20, 0.17, 0.10), vec3(0.09, 0.14, 0.08), smoothstep(0.35, 0.7, vn(hit * 0.35))) * (0.75 + 0.5 * vn(hit * 1.9)) * daylight;
          if (deep < 2.0) bed += uSunColor * caustic(hit) * 0.16 * uGlint * exp(-deep * 1.4) * (1.0 - smoothstep(60.0, 190.0, vD));
        }
        float green = smoothstep(0.3, 0.75, vn(p * 0.011 + 7.0) * 0.6 + vn(p * 0.034) * 0.4);
        vec3 body = mix(uShallow, uDeep, clamp(1.0 - exp(-deep * 0.5) - green * 0.22, 0.0, 1.0));
        // Sunlight passing through the thin tops of waves
        body += uShallow * (clamp(vW.y - (${LEVEL.toFixed(1)}), 0.0, 0.3) * 1.3 + max(dot(n.xz, uSunDir.xz), 0.0) * 0.25) * near;
        float lift = basin > 0.0 ? clamp(simHeight(su) * 9.0, -1.0, 1.0) * basin : 0.0;
        lift *= 0.3 + 0.7 * exp(-solidAt * 0.7);
        body *= 1.0 + lift * 0.16;
        body += uShallow * max(lift, 0.0) * 0.2;
        vec3 col = mix(body, bed, clear * 0.85);

        // Sky, then the port itself where it stands in the way of the sky
        vec3 sky = uSky;
        if (uHasSky > 0.5) {
          vec3 R = reflect(-V, n); R.y = abs(R.y);
          vec2 uv = vec2((atan(R.z, R.x) + uTurn) * 0.1591549 + 0.5, asin(clamp(R.y, 0.0, 1.0)) * 0.3183099 + 0.5);
          vec3 photo = mix(textureLod(uDaySky, uv, 0.0).rgb, textureLod(uNightSky, uv, 0.0).rgb, uMix);
          float l = dot(min(photo, vec3(4.0)), vec3(0.2126, 0.7152, 0.0722));
          sky = mix(uSky * (0.55 + l * 0.9), min(photo, vec3(2.0)), 0.25 * (1.0 - 0.8 * uMix));
        }
        vec3 seen = sky;
        float solid = 0.0;
        if (uPlanar > 0.5) {
          vec4 m = uMirrorMatrix * vec4(p.x, ${LEVEL.toFixed(1)}, p.y, 1.0);
          if (m.w > 0.0) {
            vec2 uv = m.xy / m.w + n.xz * vec2(0.065, 0.11) / (1.0 + vD * 0.006);
            // Ripples smear reflections up and down far more than sideways
            float smear = 0.0025 + 0.006 * ruffle * lee;
            float blur = clamp(ruffle * lee * 0.55 - 0.2, 0.0, 0.9);
            vec4 s = texture2D(uMirror, uv, blur) * 0.4
                   + (texture2D(uMirror, uv + vec2(0.0, smear), blur) + texture2D(uMirror, uv - vec2(0.0, smear), blur)) * 0.2
                   + (texture2D(uMirror, uv + vec2(0.0, smear * 2.2), blur + 0.5) + texture2D(uMirror, uv - vec2(0.0, smear * 2.2), blur + 0.5)) * 0.1;
            float inFrame = smoothstep(0.0, 0.03, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
            solid = s.a * inFrame;
            seen = sky * (1.0 - solid) + s.rgb * inFrame;
          }
        }
        // Dark hulls and lit cranes stay readable at the steep angles the camera flies at
        col = mix(col, seen, clamp(fr * 1.5 + solid * 0.2, 0.0, 0.92));
        col *= contact;

        // Sun on wet facets: a physically based highlight that widens with wind and distance
        vec3 H = normalize(V + uSunDir);
        float rough = 0.075 + 0.05 * ruffle * lee + 0.18 * (1.0 - near);
        // Where the surface turns faster than the pixels can follow, widen the highlight instead of letting it sparkle
        vec3 dnx = dFdx(n), dny = dFdy(n);
        float turning = min(0.5 * (dot(dnx, dnx) + dot(dny, dny)), 0.16);
        float a2 = min(1.0, rough * rough * rough * rough + turning), nh = max(dot(n, H), 0.0);
        float den = nh * nh * (a2 - 1.0) + 1.0;
        float fh = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
        float spec = a2 / (3.14159 * den * den) * fh / (4.0 * max(ndv, 0.2)) * max(dot(n, uSunDir), 0.0);
        col += uSunColor * min(spec, 2.5) * uGlint * contact;

        // Foam is white: it takes the brightness of the light more than its colour, and dims after dark
        vec3 sunWhite = mix(vec3(dot(uSunColor, vec3(0.2126, 0.7152, 0.0722))), uSunColor, 0.3);
        vec3 foamLight = (uSky * 0.72 + sunWhite * 0.42 * uGlint) * contact * mix(0.5, 1.0, smoothstep(0.7, 1.0, uGlint));
        col = mix(col, foamLight, clamp(foam, 0.0, 0.85) * (1.0 - smoothstep(180.0, 420.0, vD)));
        gl_FragColor = vec4(mix(col, uFog, smoothstep(uFogNear, uFogFar, vD)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(seaGrid(lite ? 2.4 : 1.4, quality === 2 ? 0.6 : quality === 1 ? 0.9 : 0), material);
  mesh.position.set(0, LEVEL, 0);
  mesh.frustumCulled = false;
  const dispose = () => { ripples.dispose(); depth.dispose(); noise.dispose(); mirror?.target.dispose(); sim?.dispose(); };
  return { mesh, uniforms, reflect, mirror, sim, dispose };
}

/** Flat grid from the quay to the horizon: evenly fine around the port and ships, then ever coarser. */
function seaGrid(step: number, fine: number) {
  const axis = (lo: number, hi: number, min: number, max: number, from: number, to: number) => {
    const out = [lo];
    for (let v = lo; v < hi;) out.push((v = Math.min(hi, v + (fine && v >= from && v < to ? fine : step))));
    for (let v = hi, s = step; v < max;) out.push((v = Math.min(max, v + (s *= 1.3))));
    for (let v = lo, s = step; v > min;) out.unshift((v = Math.max(min, v - (s *= 1.3))));
    return out;
  };
  const xs = axis(-190, 190, -1100, 1100, -40, 40), zs = axis(-30, 250, -30, 1470, 17, 40);
  const position = new Float32Array(xs.length * zs.length * 3), index: number[] = [];
  zs.forEach((z, j) => xs.forEach((x, i) => position.set([x, 0, z], (j * xs.length + i) * 3)));
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
    const a = j * xs.length + i, b = a + xs.length;
    index.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setIndex(index);
  return g;
}
