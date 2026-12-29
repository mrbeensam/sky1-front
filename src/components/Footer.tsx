import { ArrowUp } from 'lucide-react';
import { EMAIL, footerLinks } from '../content';
import { onNav } from '../experience/store';
import Brand from './Brand';

export default function Footer() {
  return (
    <footer className="footer">
      {/* One drawing per line, so each slides as a finished layer and nothing is repainted */}
      <div className="footer-swell" aria-hidden="true">
        {[0, 1, 2].map(i => (
          <svg key={i} viewBox="0 0 1440 60" preserveAspectRatio="none" style={{ '--i': i } as React.CSSProperties}>
            <path d="M-240 30 Q-120 8 0 30 T240 30 T480 30 T720 30 T960 30 T1200 30 T1440 30 T1680 30" />
          </svg>
        ))}
      </div>
      <div className="footer-grid">
        <div className="footer-brand">
          <Brand />
          <p>Your trusted shipping agency in India, providing comprehensive international container shipping and logistics solutions.</p>
          <a href={`mailto:${EMAIL}`} className="footer-mail">{EMAIL}</a>
        </div>
        {Object.entries(footerLinks).map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2>{title}</h2>
            <ul>{links.map(l => <li key={l.label}><a href={l.href} onClick={onNav}>{l.label}</a></li>)}</ul>
          </nav>
        ))}
      </div>
      <div className="footer-base">
        <p>&copy; {new Date().getFullYear()} Sky Bliss Container Line. All rights reserved.</p>
        <a href="#home" onClick={onNav}>Back to top <ArrowUp size={15} aria-hidden="true" /></a>
      </div>
    </footer>
  );
}
