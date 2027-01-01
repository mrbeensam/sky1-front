import { scenes } from '../content';
import { clamp01, smooth } from './math';

/**
 * Turns page scroll into a position along the journey. Independent of WebGL, so text reveals and
 * navigation keep working when 3D is unavailable. Native scrolling is never intercepted.
 */
export class Journey {
  /** Whole numbers are scenes; fractions are the flight between them. */
  s = 0;
  /** Progress through the current scene's hold, 0..1. */
  local = 0;
  progress = 0;
  active = 0;
  private y = -1;
  /** Runs 0 to 1 after a jump, so the new scene's text eases in while the camera flies to it. */
  private enter = 1;
  private spans: { el: HTMLElement; a: number; b: number }[] = [];
  private reveal: number[] = [];
  private max = 1;

  private reduced: boolean;
  private onScene: (i: number) => void;

  constructor(reduced: boolean, onScene: (i: number) => void) {
    this.reduced = reduced;
    this.onScene = onScene;
    this.measure();
  }

  measure = () => {
    const vh = window.innerHeight;
    // A stage taller than the screen scrolls to its end before it pins
    for (const stage of document.querySelectorAll<HTMLElement>('[data-scene] > .stage')) {
      stage.style.setProperty('--top', `${Math.min(0, vh - stage.offsetHeight)}px`);
    }
    this.max = Math.max(1, document.documentElement.scrollHeight - vh);
    this.spans = scenes.flatMap(({ id }) => {
      const el = document.querySelector<HTMLElement>(`[data-scene="${id}"]`);
      if (!el) return [];
      const a = el.getBoundingClientRect().top + window.scrollY;
      return [{ el, a, b: Math.max(a, a + el.offsetHeight - vh) }];
    });
  };

  /** Where the visitor is, in terms that survive a change of layout. */
  anchor() {
    const sp = this.spans[this.active];
    return sp && { i: this.active, k: sp.b > sp.a ? clamp01((window.scrollY - sp.a) / (sp.b - sp.a)) : 0 };
  }

  /** The scroll position that matches an anchor in the current layout. */
  positionOf({ i, k }: { i: number; k: number }) {
    const sp = this.spans[i];
    return sp ? sp.a + (sp.b - sp.a) * k : window.scrollY;
  }

  /** Skip damping, e.g. after a navigation jump. */
  snap() { this.y = window.scrollY; if (!this.reduced) this.enter = 0; }

  /** Returns true while still easing towards the scroll position. */
  tick(dt: number) {
    const target = window.scrollY;
    if (this.y < 0 || this.reduced) this.y = target;
    this.y += (target - this.y) * (1 - Math.exp(-dt * 9));
    if (Math.abs(target - this.y) < 0.2) this.y = target;
    const y = this.y, sp = this.spans;
    if (!sp.length) return false;

    let i = 0;
    while (i < sp.length - 1 && y >= sp[i + 1].a) i++;
    const cur = sp[i], next = sp[i + 1];
    this.local = cur.b > cur.a ? clamp01((y - cur.a) / (cur.b - cur.a)) : 0;
    this.s = next && y > cur.b ? i + clamp01((y - cur.b) / (next.a - cur.b)) : i;
    this.progress = clamp01(y / this.max);

    this.enter = Math.min(1, this.enter + dt / 0.9);
    const fade = smooth(0.2, 1, this.enter);

    sp.forEach(({ el }, k) => {
      const d = this.s - k;
      const r = this.reduced ? 1 : fade * (d < 0 ? smooth(-0.56, -0.14, d) : 1 - smooth(0.2, 0.6, d));
      const q = Math.round(r * 200) / 200;
      if (this.reveal[k] !== q) {
        this.reveal[k] = q;
        el.style.setProperty('--r', String(q));
        el.toggleAttribute('data-off', q < 0.02);
      }
    });
    const active = Math.min(sp.length - 1, Math.round(this.s));
    if (active !== this.active) { this.active = active; this.onScene(active); }
    return this.y !== target || this.enter < 1;
  }
}
