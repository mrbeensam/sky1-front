import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, LoaderCircle, Moon, RefreshCw, Ship, Sun } from 'lucide-react';
import { API, ApiError, post } from '../api';
import { useTheme } from '../context/ThemeContext';
import { EMAIL } from '../content';

/** Filled by the backend from its own records; values it does not have yet are null. */
type Shipment = {
  trackingId: string | null; bookingRef: string; status: string; origin: string; destination: string; container: string;
  containerNumber: string | null; vessel: string | null; voyage: string | null; eta: string | null; location: string | null; updatedAt: string | null;
  stages: { name: string; done: boolean; current: boolean; at: string | null }[];
  history: { at: string; status: string; location: string; note: string }[];
};

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
// Anything that is not a date is shown as the source wrote it
const day = (v: string) => (Number.isNaN(Date.parse(v)) ? v : new Date(v).toLocaleDateString('en-IN', { dateStyle: 'medium' }));
const needsEmail = (id: string) => /^\s*SB-/i.test(id);

export default function TrackingPage() {
  const { theme, toggleTheme } = useTheme();
  const [id, setId] = useState(() => new URLSearchParams(location.search).get('id') ?? '');
  const [email, setEmail] = useState('');
  const [found, setFound] = useState<Shipment | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);

  const lookUp = async () => {
    if (busy.current || !id.trim()) return;
    busy.current = true;
    setLoading(true);
    setError('');
    try {
      setFound(await post<Shipment>('/api/track', { ref: id.trim(), email: email.trim() }));
    } catch (err) {
      setFound(null);
      setError((err as ApiError).message);
    }
    busy.current = false;
    setLoading(false);
  };

  // A tracking ID in the address is looked up straight away
  const first = useRef(true);
  useEffect(() => {
    if (first.current && API && /^\s*SBT-/i.test(id)) void lookUp();
    first.current = false;
  });

  const facts: [string, string | null][] = found ? [
    ['Origin', found.origin], ['Destination', found.destination],
    ['Container', [found.container, found.containerNumber].filter(Boolean).join(' · ')],
    ['Vessel', found.vessel && [found.vessel, found.voyage].filter(Boolean).join(' · ')],
    ['Estimated arrival', found.eta && day(found.eta)], ['Latest location', found.location],
  ] : [];

  return (
    <div className="track-page">
      <header>
        <a href="/" className="brand" aria-label="Sky Bliss Container Line, home">
          <span className="brand-mark"><Ship size={20} strokeWidth={1.9} aria-hidden="true" /></span>
          <span className="brand-text">Sky Bliss<small>Container Line</small></span>
        </a>
        <div className="nav-actions">
          <a href="/#tracking" className="btn btn-ghost"><ArrowLeft size={16} aria-hidden="true" /> Website</a>
          <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to day view' : 'Switch to night view'}>
            {theme === 'dark' ? <Sun size={19} aria-hidden="true" /> : <Moon size={19} aria-hidden="true" />}
          </button>
        </div>
      </header>

      <main>
        <p className="kicker">Shipment Tracking</p>
        <h1>Track Your Shipment</h1>
        {!API ? <p className="card">Online tracking is not available yet. Email <a href={`mailto:${EMAIL}`}>{EMAIL}</a> with your booking reference.</p> : (
          <form className="card search" onSubmit={e => { e.preventDefault(); void lookUp(); }}>
            <div>
              <label htmlFor="id">Tracking ID or booking number</label>
              <input id="id" value={id} onChange={e => setId(e.target.value)} placeholder="SBT-XXXXXXXXXXXX" required maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
            </div>
            {needsEmail(id) && (
              <div>
                <label htmlFor="email">Email used for the booking</label>
                <input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)} required maxLength={160} autoComplete="email" />
              </div>
            )}
            <button className="btn btn-primary" disabled={loading}>{loading ? <>Checking <LoaderCircle size={17} className="spin" aria-hidden="true" /></> : 'Track shipment'}</button>
          </form>
        )}
        {error && <p className="card problem" role="alert">{error}</p>}

        <div aria-live="polite">
          {found && (
            <div className="result" key={found.trackingId ?? found.bookingRef}>
              <section className="card">
                <div className="summary">
                  <div>
                    <p className="small">{found.trackingId ? 'Tracking ID' : 'Booking number'}</p>
                    <p className="code">{found.trackingId ?? found.bookingRef}</p>
                  </div>
                  <span className="status" data-bad={found.status === 'Rejected' || undefined}>{found.status}</span>
                </div>
                {found.stages.length > 0 && (
                  <ol className="progress" aria-label="Shipment progress">
                    {found.stages.map(s => (
                      <li key={s.name} data-done={s.done || undefined} aria-current={s.current ? 'step' : undefined}>
                        <i aria-hidden="true">{s.done && <Check size={13} />}</i>
                        <span>{s.name}</span>
                        {s.at && <time dateTime={s.at}>{day(s.at)}</time>}
                      </li>
                    ))}
                  </ol>
                )}
                <dl>
                  {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd className={value ? undefined : 'small'}>{value || 'Not available yet'}</dd></div>)}
                </dl>
              </section>
              <section className="card">
                <h2>Shipment history</h2>
                <ol className="history">
                  {found.history.map(h => (
                    <li key={h.at + h.status}>
                      <strong>{h.status}</strong>{h.location && ` · ${h.location}`}
                      <time dateTime={h.at}>{when(h.at)}</time>
                      {h.note && <span>{h.note}</span>}
                    </li>
                  ))}
                </ol>
                <div className="summary">
                  <p className="small">{found.updatedAt ? `Last update ${when(found.updatedAt)}. ` : ''}Updates are recorded by our team; this is not live GPS tracking.</p>
                  <button type="button" className="btn btn-ghost" onClick={() => void lookUp()} disabled={loading}><RefreshCw size={16} className={loading ? 'spin' : undefined} aria-hidden="true" /> Refresh</button>
                </div>
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
