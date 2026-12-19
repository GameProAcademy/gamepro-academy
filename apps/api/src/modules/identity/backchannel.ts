/**
 * GamePro ID back-channel logout (OIDC Back-Channel Logout 1.0). When a person signs out of any
 * GamePro product, id.gamepro.gg POSTs a signed `logout_token` here and every Academy session of
 * that person ends. Fail-closed: RS256 signed by the GamePro ID JWKS, issuer, audience `academy`,
 * at most 5 minutes old, the back-channel event, a `sub` and no `nonce`.
 */
import type { FastifyInstance } from 'fastify';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

export const GAMEPRO_ID_ISSUER = 'https://id.gamepro.gg';
export const GAMEPRO_ID_CLIENT_ID = 'academy';
export const BACKCHANNEL_EVENT = 'http://schemas.openid.net/event/backchannel-logout';

export interface Backchannel {
  /** Ends every local session of a GamePro ID subject; returns how many ended. */
  revoke(subject: string): Promise<number>;
  keys?: JWTVerifyGetKey;
}

let remoteKeys: JWTVerifyGetKey | null = null;
const defaultKeys = (): JWTVerifyGetKey =>
  (remoteKeys ??= createRemoteJWKSet(new URL('/oauth/jwks', GAMEPRO_ID_ISSUER)));

export async function verifyLogoutToken(token: string, keys: JWTVerifyGetKey): Promise<string> {
  const { payload } = await jwtVerify(token, keys, {
    issuer: GAMEPRO_ID_ISSUER,
    audience: GAMEPRO_ID_CLIENT_ID,
    algorithms: ['RS256'],
    typ: 'logout+jwt',
    maxTokenAge: '5m',
    clockTolerance: 60,
  });
  const events = payload['events'];
  if (!events || typeof events !== 'object' || !(BACKCHANNEL_EVENT in events))
    throw new Error('event');
  if ('nonce' in payload) throw new Error('nonce');
  if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('sub');
  return payload.sub;
}

export function backchannelRoutes(app: FastifyInstance, deps: Backchannel | null): void {
  app.register(async (scope) => {
    scope.addContentTypeParser(
      'application/x-www-form-urlencoded',
      { parseAs: 'string', bodyLimit: 16_384 },
      (_req, body, done) => done(null, new URLSearchParams(body as string)),
    );
    scope.post(
      '/v1/identity/backchannel-logout',
      { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
      async (req, reply) => {
        reply.header('cache-control', 'no-store');
        const form = req.body instanceof URLSearchParams ? req.body : null;
        const token = form?.get('logout_token') ?? '';
        if (!token) return reply.code(400).send({ error: 'invalid_request' });
        let subject: string;
        try {
          subject = await verifyLogoutToken(token, deps?.keys ?? defaultKeys());
        } catch {
          return reply.code(400).send({ error: 'invalid_request' });
        }
        if (!deps) return reply.code(503).send({ error: 'temporarily_unavailable' });
        try {
          await deps.revoke(subject);
        } catch {
          return reply.code(503).send({ error: 'temporarily_unavailable' });
        }
        return reply.code(200).send();
      },
    );
  });
}
