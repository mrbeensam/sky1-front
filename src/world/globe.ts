import * as THREE from 'three';
import { C } from './kit';
import { ports, routes } from '../content';

/** Simplified coastlines as lon,lat pairs, drawn by hand for this project. */
const LAND: number[][] = [
  // Europe and Asia
  [-9,43,-9,37,-6,36,0,38,3,42,8,44,12,42,16,38,18,40,13,45,19,42,21,37,24,38,23,41,27,37,36,36,35,31,34,28,39,21,43,13,52,16,59,22,56,26,51,24,48,30,51,29,57,27,62,25,67,25,70,21,73,19,74,14,77,8,80,13,81,16,87,21,91,22,94,17,97,17,98,9,101,3,104,1,103,5,100,10,101,13,105,9,109,12,106,18,108,22,114,22,120,26,122,31,119,35,122,38,118,39,121,41,126,35,129,36,128,40,135,44,140,49,141,54,136,55,143,59,155,59,157,51,163,57,170,60,179,63,179,69,160,70,140,73,113,74,105,78,80,73,68,69,55,69,44,67,40,65,33,67,41,67,28,71,18,69,12,65,5,61,7,58,11,59,14,56,17,60,18,63,24,66,21,62,30,60,22,58,20,55,11,54,8,57,8,54,4,52,-2,49,-5,48,-1,46,-2,43],
  // Africa
  [-6,36,-10,31,-17,21,-17,14,-13,9,-8,4,5,6,9,4,9,-1,13,-6,12,-16,15,-27,18,-34,26,-34,32,-29,35,-23,41,-15,39,-6,44,2,51,11,43,11,37,21,33,28,33,31,20,31,18,30,11,33,10,37],
  // Madagascar, Britain, Ireland, Iceland
  [44,-25,43,-17,49,-12,50,-16,47,-25], [-5,50,1,51,2,53,-2,56,-2,58,-5,58,-5,55,-3,54,-5,52], [-10,52,-6,52,-6,55,-9,55], [-22,64,-14,65,-16,66,-23,66],
  // Sri Lanka, Japan, Taiwan, Philippines
  [80,6,82,7,81,9,80,9], [130,31,136,34,141,36,142,40,145,43,142,45,140,42,140,39,136,36,131,34], [120,22,122,25,121,25], [120,14,124,13,126,7,122,7,122,11], [120,18,122,18,122,14,120,14],
  // Indonesia, New Guinea
  [95,5,104,-2,106,-6,102,-4,97,2], [105,-7,114,-8,114,-7,106,-6], [109,1,117,7,119,1,116,-4,110,-3], [119,1,125,1,121,-1,123,-5,120,-5], [131,-1,141,-3,147,-6,150,-10,143,-8,138,-8],
  // Australia, Tasmania, New Zealand
  [114,-22,122,-17,130,-12,136,-12,140,-17,142,-11,146,-19,153,-26,150,-37,140,-38,131,-32,115,-34], [145,-41,148,-41,147,-43], [173,-35,178,-38,175,-41,167,-46,172,-41],
  // Americas and Greenland
  [-168,66,-156,71,-125,70,-95,69,-82,69,-81,63,-94,59,-82,52,-78,62,-65,59,-56,52,-66,45,-70,42,-76,35,-81,31,-80,25,-84,30,-97,28,-97,21,-88,21,-83,10,-78,9,-86,12,-105,20,-114,31,-124,40,-124,48,-133,56,-150,60,-165,55,-162,60],
  [-78,8,-72,12,-60,8,-50,0,-35,-6,-39,-17,-48,-27,-57,-37,-65,-42,-69,-52,-74,-52,-73,-38,-70,-18,-81,-6,-80,1], [-55,60,-43,60,-22,70,-20,80,-60,82,-68,76,-54,70],
];
const SEAS: number[][] = [[28,41,33,42,41,41,38,44,38,47,31,46], [47,45,53,46,53,41,54,37,49,38]];

const inside = (x: number, y: number, p: number[]) => {
  let r = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) r = !r;
  }
  return r;
};

export const R = 30;
const vec = (lat: number, lon: number, r = R) => {
  const a = (lat * Math.PI) / 180, o = (lon * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(a) * Math.sin(o) * r, Math.sin(a) * r, Math.cos(a) * Math.cos(o) * r);
};

