import { gsap } from 'gsap';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ports, scenes } from '../content';
import { TURN, useTheme } from '../context/ThemeContext';
import { Journey } from '../world/journey';
import { MARKERS, SHOTS } from '../world/shots';
import { focusPort, get, navigate, onNav, refs, set, useExperience } from './store';

const interactive = 'a,button,input,select,textarea,label,.panel';

export default function Experience() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const markers = useRef(new Map<string, HTMLElement>());
  const labels = useRef<(HTMLElement | null)[]>([]);
  const bar = useRef<HTMLDivElement>(null);
  const { theme } = useTheme();
  const themeRef = useRef(theme);
  const active = useExperience(s => s.active);
  const status = useExperience(s => s.status);

  // The still picture holds the stage until the 3D world has faded in over it
  const [faded, setFaded] = useState(false);
  /** Where the sky is now: night 0..1, and whether its twilight is a sunset (1) or a sunrise (0). */
  const sky = useRef({ night: 1, evening: 1 });
  const glow = useRef<HTMLDivElement>(null);

  useEffect(() => {
    themeRef.current = theme;
    const s = sky.current, night = theme === 'dark' ? 1 : 0;
    const apply = () => {
      refs.world?.setSky(s.night, s.evening);
      // Light spreading from the horizon, strongest halfway through
      glow.current?.style.setProperty('--sun', (Math.sin(Math.PI * s.night) ** 1.4).toFixed(3));
      glow.current?.style.setProperty('--high', (1 - s.night).toFixed(3));
      glow.current?.toggleAttribute('data-evening', s.evening > 0.5);
      // Out of the compositor entirely outside twilight, so it costs nothing to scroll past
      glow.current?.toggleAttribute('data-off', s.night === 0 || s.night === 1);
      refs.wake();
    };
    if (!document.documentElement.classList.contains('turning')) {
      s.night = s.evening = night;
      apply();
      return;
    }
    // Starting from a settled sky the direction is set outright; reversed midway it eases across
    if (s.night === 0 || s.night === 1) s.evening = night;
    const tween = gsap.to(s, { night, evening: night, duration: TURN * Math.max(0.5, Math.abs(night - s.night)), ease: 'sine.inOut', onUpdate: apply });
    return () => { tween.kill(); };
  }, [theme]);

  // A lost graphics context gets a fresh canvas and a rebuilt scene
  const [generation, setGeneration] = useState(0);
  const lost = useRef(0);

  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = matchMedia('(pointer: coarse)').matches;
    // outerWidth ignores browser zoom, so zooming in on a computer never switches to the phone version of the scene
    const lite = coarse || Math.max(window.innerWidth, window.outerWidth) < 820;
    const journey = new Journey(reduced, i => { set({ active: i }); if (get().port !== null) focusPort(null); });
    refs.journey = journey;
    let raf = 0, last = 0, dead = false;
    let touched = performance.now(), due = 0;
    let rebuild: ReturnType<typeof setTimeout> | undefined;
    /** True while the footer hides the whole scene. */
    let covered = false;
    let shown = '';

    const frame = (now: number) => {
      raf = 0;
      // Fast screens ask for more frames than the scene needs, and an untouched page needs fewer still
      const gap = refs.world?.interval(now - touched > 30000 || !document.hasFocus()) ?? 0;
      // Keep to a schedule rather than a minimum gap, so 90 Hz screens average 60 instead of dropping to 45
      if (last && gap && !reduced && !covered && now < due - 3) { raf = requestAnimationFrame(frame); return; }
      due = Math.max(due + gap, now + gap / 2);
      const dt = Math.min(0.1, (now - (last || now - 16)) / 1000);
      last = now;
      const moving = journey.tick(dt);
      const p = journey.progress.toFixed(4);
      if (p !== shown) bar.current?.style.setProperty('--p', (shown = p));
      if (!covered) refs.world?.render(journey, dt);
      // Ambient motion needs a steady loop; otherwise draw only when something changes
      if (!document.hidden && ((refs.world && !reduced && !covered) || moving)) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const wake = () => { if (!raf && !dead) raf = requestAnimationFrame(frame); };
    const stir = () => { touched = performance.now(); wake(); };
    const events = ['scroll', 'pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'focus'];
    for (const e of events) addEventListener(e, stir, { passive: true });
    refs.wake = wake;

    // Nothing animates out of sight: the footer's swell rests until it shows, the scene while the footer covers it
    const footer = document.querySelector('.footer');
    const seen = new IntersectionObserver(([en]) => footer!.toggleAttribute('data-seen', en.isIntersecting), { rootMargin: '60px' });
    const over = new IntersectionObserver(([en]) => { covered = en.isIntersecting; wake(); }, { rootMargin: '0px 0px -100% 0px' });
    if (footer) { seen.observe(footer); over.observe(footer); }

    let width = innerWidth;
    const onResize = () => {
      // Rotating or resizing keeps the same section on screen. Height alone changes with the keyboard and address bar
      const at = innerWidth !== width && journey.anchor();
      width = innerWidth;
      journey.measure();
      if (at) { window.scrollTo({ top: journey.positionOf(at), behavior: 'instant' }); journey.snap(); }
      const field = document.activeElement;
      if (field instanceof HTMLElement && field.matches('input,textarea,select')) field.scrollIntoView({ block: 'nearest' });
      refs.world?.resize();
      wake();
    };
    // Pinch zoom: sharpen the visible part shortly after the fingers stop
    let settle = 0, pinched = false;
    const onPinch = () => {
      const v = window.visualViewport!;
      if (!refs.world || (v.scale <= 1.02 && !pinched)) return;
      if (!settle) refs.world.setPinching(true);
      clearTimeout(settle);
      settle = window.setTimeout(() => { settle = 0; pinched = v.scale > 1.02; refs.world?.setPinching(false); wake(); }, 140);
      wake();
    };
    window.visualViewport?.addEventListener('resize', onPinch);
    window.visualViewport?.addEventListener('scroll', onPinch);
    const ro = new ResizeObserver(() => { journey.measure(); wake(); });
    ro.observe(document.body);
    const onPop = () => { refs.world?.flyFromHere(); requestAnimationFrame(() => { journey.snap(); wake(); }); };

    let hot: string | null = null;
    let drag: { x: number; y: number } | null = null;
    const root = document.documentElement;
    const inNetwork = () => scenes[journey.active].id === 'network';
    const free = (e: Event) => !(e.target instanceof Element && e.target.closest(interactive));
    const pickable = () => ['home', 'services'].includes(scenes[journey.active].id);
    const onMove = (e: PointerEvent) => {
      const w = refs.world;
      if (!w) return;
      if (e.pointerType === 'mouse') w.setPointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
      if (drag) {
        w.spinGlobe(e.clientX - drag.x, e.pointerType === 'mouse' ? e.clientY - drag.y : 0);
        drag = { x: e.clientX, y: e.clientY };
        return;
      }
      const next = e.pointerType === 'mouse' && free(e) && pickable() ? w.pick(e.clientX, e.clientY) : null;
      if (next !== hot) {
        hot = next;
        markers.current.forEach((el, k) => el.toggleAttribute('data-hot', !!hot && MARKERS.find(m => m.key === k)?.go === hot));
      }
      root.style.cursor = hot ? 'pointer' : inNetwork() && free(e) ? 'grab' : '';
    };
    const onDown = (e: PointerEvent) => { if (inNetwork() && free(e) && refs.world) drag = { x: e.clientX, y: e.clientY }; };
    const onUp = () => { drag = null; refs.world?.releaseGlobe(); };
    const onClick = (e: MouseEvent) => { if (hot && free(e)) { const to = hot; hot = null; root.style.cursor = ''; navigate(to); } };

    addEventListener('scroll', wake, { passive: true });
    addEventListener('resize', onResize);
    addEventListener('popstate', onPop);
    addEventListener('pointermove', onMove, { passive: true });
    addEventListener('pointerdown', onDown, { passive: true });
    addEventListener('pointerup', onUp);
    addEventListener('pointercancel', onUp);
    addEventListener('click', onClick);
    document.addEventListener('visibilitychange', wake);

    const fallback = () => { set({ status: 'fallback' }); wake(); };
    const start = async () => {
      if (location.hash) {
        navigate(location.hash, false);
        // Web fonts can shift the layout: land again unless the visitor has already moved
        const landed = scrollY;
        void document.fonts.ready.then(() => { if (!dead && Math.abs(scrollY - landed) < 2) navigate(location.hash, false); });
      }
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return fallback();
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        const [{ World }] = await Promise.all([
          import('../world/world'),
          // Lettering on ships and containers is drawn with the site font
          document.fonts.load('800 40px Manrope').catch(() => []),
          document.fonts.load('600 40px Manrope').catch(() => []),
        ]);
        if (dead || !canvas.current) return;
        set({ progress: 0.12 });
        const world = new World(canvas.current, { lite, reduced, night: themeRef.current === 'dark' });
        await world.build((d, n) => { if (!dead) set({ progress: 0.12 + 0.88 * (d / n) }); });
        if (dead) return world.dispose();
        world.markers = markers.current;
        world.portLabels = labels.current;
        world.setSky(sky.current.night, sky.current.evening);
        refs.world = world;
        canvas.current.addEventListener('webglcontextlost', () => {
          if (dead) return;
          refs.world = null;
          fallback();
          // Twice is bad luck; more than that and the still pictures are the better page
          if (lost.current++ < 2) rebuild = setTimeout(() => { set({ status: 'loading', progress: 0 }); setFaded(false); setGeneration(n => n + 1); }, 1500);
        }, { once: true });
        journey.measure();
        wake();
        requestAnimationFrame(() => requestAnimationFrame(() => set({ status: 'ready' })));
        (window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 2000)))(() => { if (!dead) world.whenIdle(); }, { timeout: 8000 });
      } catch (err) {
        console.error('3D scene unavailable, showing still images instead.', err);
        fallback();
      }
    };
    wake();
    clearTimeout((window as { __boot?: number }).__boot);
    void start();

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      clearTimeout(rebuild);
      for (const e of events) removeEventListener(e, stir);
      ro.disconnect();
      seen.disconnect();
      over.disconnect();
      clearTimeout(settle);
      window.visualViewport?.removeEventListener('resize', onPinch);
      window.visualViewport?.removeEventListener('scroll', onPinch);
      removeEventListener('scroll', wake);
      removeEventListener('resize', onResize);
      removeEventListener('popstate', onPop);
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerdown', onDown);
      removeEventListener('pointerup', onUp);
      removeEventListener('pointercancel', onUp);
      removeEventListener('click', onClick);
      document.removeEventListener('visibilitychange', wake);
      refs.world?.dispose();
      refs.world = null;
      refs.journey = null;
    };
  }, [generation]);

  const id = scenes[active].id;
  // False while prerendering and hydrating, so the server markup carries no theme-specific picture
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const side = SHOTS[id].sx > 0 ? 'left' : 'right';

  return (
    <>
      <div className="world" aria-hidden="true" data-loading={status === 'loading' || undefined}>
        {mounted && (!faded || status === 'fallback') && <Still src={`/scenes/${id}-${theme}.webp`} />}
        {status !== 'fallback' && <canvas key={generation} ref={canvas} className="world-canvas" onTransitionEnd={() => setFaded(true)} />}
        {/* Sits on the side away from the text. The wrapper has no box, so both layers blend with the scene */}
        <div ref={glow} className="daybreak" data-off="" data-side={side === 'left' ? 'right' : 'left'}>
          <div className="horizon" />
          <div className="sun" />
        </div>
        <div className="scrim scrim-left" data-on={side === 'left' || undefined} />
        <div className="scrim scrim-right" data-on={side === 'right' || undefined} />
        <div className="scrim scrim-bottom" />
        <div className="scrim scrim-top" />
      </div>

      <div className="markers">
        {MARKERS.map(m => {
          const ref = (el: HTMLElement | null) => { if (el) markers.current.set(m.key, el); else markers.current.delete(m.key); };
          return m.go
            ? <a key={m.key} ref={ref} href={m.go} onClick={onNav} className="marker marker-go" tabIndex={-1}><i /><span>{m.label}</span></a>
            : <span key={m.key} ref={ref} className="marker" aria-hidden="true"><i /><span>{m.label}</span></span>;
        })}
        {ports.map((p, i) => (
          <span key={p.name} ref={el => { labels.current[i] = el; }} className="port-label" data-port={p.name} data-origin={p.origin || undefined} aria-hidden="true">{p.name}</span>
        ))}
      </div>

      <div ref={bar} className="route" role="navigation" aria-label="Scenes">
        <span className="route-line" aria-hidden="true" />
        <ol>
          {scenes.map((s, i) => (
            <li key={s.id}>
              <a href={`#${s.id}`} onClick={onNav} aria-label={s.label} aria-current={i === active ? 'true' : undefined}><span>{s.label}</span><i /></a>
            </li>
          ))}
        </ol>
      </div>
      <Loader />
    </>
  );
}

/** Cross-fades the still images: the old one stays until its replacement has loaded and faded in. */
function Still({ src }: { src: string }) {
  const [stack, setStack] = useState([src]);
  const top = stack[stack.length - 1];
  if (top !== src) setStack([top, src]);
  return stack.map(s => (
    <img
      key={s} className="world-still" src={s} alt=""
      onLoad={e => e.currentTarget.setAttribute('data-in', '')}
      onTransitionEnd={() => { if (s === src) setStack([s]); }}
    />
  ));
}

function Loader() {
  const status = useExperience(s => s.status);
  const progress = useExperience(s => s.progress);
  const pct = Math.round(progress * 100);
  return (
    <div className="loader" data-done={status !== 'loading' || undefined} role="progressbar" aria-label="Loading the 3D view" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ transform: `scaleX(${progress})` }} />
    </div>
  );
}
