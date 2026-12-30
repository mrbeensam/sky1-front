import { useRef, useState } from 'react';
import { ArrowRight, LoaderCircle } from 'lucide-react';
import { API } from '../api';
import { sendEnquiry, toText } from '../enquiry';
import BookButton from './Booking';
import FormStatus, { type Status } from './FormStatus';
import Scene from './Scene';
import ShipmentStatus from './ShipmentStatus';

/** Booking numbers vary by carrier, so only clearly unusable input is turned away. */
const problem = (v: string) =>
  !v ? 'Enter your booking number or container ID.'
    : !/^(?=.*\d)[A-Za-z0-9 ./_-]{4,40}$/.test(v) ? 'Check the reference: 4 to 40 letters and numbers, including at least one number.'
      : '';

export default function Tracking() {
  return (
    <Scene id="tracking" labelledBy="tracking-title">
      <p className="kicker">Shipment Tracking</p>
      <h2 id="tracking-title">Track Your Shipment</h2>
      <p className="lede">{API ? 'Enter your tracking ID or booking number to see the latest status.' : 'For actual shipment tracking, contact our team with your booking reference.'}</p>
      {API ? <><ShipmentStatus /><BookButton /></> : <StatusRequest />}
    </Scene>
  );
}

/** Without the booking system, a status request is sent to the team instead. */
function StatusRequest() {
  const [ref, setRef] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const busy = useRef(false);
  const fields = { 'Booking No. or Container ID': ref.trim() };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy.current) return;
    const found = problem(ref.trim());
    setError(found);
    if (found) { document.getElementById('tracking-ref')?.focus(); return; }
    busy.current = true;
    setStatus('sending');
    try { setStatus(await sendEnquiry(`Shipment status request: ${ref.trim()}`, fields)); } catch { setStatus('error'); }
    busy.current = false;
  };

  return (
      <form onSubmit={submit} noValidate className="track">
        <label htmlFor="tracking-ref">Booking No. or Container ID</label>
        <div className="track-row">
          <input
            id="tracking-ref" value={ref} autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="send" maxLength={40} required
            onChange={e => { setRef(e.target.value); setError(''); setStatus('idle'); }}
            aria-invalid={!!error} aria-describedby={error ? 'tracking-error tracking-hint' : 'tracking-hint'}
          />
          <button className="btn btn-primary" disabled={status === 'sending'}>
            {status === 'sending' ? <>Sending <LoaderCircle size={17} className="spin" aria-hidden="true" /></> : <>Request status <ArrowRight size={17} aria-hidden="true" /></>}
          </button>
        </div>
        {error && <p id="tracking-error" className="field-error" role="alert">{error}</p>}
        <p id="tracking-hint" className="hint">This sends a status request to our team. It is not live tracking.</p>
        <FormStatus status={status} text={toText(fields)} />
      </form>
  );
}
