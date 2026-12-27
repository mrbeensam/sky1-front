import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { sendEnquiry, toText } from '../enquiry';
import FormStatus, { type Status } from './FormStatus';
import Scene from './Scene';

export default function Tracking() {
  const [ref, setRef] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const fields = { 'Booking No. or Container ID': ref };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ref.trim()) {
      setError('Enter your booking number or container ID.');
      document.getElementById('tracking-ref')?.focus();
      return;
    }
    setStatus('sending');
    try { setStatus(await sendEnquiry(`Shipment status request: ${ref.trim()}`, fields)); } catch { setStatus('error'); }
  };

  return (
    <Scene id="tracking" align="end" labelledBy="tracking-title">
      <p className="kicker">Shipment Tracking</p>
      <h2 id="tracking-title">Track Your Shipment</h2>
      <p className="lede">For actual shipment tracking, contact our team with your booking reference.</p>
      <form onSubmit={submit} noValidate className="track">
        <label htmlFor="tracking-ref">Booking No. or Container ID</label>
        <div className="track-row">
          <input
            id="tracking-ref" value={ref} autoComplete="off" required
            onChange={e => { setRef(e.target.value); setError(''); setStatus('idle'); }}
            aria-invalid={!!error} aria-describedby={error ? 'tracking-error' : undefined}
          />
          <button className="btn btn-primary" disabled={status === 'sending'}>{status === 'sending' ? 'Sending' : 'Request status'} <ArrowRight size={17} aria-hidden="true" /></button>
        </div>
        {error && <p id="tracking-error" className="field-error">{error}</p>}
        <FormStatus status={status} text={toText(fields)} />
      </form>
    </Scene>
  );
}
