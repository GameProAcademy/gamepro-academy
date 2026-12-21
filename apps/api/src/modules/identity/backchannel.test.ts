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

describe('GamePro ID account events', () => {
  async function eventSetup(fail = false) {
    const { privateKey, publicKey } = await generateKeyPair('RS256');
    const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
    const applied: unknown[] = [];
    const app = await buildApp({
      env: loadEnv({ NODE_ENV: 'test', CORS_ORIGINS: 'https://academy.test' }),
      verifyToken: async () => {
        throw new Error('no');
      },
      repo: fakeRepo({}),
      checkDatabase: async () => true,
      backchannel: {
        keys: createLocalJWKSet({ keys: [jwk] }),
        revoke: async () => 0,
        applyEvent: async (ev) => {
          if (fail) throw new Error('db down');
          applied.push(ev);
          return { result: ev.type === 'account.delete' ? 'deleted' : 'created' };
        },
      },
    });
    const sign = (
      event: unknown,
      opts: {
        typ?: string;
        aud?: string;
        key?: Parameters<SignJWT['sign']>[0];
        exp?: boolean;
        sub?: string;
      } = {},
    ) => {
      const jwt = new SignJWT({ event })
        .setProtectedHeader({ alg: 'RS256', kid: 'k1', typ: opts.typ ?? 'gamepro-event+jwt' })
        .setIssuer('https://id.gamepro.gg')
        .setAudience(opts.aud ?? 'academy')
        .setIssuedAt()
        .setJti(crypto.randomUUID())
        .setSubject(opts.sub ?? '5b959b15-8e9a-4d7e-b224-47b083a6f092');
      if (opts.exp !== false) jwt.setExpirationTime('5m');
      return jwt.sign(opts.key ?? privateKey);
    };
    const post = (token: string) =>
      app.inject({
        method: 'POST',
        url: '/v1/identity/events',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        payload: new URLSearchParams({ event_token: token }).toString(),
      });
    return { sign, post, applied };
  }

  it('applies a signed event and answers the result', async () => {
    const { sign, post, applied } = await eventSetup();
    const res = await post(
      await sign({ type: 'account.provision', data: { email: 'a@b.c', name: 'A' } }),
    );
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ result: 'created' });
    expect(applied).toEqual([
      {
        sub: '5b959b15-8e9a-4d7e-b224-47b083a6f092',
        type: 'account.provision',
        data: { email: 'a@b.c', name: 'A' },
      },
    ]);
  });

  it('never applies a forged, misdirected, logout-typed, expiry-less or unknown event', async () => {
    const { sign, post, applied } = await eventSetup();
    const other = await generateKeyPair('RS256');
    for (const token of [
      await sign({ type: 'account.delete' }, { key: other.privateKey }),
      await sign({ type: 'account.delete' }, { aud: 'cs2pro' }),
      await sign({ type: 'account.delete' }, { typ: 'logout+jwt' }),
      await sign({ type: 'account.delete' }, { exp: false }),
      await sign({ type: 'account.make_admin' }),
      await sign({ type: 'account.delete', data: [1] }),
      'not-a-jwt',
    ]) {
      expect((await post(token)).statusCode).toBe(401);
    }
    expect(applied).toEqual([]);
  });

  it('accepts account.update (name, nick or country changed in GamePro ID)', async () => {
    const { sign, post, applied } = await eventSetup();
    const res = await post(
      await sign({ type: 'account.update', data: { name: 'Ana', country: 'BR' } }),
    );
    expect(res.statusCode).toBe(200);
    expect(applied).toHaveLength(1);
  });

  it('accepts entitlements.update (snapshot of access rights from GamePro Core plans)', async () => {
    const { sign, post, applied } = await eventSetup();
    const res = await post(
      await sign({
        type: 'entitlements.update',
        data: { version: '1766300000000000', entitlements: [{ app: 'academy' }] },
      }),
    );
    expect(res.statusCode).toBe(200);
    expect(applied).toHaveLength(1);
  });

  it('commercial.mode (Pagamento Global) only from the Core subject; person events never with it', async () => {
    const { sign, post, applied } = await eventSetup();
    const mode = {
      type: 'commercial.mode',
      data: { payment_mode: 'paid', version: '1797860000000000' },
    };
    expect((await post(await sign(mode, { sub: 'gamepro-core' }))).statusCode).toBe(200);
    expect((await post(await sign(mode))).statusCode).toBe(401);
    expect(
      (await post(await sign({ type: 'account.delete' }, { sub: 'gamepro-core' }))).statusCode,
    ).toBe(401);
    expect(applied).toEqual([{ sub: 'gamepro-core', ...mode }]);
  });

  it('asks the GamePro ID to retry when the database fails', async () => {
    const { sign, post } = await eventSetup(true);
    expect((await post(await sign({ type: 'account.deactivate' }))).statusCode).toBe(503);
  });
});
