import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';

export interface AuthUser {
  id: string;
  email?: string;
}

export type TokenVerifier = (token: string) => Promise<AuthUser>;

/**
 * Verifies Supabase-issued access tokens against the project's JWKS.
 * Roles are never read from the token's client-editable metadata; authorization
 * is resolved server-side from the database (see modules/auth).
 */
export function supabaseVerifier(supabaseUrl: string): TokenVerifier {
  const issuer = `${supabaseUrl.replace(/\/$/, '')}/auth/v1`;
  const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
  return async (token) => {
    const { payload } = await jwtVerify<JWTPayload & { email?: string }>(token, jwks, {
      issuer,
      audience: 'authenticated',
    });
    if (!payload.sub) throw new Error('missing sub');
    return { id: payload.sub, ...(payload.email ? { email: payload.email } : {}) };
  };
}

export function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const m = /^Bearer\s+([A-Za-z0-9._-]+)$/.exec(header);
  return m?.[1] ?? null;
}
