import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { navLinks, scenes, services } from '../content';
import { useTheme } from '../context/ThemeContext';
import { onNav, useExperience } from '../experience/store';
import Brand from './Brand';

const sectionOf = (id: string) =>
  id === 'values' ? 'about' : services.some(s => s.id === id) ? 'services' : id;

const sectionFor = (href: string) => (href.startsWith('#') ? href.slice(1) : 'tracking');

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const calm = useReducedMotion();
  const { theme, toggleTheme } = useTheme();
  const active = useExperience(s => sectionOf(scenes[s.active].id));
  const toggle = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'hidden';
    menu.current?.querySelector('a')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); toggle.current?.focus(); }
      if (e.key !== 'Tab') return;
      // Keep focus between the menu and its close button
      const items = [toggle.current!, ...menu.current!.querySelectorAll<HTMLElement>('a')];
      const i = items.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
    };
    addEventListener('keydown', onKey);
    // Rotating to a wide screen brings back the full bar, so the menu steps aside
    const wide = matchMedia('(min-width: 1081px)');
    const onWide = () => { if (wide.matches) setOpen(false); };
    wide.addEventListener('change', onWide);
    return () => { document.body.style.overflow = ''; removeEventListener('keydown', onKey); wide.removeEventListener('change', onWide); };
  }, [open]);

  const go = (e: React.MouseEvent<HTMLAnchorElement>) => { document.body.style.overflow = ''; setOpen(false); onNav(e); };

  return (
    // layoutRoot: the header is fixed, so the indicator must not measure how far the page has scrolled
    <motion.header layoutRoot className="nav" data-solid={active !== 'home' || undefined}>
      <Brand />
      <nav className="nav-links" aria-label="Main">
        {navLinks.map(({ label, href }) => {
          const on = active === sectionFor(href);
          return (
            <a key={href} href={href} onClick={onNav} aria-current={on ? 'true' : undefined}>
              {label}
              {on && <motion.i layoutId="nav-indicator" transition={{ type: 'spring', duration: 0.45, bounce: 0 }} />}
            </a>
          );
        })}
      </nav>
      <div className="nav-actions">
        <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to day view' : 'Switch to night view'}>
          {theme === 'dark' ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}
        </button>
        <a href="#contact" onClick={onNav} className="btn btn-primary nav-cta">Get Quote</a>
        <button ref={toggle} type="button" className="icon-btn nav-toggle" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? 'Close menu' : 'Open menu'}>
          {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div
            ref={menu} id="mobile-menu" className="mobile-menu"
            initial={{ clipPath: 'inset(0 0 100% 0)' }} animate={{ clipPath: 'inset(0 0 0% 0)' }} exit={{ clipPath: 'inset(0 0 100% 0)' }}
            transition={{ duration: calm ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            <nav aria-label="Mobile">
              {navLinks.map(({ label, href }, i) => (
                <a key={href} href={href} style={{ '--i': i } as React.CSSProperties} onClick={go} aria-current={active === sectionFor(href) ? 'true' : undefined}>{label}</a>
              ))}
            </nav>
            <a href="#contact" onClick={go} className="btn btn-primary">Get Quote</a>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
