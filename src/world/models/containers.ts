import * as THREE from 'three';
import { C, at, rng } from '../kit';
import { surfaced } from '../surface';
import { brandedSide, containerDoor, containerRelief, containerSide, reeferEnd } from '../textures';

/** 40 ft container in world units (1 unit is about 4 m). Length runs along x. */
export const BOX = { l: 3, h: 0.66, w: 0.62 };

const LIVERIES = [
  { bg: C.teal, fg: C.pearl, accent: C.gold, door: '#087F8C' },
  { bg: C.pearl, fg: '#0f3f58', accent: C.orange, door: '#e8edf0' },
  { bg: '#144a66', fg: C.pearl, accent: C.cyan, door: '#144a66' },
];
/** The one box the eye can follow from warehouse to vessel. Never used for yard stock. */
export const HERO = LIVERIES.length;
const HERO_LIVERY = { bg: C.orange, fg: '#071a2b', accent: C.pearl, door: '#ff7849' };
const TINTS = ['#0c6f7d', '#dfe6ea', '#17506b', '#9fb0bb', '#c79f5f', '#54727f', '#e06a45', '#2f8c97', '#c9d3d9', '#35586b'];

let geometry: THREE.BoxGeometry;
let plain: THREE.Material[];
let branded: THREE.Material[][];
let cold: THREE.Material[];

export function initContainers() {
  geometry = new THREE.BoxGeometry(BOX.l, BOX.h, BOX.w).translate(0, BOX.h / 2, 0) as THREE.BoxGeometry;
  geometry.clearGroups();
  geometry.addGroup(0, 12, 0);
  geometry.addGroup(12, 12, 2);
  geometry.addGroup(24, 12, 1);
  const relief = containerRelief();
  const std = (map: THREE.Texture, color = '#fff') => {
    const m = new THREE.MeshStandardMaterial({ map, color, roughness: 0.5, metalness: 0.12 });
    // Favour the sharper mip level: ribs and lettering stay legible at yard distance
    m.onBeforeCompile = s => {
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv, -0.5);');
    };
    return surfaced(m, 'metal', { size: 2.2, grain: 0.42, ground: 0.22, age: 0.85 });
  };
  const ribbed = (map: THREE.Texture, color = '#fff') => {
    const m = std(map, color);
    m.normalMap = relief;
    return m;
  };
  const door = containerDoor();
  const side = containerSide();
  const wall = ribbed(side);
  plain = [std(door), wall, wall];
  cold = [std(reeferEnd()), ribbed(side, C.pearl), std(side, C.pearl)];
  branded = [...LIVERIES, HERO_LIVERY].map(l => [std(door, l.door), ribbed(brandedSide(l.bg, l.fg, l.accent)), ribbed(side, l.door)]);
}

/** Single container for anything a crane or truck carries. */
export function container(livery = 0) {
  const m = new THREE.Mesh(geometry, branded[livery % branded.length]);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Many containers drawn as a handful of instanced meshes. */
export class ContainerField {
  private r: () => number;
  private items: THREE.Matrix4[] = [];
  private marks: THREE.Matrix4[][] = LIVERIES.map(() => []);

  constructor(seed: number) { this.r = rng(seed); }

  add(m: THREE.Matrix4, brandChance = 0.16) {
    if (this.r() < brandChance) this.marks[Math.floor(this.r() * LIVERIES.length)].push(m);
    else this.items.push(m);
  }

  /** Block of stacks. Tier count varies so no two stacks match. */
  block(x: number, z: number, cols: number, rows: number, max: number, y = 0, min = 1, gapX = 0.2, gapZ = 0.06) {
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const n = Math.round(min + this.r() * (max - min));
      for (let t = 0; t < n; t++) this.add(at(x + c * (BOX.l + gapX), y + t * BOX.h, z + r * (BOX.w + gapZ)));
    }
  }

  build() {
    const g = new THREE.Group();
    const make = (list: THREE.Matrix4[], material: THREE.Material[], tint: boolean) => {
      if (!list.length) return;
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      const c = new THREE.Color();
      list.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
        if (tint) mesh.setColorAt(i, c.set(TINTS[Math.floor(this.r() * TINTS.length)]));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
    };
    make(this.items, plain, true);
    this.marks.forEach((l, i) => make(l, branded[i], false));
    // Soft contact shade under every stack, so nothing looks set down on top of the ground
    const floor = [this.items, ...this.marks].flat().filter(m => m.elements[13] < 0.05);
    if (floor.length) g.add(contactShade(floor, BOX.l + 0.5, BOX.w + 0.5));
    return g;
  }
}

let shadeMap: THREE.Texture | undefined;

export function contactShade(list: THREE.Matrix4[], length: number, width: number) {
  if (!shadeMap) {
    const n = 64, data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const edge = (v: number) => Math.min(1, Math.min(v + 0.5, n - v - 0.5) / (n * 0.24));
      data.fill(Math.round(255 * edge(x) * edge(y)), (y * n + x) * 4, (y * n + x) * 4 + 4);
    }
    shadeMap = new THREE.DataTexture(data, n, n);
    shadeMap.magFilter = shadeMap.minFilter = THREE.LinearFilter;
    shadeMap.needsUpdate = true;
  }
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(length, width).rotateX(-Math.PI / 2).translate(0, 0.014, 0),
    new THREE.MeshBasicMaterial({ color: '#000', alphaMap: shadeMap, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    list.length,
  );
  list.forEach((m, i) => mesh.setMatrixAt(i, m));
  return mesh;
}

/** Refrigerated containers. */
export function reefers(list: THREE.Matrix4[]) {
  const m = new THREE.InstancedMesh(geometry, cold, list.length);
  list.forEach((x, i) => m.setMatrixAt(i, x));
  m.castShadow = m.receiveShadow = true;
  return m;
}

export const brandedInstances = (livery: number, count: number) => {
  const m = new THREE.InstancedMesh(geometry, branded[livery % branded.length], count);
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  return m;
};
