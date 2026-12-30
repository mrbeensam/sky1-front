import { useRef, useState } from 'react';
import { ArrowRight, LoaderCircle } from 'lucide-react';
import { ApiError, post } from '../api';

type Shipment = {
  ref: string; status: string; origin: string; destination: string; container: string;
  events: { at: string; status: string; location: string; note: string }[];
};

/** Looks up a booking and shows what staff have recorded about it. */
export default function ShipmentStatus() {
  const [ref, setRef] = useState('');
  const [email, setEmail] = useState('');
  const [found, setFound] = useState<Shipment | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError('');
    setFound(null);
    try { setFound(await post<Shipment>('/api/track', { ref: ref.trim(), email: email.trim() })); }
    catch (err) { setError((err as ApiError).message); }
    busy.current = false;
    setLoading(false);
  };

  return (
    <form onSubmit={submit} className="track">
      <label htmlFor="tracking-ref">Booking number</label>
      <input id="tracking-ref" value={ref} onChange={e => setRef(e.target.value)} placeholder="SB-XXXXXXXX" required maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
      <label htmlFor="tracking-email">Email used for the booking</label>
      <div className="track-row">
        <input id="tracking-email" type="email" value={email} onChange={e => setEmail(e.target.value)} required maxLength={160} autoComplete="email" enterKeyHint="search" />
        <button className="btn btn-primary" disabled={loading}>
          {loading ? <>Checking <LoaderCircle size={17} className="spin" aria-hidden="true" /></> : <>Track <ArrowRight size={17} aria-hidden="true" /></>}
        </button>
      </div>
      <p className="hint">Our team records each update. This is not live GPS tracking.</p>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div role="status">
        {found && (
          <div className="shipment">
            <h3>{found.ref}: {found.status}</h3>
            <p>{found.origin} → {found.destination} · {found.container}</p>
            <ol>
              {[...found.events].reverse().map(ev => (
                <li key={ev.at + ev.status}>
                  <strong>{ev.status}</strong>{ev.location && ` · ${ev.location}`}
                  <time dateTime={ev.at}>{new Date(ev.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</time>
                  {ev.note && <span>{ev.note}</span>}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </form>
  );
}
