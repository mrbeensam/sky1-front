import * as THREE from 'three';

export type Hull = { x: number; z: number; len: number; beam: number; wake: number };

/** Sea surface with layered ripples, sky reflection, hull shading, wakes and faint chart-style depth lines. */
export function ocean(hulls: Hull[]) {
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
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 vW; varying float vD;
      void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vec4 v = viewMatrix * w; vD = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `
      #define N ${hulls.length}
      varying vec3 vW; varying float vD;
      uniform float uTime, uGlint, uFogNear, uFogFar; uniform vec3 uDeep, uShallow, uSky, uSunColor, uSunDir, uFog;
      uniform vec4 uHull[N]; uniform float uWake[N];
      float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      float wave(vec2 p){ float t = uTime;
        return vn(p*0.22 + vec2(t*0.10, t*0.06))*1.3 + vn(p*0.55 + vec2(-t*0.16, t*0.13))*0.62 + vn(p*1.5 + vec2(t*0.32, -t*0.22))*0.22; }
      void main(){
        vec2 p = vW.xz; float e = 0.22;
        float near = 1.0 - smoothstep(60.0, 330.0, vD);
        float w0 = wave(p), wx = wave(p + vec2(e,0)), wz = wave(p + vec2(0,e));
        vec3 n = normalize(vec3(-(wx-w0)/e * 0.42 * (0.25+near), 1.0, -(wz-w0)/e * 0.42 * (0.25+near)));
        vec3 V = normalize(cameraPosition - vW);
        float shore = p.y - 18.0 + (vn(p*0.03) - 0.5) * 26.0;
        vec3 col = mix(uShallow, uDeep, smoothstep(-6.0, 78.0, shore));
        col *= 0.86 + 0.24 * w0 / 1.4;
        float iso = shore / 13.0; float iw = fwidth(iso);
        float line = 1.0 - smoothstep(iw*0.6, iw*1.6, abs(fract(iso-0.5)-0.5));
        col += uShallow * line * 0.42 * smoothstep(150.0, 20.0, shore) * smoothstep(-2.0, 6.0, shore) * (1.0 - smoothstep(0.2,0.5,iw));
        float fr = 0.04 + 0.96 * pow(1.0 - max(dot(n, V), 0.0), 4.5);
        col = mix(col, uSky, fr * 0.72);
        float sp = pow(max(dot(reflect(-uSunDir, n), V), 0.0), 130.0);
        col += uSunColor * sp * uGlint;
        float foam = 0.0, shade = 1.0;
        for (int i = 0; i < N; i++) {
          vec2 q = p - uHull[i].xy; float L = uHull[i].z * 0.5, B = uHull[i].w * 0.5;
          float taper = 1.0 - 0.95 * pow(clamp((q.x/L - 0.3)/0.7, 0.0, 1.0), 1.8);
          vec2 d = vec2(max(abs(q.x) - L*0.97, 0.0), max(abs(q.y) - B*taper, 0.0));
          float dist = length(d);
          shade *= 1.0 - 0.6 * exp(-dist * 0.55);
          float br = vn(q*2.1 + vec2(uTime*1.6*uWake[i], uTime*0.4));
          foam += exp(-dist*3.0) * smoothstep(0.35, 0.8, br) * (0.25 + 0.6*uWake[i]);
          float back = -(q.x + L*0.9);
          float trail = smoothstep(0.0, 3.0, back) * exp(-back*0.016) * uWake[i];
          foam += trail * exp(-pow(abs(q.y)/(B*0.6 + back*0.03), 2.0)) * smoothstep(0.3, 0.8, br) * 0.85;
          float fwd = L*0.86 - q.x;
          float arm = abs(abs(q.y) - fwd*0.27 - 0.3);
          foam += uWake[i] * step(0.0, fwd) * exp(-arm*(1.5/(1.0+fwd*0.03))) * exp(-fwd*0.024) * smoothstep(0.38, 0.8, br) * 0.8;
        }
        col = col * shade + vec3(0.88,0.95,0.96) * clamp(foam, 0.0, 1.0) * (0.4 + 0.6*uGlint) * 0.75;
        gl_FragColor = vec4(mix(col, uFog, smoothstep(uFogNear, uFogFar, vD)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2200, 1500).rotateX(-Math.PI / 2), material);
  mesh.position.set(0, -1, 720);
  return { mesh, uniforms };
}
