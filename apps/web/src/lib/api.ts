import { env } from './env';
import { db } from './supabase';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fields?: { path: string; message: string }[],
  ) {
    super(code);
  }
}

/** Calls the Academy API with the current Supabase access token. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!env.apiUrl) throw new ApiError(0, 'api_not_configured');
  const { data } = await db().auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(`${env.apiUrl}${path}`, {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  const body = (await res.json().catch(() => ({}))) as {
    error?: string;
    fields?: { path: string; message: string }[];
  };
  if (!res.ok) throw new ApiError(res.status, body.error ?? 'http_error', body.fields);
  return body as T;
}
