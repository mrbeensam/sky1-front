import * as THREE from 'three';
import { scenes, type SceneId } from '../content';
import { C, Kit, at, clamp01, lerp, mats, rng, smooth, smoother } from './kit';
import { globe } from './globe';
import type { Journey } from './journey';
import { airTerminal, city, customs, lamp, palm, portOffice, tree, warehouse } from './models/buildings';
import { ContainerField, initContainers, reefers } from './models/containers';
import { railGantry, stsCrane } from './models/cranes';
import { ship, tug } from './models/ship';
import { aircraft, cargoLoader, locomotive, person, uld, wagon } from './models/vehicles';
import { ocean } from './ocean';
import { Fleet, ROADS, roadMesh, roadSamples } from './roads';
import { GLOBE_Y, HITBOXES, MARKERS, SHOTS } from './shots';
import { clearance, groundMaterial, height, terrain } from './terrain';
import { cloud, lettering, softDot } from './textures';

const index = Object.fromEntries(scenes.map((s, i) => [s.id, i])) as Record<SceneId, number>;
const DEG = Math.PI / 180;
const FOV = 28;
/** Canvas pixels to draw, in millions: the least and most while travelling, and the most at rest. */
const BUDGET = { full: { least: 1.7, move: 6, hold: 8.3 }, lite: { least: 0.35, move: 0.9, hold: 1.4 } };

/** Lighting for the two ends of the day/night control. */
const LIGHT = {
  day: { bg: '#c9d9e1', top: '#7fa9bd', sun: '#fff0d8', sunI: 3.1, sky: '#e4f2f8', ground: '#6f8893', hemi: 1.25, glow: '#55697a', deep: '#1f6f88', shallow: '#52a9b0', glint: 1, env: 0.5 },
  night: { bg: '#0c2a3d', top: '#04121f', sun: '#ffc58a', sunI: 1.75, sky: '#6fb0cc', ground: '#0d2a3b', hemi: 1.05, glow: '#ffffff', deep: '#0a3148', shallow: '#0f6474', glint: 0.7, env: 0.32 },
};

type Pose = { x: number; y: number; z: number; az: number; el: number; d: number; sx: number; /** 0 on the ground, 1 at the globe */ g: number };

export type WorldOptions = { lite: boolean; reduced: boolean; night: boolean };

