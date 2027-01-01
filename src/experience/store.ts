import { useSyncExternalStore } from 'react';
import type { Journey } from '../world/journey';
import type { World } from '../world/world';

type State = { active: number; status: 'loading' | 'ready' | 'fallback'; progress: number; port: number | null; service: string };

let state: State = { active: 0, status: 'loading', progress: 0, port: null, service: '' };
const server = state;
const listeners = new Set<() => void>();

export const refs: { journey: Journey | null; world: World | null; wake: () => void } = { journey: null, world: null, wake: () => {} };

export function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach(l => l());
}
export const get = () => state;

export function useExperience<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l); }, () => pick(state), () => pick(server));
}

export function focusPort(port: number | null) {
  if (refs.world) refs.world.portFocus = port;
  set({ port });
  refs.wake();
}

/** Jump the page and fly the camera straight there. */
export function navigate(hash: string, push = true) {
  const el = document.getElementById(hash.slice(1));
  if (!el) return;
  refs.world?.flyFromHere();
  if (push && location.hash !== hash) history.pushState(null, '', hash);
  window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY, behavior: 'instant' });
  refs.journey?.snap();
  refs.wake();
  el.focus({ preventScroll: true });
}

/** Click handler for in-page links. Leaves modified clicks to the browser. */
export function onNav(e: React.MouseEvent<HTMLAnchorElement>) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  const hash = e.currentTarget.hash;
  if (!hash) return;
  e.preventDefault();
  navigate(hash);
}