export function globe(lite: boolean) {
  const group = new THREE.Group();
  const spin = new THREE.Group();
  group.add(spin);

  const sea = new THREE.MeshStandardMaterial({ color: '#0c3a50', roughness: 0.92, metalness: 0 });
  spin.add(new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), sea));

  // Graticule
  const lines: number[] = [];
  const arc = (f: (t: number) => THREE.Vector3) => { for (let i = 0; i < 90; i++) lines.push(...f(i / 90).toArray(), ...f((i + 1) / 90).toArray()); };
  for (let lat = -60; lat <= 60; lat += 20) arc(t => vec(lat, t * 360, R + 0.03));
  for (let lon = 0; lon < 360; lon += 20) arc(t => vec(-80 + t * 160, lon, R + 0.03));
  const lg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  spin.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.16 })));

  // Land as a field of small plates
  const step = lite ? 1.9 : 1.35;
  const spots: THREE.Matrix4[] = [];
  const z = new THREE.Vector3(0, 0, 1);
  for (let lat = -56; lat < 80; lat += step) {
    const dl = step / Math.cos((lat * Math.PI) / 180);
    for (let lon = -180; lon < 180; lon += dl) {
      if (!LAND.some(p => inside(lon, lat, p)) || SEAS.some(p => inside(lon, lat, p))) continue;
      const v = vec(lat, lon, R + 0.06);
      spots.push(new THREE.Matrix4().compose(v, new THREE.Quaternion().setFromUnitVectors(z, v.clone().normalize()), new THREE.Vector3(1, 1, 1)));
    }
  }
  const land = new THREE.InstancedMesh(new THREE.CircleGeometry(step * 0.21, lite ? 8 : 14), new THREE.MeshBasicMaterial({ color: '#8fc3c9' }), spots.length);
  spots.forEach((m, i) => land.setMatrixAt(i, m));
  spin.add(land);

  // Atmosphere rim
  const rim = new THREE.Mesh(new THREE.SphereGeometry(R * 1.13, 64, 48), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false,
    uniforms: { c: { value: new THREE.Color(C.cyan) }, a: { value: 0.5 } },
    vertexShader: 'varying vec3 n; varying vec3 v; void main(){ vec4 p = modelViewMatrix*vec4(position,1.); n = normalize(normalMatrix*normal); v = normalize(-p.xyz); gl_Position = projectionMatrix*p; }',
    fragmentShader: 'varying vec3 n; varying vec3 v; uniform vec3 c; uniform float a; void main(){ float f = pow(clamp(-dot(n,v)*2.1, 0., 1.), 2.6); gl_FragColor = vec4(c, f*a);\n#include <colorspace_fragment>\n}',
  }));
  group.add(rim);

  // Ports
  const positions = ports.map(p => vec(p.lat, p.lon, R + 0.12));
  const pins = ports.map((p, i) => {
    const g = new THREE.Group();
    const color = p.origin ? C.orange : C.gold;
    const dot = new THREE.Mesh(new THREE.CircleGeometry(p.origin ? 0.4 : 0.32, 20), new THREE.MeshBasicMaterial({ color }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.58, 28), new THREE.MeshBasicMaterial({ color, transparent: true }));
    g.add(dot, ring);
    g.position.copy(positions[i]);
    g.quaternion.setFromUnitVectors(z, positions[i].clone().normalize());
    spin.add(g);
    return { g, ring };
  });

  // Routes
  const lanes = routes.map(([a, b], i) => {
    const A = positions[a], B = positions[b];
    const lift = 1 + A.distanceTo(B) * 0.011;
    const pts = Array.from({ length: 41 }, (_, k) => {
      const t = k / 40;
      return A.clone().lerp(B, t).setLength(R + 0.14 + Math.sin(t * Math.PI) * lift * 2.4);
    });
    const curve = new THREE.CatmullRomCurve3(pts);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { t: { value: 0 }, on: { value: 1 }, draw: { value: 0 }, c: { value: new THREE.Color(C.gold) } },
      vertexShader: 'varying float u; void main(){ u = uv.x; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying float u; uniform float t,on,draw; uniform vec3 c;
        void main(){ if (u > draw) discard; float h = fract(u - t); float pulse = smoothstep(0.82, 1.0, h);
        gl_FragColor = vec4(mix(c, vec3(1.), pulse*.75), (0.62 + pulse*.38) * on);
        #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.1, 6), mat);
    spin.add(mesh);
    return { mat, i, a, b };
  });

  const drag = { yaw: 0, pitch: 0, vy: 0, held: false, moved: 0 };
  return {
    group, spin, positions, drag, sea, land, rim,
    update(t: number, dt: number, reveal: number, focus: number | null) {
      // Coasting is in radians per second, so it feels the same at any refresh rate
      if (!drag.held && Math.abs(drag.vy) > 0.005) { drag.yaw += drag.vy * dt; drag.vy *= Math.pow(0.03, dt); }
      spin.rotation.set(0.44 + drag.pitch, -1.12 + drag.yaw + Math.sin(t * 0.12) * 0.05 + (1 - reveal) * -0.9, 0);
      pins.forEach(({ ring, g }, i) => {
        const p = (t * 0.45 + i * 0.17) % 1;
        ring.scale.setScalar(1 + p * 1.5);
        (ring.material as THREE.MeshBasicMaterial).opacity = 1 - p;
        const k = focus === i ? 1.7 : 1;
        g.scale.setScalar(THREE.MathUtils.lerp(g.scale.x, k, 1 - Math.pow(0.001, dt)));
      });
      for (const l of lanes) {
        l.mat.uniforms.t.value = (t * 0.16 + l.i * 0.13) % 1;
        l.mat.uniforms.draw.value = Math.min(1, Math.max(0, reveal * 1.9 - 0.7 - l.i * 0.03));
        const on = focus === null || focus === l.a || focus === l.b ? 1 : 0.14;
        l.mat.uniforms.on.value += (on - l.mat.uniforms.on.value) * (1 - Math.pow(0.002, dt));
      }
    },
  };
}