export class World {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 4, 1400);
  private land = new THREE.Group();
  private sky = new THREE.Group();
  private sun = new THREE.DirectionalLight();
  private hemi = new THREE.HemisphereLight();
  private fog = new THREE.Fog(0, 100, 500);
  private dome!: THREE.ShaderMaterial;
  private sea!: ReturnType<typeof ocean>;
  private orb!: ReturnType<typeof globe>;
  private house!: ReturnType<typeof warehouse>;
  private fleet!: Fleet;
  private animated: ((t: number) => void)[] = [];
  private links: { mat: THREE.ShaderMaterial }[] = [];
  private lampMat!: THREE.PointsMaterial;
  private poolMat!: THREE.MeshBasicMaterial;
  private cloudMat!: THREE.MeshBasicMaterial;
  private hits: { go: string; box: THREE.Box3 }[];
  private night: number;
  private nightTarget: number;
  private time = 20;
  private pose: Pose | null = null;
  private flight: { from: Pose; t: number } | null = null;
  private mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  private size = { w: 1, h: 1 };
  /** Part of the window being drawn. Smaller than the window only while the visitor is pinch-zoomed in. */
  private view = { x: 0, y: 0, w: 1, h: 1, zoom: 1 };
  /** Pixel density in use now, and the share of full sharpness this device keeps up with. */
  private dpr = 1;
  private native = 1;
  private tier = { move: 1, hold: 1 };
  private drops = { move: 0, hold: 0 };
  private rest = 0;
  private slow = 0;
  private frames = 0;
  private clean = 0;
  private tick = 0;
  portFocus: number | null = null;
  markers = new Map<string, HTMLElement>();
  portLabels: (HTMLElement | null)[] = [];

  private opt: WorldOptions;

  constructor(canvas: HTMLCanvasElement, opt: WorldOptions) {
    this.opt = opt;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.night = this.nightTarget = opt.night ? 1 : 0;
    this.renderer.shadowMap.autoUpdate = false;
    this.hits = HITBOXES.map(h => ({ go: h.go, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...h.c), new THREE.Vector3(...h.s)) }));
    this.scene.fog = this.fog;
    this.scene.add(this.land, this.sky, this.sun, this.sun.target, this.hemi);
    this.resize();
  }

  /** Builds in steps, yielding between them so progress is real and the page stays responsive. */
  async build(onProgress: (done: number, total: number) => void) {
    const steps = [
      () => this.buildSky(),
      () => this.buildGround(),
      () => this.buildPort(),
      () => this.buildRail(),
      () => this.buildAirport(),
      () => this.buildInland(),
      () => this.buildTraffic(),
      () => this.buildPlanting(),
      () => this.buildGlobe(),
      async () => { this.applyLight(); await this.renderer.compileAsync(this.scene, this.camera); },
      () => this.warmUp(),
    ];
    for (let i = 0; i < steps.length; i++) {
      await steps[i]();
      onProgress(i + 1, steps.length);
      await new Promise(r => setTimeout(r));
    }
  }

  /** Uploads every texture and buffer behind the loading screen, so the first scroll never stalls. */
  private warmUp() {
    const culled: THREE.Object3D[] = [];
    this.scene.traverse(o => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    this.camera.position.set(0, 160, 260);
    this.camera.lookAt(0, 0, -40);
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
    for (const o of culled) o.frustumCulled = true;
  }

  private buildSky() {
    this.dome = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 p; void main(){ p = position; vec4 v = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position = v.xyww; }',
      fragmentShader: 'varying vec3 p; uniform vec3 a,b; void main(){ float h = normalize(p).y; gl_FragColor = vec4(mix(a,b,smoothstep(0.02,0.6,h)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), this.dome);
    dome.frustumCulled = false;
    dome.renderOrder = -1;
    this.scene.add(dome);

    // Soft studio-style reflections for metal and paint
    const env = new THREE.Scene();
    const g = new THREE.SphereGeometry(10, 24, 16);
    const col = new Float32Array(g.attributes.position.count * 3);
    const lo = new THREE.Color('#2a4452'), hi = new THREE.Color('#dff0f6'), warm = new THREE.Color('#ffd7a0'), c = new THREE.Color();
    for (let i = 0; i < col.length / 3; i++) {
      const y = g.attributes.position.getY(i) / 10, x = g.attributes.position.getX(i) / 10;
      c.copy(lo).lerp(hi, smooth(-0.15, 0.7, y)).lerp(warm, smooth(0.5, 1, x) * 0.7).toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    env.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(env, 0.04).texture;
    pm.dispose();

    const s = this.sun.shadow;
    this.sun.castShadow = true;
    s.mapSize.setScalar(this.opt.lite ? 1024 : 4096);
    s.bias = -0.0006;
    s.normalBias = 0.04;
    s.camera.near = 10;
    s.camera.far = 420;

    // Cloud deck crossed on the way up to the globe
    this.cloudMat = new THREE.MeshBasicMaterial({ map: cloud(), transparent: true, depthWrite: false, fog: false });
    const r = rng(4);
    for (let i = 0; i < (this.opt.lite ? 18 : 40); i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(150, 75), this.cloudMat);
      m.position.set((r() - 0.5) * 420, 210 + r() * 300, (r() - 0.5) * 300 - 40);
      m.rotation.x = -0.75;
      m.scale.setScalar(0.3 + r() * 0.5);
      this.sky.add(m);
    }
  }

  private buildGround() {
    this.land.add(terrain(this.opt.lite), roadMesh());
    this.sea = ocean([
      { x: -2, z: 22, len: 42, beam: 6.6, wake: 0 },
      { x: 72, z: 172, len: 42, beam: 6.6, wake: 1 },
      { x: -128, z: 78, len: 42, beam: 6.6, wake: 0.5 },
    ]);
    this.land.add(this.sea.mesh);
    const k = new Kit();
    // Quay with fenders and bollards
    k.box(124, 6, 48, 0, -6, -6, '#7d8e99');
    k.box(124, 0.1, 0.5, 0, 0, 17.7, C.gold);
    for (let i = 0; i < 40; i++) {
      k.box(0.5, 1, 0.24, -60 + i * 3.08, -1, 18.1, C.rubber);
      if (i % 2) k.cyl(0.13, 0.17, 0.3, -60 + i * 3.08, 0.15, 17.1, C.graphite, 'y', 8);
    }
    for (const z of [12.2, 17]) for (const d of [-0.12, 0.12]) k.box(122, 0.03, 0.05, 0, 0, z + d, C.steel, { m: 'metal' });
    // Runway, taxiway, apron
    k.box(133, 0.5, 67, 129, -0.5, -50, '#6a7c87');
    k.box(131, 0.02, 7.4, 129, 0, -24, '#2c3c47');
    k.box(131, 0.02, 3.4, 129, 0, -34, '#3b4d59');
    for (let i = 0; i < 26; i++) k.box(2.4, 0.02, 0.22, 68 + i * 4.8, 0.015, -24, C.pearl);
    for (const x of [66, 192]) for (let i = 0; i < 8; i++) k.box(3, 0.02, 0.4, x, 0.015, -26.8 + i * 0.8, C.pearl);
    for (const x of [104, 121, 138]) { k.box(0.14, 0.02, 24, x, 0.01, -47, C.gold); k.box(5, 0.02, 0.14, x, 0.01, -62, C.gold); }
    k.box(131, 0.02, 0.14, 129, 0.022, -34, C.gold);
    // Rail and warehouse yards
    k.box(143, 0.5, 28, -133.7, -0.5, -20, '#54656f');
    k.box(66, 0.5, 34, 0, -0.5, -112, '#7a8b96');
    for (let i = 0; i < 11; i++) k.box(0.07, 0.02, 7, -18 + i * 3.1, 0, -105, C.pearl);
    const ground = k.build(false);
    const concrete = groundMaterial();
    for (const m of ground.children as THREE.Mesh[]) if (m.material === mats.paint) m.material = concrete;
    this.land.add(ground);
  }

  private buildPort() {
    initContainers();
    const berth = ship(7, 4);
    berth.position.set(-2, -1, 22);
    const under = ship(21);
    under.position.set(72, -1, 172);
    const far = ship(33);
    far.position.set(-128, -1, 78);
    this.land.add(berth, under, far);
    this.animated.push(t => {
      berth.position.y = -1 + Math.sin(t * 0.5) * 0.05;
      berth.rotation.x = Math.sin(t * 0.37) * 0.003;
      under.position.y = -1 + Math.sin(t * 0.62) * 0.14;
      under.rotation.set(Math.sin(t * 0.5) * 0.013, 0, Math.sin(t * 0.43) * 0.007);
    });
    const boat = tug();
    this.land.add(boat);
    this.animated.push(t => {
      const a = t * 0.045;
      boat.position.set(14 + Math.cos(a) * 34, -0.95 + Math.sin(t) * 0.05, 40 + Math.sin(a) * 7);
      boat.rotation.y = Math.atan2(-Math.cos(a) * 7, -Math.sin(a) * 34);
    });

    // x, livery, phase, how far the box is lowered over the ship
    [[-19.4, 1, 0, 2.9], [1.3, 0, 7, 5.4], [11.4, 2, 13, 2.9]].forEach(([x, livery, phase, drop]) => {
      const c = stsCrane(livery, phase, drop);
      c.group.position.set(x, 0, 14.6);
      this.land.add(c.group);
      this.animated.push(c.update);
    });

    const yard = new ContainerField(3);
    for (const x of [-56, -34]) for (const z of [-19, -11, -3]) yard.block(x, z, 6, 7, 5);
    for (const x of [9]) for (const z of [-19, -11, -3]) yard.block(x, z, 6, 7, 5);
    yard.block(33, -11, 6, 7, 4);
    yard.block(33, -3, 6, 7, 5);
    this.land.add(yard.build());
    // Refrigerated stack with plug-in gantries
    const rf = new Kit(), cold: THREE.Matrix4[] = [];
    for (let c = 0; c < 4; c++) for (let r = 0; r < 6; r++) for (let t = 0; t < 3; t++) {
      if (t === 2 && (c + r) % 3 === 0) continue;
      const x = -14.5 + c * 3.4, y = t * 0.66, z = -3 + r * 0.8;
      cold.push(at(x, y, z));
      rf.box(0.05, 0.08, 0.08, x + 1.51, y + 0.48, z + 0.16, C.cyan, { m: 'glow' });
    }
    this.land.add(rf.build(), reefers(cold));
    const office = portOffice();
    office.position.set(52, 0, -20);
    this.land.add(office);
  }

  private buildRail() {
    const k = new Kit();
    const tracks = [-25, -22.6, -20.2, -17.8];
    for (const z of tracks) {
      for (const d of [-0.26, 0.26]) k.box(140, 0.06, 0.05, -135, 0.05, z + d, C.silver, { m: 'metal' });
      k.box(0.3, 0.6, 0.9, -64.6, 0, z, C.orange);
    }
    this.land.add(k.build(false));
    const sl = new Kit();
    sl.box(0.2, 0.05, 0.95, 0, 0, 0, '#39474f');
    this.land.add(sl.instances(tracks.flatMap(z => Array.from({ length: 200 }, (_, i) => at(-204.5 + i * 0.7, 0, z))), false));

    const consist = (n: number, loaded: (i: number) => boolean, seed: number) => {
      const g = new THREE.Group();
      g.add(locomotive().build());
      g.add(wagon().instances(Array.from({ length: n }, (_, i) => at(-4.4 - i * 3.9, 0, 0))));
      const f = new ContainerField(seed);
      for (let i = 0; i < n; i++) if (loaded(i)) f.add(at(-4.4 - i * 3.9, 0.47, 0), 0.5);
      g.add(f.build());
      return g;
    };
    const working = consist(11, i => i !== 1 && i !== 4, 41);
    working.position.set(-73.7, 0.1, -22.6);
    const parked = consist(9, i => i % 3 !== 0, 42);
    parked.position.set(-68, 0.1, -25);
    const moving = consist(12, () => true, 43);
    this.land.add(working, parked, moving);
    this.animated.push(t => {
      const p = (t % 64) / 64;
      const e = p < 0.36 ? smoother(p / 0.36) : p < 0.52 ? 1 : p < 0.88 ? 1 - smoother((p - 0.52) / 0.36) : 0;
      moving.position.set(-150 + e * 80, 0.1, -20.2);
    });
    const gantry = railGantry(0);
    gantry.group.position.set(-82, 0, -20);
    this.land.add(gantry.group);
    this.animated.push(gantry.update);
    const f = new ContainerField(55);
    f.block(-104, -11.4, 5, 5, 4);
    f.block(-78, -11.4, 3, 4, 3);
    f.block(-128, -11.4, 6, 5, 4);
    f.block(-100, -32.6, 8, 5, 4);
    this.land.add(f.build());
  }

  private buildAirport() {
    const t = airTerminal();
    t.position.set(120, 0, -77);
    this.land.add(t);
    [104, 121, 138].forEach((x, i) => {
      const p = aircraft(i === 1);
      p.position.set(x, 0, -57);
      p.rotation.y = Math.PI / 2;
      this.land.add(p);
    });
    const l = cargoLoader().build();
    l.position.set(123.2, 0, -60);
    this.land.add(l);
    const boxes = [0, 1].map(() => uld().build());
    this.land.add(...boxes);
    this.animated.push(tm => boxes.forEach((b, i) => {
      // Units ride the loader into the main deck door
      const p = ((tm + i * 6) % 12) / 12;
      b.position.set(126.6 - smooth(0, 0.35, p) * 3.2 - smooth(0.62, 0.95, p) * 2.6, 0.42 + smooth(0.32, 0.58, p) * 0.68, -60);
      b.visible = p > 0.02 && p < 0.96;
    }));
    const dollies = new Kit();
    for (let i = 0; i < 10; i++) {
      const x = 126.6 + (i % 5) * 1.5, z = -66 + Math.floor(i / 5) * 1.8;
      dollies.box(1.2, 0.12, 1, x, 0.14, z, C.graphite);
      dollies.box(0.9, 0.72, 0.8, x, 0.26, z, i % 3 ? C.silver : C.teal);
    }
    this.land.add(dollies.build());

    // One aircraft flies a closed circuit: land, turn, take off. Points are equally spaced in time.
    const path: [number, number, number][] = [
      [380, 46, -24], [310, 31, -24], [246, 16, -24], [192, 3, -24], [156, 0, -24], [128, 0, -24], [106, 0, -24], [90, 0, -24.6], [78, 0, -28], [71, 0, -31], [66.5, 0, -28.5], [68, 0, -25], [74, 0, -24], [86, 0, -24], [106, 0, -24], [136, 0, -24], [178, 1.5, -24], [230, 13, -24], [292, 34, -24], [364, 62, -20], [450, 92, 10], [520, 110, 80], [590, 112, 130], [650, 100, 90], [640, 84, 10], [560, 70, -24], [465, 58, -24],
    ];
    const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)), true, 'centripetal');
    const jet = aircraft();
    this.land.add(jet);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    this.animated.push(tm => {
      const u = (tm / 62) % 1;
      curve.getPoint(u, a);
      curve.getPoint((u + 0.004) % 1, b).sub(a);
      jet.position.copy(a).setY(Math.max(0, a.y));
      jet.rotation.set(0, Math.atan2(-b.z, b.x), a.y > 0.4 ? Math.atan2(b.y, Math.hypot(b.x, b.z)) * 0.6 + 0.05 : 0, 'YZX');
    });
  }

  private buildInland() {
    const gate = customs();
    gate.group.position.set(0, 0, -42);
    this.land.add(gate.group);
    this.animated.push(gate.update);
    this.house = warehouse();
    this.house.group.position.set(0, 0, -118);
    this.land.add(this.house.group);
    this.animated.push(this.house.update);
    const town = city();
    town.position.set(92, 0, -132);
    this.land.add(town);

    // Freight-forwarding overlay: one shipment's path across every mode
    const link = (pts: [number, number, number][], color: string, w = 0.3) => {
      const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal');
      const len = c.getLength();
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { t: { value: 0 }, o: { value: 0 }, n: { value: len / 5 }, c: { value: new THREE.Color(color) } },
        vertexShader: 'varying float u; void main(){ u = uv.x; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying float u; uniform float t,o,n; uniform vec3 c; void main(){ if (u > o*1.2) discard; float d = fract(u*n - t); float s = smoothstep(.0,.12,d)*(1.-smoothstep(.55,.67,d)); gl_FragColor = vec4(c, (0.34 + s*.66)*smoothstep(0.,.25,o));\n#include <colorspace_fragment>\n}',
      });
      const m = new THREE.Mesh(new THREE.TubeGeometry(c, Math.ceil(len / 2), w, 6), mat);
      m.renderOrder = 3;
      this.land.add(m);
      this.links.push({ mat });
    };
    const road = (k: keyof typeof ROADS) => ROADS[k].map(([x, z]) => [x, 1.6, z] as [number, number, number]);
    link(road('portToWarehouse'), C.gold);
    link(road('warehouseToCity'), C.gold);
    link(road('portToRail'), C.cyan);
    link([[-108, 1.2, -20.2], [-150, 1.2, -20.2], [-203, 1.2, -20.2]], C.cyan);
    link(road('portToAirport'), C.gold);
    link([[130, 1, -24], [170, 6, -24], [230, 26, -24], [310, 54, -24]], C.cyan);
    link([[-24, 0, 30], [-60, 0, 46], [-120, 0, 90], [-200, 0, 160]], C.cyan);
  }

  private buildTraffic() {
    const docks = [0, 1, 3, 4, 6, 8].map(i => ({ x: -16.5 + i * 3.1, z: -106.9, ry: -Math.PI / 2 }));
    this.fleet = new Fleet(this.opt.lite, [
      ...docks,
      { x: 1.3, z: 14, ry: 0, loaded: false }, { x: 11.4, z: 14, ry: 0, loaded: false }, { x: -19.4, z: 14, ry: 0, loaded: false },
      { x: -5, z: -36.4, ry: Math.PI / 2 }, { x: -5, z: -30, ry: Math.PI / 2 }, { x: 5.1, z: -47, ry: -Math.PI / 2 }, { x: 5.1, z: -36.5, ry: Math.PI / 2 },
      { x: 72.8, z: -121.2, ry: -Math.PI / 2 }, { x: 76.2, z: -121.2, ry: -Math.PI / 2 }, { x: 83.1, z: -121.2, ry: -Math.PI / 2 },
      { x: -30, z: 6.6, ry: 0 }, { x: 24, z: 6.6, ry: 0 },
    ]);
    this.land.add(this.fleet.group);
    this.animated.push(t => this.fleet.update(t));
  }

  private buildPlanting() {
    const r = rng(12);
    const palms: THREE.Matrix4[] = [], trees: THREE.Matrix4[] = [];
    const want = this.opt.lite ? 420 : 1300;
    for (let i = 0; i < 12000 && palms.length + trees.length < want; i++) {
      const x = (r() - 0.5) * 460, z = 60 - r() * 260;
      const d = clearance(x, z);
      if (d < 2) continue;
      const h = height(x, z, d);
      if (h < -0.5 || h > 15 || (d > 14 && r() > 0.45)) continue;
      const coast = z > -30 && h < 4;
      (coast || r() < 0.12 ? palms : trees).push(at(x, h - 0.05, z, r() * 6.3, 0.75 + r() * 0.75));
    }
    for (let i = 0; i < 9; i++) trees.push(at(96 + (i % 5) * 2.8, 0.16, -122.6 + Math.floor(i / 5) * 3.4, i, 1.1));
    this.land.add(palm().instances(palms), tree().instances(trees));

    const lamps: THREE.Matrix4[] = [];
    roadSamples.forEach(([x, z], i) => { if (i % 6 === 3) lamps.push(at(x, 0, z, 0)); });
    const spots = lamps.map(m => {
      const e = m.elements;
      // Shift lamps to the verge
      const i = roadSamples.findIndex(p => p[0] === e[12] && p[1] === e[14]);
      const n = roadSamples[Math.min(roadSamples.length - 1, i + 1)];
      const dx = n[0] - e[12], dz = n[1] - e[14], l = Math.hypot(dx, dz) || 1;
      const x = e[12] + (dz / l) * 2, z = e[14] - (dx / l) * 2;
      return at(x, 0, z, Math.atan2(-dx, -dz));
    });
    for (let i = 0; i < 9; i++) spots.push(at(-54 + i * 13, 0, -26.6), at(70 + i * 14, 0, -39.4));
    this.land.add(lamp().instances(spots));

    // Light pools and halos
    this.poolMat = new THREE.MeshBasicMaterial({ map: softDot(), color: '#ffb266', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2), this.poolMat, spots.length + 10);
    spots.forEach((m, i) => pools.setMatrixAt(i, at(m.elements[12], 0.07, m.elements[14])));
    [[-19.4, 14], [1.3, 14], [11.4, 14], [-6, -40], [6, -40], [0, -36], [104, -68], [121, -68], [138, -68], [-82, -14]].forEach(([x, z], i) => pools.setMatrixAt(spots.length + i, at(x, 0.12, z, 0, 1.35)));
    this.land.add(pools);
    const glow: number[] = [], tint: number[] = [];
    const add = (x: number, y: number, z: number, c: string) => { glow.push(x, y, z); tint.push(...new THREE.Color(c).toArray()); };
    spots.forEach(m => add(m.elements[12], 3.1, m.elements[14], '#ffc987'));
    for (let i = 0; i < 24; i++) for (const z of [-28.2, -19.8]) add(66 + i * 5.5, 0.15, z, i % 6 ? '#fff0d0' : C.cyan);
    for (const x of [-19.4, 1.3, 11.4]) { add(x, 13.9, 16, C.orange); add(x, 9, 20, '#ffe2b0'); add(x, 9, 13, '#ffe2b0'); }
    for (const x of [-7, -2.4, 2.4, 7]) add(x, 3.5, -40, '#ffd9a0');
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(glow, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    this.lampMat = new THREE.PointsMaterial({ map: softDot(), size: 5, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.land.add(new THREE.Points(g, this.lampMat));

    // Crew
    const people = [[-9, 9], [-8, 8.7], [5, 7.6], [18, 8.6], [40, 7], [126, -62], [127.4, -58], [115, -52], [-10.4, -36], [-11, -35.4], [9.4, -38], [8, -114], [12, -113.4], [-3, -111], [14, -115.6], [80, -121], [98, -118], [100, -119], [-76, -13], [-88, -12.4]];
    const pm = people.map(([x, z], i) => at(x, z < -108 && z > -127 && x < 20 ? 0.12 : 0.05, z, i, 1.15));
    this.land.add(person(C.orange).instances(pm.filter((_, i) => i % 2 === 0)), person(C.gold).instances(pm.filter((_, i) => i % 2 === 1)));

    // Roof lettering on the air cargo terminal
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(12, 1.5), new THREE.MeshStandardMaterial({ map: lettering('Air Freight', C.pearl, 768, 96), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }));
    sign.position.set(120, 4.65, -71.85);
    sign.scale.setScalar(0.36);
    this.land.add(sign);
  }

  private buildGlobe() {
    this.orb = globe(this.opt.lite);
    this.orb.group.position.y = GLOBE_Y;
    this.sky.add(this.orb.group);
  }

  private applyLight() {
    const n = this.night, a = LIGHT.day, b = LIGHT.night;
    const mix = (x: string, y: string, to: THREE.Color) => to.set(x).lerp(new THREE.Color(y), n);
    mix(a.bg, b.bg, this.fog.color);
    this.dome.uniforms.a.value.copy(this.fog.color);
    mix(a.top, b.top, this.dome.uniforms.b.value);
    mix(a.sun, b.sun, this.sun.color);
    this.sun.intensity = lerp(a.sunI, b.sunI, n);
    mix(a.sky, b.sky, this.hemi.color);
    mix(a.ground, b.ground, this.hemi.groundColor);
    this.hemi.intensity = lerp(a.hemi, b.hemi, n);
    this.scene.environmentIntensity = lerp(a.env, b.env, n);
    mix(a.glow, b.glow, mats.glow.color);
    mats.glow.color.multiplyScalar(lerp(1, 1.22, n));
    this.lampMat.opacity = n * 0.85;
    this.poolMat.opacity = n * 0.42;
    this.cloudMat.color.set(n > 0.5 ? '#7fb0c4' : '#ffffff');
    this.cloudMat.opacity = lerp(0.8, 0.42, n);
    const u = this.sea.uniforms;
    mix(a.deep, b.deep, u.uDeep.value);
    mix(a.shallow, b.shallow, u.uShallow.value);
    u.uSky.value.copy(this.dome.uniforms.b.value).lerp(this.fog.color, 0.6);
    u.uSunColor.value.copy(this.sun.color);
    u.uGlint.value = lerp(a.glint, b.glint, n);
    u.uFog.value.copy(this.fog.color);
    mix('#2b7d92', '#11506a', this.orb.sea.color);
    mix('#eaf6f6', '#7fb9c2', (this.orb.land.material as THREE.MeshBasicMaterial).color);
  }

  setNight(v: boolean) { this.nightTarget = v ? 1 : 0; if (this.opt.reduced) this.night = this.nightTarget; }

  setPointer(x: number, y: number) { this.mouse.tx = x; this.mouse.ty = y; }

  spinGlobe(dx: number, dy: number) {
    const d = this.orb.drag;
    d.yaw += dx * 0.005;
    d.vy = dx * 0.0016;
    d.pitch = Math.min(0.5, Math.max(-0.7, d.pitch + dy * 0.004));
  }

  /** Fly straight to wherever the page has just jumped, instead of replaying every scene between. */
  flyFromHere() { if (this.pose && !this.opt.reduced) this.flight = { from: { ...this.pose }, t: 0 }; }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.size = { w, h };
    this.camera.aspect = w / h;
    // Pinch-zoomed: draw just the visible part, at full detail, instead of letting the browser enlarge the picture
    const v = window.visualViewport;
    const zoomed = !!v && v.scale > 1.02 && !this.pinching;
    this.view = zoomed
      ? { x: v.offsetLeft, y: v.offsetTop, w: v.width, h: v.height, zoom: v.scale }
      : { x: 0, y: 0, w, h, zoom: 1 };
    const css = this.renderer.domElement.style;
    css.transform = zoomed ? `translate(${this.view.x}px, ${this.view.y}px)` : '';
    css.width = zoomed ? `${this.view.w}px` : '';
    css.height = zoomed ? `${this.view.h}px` : '';
    this.native = window.devicePixelRatio || 1;
    this.dpr = this.density(this.opt.reduced || this.rest > 0.2 ? 'hold' : 'move');
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.view.w, this.view.h, false);
    this.frames = this.slow = this.clean = 0;
  }

  private pinching = false;

  /** Whole picture while fingers are moving, then the visible part redrawn sharply once they stop. */
  setPinching(on: boolean) {
    this.pinching = on;
    this.resize();
  }

  /** Canvas pixels per CSS pixel. Follows browser zoom, screen density and pinch zoom, within the pixel budget. */
  private density(k: 'move' | 'hold') {
    const b = BUDGET[this.opt.lite ? 'lite' : 'full'];
    const per = (m: number) => Math.sqrt((m * 1e6) / (this.view.w * this.view.h));
    const sharp = this.native * this.view.zoom;
    return Math.min(per(b[k]), Math.max(sharp * this.tier[k], Math.min(sharp, per(b.least))));
  }

  /** Service under the pointer, for direct interaction with ships, aircraft and buildings. */
  pick(px: number, py: number): string | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((px - this.view.x) / this.view.w) * 2 - 1, 1 - ((py - this.view.y) / this.view.h) * 2), this.camera);
    let best: string | null = null, dist = 1e9;
    const p = new THREE.Vector3();
    for (const h of this.hits) if (ray.ray.intersectBox(h.box, p)) {
      const d = p.distanceTo(ray.ray.origin);
      if (d < dist) { dist = d; best = h.go; }
    }
    return best;
  }

  private shot(i: number, local: number): Pose {
    const s = SHOTS[scenes[i].id];
    const drift = this.opt.reduced ? 0 : (local - 0.5) * (s.drift ?? 0);
    return { x: s.t[0], y: s.t[1], z: s.t[2], az: s.az + drift, el: s.el, d: s.d * (this.opt.reduced ? 1 : 1.03 - local * 0.06), sx: s.sx, g: s.t[1] > 200 ? 1 : 0 };
  }

  private blend(a: Pose, b: Pose, t: number): Pose {
    const e = smoother(clamp01(t));
    const travel = Math.hypot(a.x - b.x, a.z - b.z);
    const rise = 1 + Math.sin(Math.PI * e) * Math.min(0.55, travel / 260);
    const da = ((b.az - a.az + 540) % 360) - 180;
    const out: Pose = {
      x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), z: lerp(a.z, b.z, e),
      az: a.az + da * e, el: lerp(a.el, b.el, e),
      d: Math.exp(lerp(Math.log(a.d), Math.log(b.d), e)) * rise, sx: lerp(a.sx, b.sx, e), g: lerp(a.g, b.g, e),
    };
    if (Math.abs(a.g - b.g) > 0.5) {
      // Rise looking straight down so the network shrinks away, then swing round as the globe forms
      const [low, high] = a.g < b.g ? [a, b] : [b, a];
      out.y = lerp(low.y, high.y, smooth(0, 0.72, out.g));
      out.el = lerp(lerp(low.el, 83, smooth(0, 0.3, out.g)), high.el, smooth(0.62, 1, out.g));
    }
    return out;
  }

  render(j: Journey, dt: number) {
    const { reduced } = this.opt;
    if (!reduced) this.time += dt;
    const t = this.time;
    if (this.night !== this.nightTarget) {
      const step = dt / 1.1;
      this.night = this.nightTarget > this.night ? Math.min(1, this.night + step) : Math.max(0, this.night - step);
      this.applyLight();
    }

    // Camera
    const s = reduced ? Math.round(j.s) : j.s;
    const i = Math.min(scenes.length - 1, Math.floor(s)), f = s - i;
    let p = f > 0 ? this.blend(this.shot(i, 1), this.shot(i + 1, 0), f) : this.shot(i, j.local);
    if (this.flight) {
      this.flight.t += dt / 2.1;
      if (this.flight.t >= 1) this.flight = null;
      else p = this.blend(this.flight.from, p, this.flight.t);
    }
    const q = this.pose;
    const still = !!q && !this.flight && Math.abs(q.x - p.x) + Math.abs(q.y - p.y) + Math.abs(q.z - p.z) + Math.abs(q.az - p.az) + Math.abs(q.d - p.d) < 0.004;
    this.rest = still ? this.rest + dt : 0;
    this.pose = p;
    const { w, h } = this.size;
    const aspect = w / h;
    const portrait = smooth(1.15, 0.7, aspect);
    const k = 1 - Math.exp(-dt * 3);
    this.mouse.x += (this.mouse.tx - this.mouse.x) * k;
    this.mouse.y += (this.mouse.ty - this.mouse.y) * k;
    const az = (p.az + this.mouse.x * 2.6) * DEG;
    const el = Math.max(0, p.el - this.mouse.y * 1.6) * DEG;
    const d = p.d * lerp(1, 1.5 + smooth(400, 800, p.y) * 0.65, portrait) * lerp(1, 1.12, smooth(1.7, 1.2, aspect) * (1 - portrait));
    const cam = this.camera;
    cam.position.set(p.x + d * Math.sin(az) * Math.cos(el), p.y + d * Math.sin(el), p.z + d * Math.cos(az) * Math.cos(el));
    cam.lookAt(p.x, p.y, p.z);
    cam.near = Math.max(2, d * 0.12);
    cam.far = d + 900;
    const { view } = this;
    cam.setViewOffset(w, h, view.x - p.sx * w * (1 - portrait), view.y + h * (0.2 + smooth(400, 800, p.y) * 0.07) * portrait, view.w, view.h);

    // World below, globe above
    const alt = cam.position.y;
    this.land.visible = alt < 860;
    this.sky.visible = alt > 230;
    const formed = smooth(0.64, 0.9, p.g);
    this.orb.group.visible = formed > 0;
    this.orb.group.scale.setScalar(Math.max(0.001, formed));
    this.fog.near = d * 1.25;
    this.fog.far = d * 1.7 + 230 + Math.max(0, alt - 220) * 2.4 * (1 - smooth(600, 850, alt));
    if (this.sky.visible) {
      this.orb.update(t, dt, reduced ? 1 : smooth(0.35, 1, 1 - Math.abs(s - index.network)), this.portFocus);
    }

    if (this.land.visible) {
      const u = this.sea.uniforms;
      u.uTime.value = t;
      u.uFogNear.value = this.fog.near;
      u.uFogFar.value = this.fog.far;
      for (const a of this.animated) a(t);
      this.house.setOpen(reduced ? +(i === index.warehousing) : smooth(0.45, 0.98, 1 - Math.abs(s - index.warehousing)) * (this.flight ? smooth(0.4, 1, this.flight.t) : 1));
      const show = smooth(0.5, 1, 1 - Math.abs(s - index.forwarding));
      for (const l of this.links) { l.mat.uniforms.o.value = show; l.mat.uniforms.t.value = t * 0.7; }

      const sunDir = new THREE.Vector3(lerp(0.72, 0.82, this.night), lerp(0.86, 0.6, this.night), lerp(0.18, 0.12, this.night)).normalize();
      this.sea.uniforms.uSunDir.value.copy(sunDir);
      const ext = Math.min(125, Math.max(24, d * 0.52));
      const cs = this.sun.shadow.camera;
      if (Math.abs(cs.right - ext) > ext * 0.02) { cs.left = cs.bottom = -ext; cs.right = cs.top = ext; cs.updateProjectionMatrix(); }
      // Move the shadow in whole texels, so its edges hold still while the camera travels
      const texel = (ext * 2) / this.sun.shadow.mapSize.x;
      const right = new THREE.Vector3(0, 1, 0).cross(sunDir).normalize(), over = sunDir.clone().cross(right);
      const aim = this.sun.target.position.set(p.x, 0, p.z - ext * 0.12);
      const u1 = aim.dot(right), v1 = aim.dot(over);
      aim.addScaledVector(right, Math.round(u1 / texel) * texel - u1).addScaledVector(over, Math.round(v1 / texel) * texel - v1);
      this.sun.position.copy(this.sun.target.position).addScaledVector(sunDir, 200);
    } else {
      this.sun.target.position.set(0, p.y, 0);
      this.sun.position.set(120, p.y + 90, 110);
    }
    // Shadows refresh every other frame, which frees time for a sharper picture
    if (reduced || this.sun.castShadow !== this.land.visible || ++this.tick % 2) this.renderer.shadowMap.needsUpdate = true;
    this.sun.castShadow = this.land.visible;
    this.setDensity();

    this.placeMarkers(j, s);
    this.renderer.render(this.scene, cam);
    this.adapt(dt);
  }

  private v = new THREE.Vector3();

  private placeMarkers(j: Journey, s: number) {
    const { view } = this, { w, h } = this.size;
    const id = scenes[j.active].id;
    const settled = Math.abs(s - j.active) < 0.12 && !this.flight;
    for (const m of MARKERS) {
      const el = this.markers.get(m.key);
      if (!el) continue;
      let on = settled && m.scene === id;
      if (on) {
        this.v.set(...m.at).project(this.camera);
        const x = view.x + (this.v.x * 0.5 + 0.5) * view.w, y = view.y + (0.5 - this.v.y * 0.5) * view.h;
        // Never sit on top of the text panel
        const s = SHOTS[id].sx, tall = w <= 860 || w <= h;
        const clear = tall ? y < h * 0.46 : s > 0 ? x > w * (id === 'home' ? 0.41 : 0.42) : x < w * 0.58;
        on = clear && x > 24 && x < w - 110 && y > 104 && y < h - 40;
        el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      }
      el.toggleAttribute('data-on', on);
    }
    const globeOn = settled && id === 'network';
    const c = this.v.clone();
    this.portLabels.forEach((el, i) => {
      if (!el) return;
      let on = globeOn;
      if (on) {
        this.v.copy(this.orb.positions[i]);
        this.orb.spin.localToWorld(this.v);
        c.copy(this.v).setY(this.v.y - GLOBE_Y).normalize();
        on = c.dot(new THREE.Vector3().copy(this.camera.position).setY(this.camera.position.y - GLOBE_Y).normalize()) > 0.28;
        this.v.project(this.camera);
        const x = view.x + (this.v.x * 0.5 + 0.5) * view.w, y = view.y + (0.5 - this.v.y * 0.5) * view.h;
        el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
        if (w <= 860 || w <= h) on = on && y < h * 0.4 && x > 10 && x < w - 70;
      }
      el.toggleAttribute('data-on', on);
      el.toggleAttribute('data-focus', this.portFocus === i);
    });
  }

  /** Full detail once the camera settles, lighter while it travels. */
  private setDensity() {
    // Zooming the browser, or moving to another screen, changes how many pixels are needed
    if (this.native !== (window.devicePixelRatio || 1)) this.resize();
    if (this.opt.reduced) return;
    const want = this.density(this.rest > 0.2 ? 'hold' : 'move');
    if (Math.abs(want - this.dpr) < 0.01) return;
    this.dpr = want;
    this.renderer.setPixelRatio(want);
    this.frames = this.slow = this.clean = 0;
  }

  /** Trade resolution for frame rate on slower GPUs, and win it back when things speed up again. */
  private adapt(dt: number) {
    if (this.opt.reduced || dt > 0.09) return;
    this.frames++;
    if (dt > 1 / 42) this.slow++;
    if (this.frames < 60) return;
    const k = this.rest > 0.2 ? 'hold' : 'move';
    // At rest, a GPU with time to spare draws finer than the screen for cleaner edges
    const top = k === 'hold' && !this.opt.lite ? 1.5 : 1;
    if (this.slow > 30) {
      this.clean = 0;
      const before = this.density(k), share = this.tier[k];
      this.tier[k] = Math.min(share, before / (this.native * this.view.zoom)) * 0.86;
      if (this.density(k) < before - 0.01) this.drops[k]++;
      else this.tier[k] = share;
    } else if (this.slow < 4 && ++this.clean >= 6 && this.tier[k] < top && this.drops[k] < 2) {
      // A few tries only, so quality never see-saws on a machine at its limit
      this.tier[k] = Math.min(top, this.tier[k] / 0.86);
      this.clean = 0;
    }
    this.frames = this.slow = 0;
  }

  stats() { return { ...this.renderer.info.render, dpr: this.dpr }; }

  dispose() {
    this.scene.traverse(o => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const list = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const x of list) {
        (x as THREE.MeshStandardMaterial).map?.dispose();
        if (!Object.values(mats).includes(x as never)) x.dispose();
      }
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    });
    this.scene.environment?.dispose();
    this.sun.shadow.map?.dispose();
    this.renderer.dispose();
  }
}
