import { ArrowRight, ArrowUpRight, FileText, Package, Plane, Ship, Truck, Warehouse } from 'lucide-react';
import { services, type ServiceId } from '../content';
import { navigate, onNav, set } from '../experience/store';
import Scene from './Scene';

const icons: Record<ServiceId, typeof Ship> = { ocean: Ship, air: Plane, inland: Truck, customs: FileText, forwarding: Package, warehousing: Warehouse };

/** Services that match one option in the enquiry form exactly. */
const preset: Partial<Record<ServiceId, string>> = { air: 'air', customs: 'customs', forwarding: 'forwarding', warehousing: 'warehousing' };

export default function Services() {
  return (
    <>
      <Scene id="services" labelledBy="services-title">
        <p className="kicker">Our Services</p>
        <h2 id="services-title">Comprehensive Shipping Solutions</h2>
        <p className="lede">
          From container shipping to customs clearance, we provide end-to-end logistics services designed for
          businesses trading internationally.
        </p>
        <ul className="index">
          {services.map(s => {
            const Icon = icons[s.id];
            return (
              <li key={s.id}>
                <a href={`#${s.id}`} onClick={onNav}><Icon size={18} strokeWidth={1.7} aria-hidden="true" /> <span>{s.title}</span> <ArrowRight size={16} className="go" aria-hidden="true" /></a>
              </li>
            );
          })}
        </ul>
      </Scene>
      {services.map((s, i) => {
        const Icon = icons[s.id];
        return (
          <Scene key={s.id} id={s.id} side={s.side} align={i % 3 === 1 ? 'center' : 'end'} labelledBy={`${s.id}-title`}>
            <Icon className="service-icon" size={34} strokeWidth={1.4} aria-hidden="true" />
            <h3 id={`${s.id}-title`} className="service-title">{s.title}</h3>
            <p className="lede">{s.desc}</p>
            <ul className="tags" aria-label={`${s.title} options`}>{s.tags.map(t => <li key={t}>{t}</li>)}</ul>
            <a
              href="#contact" className="text-link" aria-label={`Request a quote for ${s.title}`}
              onClick={e => { e.preventDefault(); set({ service: preset[s.id] ?? '' }); navigate('#contact'); }}
            >
              Request a Quote <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </Scene>
        );
      })}
    </>
  );
}
