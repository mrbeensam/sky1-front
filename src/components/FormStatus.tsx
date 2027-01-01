import { useState } from 'react';
import { EMAIL } from '../content';

export type Status = 'idle' | 'sending' | 'sent' | 'email' | 'error';

export default function FormStatus({ status, text }: { status: Status; text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* clipboard blocked */ }
  };
  return (
    <div className="form-status" role="status" data-kind={status}>
      {status === 'sent' && <p>Your message has been sent. Our team will respond promptly.</p>}
      {status === 'email' && (
        <p>
          Your email app should now show this message, ready to go. Press send there to reach us. Nothing opened? Write to{' '}
          <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy message'}</button>
        </p>
      )}
      {status === 'error' && (
        <p>
          Your message was not sent. Check your connection and try again, or write to <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.{' '}
          <button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy message'}</button>
        </p>
      )}
    </div>
  );
}
