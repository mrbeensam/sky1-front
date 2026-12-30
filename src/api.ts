/** The booking backend. While no address is set, the site keeps to email enquiries. */
export const API = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '');

export class ApiError extends Error {
  fields: Record<string, string>;
  constructor(message: string, fields: Record<string, string> = {}) {
    super(message);
    this.fields = fields;
  }
}

export async function post<T>(path: string, body: unknown): Promise<T> {
  const offline = 'We could not reach our booking system. Check your connection and try again.';
  const res = await fetch(API + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => { throw new ApiError(offline); });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiError(data?.error ?? offline, data?.fields);
  return data as T;
}
