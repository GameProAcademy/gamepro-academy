import { describe, expect, it } from 'vitest';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import { buildApp } from '../../app';
import { loadEnv } from '../../env';
import { fakeRepo } from '../../test-utils';
import { BACKCHANNEL_EVENT } from './backchannel';

async function setup() {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  const keys = createLocalJWKSet({ keys: [jwk] });
  const revoked: string[] = [];
  const app = await buildApp({
    env: loadEnv({ NODE_ENV: 'test', CORS_ORIGINS: 'https://academy.test' }),
    verifyToken: async () => {
      throw new Error('no');
    },
    repo: fakeRepo({}),
    checkDatabase: async () => true,
    backchannel: {
      keys,
      revoke: async (sub) => {
        revoked.push(sub);
        return 1;
      },
    },
  });
  const sign = (
    claims: Record<string, unknown>,
    opts: { typ?: string; key?: Parameters<SignJWT['sign']>[0]; aud?: string } = {},
  ) =>
    new SignJWT({ events: { [BACKCHANNEL_EVENT]: {} }, ...claims })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1', typ: opts.typ ?? 'logout+jwt' })
      .setIssuer('https://id.gamepro.gg')
      .setAudience(opts.aud ?? 'academy')
      .setIssuedAt()
      .setExpirationTime('2m')
      .setJti(crypto.randomUUID())
      .setSubject('5b959b15-8e9a-4d7e-b224-47b083a6f092')
      .sign(opts.key ?? privateKey);
  const post = (token: string) =>
    app.inject({
      method: 'POST',
      url: '/v1/identity/backchannel-logout',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: new URLSearchParams({ logout_token: token }).toString(),
    });
  return { app, sign, post, revoked };
}

describe('GamePro ID back-channel logout', () => {
  it('a valid logout token ends the sessions of that subject', async () => {
    const { sign, post, revoked } = await setup();
    const res = await post(await sign({ sid: 's1' }));
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(revoked).toEqual(['5b959b15-8e9a-4d7e-b224-47b083a6f092']);
  });

  it('refuses another audience, a nonce, a missing event, another key and a missing token', async () => {
    const { sign, post, revoked } = await setup();
    const other = await generateKeyPair('RS256');
    for (const token of [
      await sign({}, { aud: 'cs2pro' }),
      await sign({ nonce: 'n' }),
      await sign({ events: {} }),
      await sign({}, { key: other.privateKey }),
      await sign({}, { typ: 'JWT' }),
      'not-a-jwt',
    ]) {
      expect((await post(token)).statusCode).toBe(400);
    }
    expect(revoked).toEqual([]);
  });

  it('only accepts form posts', async () => {
    const { app } = await setup();
    const res = await app.inject({
      method: 'POST',
      url: '/v1/identity/backchannel-logout',
      payload: { logout_token: 'x' },
    });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
  });
});
