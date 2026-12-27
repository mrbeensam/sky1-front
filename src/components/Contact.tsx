import { useState } from 'react';
import { Clock, Mail, MapPin, Send } from 'lucide-react';
import { EMAIL, serviceOptions } from '../content';
import { sendEnquiry, toText } from '../enquiry';
import { set, useExperience } from '../experience/store';
import FormStatus, { type Status } from './FormStatus';
import Scene from './Scene';

const empty = { name: '', email: '', phone: '', subject: '', message: '' };
type Key = keyof typeof empty;

const check = (v: typeof empty) => {
  const e: Partial<Record<Key, string>> = {};
  if (!v.name.trim()) e.name = 'Enter your name.';
  if (!v.email.trim()) e.email = 'Enter your email address.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = 'Enter a full email address, like your@email.com.';
  if (!v.message.trim()) e.message = 'Tell us about your shipping requirements.';
  return e;
};

export default function Contact() {
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [status, setStatus] = useState<Status>('idle');
  const service = useExperience(s => s.service);

  const fields = {
    'Full Name': values.name, Email: values.email, Phone: values.phone,
    'Service Required': serviceOptions.find(o => o.value === service)?.label ?? '',
    Subject: values.subject, Message: values.message,
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = check(values);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) { document.getElementById(`contact-${first}`)?.focus(); return; }
    setStatus('sending');
    try { setStatus(await sendEnquiry(values.subject.trim() || 'Shipping enquiry', fields)); } catch { setStatus('error'); }
  };

  const bind = (k: Key) => ({
    id: `contact-${k}`, name: k, value: values[k],
    'aria-invalid': !!errors[k], 'aria-describedby': errors[k] ? `contact-${k}-error` : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setValues(v => ({ ...v, [k]: e.target.value }));
      if (errors[k]) setErrors(p => ({ ...p, [k]: undefined }));
      if (status !== 'sending') setStatus('idle');
    },
  });
  const err = (k: Key) => errors[k] && <p id={`contact-${k}-error`} className="field-error">{errors[k]}</p>;

  return (
    <Scene id="contact" size="flow" wide labelledBy="contact-title">
      <p className="kicker">Contact Us</p>
      <h2 id="contact-title">Get in Touch</h2>
      <p className="lede">Have a shipping enquiry or need a quote? Reach out and our team will respond promptly.</p>

      <form onSubmit={submit} noValidate className="form">
        <div className="field"><label htmlFor="contact-name">Full Name *</label><input {...bind('name')} required autoComplete="name" />{err('name')}</div>
        <div className="field"><label htmlFor="contact-email">Email *</label><input {...bind('email')} type="email" required autoComplete="email" />{err('email')}</div>
        <div className="field"><label htmlFor="contact-phone">Phone</label><input {...bind('phone')} type="tel" autoComplete="tel" /></div>
        <div className="field">
          <label htmlFor="contact-service">Service Required</label>
          <select id="contact-service" value={service} onChange={e => set({ service: e.target.value })}>
            <option value="">Select a service</option>
            {serviceOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div className="field field-full"><label htmlFor="contact-subject">Subject</label><input {...bind('subject')} /></div>
        <div className="field field-full"><label htmlFor="contact-message">Message *</label><textarea {...bind('message')} rows={4} required />{err('message')}</div>
        <div className="field-full">
          <button className="btn btn-primary" disabled={status === 'sending'}><Send size={16} aria-hidden="true" /> {status === 'sending' ? 'Sending' : 'Send Enquiry'}</button>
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
