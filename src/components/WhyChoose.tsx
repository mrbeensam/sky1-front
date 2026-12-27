import { BarChart3, Clock, DollarSign, Headphones, Shield, Zap } from 'lucide-react';
import { reasons } from '../content';
import Scene from './Scene';

const icons = [Clock, Shield, Headphones, DollarSign, BarChart3, Zap];

export default function WhyChoose() {
  return (
    <Scene id="why" wide labelledBy="why-title">
      <p className="kicker">Why Sky Bliss</p>
      <h2 id="why-title">Why Choose Sky Bliss?</h2>
      <p className="lede">
        We combine industry expertise with a customer-first approach to deliver logistics solutions that work for your
        business.
      </p>
      <ul className="reasons">
        {reasons.map((r, i) => {
          const Icon = icons[i];
          return (
            <li key={r.title}>
              <Icon size={20} strokeWidth={1.6} aria-hidden="true" />
              <h3>{r.title}</h3>
              <p>{r.desc}</p>
            </li>
          );
        })}
      </ul>
    </Scene>
  );
}
