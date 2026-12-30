import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

type Theme = 'light' | 'dark';

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
}

const KEY = 'skybliss-scene';
/** Length of a sunrise or sunset in seconds. Matches `.turning` in index.css. */
export const TURN = 2.6;
let turned = 0;
const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

/** Night (dark) is the default look; the choice drives both the interface and the 3D lighting. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>('dark');

  useEffect(() => {
    // Read after hydration so the prerendered markup always matches
    try { if (localStorage.getItem(KEY) === 'light') setTheme('light'); } catch { /* storage blocked */ }
  }, []);

  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#071A2B' : '#DDD9D0');
  }, [theme]);

  const toggleTheme = () => setTheme(prev => {
    const next = prev === 'light' ? 'dark' : 'light';
    const root = document.documentElement;
    // The slow cross-fade belongs to a click on the toggle only, never to page load
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.classList.add('turning');
      clearTimeout(turned);
      turned = window.setTimeout(() => root.classList.remove('turning'), TURN * 1000 + 200);
    }
    root.classList.toggle('dark', next === 'dark');
    try { localStorage.setItem(KEY, next); } catch { /* storage blocked */ }
    return next;
  });

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
}
