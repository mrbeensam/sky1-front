import { ArrowRight } from 'lucide-react';
import { highlights } from '../content';
import { onNav } from '../experience/store';
import Scene from './Scene';

export default function About() {
  return (
    <>
      <Scene id="about" labelledBy="about-title" size="long">
        <p className="kicker">About Sky Bliss</p>
        <h2 id="about-title">Your Trusted Partner in International Shipping</h2>
        <p className="lede">
          Sky Bliss Container Line is a shipping agency based in India, specializing in international container
          shipping and freight forwarding services. We bridge the gap between Indian exporters and importers with
          global markets, providing comprehensive logistics solutions tailored to your needs.
        </p>
        <p>
          With a focus on reliability, transparency, and customer satisfaction, we handle everything from booking and
          documentation to customs clearance and last-mile delivery coordination.
        </p>
        <a href="#services" onClick={onNav} className="text-link">Discover Our Services <ArrowRight size={16} aria-hidden="true" /></a>
      </Scene>
      <Scene id="values" side="right" labelledBy="values-title">
        <h2 id="values-title" className="sr-only-title">How we work</h2>
        <ul className="ledger">
          {highlights.map(h => (
            <li key={h.title}>
              <h3>{h.title}</h3>
              <p>{h.desc}</p>
            </li>
          ))}
        </ul>
      </Scene>
    </>
  );
}
