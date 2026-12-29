import { EMAIL } from './content';

export type Fields = Record<string, string>;

/** Optional form endpoint. Without it, enquiries open in the visitor's own email app. */
const ENDPOINT = import.meta.env.VITE_ENQUIRY_ENDPOINT as string | undefined;

export const toText = (f: Fields) => Object.entries(f).filter(([, v]) => v.trim()).map(([k, v]) => `${k}: ${v.trim()}`).join('\n');

/** Resolves to how the enquiry left the page. Rejects if a configured endpoint did not accept it. */
export async function sendEnquiry(subject: string, fields: Fields): Promise<'sent' | 'email'> {
  if (ENDPOINT) {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ subject, ...fields }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`Enquiry endpoint returned ${res.status}`);
    return 'sent';
  }
  window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(toText(fields))}`;
  return 'email';
}
