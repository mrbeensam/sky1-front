import type { SceneId } from '../content';

/** Camera framing per scene. az/el in degrees, dist in world units, sx/sy shift the subject on screen. */
export type Shot = { t: [number, number, number]; az: number; el: number; d: number; sx: number; drift?: number };

export const GLOBE_Y = 900;

export const SHOTS: Record<SceneId, Shot> = {
  home: { t: [3, 3, 6], az: 36, el: 23, d: 108, sx: 0.17, drift: 5 },
  about: { t: [2, 2, -20], az: -30, el: 30, d: 98, sx: 0.18, drift: 7 },
  values: { t: [-30, 2, -10], az: 38, el: 34, d: 78, sx: -0.17, drift: 7 },
  services: { t: [26, 0, -56], az: 12, el: 46, d: 272, sx: 0.14, drift: 6 },
  ocean: { t: [2, 4, 19], az: 47, el: 24, d: 74, sx: 0.18, drift: -10 },
  air: { t: [120, 2, -56], az: -34, el: 25, d: 80, sx: -0.18, drift: 9 },
  inland: { t: [-80, 1, -19], az: 40, el: 30, d: 72, sx: 0.18, drift: -8 },
  customs: { t: [0, 2, -43], az: 27, el: 27, d: 60, sx: -0.18, drift: 8 },
  forwarding: { t: [32, 0, -66], az: -14, el: 48, d: 268, sx: 0.15, drift: 7 },
  warehousing: { t: [1, 1.5, -117], az: 28, el: 35, d: 78, sx: -0.18, drift: 7 },
  network: { t: [0, GLOBE_Y, 0], az: 0, el: 0, d: 158, sx: 0.18, drift: 0 },
  tracking: { t: [72, 2, 172], az: 32, el: 19, d: 92, sx: 0.18, drift: 8 },
  why: { t: [1, 1, -74], az: 34, el: 36, d: 88, sx: 0.2, drift: 9 },
  contact: { t: [84, 6, -128], az: 27, el: 22, d: 88, sx: 0.2, drift: 6 },
};

/** Points in the world that carry an on-screen marker. */
export type Marker = { key: string; scene: SceneId; label: string; at: [number, number, number]; go?: string; follow?: 'truck' };

export const MARKERS: Marker[] = [
  { key: 'h-ocean', scene: 'home', label: 'Ocean Freight', at: [-12, 9, 22], go: '#ocean' },
  { key: 'h-customs', scene: 'home', label: 'Customs Clearance', at: [0, 5, -42], go: '#customs' },
  { key: 'h-inland', scene: 'home', label: 'Inland Transportation', at: [27, 2, 10.4], go: '#inland' },
  { key: 's-ocean', scene: 'services', label: 'Ocean Freight', at: [2, 8, 20], go: '#ocean' },
  { key: 's-air', scene: 'services', label: 'Air Freight', at: [120, 4, -54], go: '#air' },
  { key: 's-inland', scene: 'services', label: 'Inland Transportation', at: [-80, 9, -20], go: '#inland' },
  { key: 's-customs', scene: 'services', label: 'Customs Clearance', at: [0, 5, -42], go: '#customs' },
  { key: 's-forwarding', scene: 'services', label: 'Freight Forwarding', at: [62, 2, -115], go: '#forwarding' },
  { key: 's-warehousing', scene: 'services', label: 'Warehousing', at: [0, 6, -117], go: '#warehousing' },
  { key: 'o-fcl', scene: 'ocean', label: 'FCL', at: [9, 4.8, 22] },
  { key: 'o-lcl', scene: 'ocean', label: 'LCL', at: [-19.5, 3.4, 0] },
  { key: 'o-reefer', scene: 'ocean', label: 'Reefer', at: [-8, 2.2, 0] },
  { key: 'a-express', scene: 'air', label: 'Express', at: [104, 4.6, -56] },
  { key: 'a-charter', scene: 'air', label: 'Charter', at: [138, 4.6, -56] },
  { key: 'a-cargo', scene: 'air', label: 'Cargo', at: [123.4, 2.4, -61] },
  { key: 'i-road', scene: 'inland', label: 'Road', at: [-92, 1.2, -14.4] },
  { key: 'i-rail', scene: 'inland', label: 'Rail', at: [-73, 2, -20.2] },
  { key: 'i-multi', scene: 'inland', label: 'Multimodal', at: [-80.6, 8.4, -14] },
  { key: 'c-import', scene: 'customs', label: 'Import', at: [-5, 1.6, -36] },
  { key: 'c-export', scene: 'customs', label: 'Export', at: [5, 2, -47] },
  { key: 'c-docs', scene: 'customs', label: 'Docs', at: [-14, 3.8, -42] },
  { key: 'f-door', scene: 'forwarding', label: 'Door-to-Door', at: [78, 4, -125] },
  { key: 'f-multi', scene: 'forwarding', label: 'Multi-modal', at: [48, 2, -31] },
  { key: 'w-storage', scene: 'warehousing', label: 'Storage', at: [-9, 4.6, -118] },
  { key: 'w-dist', scene: 'warehousing', label: 'Distribution', at: [6, 2.6, -107] },
];

/** Invisible volumes that make vehicles and buildings themselves clickable. */
export const HITBOXES: { go: string; c: [number, number, number]; s: [number, number, number] }[] = [
  { go: '#ocean', c: [-2, 3, 22], s: [42, 10, 7] },
  { go: '#customs', c: [0, 2, -42], s: [34, 6, 14] },
  { go: '#warehousing', c: [0, 2.5, -118], s: [41, 6, 19] },
  { go: '#air', c: [122, 3, -62], s: [70, 8, 32] },
  { go: '#inland', c: [-90, 3, -20], s: [56, 9, 20] },
];
