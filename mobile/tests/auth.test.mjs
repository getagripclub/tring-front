import assert from 'node:assert/strict';
import { test } from 'node:test';

import { authConfig, nativeSettings, providers } from '../src/auth-config.ts';
import { createAuth } from '../src/auth.ts';
import { sendToWeb } from '../src/bridge.ts';

const env = {
  mode: 'app',
  apiUrl: 'https://api.example.test/v1/',
  googleWebId: 'web.apps.googleusercontent.com',
  googleIosId: 'ios.apps.googleusercontent.com',
  appleIos: true,
  appleServiceId: 'com.example.test',
  appleRedirect: 'https://example.test/apple',
  kakaoKey: 'test123',
  naverId: 'test-id',
  naverSecret: 'sdk-only',
  naverScheme: 'example-login',
};

const user = {
  id: '23236a1e-97de-4cb0-b85d-959a6468255b',
  email: null,
  nickname: '새 계정',
  createdAt: '2026-12-01T09:00:00+09:00',
};

const session = {
  accessToken: 'api-access', refreshToken: 'api-refresh', tokenType: 'Bearer', expiresIn: 900,
  user: { ...user, accessToken: 'untrusted-extra' },
};

async function setup(overrides = {}) {
  const calls = [];
  const stored = [];
  const states = [];
  const auth = createAuth({
    config: authConfig(env, 'ios'),
    authorize: async () => ({ token: 'provider-token', nonce: 'test-nonce', name: '새 계정', extra: true }),
    newSessionId: async () => 'test-session',
    resetProvider: async () => {},
    clearRefresh: async () => {},
    readRefresh: async () => null,
    request: async (url, init) => {
      if (url.endsWith('/users/me')) return Response.json(user);
      if (url.endsWith('/auth/logout')) return new Response(null, { status: 204 });
      calls.push({ url, init });
      return Response.json(session);
    },
    saveRefresh: async (value) => { stored.push(value); },
    ...overrides,
  });
  await auth.restore();
  auth.subscribe((state) => states.push(state));
  return { auth, calls, stored, states };
}

test('disables auth by default and requires an explicit HTTPS API with no credentials or query', async () => {
  for (const change of [
    { mode: undefined }, { mode: 'mock' }, { apiUrl: undefined }, { apiUrl: 'http://localhost' },
    { apiUrl: 'https://user:x@example.test' }, { apiUrl: 'https://example.test/?api' },
    { apiUrl: 'https://example.test/#url' }, { apiUrl: 'not a url' },
  ]) {
    const config = authConfig({ ...env, ...change }, 'ios');
    const { auth, calls } = await setup({ config });
    await auth.signIn('google');
    assert.deepEqual(auth.current(), { type: 'auth-state', providers: [], status: 'unavailable' });
    assert.equal(calls.length, 0);
  }
});

test('checks each platform and generates only registered callbacks and Apple entitlements', () => {
  assert.deepEqual(authConfig(env, 'android').enabled, providers);
  assert.deepEqual(authConfig(env, 'ios').enabled, providers);
  assert.deepEqual(authConfig({ ...env, googleIosId: '', appleIos: false, naverSecret: '' }, 'ios').enabled, ['kakao']);
  assert.deepEqual(authConfig({ ...env, googleIosId: '', appleRedirect: 'http://test/', kakaoKey: '' }, 'android').enabled, ['google', 'naver']);
  assert.deepEqual(nativeSettings(env), {
    TRING_GOOGLE_SCHEME: 'com.googleusercontent.apps.ios',
    TRING_NAVER_SCHEME: 'example-login',
    TRING_KAKAO_SCHEME: 'kakaotest123',
    TRING_ENTITLEMENTS: 'app/apple.entitlements',
  });
  const disabled = nativeSettings({ ...env, mode: '' });
  assert.equal(disabled.TRING_ENTITLEMENTS, 'app/app.entitlements');
  for (const naverScheme of ['tring-dev', 'club.getagrip.tring', 'http', 'evil\nSETTING=value']) {
    assert.equal(nativeSettings({ ...env, naverScheme }).TRING_NAVER_SCHEME, disabled.TRING_NAVER_SCHEME);
  }
});

for (const provider of providers) {
  test(`exchanges ${provider} credentials once and only publishes the sanitized user`, async () => {
    const { auth, calls, stored, states } = await setup();
    assert.equal(auth.current().status, 'signed-out');
    await Promise.all([auth.signIn(provider), auth.signIn('naver')]);
    await auth.signIn(provider);
    assert.equal(calls.length, 1);
    const [{ url, init }] = calls;
    assert.equal(url, `https://api.example.test/v1/auth/oauth/${provider}`);
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    assert.deepEqual(init.headers, { 'Content-Type': 'application/json' });
    assert.deepEqual(JSON.parse(init.body), provider === 'apple'
      ? { token: 'provider-token', nonce: 'test-nonce', name: '새 계정' }
      : { token: 'provider-token' });
    assert.deepEqual(stored, ['api-refresh']);
    assert.equal(states[0].status, 'signing-in');
    assert.deepEqual(auth.current(), { type: 'auth-state', status: 'signed-in', providers, provider, sessionId: 'test-session', user });
    assert.doesNotMatch(sendToWeb('https://example.test', ...states), /api-access|api-refresh|provider-token|untrusted-extra|test-nonce/);
  });
}

test('allows a manual retry after cancellation or provider error without sending an invalid token', async () => {
  let attempts = 0;
  const { auth, states, calls } = await setup({
    authorize: async () => {
      attempts += 1;
      if (attempts === 1) return null;
      if (attempts === 2) throw new Error('secret');
      if (attempts === 3) return { token: ' ' };
      return { token: 'provider-token' };
    },
  });
  for (const status of ['cancelled', 'failed', 'failed', 'signed-in']) {
    await auth.signIn('apple');
    assert.equal(auth.current().status, status);
  }
  assert.equal(calls.length, 1);
  assert.doesNotMatch(JSON.stringify(states), /secret/);
});

test('rejects invalid sessions and never enters signed-in before SecureStore succeeds', async () => {
  for (const response of [
    Response.json(session, { status: 401 }), Response.json(session, { status: 503 }),
    new Response('invalid JSON'), Response.json({ ...session, tokenType: 'Basic' }),
    Response.json({ ...session, accessToken: '' }), Response.json({ ...session, refreshToken: null }),
    Response.json({ ...session, expiresIn: 0 }), Response.json({ ...session, user: { ...user, id: null } }),
    Response.json({ ...session, user: { ...user, createdAt: 'invalid' } }),
  ]) {
    const { auth, stored } = await setup({ request: async () => response });
    await auth.signIn('kakao');
    assert.equal(auth.current().status, 'failed');
    assert.deepEqual(stored, []);
  }
  const { auth, states } = await setup({ saveRefresh: async () => { throw new Error('secret'); } });
  await auth.signIn('kakao');
  assert.deepEqual(states.map((state) => state.status), ['signing-in', 'failed']);
  assert.doesNotMatch(JSON.stringify(states), /secret|api-access|api-refresh|새 계정/);
});
