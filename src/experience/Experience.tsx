import { useEffect, useRef } from 'react';
import { ports, scenes } from '../content';
import { useTheme } from '../context/ThemeContext';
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

  useEffect(() => {
    themeRef.current = theme;
    refs.world?.setNight(theme === 'dark');
    refs.wake();
  }, [theme]);

  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = matchMedia('(pointer: coarse)').matches;
    // outerWidth ignores browser zoom, so zooming in on a computer never switches to the phone version of the scene
    const lite = coarse || Math.max(window.innerWidth, window.outerWidth) < 820;
    const journey = new Journey(reduced, i => { set({ active: i }); if (get().port !== null) focusPort(null); });
    refs.journey = journey;
    let raf = 0, last = 0, dead = false;

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.1, (now - (last || now - 16)) / 1000);
      last = now;
      const moving = journey.tick(dt);
      bar.current?.style.setProperty('--p', journey.progress.toFixed(4));
      refs.world?.render(journey, dt);
      // Ambient motion needs a steady loop; otherwise draw only when something changes
      if (!document.hidden && ((refs.world && !reduced) || moving)) raf = requestAnimationFrame(frame);
      else last = 0;
    };
    const wake = () => { if (!raf && !dead) raf = requestAnimationFrame(frame); };
    refs.wake = wake;

    const onResize = () => { journey.measure(); refs.world?.resize(); wake(); };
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
    const onUp = () => { drag = null; };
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
      if (location.hash) navigate(location.hash, false);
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
        world.setNight(themeRef.current === 'dark');
        refs.world = world;
        canvas.current.addEventListener('webglcontextlost', () => { refs.world = null; fallback(); }, { once: true });
        journey.measure();
        wake();
        requestAnimationFrame(() => requestAnimationFrame(() => set({ status: 'ready' })));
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
      ro.disconnect();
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
  }, []);

  const id = scenes[active].id;
  const side = SHOTS[id].sx > 0 ? 'left' : 'right';

  return (
    <>
      <div className="world" aria-hidden="true">
        {status === 'fallback'
          ? <img key={id + theme} className="world-still" src={`/scenes/${id}-${theme}.webp`} alt="" />
          : <canvas ref={canvas} className="world-canvas" />}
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
              <a href={`#${s.id}`} onClick={onNav} aria-current={i === active ? 'true' : undefined}><span>{s.label}</span><i /></a>
            </li>
          ))}
        </ol>
      </div>
      <Loader />
    </>
  );
}

function Loader() {
  const status = useExperience(s => s.status);
  const progress = useExperience(s => s.progress);
  const pct = Math.round(progress * 100);
  return (
    <div className="loader" data-done={status !== 'loading' || undefined} role="progressbar" aria-label="Loading" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <p className="loader-name">Sky Bliss <span>Container Line</span></p>
      <div className="loader-track"><i style={{ transform: `scaleX(${progress})` }} /></div>
      <p className="loader-pct">{pct}%</p>
    </div>
  );
}
