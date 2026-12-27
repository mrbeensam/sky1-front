import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

type Theme = 'light' | 'dark';

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
}

const KEY = 'skybliss-scene';
const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

/** Night (dark) is the default look; the choice drives both the interface and the 3D lighting. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>('dark');

  useEffect(() => {
    // Read after hydration so the prerendered markup always matches
    try { if (localStorage.getItem(KEY) === 'light') setTheme('light'); } catch { /* storage blocked */ }
  }, []);

  const toggleTheme = () => setTheme(prev => {
    const next = prev === 'light' ? 'dark' : 'light';
    document.documentElement.classList.toggle('dark', next === 'dark');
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
