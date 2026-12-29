import { ArrowDown, ArrowRight } from 'lucide-react';
import { onNav } from '../experience/store';
import Scene from './Scene';

const lines = ['Global Shipping &', 'Logistics Solutions', 'You Can Trust'];

export default function Hero() {
  return (
    <Scene id="home" labelledBy="home-title">
      <p className="kicker rise">India's Trusted Shipping Partner</p>
      <h1 id="home-title" className="display">
        {lines.map((l, i) => <span key={l} className="line"><span style={{ '--i': i } as React.CSSProperties}>{l} </span></span>)}
      </h1>
      <p className="lede rise" style={{ '--i': 3 } as React.CSSProperties}>
        Sky Bliss Container Line delivers reliable international container shipping services,
        connecting Indian ports to major destinations worldwide with precision and care.
      </p>
      <div className="actions rise" style={{ '--i': 4 } as React.CSSProperties}>
        <a href="#contact" onClick={onNav} className="btn btn-primary">Request a Quote <ArrowRight size={17} aria-hidden="true" /></a>
        <a href="#services" onClick={onNav} className="btn btn-ghost">Explore Services</a>
      </div>
      <p className="scroll-cue rise" style={{ '--i': 5 } as React.CSSProperties} aria-hidden="true"><span><ArrowDown size={15} /></span> Scroll</p>
    </Scene>
  );
}
