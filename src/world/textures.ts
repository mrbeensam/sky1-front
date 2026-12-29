import * as THREE from 'three';
import { rng } from './kit';

type Draw = (c: CanvasRenderingContext2D) => void;

function canvas(w: number, h: number, draw: Draw, data = false) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d')!);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  // Keeps lettering and ribs crisp at glancing angles; three clamps this to what the GPU supports
  t.anisotropy = 16;
  return t;
}

/* Container artwork. Colour and relief share one layout, so painted shade and real light agree. */
const SIDE = { w: 2048, h: 448, ribs: 28, post: 30, rail: 24 };

/** Calls back with each stretch of the pressed-steel profile: 0 outer face, 1 falling, 2 recess, 3 rising. */
function profile(each: (x: number, w: number, part: 0 | 1 | 2 | 3) => void) {
  const span = (SIDE.w - SIDE.post * 2) / SIDE.ribs;
  const parts = [0.3, 0.18, 0.34, 0.18];
  for (let i = 0; i < SIDE.ribs; i++) {
    let x = SIDE.post + i * span;
    parts.forEach((p, k) => { each(x, p * span, k as 0 | 1 | 2 | 3); x += p * span; });
  }
}

function casting(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  c.fillStyle = 'rgba(0,0,0,.42)';
  c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(255,255,255,.2)';
  c.fillRect(x + 2, y + 2, w - 4, 3);
  c.fillStyle = 'rgba(0,0,0,.75)';
  c.beginPath();
  c.ellipse(x + w / 2, y + h / 2, w * 0.2, h * 0.28, 0, 0, 7);
  c.fill();
}

/** Ribs, rails, posts and corner castings, laid over whatever is already painted. */
function steelwork(c: CanvasRenderingContext2D) {
  const { w, h, post, rail } = SIDE;
  const shade = ['rgba(255,255,255,.2)', 'rgba(0,0,0,.42)', 'rgba(0,0,0,.1)', 'rgba(255,255,255,.1)'];
  profile((x, pw, part) => { c.fillStyle = shade[part]; c.fillRect(x, rail, pw, h - rail * 2); });
  // Shadow the top rail casts into the ribs, and grime gathering above the bottom one
  const g = c.createLinearGradient(0, rail, 0, h - rail);
  g.addColorStop(0, 'rgba(0,0,0,.34)');
  g.addColorStop(0.07, 'rgba(0,0,0,0)');
  g.addColorStop(0.8, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.18)');
  c.fillStyle = g;
  c.fillRect(post, rail, w - post * 2, h - rail * 2);
  c.fillStyle = 'rgba(0,0,0,.2)';
  c.fillRect(0, 0, w, rail);
  c.fillRect(0, h - rail, w, rail);
  c.fillRect(0, rail, post, h - rail * 2);
  c.fillRect(w - post, rail, post, h - rail * 2);
  // Lit upper edge and dark seam, so stacked units read as separate boxes
  c.fillStyle = 'rgba(255,255,255,.4)';
  c.fillRect(0, 5, w, 9);
  c.fillStyle = 'rgba(0,0,0,.45)';
  c.fillRect(0, 0, w, 5);
  c.fillRect(0, h - 6, w, 6);
  c.fillRect(0, 0, 7, h);
  c.fillRect(w - 7, 0, 7, h);
  // Forklift pockets
  c.fillStyle = 'rgba(0,0,0,.6)';
  for (const x of [w * 0.39, w * 0.57]) c.fillRect(x, h - rail + 6, w * 0.04, rail - 10);
  for (const x of [0, w - 46]) for (const y of [0, h - 36]) casting(c, x, y, 46, 36);
}

