import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarPlus, LoaderCircle, X } from 'lucide-react';
import { ApiError, post } from '../api';

const containers = ['20 ft standard', '40 ft standard', '40 ft high cube', '20 ft reefer', '40 ft reefer', 'LCL (shared container)', 'Not sure'];
const empty = { name: '', email: '', phone: '', company: '', origin: '', destination: '', cargo: '', container: '', weight: '', date: '', notes: '', website: '' };
const newId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
type Key = keyof typeof empty;

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

function BookingDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState('');
  const [requestId] = useState(newId);
  const busy = useRef(false);

  useEffect(() => {
    dialog.current?.showModal();
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setFailure('');
    setErrors({});
    try {
      setDone((await post<{ ref: string }>('/api/bookings', { ...values, requestId })).ref);
    } catch (err) {
      const found = err as ApiError;
      setFailure(found.message);
      setErrors(found.fields ?? {});
      const first = Object.keys(found.fields ?? {})[0];
      if (first) document.getElementById(`book-${first}`)?.focus();
    }
    busy.current = false;
    setSending(false);
  };

  const bind = (k: Key) => ({
    id: `book-${k}`, name: k, value: values[k],
    'aria-invalid': !!errors[k], 'aria-describedby': errors[k] ? `book-${k}-error` : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setValues(v => ({ ...v, [k]: e.target.value })),
  });
  const err = (k: Key) => errors[k] && <p id={`book-${k}-error`} className="field-error" role="alert">{errors[k]}</p>;
  const field = (k: Key, label: string, props?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div className="field"><label htmlFor={`book-${k}`}>{label}</label><input {...bind(k)} {...props} />{err(k)}</div>
  );

  return (
    <dialog ref={dialog} className="booking" aria-labelledby="book-title" onClose={onClose}>
      <div className="booking-head">
        <h2 id="book-title">{done ? 'Booking confirmed as received' : 'Book Your Shipping Slot'}</h2>
        <button type="button" className="booking-close" aria-label="Close" onClick={() => dialog.current?.close()}><X size={20} aria-hidden="true" /></button>
      </div>
      {done ? (
        <div role="status">
          <p>Your booking reference ID is (status: <strong>Pending</strong>)</p>
          <p className="booking-ref">{done}</p>
          <p>Keep it: you need it, with your email address, to track the shipment. This is a request, and our team will contact you to confirm it.</p>
          <button type="button" className="btn btn-primary" onClick={() => dialog.current?.close()}>Done</button>
        </div>
      ) : (
        <form onSubmit={submit} className="form">
          {field('name', 'Full Name *', { required: true, autoComplete: 'name', maxLength: 100 })}
          {field('email', 'Email *', { type: 'email', required: true, autoComplete: 'email', maxLength: 160 })}
          {field('phone', 'Phone *', { type: 'tel', required: true, autoComplete: 'tel', maxLength: 30 })}
          {field('company', 'Company', { autoComplete: 'organization', maxLength: 120 })}
          {field('origin', 'Pickup Location *', { required: true, placeholder: 'City or port', maxLength: 120 })}
          {field('destination', 'Destination Port *', { required: true, placeholder: 'City or port', maxLength: 120 })}
          {field('cargo', 'Cargo Description *', { required: true, maxLength: 500 })}
          <div className="field">
            <label htmlFor="book-container">Container *</label>
            <select {...bind('container')} required>
              <option value="">Select a container</option>
              {containers.map(c => <option key={c}>{c}</option>)}
            </select>
            {err('container')}
          </div>
          {field('weight', 'Cargo Weight (kg) *', { type: 'number', required: true, min: 1, step: 'any' })}
          {field('date', 'Preferred Shipping Date *', { type: 'date', required: true, min: today() })}
          <div className="field field-full"><label htmlFor="book-notes">Additional Instructions</label><textarea {...bind('notes')} rows={3} maxLength={1000} />{err('notes')}</div>
          <div className="trap" aria-hidden="true"><label htmlFor="book-website">Website</label><input {...bind('website')} tabIndex={-1} autoComplete="off" /></div>
          <div className="field-full">
            {failure && <p className="field-error" role="alert">{failure}</p>}
            <button className="btn btn-primary" disabled={sending}>
              {sending ? <>Sending <LoaderCircle size={16} className="spin" aria-hidden="true" /></> : <>Send booking request</>}
            </button>
            <p className="hint">Fields marked * are required. No payment is taken.</p>
          </div>
        </form>
      )}
    </dialog>
  );
}

export default function BookButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-primary book-button" onClick={() => setOpen(true)}>
        <CalendarPlus size={17} aria-hidden="true" /> Book Your Shipping Slot
      </button>
      {open && createPortal(<BookingDialog onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}
