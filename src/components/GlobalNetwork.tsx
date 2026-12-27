import { ports, routes } from '../content';
import { focusPort, useExperience } from '../experience/store';
import Scene from './Scene';

const linked = (i: number) => routes.filter(r => r.includes(i)).map(([a, b]) => ports[a === i ? b : a].name);

function PortList({ title, origin }: { title: string; origin: boolean }) {
  const focus = useExperience(s => s.port);
  return (
    <div>
      <h3 className={origin ? 'legend legend-origin' : 'legend'}>{title}</h3>
      <ul className="ports">
        {ports.map((p, i) => p.origin === origin && (
          <li key={p.name}>
            <button
              type="button" aria-pressed={focus === i}
              onClick={() => focusPort(focus === i ? null : i)}
              onPointerEnter={e => e.pointerType === 'mouse' && focusPort(i)}
              onPointerLeave={e => e.pointerType === 'mouse' && focusPort(null)}
              onFocus={e => e.currentTarget.matches(':focus-visible') && focusPort(i)}
              onBlur={() => focusPort(null)}
            >
              {p.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function GlobalNetwork() {
  const focus = useExperience(s => s.port);
  return (
    <Scene id="network" size="long" labelledBy="network-title">
      <p className="kicker">Global Network</p>
      <h2 id="network-title">Connecting India to the World</h2>
      <p className="lede">
        Our shipping network spans major ports across Asia, Europe, and the Middle East, ensuring reliable transit for
        your cargo.
      </p>
      <PortList title="Indian Ports (Origin)" origin />
      <PortList title="International Destinations" origin={false} />
      <p className="route-note" aria-live="polite">
        {focus === null ? 'Active Shipping Routes' : <><strong>{ports[focus].name}</strong> {linked(focus).join(', ')}</>}
      </p>
    </Scene>
  );
}