/** Neutral corrugated steel; tinted per container. */
export const containerSide = () => canvas(SIDE.w, SIDE.h, c => {
  c.fillStyle = '#f2f2f2';
  c.fillRect(0, 0, SIDE.w, SIDE.h);
  steelwork(c);
  // Standard size-type code and weight plate stencilled by the door end
  c.fillStyle = 'rgba(14,22,28,.78)';
  c.textBaseline = 'middle';
  c.font = '700 66px Manrope, Arial';
  c.fillText('45G1', SIDE.w - 380, 92);
  c.font = '600 34px Manrope, Arial';
  ['MAX GROSS  32,500 KG', 'TARE  3,900 KG', 'CU. CAP.  76.3 CU.M'].forEach((s, i) => c.fillText(s, SIDE.w - 420, 160 + i * 44));
  // Scuffs from spreaders and handling
  const r = rng(63);
  for (let i = 0; i < 90; i++) {
    c.fillStyle = r() > 0.4 ? `rgba(30,22,16,${0.06 + r() * 0.16})` : `rgba(255,255,255,${0.1 + r() * 0.2})`;
    c.fillRect(r() * SIDE.w, r() < 0.5 ? r() * 70 : SIDE.h - r() * 110, 4 + r() * 90, 1 + r() * 5);
  }
});

/** Relief for the pressed-steel sides, so ribs catch the sun as the camera moves. */
export const containerRelief = () => canvas(SIDE.w, SIDE.h, c => {
  c.fillStyle = 'rgb(128,128,255)';
  c.fillRect(0, 0, SIDE.w, SIDE.h);
  const tone = ['rgb(128,128,255)', 'rgb(210,128,222)', 'rgb(128,128,255)', 'rgb(46,128,222)'];
  profile((x, w, part) => { c.fillStyle = tone[part]; c.fillRect(x, SIDE.rail, w, SIDE.h - SIDE.rail * 2); });
}, true);

/** Door end: two leaves with gaskets, hinges, locking rods and handles. */
export const containerDoor = () => canvas(512, 544, c => {
  const W = 512, H = 544;
  c.fillStyle = '#e6e6e6';
  c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(0,0,0,.24)';
  c.fillRect(0, 0, W, 34);
  c.fillRect(0, H - 34, W, 34);
  c.fillRect(0, 34, 30, H - 68);
  c.fillRect(W - 30, 34, 30, H - 68);
  for (const x of [34, 259]) {
    const w = 219, h = H - 76;
    c.strokeStyle = 'rgba(0,0,0,.7)';
    c.lineWidth = 5;
    c.strokeRect(x + 1, 38, w - 2, h);
    // Pressed panels
    for (let i = 0; i < 5; i++) {
      const y = 54 + i * 88;
      c.fillStyle = 'rgba(0,0,0,.13)';
      c.fillRect(x + 14, y, w - 28, 66);
      c.fillStyle = 'rgba(0,0,0,.28)';
      c.fillRect(x + 14, y, w - 28, 5);
      c.fillStyle = 'rgba(255,255,255,.4)';
      c.fillRect(x + 14, y + 62, w - 28, 4);
    }
    // Locking rods with keepers and handles
    for (const rx of [x + 58, x + w - 66]) {
      c.fillStyle = 'rgba(0,0,0,.4)';
      c.fillRect(rx + 8, 30, 5, H - 60);
      c.fillStyle = '#c4ccd1';
      c.fillRect(rx, 26, 9, H - 52);
      c.fillStyle = '#ffffff';
      c.fillRect(rx + 2, 26, 2, H - 52);
      c.fillStyle = '#59646b';
      for (const y of [28, 140, 300, 410, H - 46]) c.fillRect(rx - 7, y, 23, 13);
      c.fillStyle = 'rgba(0,0,0,.45)';
      c.fillRect(rx - 2, 355, 58, 9);
      c.fillStyle = '#d5dbdf';
      c.fillRect(rx - 2, 350, 58, 8);
    }
    const hinge = x < 100 ? x - 6 : x + w - 6;
    c.fillStyle = 'rgba(0,0,0,.6)';
    for (const y of [70, 190, 320, 440]) c.fillRect(hinge, y, 13, 28);
  }
  for (const x of [0, W - 58]) for (const y of [0, H - 50]) casting(c, x, y, 58, 50);
});

