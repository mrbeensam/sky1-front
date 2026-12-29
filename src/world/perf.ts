/**
 * Four levels of rendering quality, and the rule for moving between them: measured frame times decide,
 * with a wait after every change and a memory of what has already failed, so it never see-saws.
 */
export const NAMES = ['performance', 'balanced', 'high', 'ultra'] as const;
export type Level = 0 | 1 | 2 | 3;

export const SETTINGS = [
  // canvas pixels in millions (computers, phones), frames between shadow redraws, frames between reflections, reflection size
  { pixels: 1.2, litePixels: 0.55, shadowEvery: 6, mirrorEvery: 6, mirrorScale: 0.3, mirrorMax: 640, spray: false },
  { pixels: 1.7, litePixels: 0.9, shadowEvery: 4, mirrorEvery: 4, mirrorScale: 0.4, mirrorMax: 800, spray: true },
  { pixels: 2.3, litePixels: 1.4, shadowEvery: 2, mirrorEvery: 2, mirrorScale: 0.5, mirrorMax: 900, spray: true },
  { pixels: 8.3, litePixels: 1.8, shadowEvery: 2, mirrorEvery: 2, mirrorScale: 0.62, mirrorMax: 1280, spray: true },
] as const;

/** Where to start, from what the browser is willing to say about the machine. */
export function firstLevel(gpu: string, lite: boolean): Level {
  const asked = new URLSearchParams(location.search).get('quality');
  const named = NAMES.indexOf(asked as (typeof NAMES)[number]);
  if (named >= 0) return named as Level;
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 0;
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  const weak = memory <= 4 || (navigator.hardwareConcurrency || 8) <= 4;
  if (lite) return weak ? 0 : 1;
  if (/intel|mali|adreno|radeon\(tm\) graphics/i.test(gpu)) return weak ? 1 : 2;
  return weak ? 2 : 3;
}

const WINDOW = 90;

export class Governor {
  level: Level;
  private ceiling: Level;
  private frames = 0;
  private late = 0;
  private calm = 0;
  private wait = 120; // the first moments after loading say little
  private readonly fixed: boolean;

  constructor(level: Level, lite: boolean) {
    this.level = level;
    this.ceiling = lite ? level : 3;
    this.fixed = new URLSearchParams(location.search).has('quality');
  }

  /** Feed one frame's duration in seconds. True when the level has changed. */
  sample(dt: number) {
    // A pause this long is a hidden tab or a one-off stall, not the machine's pace
    if (this.fixed || dt > 0.25) return false;
    if (this.wait > 0) { this.wait--; return false; }
    this.frames++;
    if (dt > 1 / 40) this.late++;
    if (this.frames < WINDOW) return false;
    const share = this.late / this.frames, was = this.level;
    this.frames = this.late = 0;
    if (share > 0.3 && this.level > 0) {
      this.level = (this.level - 1) as Level;
      // What just failed is not tried again
      this.ceiling = this.level;
      this.calm = 0;
    } else if (share < 0.04 && this.level < this.ceiling) {
      if (++this.calm >= 6) { this.level = (this.level + 1) as Level; this.calm = 0; }
    } else this.calm = 0;
    if (this.level === was) return false;
    this.wait = 180;
    return true;
  }
}
