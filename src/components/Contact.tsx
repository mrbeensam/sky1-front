import { useRef, useState } from 'react';
import { Clock, LoaderCircle, Mail, MapPin, Plus, Send } from 'lucide-react';
import { API } from '../api';
import { EMAIL, serviceOptions } from '../content';
import { sendEnquiry, toText } from '../enquiry';
import { set, useExperience } from '../experience/store';
import BookButton from './Booking';
import FormStatus, { type Status } from './FormStatus';
import Scene from './Scene';

const empty = { name: '', email: '', phone: '', subject: '', message: '', origin: '', destination: '', cargo: '', container: '', weight: '', date: '', notes: '' };
type Key = keyof typeof empty;

/** Optional shipment details: sent only when filled in. */
const details: [Key, string][] = [
  ['origin', 'Origin'], ['destination', 'Destination'], ['cargo', 'Cargo Type'], ['container', 'Container Type and Size'],
  ['weight', 'Estimated Weight (kg)'], ['date', 'Expected Shipment Date'], ['notes', 'Additional Requirements'],
];
const containers = ['20 ft standard', '40 ft standard', '40 ft high cube', '20 ft reefer', '40 ft reefer', 'LCL (shared container)', 'Not sure'];

const check = (v: typeof empty) => {
  const e: Partial<Record<Key, string>> = {};
  if (!v.name.trim()) e.name = 'Enter your name.';
  if (!v.email.trim()) e.email = 'Enter your email address.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = 'Enter a full email address, like your@email.com.';
  const phone = v.phone.trim();
  if (phone && (!/^\+?[\d\s().-]+$/.test(phone) || phone.replace(/\D/g, '').length < 7 || phone.replace(/\D/g, '').length > 15)) e.phone = 'Enter a phone number with 7 to 15 digits, or leave it empty.';
  if (!v.message.trim()) e.message = 'Tell us about your shipping requirements.';
  return e;
};

export default function Contact() {
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [status, setStatus] = useState<Status>('idle');
  const [open, setOpen] = useState(false);
  const busy = useRef(false);
  const service = useExperience(s => s.service);

  const fields: Record<string, string> = {
    'Full Name': values.name, Email: values.email, Phone: values.phone,
    'Service Required': serviceOptions.find(o => o.value === service)?.label ?? '',
    Subject: values.subject, Message: values.message,
  };
  for (const [k, label] of details) if (values[k].trim()) fields[label] = values[k].trim();
  const filled = details.filter(([k]) => values[k].trim()).length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy.current) return;
    const found = check(values);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) { document.getElementById(`contact-${first}`)?.focus(); return; }
    busy.current = true;
    setStatus('sending');
    try { setStatus(await sendEnquiry(values.subject.trim() || 'Shipping enquiry', fields)); } catch { setStatus('error'); }
    busy.current = false;
  };

  const bind = (k: Key) => ({
    id: `contact-${k}`, name: k, value: values[k],
    'aria-invalid': !!errors[k], 'aria-describedby': errors[k] ? `contact-${k}-error` : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      setValues(v => ({ ...v, [k]: e.target.value }));
      if (errors[k]) setErrors(p => ({ ...p, [k]: undefined }));
      if (status !== 'sending') setStatus('idle');
    },
  });
  const err = (k: Key) => errors[k] && <p id={`contact-${k}-error`} className="field-error" role="alert">{errors[k]}</p>;
  const field = (k: Key, label: string, props?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div className="field"><label htmlFor={`contact-${k}`}>{label}</label><input {...bind(k)} {...props} />{err(k)}</div>
  );

  return (
    <Scene id="contact" size="flow" wide labelledBy="contact-title">
      <p className="kicker">Contact Us</p>
      <h2 id="contact-title">Get in Touch</h2>
      <p className="lede">Have a shipping enquiry or need a quote? Reach out and our team will respond promptly.</p>
      {API && <BookButton />}

      <form onSubmit={submit} noValidate className="form">
        {field('name', 'Full Name *', { required: true, autoComplete: 'name' })}
        {field('email', 'Email *', { type: 'email', required: true, autoComplete: 'email' })}
        {field('phone', 'Phone', { type: 'tel', autoComplete: 'tel' })}
        <div className="field">
          <label htmlFor="contact-service">Service Required</label>
          <select id="contact-service" value={service} onChange={e => set({ service: e.target.value })}>
            <option value="">Select a service</option>
            {serviceOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div className="field-full">
          <button type="button" className="disclose" aria-expanded={open} aria-controls="shipment-details" onClick={() => setOpen(o => !o)}>
            <Plus size={16} aria-hidden="true" /> {open ? 'Hide shipment details' : 'Add shipment details (optional)'}{!open && filled > 0 && ` · ${filled} filled`}
          </button>
        </div>
        <div id="shipment-details" className="field-full form" hidden={!open} style={{ marginTop: 0, display: open ? undefined : 'none' }}>
          {field('origin', 'Origin', { placeholder: 'City or port' })}
          {field('destination', 'Destination', { placeholder: 'City or port' })}
          {field('cargo', 'Cargo Type')}
          <div className="field">
            <label htmlFor="contact-container">Container Type and Size</label>
            <select {...bind('container')}>
              <option value="">Select if known</option>
              {containers.map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
          {field('weight', 'Estimated Weight (kg)', { inputMode: 'decimal' })}
          {field('date', 'Expected Shipment Date', { type: 'date' })}
          <div className="field field-full"><label htmlFor="contact-notes">Additional Requirements</label><textarea {...bind('notes')} rows={2} /></div>
        </div>
        <div className="field field-full"><label htmlFor="contact-subject">Subject</label><input {...bind('subject')} /></div>
        <div className="field field-full"><label htmlFor="contact-message">Message *</label><textarea {...bind('message')} rows={4} required />{err('message')}</div>
        <div className="field-full">
          <button className="btn btn-primary" disabled={status === 'sending'}>
            {status === 'sending' ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />} {status === 'sending' ? 'Sending' : 'Send Enquiry'}
          </button>
          <p className="hint">Fields marked * are required.</p>
          <FormStatus status={status} text={toText(fields)} />
        </div>
      </form>

      <dl className="details">
        <div><dt><Mail size={16} aria-hidden="true" /> Email</dt><dd><a href={`mailto:${EMAIL}`}>{EMAIL}</a></dd></div>
        <div><dt><MapPin size={16} aria-hidden="true" /> Office</dt><dd>India</dd></div>
        <div><dt><Clock size={16} aria-hidden="true" /> Hours</dt><dd>Mon – Sat, 9:00 AM – 6:00 PM IST</dd></div>
      </dl>
      <div className="urgent">
        <h3>Need Urgent Assistance?</h3>
        <p>For time-sensitive shipments or urgent enquiries, don't hesitate to contact us directly. <a href={`mailto:${EMAIL}`}>Email Us Now</a></p>
      </div>
    </Scene>
  );
}