/** Refrigerated unit's machinery end: condenser fan, grille and control panel. */
export const reeferEnd = () => canvas(512, 544, c => {
  const W = 512, H = 544;
  c.fillStyle = '#eef2f4';
  c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(20,40,52,.55)';
  c.lineWidth = 10;
  c.strokeRect(24, 24, W - 48, H - 48);
  c.lineWidth = 3;
  c.strokeRect(44, 44, W - 88, 208);
  c.strokeRect(44, 268, W - 88, 228);
  c.fillStyle = '#1b2d38';
  c.beginPath();
  c.arc(182, 148, 88, 0, 7);
  c.fill();
  c.strokeStyle = '#8fa3af';
  c.lineWidth = 4;
  for (const r of [22, 44, 66, 87]) { c.beginPath(); c.arc(182, 148, r, 0, 7); c.stroke(); }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    c.beginPath();
    c.moveTo(182, 148);
    c.lineTo(182 + Math.cos(a) * 87, 148 + Math.sin(a) * 87);
    c.stroke();
  }
  c.fillStyle = '#22343f';
  c.fillRect(312, 76, 128, 146);
  c.fillStyle = '#67dde5';
  c.fillRect(328, 94, 96, 34);
  c.fillStyle = '#9fb0bb';
  for (let i = 0; i < 6; i++) c.fillRect(330 + (i % 3) * 34, 148 + Math.floor(i / 3) * 34, 22, 20);
  c.fillStyle = '#2a3e4a';
  c.fillRect(64, 290, W - 128, 184);
  c.fillStyle = '#7f929e';
  for (let i = 0; i < 11; i++) c.fillRect(64, 296 + i * 16.5, W - 128, 6);
  for (const x of [0, W - 58]) for (const y of [0, H - 50]) casting(c, x, y, 58, 50);
});

/** Sky Bliss liveried container side. */
export const brandedSide = (bg: string, fg: string, accent: string) => canvas(SIDE.w, SIDE.h, c => {
  c.fillStyle = bg;
  c.fillRect(0, 0, SIDE.w, SIDE.h);
  const paint = () => {
    c.fillStyle = fg;
    c.textBaseline = 'middle';
    c.font = '800 250px Manrope, Arial';
    c.fillText('Sky Bliss', 130, 180);
    c.font = '700 92px Manrope, Arial';
    c.fillText('Container Line', 142, 346);
    c.fillStyle = accent;
    c.fillRect(1380, 116, 500, 30);
    c.fillRect(1480, 184, 400, 30);
    c.fillRect(1580, 252, 300, 30);
  };
  paint();
  steelwork(c);
  // A second coat keeps the name legible across the ribs, with only a trace of them showing through
  c.globalAlpha = 0.8;
  paint();
  c.globalAlpha = 1;
});

/** Text on a transparent ground, for hulls, roofs and tails. Drawn at twice the layout size. */
export const lettering = (text: string, color: string, w = 1024, h = 160, weight = 800) => canvas(w * 2, h * 2, c => {
  c.scale(2, 2);
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let size = h * 0.86;
  do c.font = `${weight} ${size}px Manrope, Arial`; while (c.measureText(text).width > w * 0.96 && (size -= 4) > 10);
  c.fillText(text, w / 2, h / 2);
});

export const softDot = () => canvas(256, 256, c => {
  const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,.55)');
  g.addColorStop(0.5, 'rgba(255,255,255,.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
});

export const cloud = () => canvas(1024, 512, c => {
  c.scale(4, 4);
  const blobs = [[70, 78, 44], [118, 58, 54], [168, 70, 48], [205, 84, 32], [130, 86, 50], [44, 90, 26]];
  for (const [x, y, r] of blobs) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 128);
  }
});
