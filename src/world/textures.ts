import * as THREE from 'three';

function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d')!);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function corrugate(c: CanvasRenderingContext2D, w: number, h: number, ribs: number) {
  const s = w / ribs;
  for (let i = 0; i < ribs; i++) {
    c.fillStyle = 'rgba(0,0,0,.26)';
    c.fillRect(i * s, 0, s * 0.3, h);
    c.fillStyle = 'rgba(255,255,255,.16)';
    c.fillRect(i * s + s * 0.5, 0, s * 0.22, h);
  }
  c.fillStyle = 'rgba(0,0,0,.35)';
  c.fillRect(0, 0, w, h * 0.05);
  c.fillRect(0, h * 0.94, w, h * 0.06);
  c.fillRect(0, 0, w * 0.012, h);
  c.fillRect(w * 0.988, 0, w * 0.012, h);
}

/** Neutral corrugated steel; tinted per container. */
export const containerSide = () => canvas(512, 112, c => {
  c.fillStyle = '#ececec';
  c.fillRect(0, 0, 512, 112);
  corrugate(c, 512, 112, 32);
});

export const containerDoor = () => canvas(96, 112, c => {
  c.fillStyle = '#e2e2e2';
  c.fillRect(0, 0, 96, 112);
  c.fillStyle = 'rgba(0,0,0,.45)';
  c.fillRect(47, 4, 2, 104);
  for (const x of [16, 32, 62, 78]) c.fillRect(x, 6, 2.5, 100);
  c.strokeStyle = 'rgba(0,0,0,.5)';
  c.lineWidth = 5;
  c.strokeRect(0, 0, 96, 112);
});

/** Sky Bliss liveried container side. */
export const brandedSide = (bg: string, fg: string, accent: string) => canvas(1024, 224, c => {
  c.fillStyle = bg;
  c.fillRect(0, 0, 1024, 224);
  corrugate(c, 1024, 224, 40);
  c.fillStyle = fg;
  c.textBaseline = 'middle';
  c.font = '800 118px Manrope, Arial';
  c.fillText('Sky Bliss', 70, 96);
  c.font = '600 38px Manrope, Arial';
  c.fillText('Container Line', 76, 172);
  c.fillStyle = accent;
  c.fillRect(690, 58, 250, 14);
  c.fillRect(740, 92, 200, 14);
  c.fillRect(790, 126, 150, 14);
});

/** Text on a transparent ground, for hulls, roofs and tails. */
export const lettering = (text: string, color: string, w = 1024, h = 160, weight = 800) => canvas(w, h, c => {
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let size = h * 0.86;
  do c.font = `${weight} ${size}px Manrope, Arial`; while (c.measureText(text).width > w * 0.96 && (size -= 4) > 10);
  c.fillText(text, w / 2, h / 2);
});

export const softDot = () => canvas(64, 64, c => {
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,.55)');
  g.addColorStop(0.5, 'rgba(255,255,255,.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
});

export const cloud = () => canvas(256, 128, c => {
  const blobs = [[70, 78, 44], [118, 58, 54], [168, 70, 48], [205, 84, 32], [130, 86, 50], [44, 90, 26]];
  for (const [x, y, r] of blobs) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 128);
  }
});
