import * as THREE from 'three';
import { scenes, type SceneId } from '../content';
import { C, Kit, at, clamp01, lerp, mats, rng, smooth, smoother } from './kit';
import { globe } from './globe';
import type { Journey } from './journey';
import { airTerminal, city, customs, lamp, palm, portOffice, tree, warehouse } from './models/buildings';
import { ContainerField, contactShade, initContainers, reefers } from './models/containers';
import { railGantry, stsCrane } from './models/cranes';
import { ship, tug } from './models/ship';
import { aircraft, cargoLoader, locomotive, person, uld, wagon } from './models/vehicles';
import { ocean } from './ocean';
import { Fleet, ROADS, roadMesh, roadSamples } from './roads';
import { GLOBE_Y, HITBOXES, MARKERS, SHOTS } from './shots';
import { loadSky, type Sky } from './sky';
import { loadSurfaces, surfaced } from './surface';
import { wake } from './wake';
import { wear } from './wear';
import { buoyancy } from './waves';
import { clearance, groundMaterial, height, terrain } from './terrain';
import { cloud, lettering, softDot } from './textures';

const index = Object.fromEntries(scenes.map((s, i) => [s.id, i])) as Record<SceneId, number>;
const DEG = Math.PI / 180;
const FOV = 28;
/** Canvas pixels to draw, in millions: the least and most while travelling, and the most at rest. */
const BUDGET = { full: { least: 1.7, move: 6, hold: 8.3 }, lite: { least: 0.35, move: 0.9, hold: 1.4 } };

/** Lighting for the two ends of the day/night control. */
const LIGHT = {
  day: { bg: '#c9d9e1', top: '#7fa9bd', sun: '#fff0d8', sunI: 2.9, sky: '#e4f2f8', ground: '#6f8893', hemi: 1, glow: '#55697a', deep: '#1f6f88', shallow: '#52a9b0', glint: 1, env: 0.5 },
  night: { bg: '#0c2a3d', top: '#04121f', sun: '#ffc58a', sunI: 1.75, sky: '#6fb0cc', ground: '#0d2a3b', hemi: 0.95, glow: '#ffffff', deep: '#0a3148', shallow: '#0f6474', glint: 0.7, env: 0.34 },
};

/** The warm hour between them: sunrise and sunset colour the sky differently. */
const DAWN = { horizon: '#ffbd85', top: '#8595c6', sun: '#ffa85a', sky: '#ffd2ae', water: '#8a6a78' };
const DUSK = { horizon: '#ee7a52', top: '#4a4282', sun: '#ff6f36', sky: '#e99d98', water: '#5a3a5c' };

