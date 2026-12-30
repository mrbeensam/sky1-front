import { useState } from 'react';
import { ArrowRight } from 'lucide-react';

/** The short search on the home page; results open on the tracking page. */
export default function ShipmentStatus() {
  const [id, setId] = useState('');
  return (
    <form action="/track.html" className="track">
      <label htmlFor="tracking-ref">Tracking ID or booking number</label>
      <div className="track-row">
        <input id="tracking-ref" name="id" value={id} onChange={e => setId(e.target.value)} placeholder="SBT-XXXXXXXXXXXX" required maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="search" />
        <button className="btn btn-primary">Track <ArrowRight size={17} aria-hidden="true" /></button>
      </div>
      <p className="hint">See status, progress and history on the tracking page.</p>
    </form>
  );
}