type Pose = { x: number; y: number; z: number; az: number; el: number; d: number; sx: number; /** 0 on the ground, 1 at the globe */ g: number };
const POSE = ['x', 'y', 'z', 'az', 'el', 'd', 'sx', 'g'] as const;
const still0 = (): Pose => ({ x: 0, y: 0, z: 0, az: 0, el: 0, d: 0, sx: 0, g: 0 });
/** Seconds the camera must hold still before the picture is redrawn at resting quality. */
const REST = 0.6;
/** Seconds a marker keeps following its point while it fades out. */
const FADE = 0.45;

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
  private skies: { day?: Sky; night?: Sky } = {};
  private studio!: THREE.Texture;
  private orb!: ReturnType<typeof globe>;
  private house!: ReturnType<typeof warehouse>;
  private fleet!: Fleet;
  private animated: ((t: number) => void)[] = [];
  private links: { mat: THREE.ShaderMaterial }[] = [];
  private lampMat!: THREE.PointsMaterial;
  private poolMat!: THREE.MeshBasicMaterial;
  private cloudMat!: THREE.MeshBasicMaterial;
  private foamMat!: THREE.MeshBasicMaterial;
  private hits: { go: string; box: THREE.Box3 }[];
  private night: number;
  /** 0 while the sun is coming up, 1 while it is going down. */
  private evening: number;
  private sunDir = new THREE.Vector3();
  private time = 20;
  private pose: Pose | null = null;
  private flight: { from: Pose; v: Pose; t: number; time: number } | null = null;
  /** How fast the camera is moving, per second. */
  private speed = still0();
  /** Roof, route lines and globe ease towards their targets, so a jump never snaps them. */
  private eased = { roof: 0, routes: 0, globe: 0 };
  private fading = new Map<HTMLElement, number>();
  private placed = new WeakMap<HTMLElement, string>();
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
    this.night = this.evening = opt.night ? 1 : 0;
    this.renderer.shadowMap.autoUpdate = false;
    this.hits = HITBOXES.map(h => ({ go: h.go, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...h.c), new THREE.Vector3(...h.s)) }));
    this.scene.fog = this.fog;
    this.scene.add(this.land, this.sky, this.sun, this.sun.target, this.hemi);
    this.resize();
  }

  /** Builds in steps, yielding between them so progress is real and the page stays responsive. */
  async build(onProgress: (done: number, total: number) => void) {
    const steps = [
      () => this.loadAssets(),
      () => this.buildSky(),
      () => this.buildGround(),
      () => this.buildPort(),
      () => this.buildRail(),
      () => this.buildAirport(),
      () => this.buildInland(),
      () => this.buildTraffic(),
      () => this.buildPlanting(),
      () => this.buildGlobe(),
      () => this.splitMaterials(),
      async () => { this.applyLight(); await this.renderer.compileAsync(this.scene, this.camera); },
      () => this.warmUp(),
    ];
    for (let i = 0; i < steps.length; i++) {
      await steps[i]();
      onProgress(i + 1, steps.length);
      await new Promise(r => setTimeout(r));
    }
  }

  /**
   * A material shared by plain and instanced meshes makes the renderer look its shader up again at every
   * switch, many times a frame. Each kind of mesh gets its own copy, so the lookup happens once.
   */
  private splitMaterials() {
    const copies = new Map<string, THREE.Material>();
    const depth = new Map<string, THREE.MeshDepthMaterial>();
    // The first kind of mesh to use a material keeps the original, so whoever holds on to it (the night
    // lights) still reaches what is drawn. Plain meshes are counted first.
    const owner = new Map<THREE.Material, string>();
    const kindOf = (mesh: THREE.InstancedMesh) => mesh.isInstancedMesh ? (mesh.instanceColor ? 'tinted' : 'instanced') : 'plain';
    this.scene.traverse(o => {
      const mesh = o as THREE.InstancedMesh;
      if (mesh.isMesh && !mesh.isInstancedMesh) for (const m of [mesh.material].flat()) owner.set(m, 'plain');
    });
    this.scene.traverse(o => {
      const mesh = o as THREE.InstancedMesh;
      if (!mesh.isMesh) return;
      const kind = kindOf(mesh);
      if (mesh.castShadow) {
        let d = depth.get(kind);
        if (!d) depth.set(kind, (d = new THREE.MeshDepthMaterial()));
        mesh.customDepthMaterial = d;
      }
      if (kind === 'plain') return;
      const copy = (m: THREE.Material) => {
        if (!owner.has(m)) owner.set(m, kind);
        if (owner.get(m) === kind) return m;
        const key = m.uuid + kind;
        let c = copies.get(key);
        if (!c) {
          c = m.clone();
          c.onBeforeCompile = m.onBeforeCompile;
          c.customProgramCacheKey = m.customProgramCacheKey;
          // Day and night retint the shared glow colour, so copies keep pointing at it
          if (m === mats.glow) (c as THREE.MeshBasicMaterial).color = mats.glow.color;
          copies.set(key, c);
        }
        return c;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(copy) : copy(mesh.material);
    });
    this.depthMaterials = [...depth.values()];
  }

  private depthMaterials: THREE.Material[] = [];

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

  /** Photographs of real surfaces and skies. Anything that fails to arrive is simply done without. */
  private async loadAssets() {
    const sky = (name: 'day' | 'night') => loadSky(this.renderer, `/env/${name}.hdr`).then(s => { this.skies[name] = s; }, () => {});
    const first = this.night > 0.5 ? 'night' : 'day';
    await Promise.all([loadSurfaces(this.renderer.capabilities.getMaxAnisotropy()), sky(first)]);
    // The other half of the day can follow while the visitor is already looking around
    void sky(first === 'day' ? 'night' : 'day').then(() => this.orb && this.applyLight()); // before the globe exists, the build lights it
    surfaced(mats.paint, 'metal', { size: 3.2, grain: 0.3, relief: this.opt.lite ? 0 : 0.35, ground: 0.28 });
    surfaced(mats.metal, 'metal', { size: 2.4, grain: 0.42, relief: this.opt.lite ? 0 : 0.5, ground: 0.2 });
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
    // Stands in until the photographed sky is there
    this.studio = this.scene.environment = pm.fromScene(env, 0.04).texture;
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
    const soil = terrain(this.opt.lite), roads = roadMesh();
    surfaced(soil.material as THREE.Material, 'concrete', { size: 14, grain: 0.34 });
    const tarmac = surfaced(mats.paint.clone(), 'asphalt', { size: 5, grain: 0.6, relief: this.opt.lite ? 0 : 0.7 });
    for (const m of roads.children as THREE.Mesh[]) if (m.material === mats.paint) m.material = tarmac;
    this.land.add(soil, roads);
    this.sea = ocean([
      { x: -2, z: 22, len: 42, beam: 6.6, wake: 0 },
      { x: 72, z: 172, len: 42, beam: 6.6, wake: 1 },
      { x: -128, z: 78, len: 42, beam: 6.6, wake: 0.5 },
    ], this.opt.lite);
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
    const concrete = surfaced(groundMaterial(), 'concrete', { size: 7, grain: 0.55, relief: this.opt.lite ? 0 : 0.6 });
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
    // A heavy hull answers only part of the swell, a moored one less still
    const float = (o: THREE.Object3D, t: number, length: number, beam: number, give: number) => {
      const b = buoyancy(o.position.x, o.position.z, o.rotation.y, length, beam, t);
      o.position.y = -1 + b.y * give;
      o.rotation.x = b.roll * give;
      o.rotation.z = b.pitch * give;
    };
    this.animated.push(t => {
      float(berth, t, 40, 6.6, 0.45);
      float(under, t, 40, 6.6, 1);
      float(far, t, 40, 6.6, 1);
    });
    const boat = tug();
    boat.rotation.order = 'YZX';
    this.land.add(boat);
    const course = (t: number): [number, number] => [14 + Math.cos(t * 0.045) * 34, 40 + Math.sin(t * 0.045) * 7];
    const trail = wake(course, 1.3, 1.2, 1.3);
    this.foamMat = trail.material;
    this.land.add(trail.mesh);
    this.animated.push(t => {
      const a = t * 0.045, [x, z] = course(t);
      boat.position.set(x, -0.95, z);
      boat.rotation.y = Math.atan2(-Math.cos(a) * 7, -Math.sin(a) * 34);
      float(boat, t, 3, 1.3, 1);
      boat.position.y += 0.05;
      trail.update(t);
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
    this.land.add(office, wear());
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
      b.scale.setScalar(Math.max(0.001, smooth(0.02, 0.08, p) * (1 - smooth(0.9, 0.96, p))));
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
    const parked = [
      ...docks,
      { x: 1.3, z: 14, ry: 0, loaded: false }, { x: 11.4, z: 14, ry: 0, loaded: false }, { x: -19.4, z: 14, ry: 0, loaded: false },
      { x: -5, z: -36.4, ry: Math.PI / 2 }, { x: -5, z: -30, ry: Math.PI / 2 }, { x: 5.1, z: -47, ry: -Math.PI / 2 }, { x: 5.1, z: -36.5, ry: Math.PI / 2 },
      { x: 72.8, z: -121.2, ry: -Math.PI / 2 }, { x: 76.2, z: -121.2, ry: -Math.PI / 2 }, { x: 83.1, z: -121.2, ry: -Math.PI / 2 },
      { x: -30, z: 6.6, ry: 0 }, { x: 24, z: 6.6, ry: 0 },
    ];
    this.fleet = new Fleet(this.opt.lite, parked);
    this.land.add(this.fleet.group, contactShade(parked.map(p => at(p.x + Math.cos(p.ry) * 0.5, 0.02, p.z - Math.sin(p.ry) * 0.5, p.ry)), 5, 1.3));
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
    const n = smooth(0, 1, this.night), a = LIGHT.day, b = LIGHT.night;
    const mix = (x: string, y: string, to: THREE.Color) => to.set(x).lerp(new THREE.Color(y), n);
    mix(a.bg, b.bg, this.fog.color);
    this.dome.uniforms.a.value.copy(this.fog.color);
    mix(a.top, b.top, this.dome.uniforms.b.value);
    mix(a.sun, b.sun, this.sun.color);
    this.sun.intensity = lerp(a.sunI, b.sunI, n);
    mix(a.sky, b.sky, this.hemi.color);
    mix(a.ground, b.ground, this.hemi.groundColor);
    this.hemi.intensity = lerp(a.hemi, b.hemi, n);
    // Twilight: nothing at full day or full night, strongest halfway between
    const w = Math.sin(Math.PI * n) ** 1.4;
    const warm = (key: keyof typeof DAWN, to: THREE.Color, amount: number) => to.lerp(new THREE.Color(DAWN[key]).lerp(new THREE.Color(DUSK[key]), this.evening), w * amount);
    warm('horizon', this.fog.color, 0.75);
    this.dome.uniforms.a.value.copy(this.fog.color);
    warm('top', this.dome.uniforms.b.value, 0.8);
    warm('sun', this.sun.color, 1);
    warm('sky', this.hemi.color, 0.75);
    this.sun.intensity *= 1 + w * 0.35;
    // The sun sits on the horizon at twilight, so shadows stretch and then shorten as it climbs
    this.sunDir.set(lerp(0.72, 0.82, n), lerp(0.86, 0.6, n) * (1 - 0.72 * w), lerp(0.18, 0.12, n)).normalize();
    const sky = n > 0.5 ? this.skies.night : this.skies.day;
    if (sky) {
      this.scene.environment = sky.env;
      // Turn the photograph so its sun agrees with the one casting the shadows
      this.scene.environmentRotation.y = sky.sun - Math.atan2(lerp(0.18, 0.12, n), lerp(0.72, 0.82, n));
      // Dim through the swap between the two skies, so it passes unnoticed
      // Photographs differ greatly in brightness; measure each against the studio light it replaces
      this.scene.environmentIntensity = lerp(a.env, b.env, n) * Math.min(1.5, 0.26 / sky.level) * (1 - 0.7 * Math.max(0, 1 - Math.abs(2 * n - 1) * 3));
    } else {
      this.scene.environment = this.studio;
      this.scene.environmentIntensity = lerp(a.env, b.env, n);
    }
    this.sea.reflect(this.skies.day, this.skies.night, n, this.scene.environmentRotation.y);
    mix(a.glow, b.glow, mats.glow.color);
    mats.glow.color.multiplyScalar(lerp(1, 1.22, n));
    // Lamps stay lit into the dawn and come on late in the dusk
    const lamps = smooth(0.25, 0.8, n);
    this.lampMat.opacity = lamps * 0.85;
    this.poolMat.opacity = lamps * 0.42;
    mix('#ffffff', '#7fb0c4', this.cloudMat.color);
    mix('#ffffff', '#e4f4f7', this.foamMat.color);
    warm('sky', this.cloudMat.color, 0.8);
    warm('sky', this.foamMat.color, 0.6);
    this.cloudMat.opacity = lerp(0.8, 0.42, n);
    const u = this.sea.uniforms;
    mix(a.deep, b.deep, u.uDeep.value);
    mix(a.shallow, b.shallow, u.uShallow.value);
    warm('water', u.uDeep.value, 0.45);
    warm('water', u.uShallow.value, 0.35);
    u.uSky.value.copy(this.dome.uniforms.b.value).lerp(this.fog.color, 0.6);
    u.uSunColor.value.copy(this.sun.color);
    u.uGlint.value = lerp(a.glint, b.glint, n) * (1 + w * 1.1);
    u.uSunDir.value.copy(this.sunDir);
    u.uFog.value.copy(this.fog.color);
    mix('#2b7d92', '#11506a', this.orb.sea.color);
    mix('#eaf6f6', '#7fb9c2', (this.orb.land.material as THREE.MeshBasicMaterial).color);
  }

  /** night: 0 day, 1 night. The page animates it, so sky and interface share one clock. */
  setSky(night: number, evening: number) {
    if (night === this.night && evening === this.evening) return;
    this.night = night;
    this.evening = evening;
    this.applyLight();
    this.renderer.shadowMap.needsUpdate = true;
  }

  setPointer(x: number, y: number) { this.mouse.tx = x; this.mouse.ty = y; }

  spinGlobe(dx: number, dy: number) {
    const d = this.orb.drag;
    d.held = true;
    d.moved = performance.now();
    d.yaw += dx * 0.005;
    d.vy = dx * 0.096;
    d.pitch = Math.min(0.5, Math.max(-0.7, d.pitch + dy * 0.004));
  }

  /** Let the globe coast, unless the pointer had already come to rest. */
  releaseGlobe() {
    const d = this.orb?.drag;
    if (!d?.held) return;
    d.held = false;
    if (performance.now() - d.moved > 80) d.vy = 0;
  }

  /** Fly straight to wherever the page has just jumped, instead of replaying every scene between. */
  flyFromHere() { if (this.pose && !this.opt.reduced) this.flight = { from: { ...this.pose }, v: { ...this.speed }, t: 0, time: 0 }; }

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
    this.dpr = this.density(this.opt.reduced || this.rest > REST ? 'hold' : 'move');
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
    // Eased at both ends, so the camera leaves and joins each flight without a change of pace
    const l = smooth(0, 1, local);
    const drift = this.opt.reduced ? 0 : (l - 0.5) * (s.drift ?? 0);
    return { x: s.t[0], y: s.t[1], z: s.t[2], az: s.az + drift, el: s.el, d: s.d * (this.opt.reduced ? 1 : 1.03 - l * 0.06), sx: s.sx, g: s.t[1] > 200 ? 1 : 0 };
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
    const climb = smooth(0.35, 0.65, Math.abs(a.g - b.g));
    if (climb > 0) {
      // Rise looking straight down so the network shrinks away, then swing round as the globe forms
      const [low, high] = a.g < b.g ? [a, b] : [b, a];
      const u = clamp01((out.g - low.g) / (high.g - low.g));
      out.y = lerp(out.y, lerp(low.y, high.y, smooth(0, 0.72, u)), climb);
      out.el = lerp(out.el, lerp(lerp(low.el, 83, smooth(0, 0.3, u)), high.el, smooth(0.62, 1, u)), climb);
    }
    return out;
  }

  render(j: Journey, dt: number) {
    const { reduced } = this.opt;
    if (!reduced) this.time += dt;
    const t = this.time;
    // Camera
    const s = reduced ? Math.round(j.s) : j.s;
    const i = Math.min(scenes.length - 1, Math.floor(s)), f = s - i;
    let p = f > 0 ? this.blend(this.shot(i, 1), this.shot(i + 1, 0), f) : this.shot(i, j.local);
    const fl = this.flight;
    if (fl) {
      if (!fl.time) {
        const far = Math.hypot(fl.from.x - p.x, fl.from.z - p.z);
        fl.time = Math.abs(fl.from.g - p.g) > 0.5 ? 1.5 : Math.min(1.5, 0.9 + far / 250);
      }
      // A flight that interrupts another keeps its momentum for a moment instead of stopping dead
      const carry = dt * Math.exp(-6 * fl.t * fl.time);
      for (const k of POSE) fl.from[k] += fl.v[k] * carry;
      fl.t += dt / fl.time;
      if (fl.t >= 1) this.flight = null;
      else p = this.blend(fl.from, p, fl.t);
    }
    const q = this.pose;
    const still = !!q && !this.flight && Math.abs(q.x - p.x) + Math.abs(q.y - p.y) + Math.abs(q.z - p.z) + Math.abs(q.az - p.az) + Math.abs(q.d - p.d) < 0.004;
    this.rest = still ? this.rest + dt : 0;
    if (q && dt > 0.001) for (const k of POSE) this.speed[k] = (k === 'az' ? ((p.az - q.az + 540) % 360) - 180 : p[k] - q[k]) / dt;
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
    const formed = smooth(0.54, 0.86, p.g);
    this.orb.group.visible = formed > 0;
    this.orb.group.scale.setScalar(Math.max(0.001, formed));
    this.fog.near = d * 1.25;
    this.fog.far = d * 1.7 + 230 + Math.max(0, alt - 220) * 2.4 * (1 - smooth(600, 850, alt));
    const near = (i: number) => 1 - Math.abs(s - i);
    const ease = reduced || !q ? 1 : 1 - Math.exp(-dt * 5);
    const e = this.eased;
    e.roof += ((reduced ? +(i === index.warehousing) : smooth(0.45, 0.98, near(index.warehousing))) - e.roof) * ease;
    e.routes += (smooth(0.5, 1, near(index.forwarding)) - e.routes) * ease;
    e.globe += ((reduced ? 1 : smooth(0.35, 1, near(index.network))) - e.globe) * ease;
    if (this.sky.visible) this.orb.update(t, dt, e.globe, this.portFocus);

    if (this.land.visible) {
      const u = this.sea.uniforms;
      u.uTime.value = t;
      u.uFogNear.value = this.fog.near;
      u.uFogFar.value = this.fog.far;
      for (const a of this.animated) a(t);
      this.house.setOpen(e.roof);
      for (const l of this.links) { l.mat.uniforms.o.value = e.routes; l.mat.uniforms.t.value = t * 0.7; }

      const { sunDir } = this;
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

    // Labels are projected with this frame's camera, not the last one, so they stay pinned while it moves
    cam.updateMatrixWorld();
    this.placeMarkers(j, s, dt);
    this.renderer.render(this.scene, cam);
    this.adapt(dt);
  }

  private v = new THREE.Vector3();

  private move(el: HTMLElement, x: number, y: number) {
    const to = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
    if (this.placed.get(el) !== to) { this.placed.set(el, to); el.style.transform = to; }
  }

  /** True while an element is shown or still fading out, which is when its position matters. */
  private linger(el: HTMLElement, on: boolean, dt: number) {
    const left = on ? FADE : (this.fading.get(el) ?? 0) - dt;
    this.fading.set(el, left);
    return left > 0;
  }

  private placeMarkers(j: Journey, s: number, dt: number) {
    const { view } = this, { w, h } = this.size;
    const id = scenes[j.active].id;
    const settled = Math.abs(s - j.active) < 0.12 && !this.flight;
    for (const m of MARKERS) {
      const el = this.markers.get(m.key);
      if (!el) continue;
      let on = settled && m.scene === id;
      // Once shown, a marker gets a little slack at the edges so it cannot flicker there
      const slack = el.hasAttribute('data-on') ? 16 : 0;
      if (on || (this.fading.get(el) ?? 0) > 0) {
        this.v.set(...m.at).project(this.camera);
        const x = view.x + (this.v.x * 0.5 + 0.5) * view.w, y = view.y + (0.5 - this.v.y * 0.5) * view.h;
        // Never sit on top of the text panel
        const s = SHOTS[id].sx, tall = w <= 860 || w <= h;
        const clear = tall ? y < h * 0.46 : s > 0 ? x > w * (id === 'home' ? 0.41 : 0.42) : x < w * 0.58;
        on = on && clear && x > 24 - slack && x < w - 110 + slack && y > 104 - slack && y < h - 40 + slack;
        this.move(el, x, y);
      }
      this.linger(el, on, dt);
      el.toggleAttribute('data-on', on);
    }
    const globeOn = settled && id === 'network';
    const c = this.v.clone();
    this.portLabels.forEach((el, i) => {
      if (!el) return;
      let on = globeOn;
      const facing = el.hasAttribute('data-on') ? 0.22 : 0.28;
      if (on || (this.fading.get(el) ?? 0) > 0) {
        this.v.copy(this.orb.positions[i]);
        this.orb.spin.localToWorld(this.v);
        c.copy(this.v).setY(this.v.y - GLOBE_Y).normalize();
        on = on && c.dot(new THREE.Vector3().copy(this.camera.position).setY(this.camera.position.y - GLOBE_Y).normalize()) > facing;
        this.v.project(this.camera);
        const x = view.x + (this.v.x * 0.5 + 0.5) * view.w, y = view.y + (0.5 - this.v.y * 0.5) * view.h;
        this.move(el, x, y);
        if (w <= 860 || w <= h) on = on && y < h * 0.4 && x > 10 && x < w - 70;
      }
      this.linger(el, on, dt);
      el.toggleAttribute('data-on', on);
      el.toggleAttribute('data-focus', this.portFocus === i);
    });
  }

  /** Full detail once the camera settles, lighter while it travels. */
  private setDensity() {
    // Zooming the browser, or moving to another screen, changes how many pixels are needed
    if (this.native !== (window.devicePixelRatio || 1)) this.resize();
    if (this.opt.reduced) return;
    const want = this.density(this.rest > REST ? 'hold' : 'move');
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
    const k = this.rest > REST ? 'hold' : 'move';
    // Never finer than the screen: traffic keeps moving at rest, and changing sharpness shows
    const top = 1;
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
    this.depthMaterials.forEach(m => m.dispose());
    this.studio?.dispose();
    for (const s of Object.values(this.skies)) { s.env.dispose(); s.equirect.dispose(); }
    this.sun.shadow.map?.dispose();
    this.renderer.dispose();
  }
}
