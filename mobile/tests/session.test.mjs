import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createAuth } from '../src/auth.ts';

const createdAt = '2026-12-01T09:00:00+09:00';
const user = { id: 'user-a', nickname: '별', email: null, createdAt };
const item = { id: '6f1b1c3e-8a0d-4e2a-9c3b-1d2e3f4a5b6c', name: '첫날', date: '2026-12-01', days: 3, createdAt, updatedAt: createdAt };
const expired = () => Response.json({ error: 'secret' }, { status: 401 });
const unavailable = () => Response.json({ error: 'secret' }, { status: 503 });
const tokens = (number, owner = user) => Response.json({
  accessToken: 'access-' + number, refreshToken: 'refresh-' + number,
  user: owner, tokenType: 'Bearer', expiresIn: 60,
});
const query = (id, sessionId = 'login-1') => ({
  type: 'api-request', id, sessionId, method: 'GET', path: '/ddays/' + item.id,
});
const create = { ...query('create'), method: 'POST', path: '/ddays', body: { name: item.name, date: item.date } };

function fixture({ saved = 'refresh-0', routes = {}, overrides = {} } = {}) {
  const calls = [];
  const resets = [];
  const states = [];
  let sequence = 0;
  let login = 0;
  const base = 'https://api.example.test/v1';
  const auth = createAuth({
    config: { apiUrl: base, enabled: ['google', 'naver'] },
    authorize: async () => ({ token: 'provider-token' }),
    resetProvider: async (provider) => { resets.push(provider); },
    newSessionId: async () => 'login-' + ++login,
    readRefresh: async () => saved,
    saveRefresh: async (value) => { saved = value; },
    clearRefresh: async () => { saved = null; },
    request: async (url, init) => {
      assert.ok(url.startsWith(base + '/'));
      assert.equal(init.redirect, 'error');
      assert.equal(init.credentials, 'omit');
      const path = url.slice(base.length);
      const call = { path, method: init.method, body: init.body && JSON.parse(init.body), bearer: init.headers.Authorization };
      calls.push(call);
      if (routes[path]) return routes[path](call);
      if (path === '/auth/refresh' || path.startsWith('/auth/oauth/')) return tokens(++sequence);
      if (path === '/auth/logout') return new Response(null, { status: 204 });
      if (path === '/users/me') return Response.json({ ...user, nickname: '최신', accessToken: 'secret' });
      return Response.json(item);
    },
    ...overrides,
  });
  auth.subscribe((state) => states.push(state));
  return { auth, calls, states, stored: () => saved, resets, routes };
}

test('restores once, checks /users/me using the new bearer and clears local state on offline logout', async () => {
  const { auth, calls, stored, states, resets } = fixture({ routes: { '/auth/logout': unavailable } });
  assert.equal(calls.length, 0);
  await Promise.all([auth.restore(), auth.restore()]);
  await auth.restore();
  assert.deepEqual(calls, [
    { path: '/auth/refresh', method: 'POST', body: { refreshToken: 'refresh-0' }, bearer: undefined },
    { path: '/users/me', method: 'GET', body: undefined, bearer: 'Bearer access-1' },
  ]);
  assert.equal(stored(), 'refresh-1');
  assert.equal(auth.current().user.nickname, '최신');
  assert.doesNotMatch(JSON.stringify(states), /secret|refresh-|access-/);
  await auth.signOut('other-login');
  assert.equal(auth.current().status, 'signed-in');
  await Promise.all([auth.signOut('login-1'), auth.signOut('login-1')]);
  assert.equal(auth.current().status, 'signed-out');
  assert.equal(stored(), null);
  assert.deepEqual(calls.slice(2), [{ path: '/auth/logout', method: 'POST', body: { refreshToken: 'refresh-1' }, bearer: undefined }]);
  assert.deepEqual(resets, [undefined]);
});

test('serializes simultaneous 401s and reuses the rotated access token for a late 401', async () => {
  const late = Promise.withResolvers();
  const { auth, calls, stored, routes } = fixture();
  await auth.restore();
  let count = 0;
  routes[query('x').path] = ({ bearer }) => {
    if (bearer === 'Bearer access-1') return ++count === 3 ? late.promise : expired();
    return Response.json(item);
  };
  const first = auth.api(query('1'));
  const second = auth.api(query('2'));
  const third = auth.api(query('3'));
  for (const response of await Promise.all([first, second])) assert.deepEqual(response.data, item);
  late.resolve(expired());
  assert.equal((await third).status, 200);
  assert.equal(auth.current().sessionId, 'login-1');
  assert.equal(stored(), 'refresh-2');
  assert.deepEqual(calls.filter((call) => call.path === '/auth/refresh').map((call) => call.body.refreshToken),
    ['refresh-0', 'refresh-1']);
  assert.equal(calls.filter((call) => call.bearer === 'Bearer access-2').length, 3);
});

test('preemptively rotates a locally expired access token before dispatch', async (context) => {
  context.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const { auth, calls } = fixture();
  await auth.restore();
  context.mock.timers.tick(60_001);
  assert.equal((await auth.api(query('x'))).status, 200);
  assert.equal(calls.at(-1).bearer, 'Bearer access-2');
  assert.equal(calls.filter((call) => call.path === query('x').path).length, 1);
});

test('retries a write only once after a definite 401 and expires on a second 401', async () => {
  const { auth, calls, stored } = fixture({ routes: { '/ddays': expired } });
  await auth.restore();
  assert.equal(await auth.api(create), undefined);
  assert.equal(auth.current().status, 'expired');
  assert.equal(stored(), null);
  assert.deepEqual(calls.filter((call) => call.path === '/ddays').map((call) => call.bearer),
    ['Bearer access-1', 'Bearer access-2']);
});

test('never retries ambiguous writes or relays server errors, and accepts both deployed success codes', async () => {
  const { auth, calls, routes } = fixture();
  await auth.restore();
  for (const status of [0, 503, 400, 201, 200]) {
    routes['/ddays'] = () => {
      if (status === 0) throw new Error('secret');
      return Response.json(status >= 400 ? { error: 'secret' } : { ...item, user: 'secret' }, { status });
    };
    const response = await auth.api(create);
    assert.equal(response.status, status);
    assert.doesNotMatch(JSON.stringify(response), /secret/);
    if (status === 0 || status >= 400) assert.equal('data' in response, false);
  }
  assert.equal(calls.filter((call) => call.path === '/ddays').length, 5);
  for (const status of [200, 204]) {
    routes[query('x').path] = () => new Response(null, { status });
    const response = await auth.api({ ...query('delete'), method: 'DELETE' });
    assert.equal(response.status, 204);
    assert.equal('data' in response, false);
  }
});

test('drops duplicate, obsolete and previous-account writes and responses', async () => {
  const delayed = Promise.withResolvers();
  const { auth, calls, routes, resets } = fixture({ saved: null, routes: { '/ddays': () => delayed.promise } });
  await auth.restore();
  await auth.signIn('google');
  const first = auth.api(create);
  assert.equal(await auth.api(create), undefined);
  await auth.signOut('login-1');
  assert.deepEqual(resets, ['google']);
  const next = { ...user, id: 'user-b' };
  routes['/auth/oauth/naver'] = () => tokens(2, next);
  routes['/users/me'] = () => Response.json(next);
  await auth.signIn('naver');
  assert.equal(auth.current().sessionId, 'login-2');
  assert.equal(auth.current().user.id, next.id);
  delayed.resolve(Response.json(item));
  assert.equal(await first, undefined);
  assert.equal(await auth.api(create), undefined);
  assert.equal(calls.filter((call) => call.path === '/ddays').length, 1);
});

test('logout during rotation invalidates the account immediately and revokes only its replacement', async () => {
  const exchanging = Promise.withResolvers();
  const rotated = Promise.withResolvers();
  const { auth, calls, routes, stored } = fixture();
  await auth.restore();
  routes['/auth/refresh'] = () => { exchanging.resolve(); return rotated.promise; };
  routes['/ddays'] = expired;
  const pending = auth.api(create);
  await exchanging.promise;
  const leaving = auth.signOut('login-1');
  assert.equal(auth.current().status, 'signing-out');
  assert.equal(await auth.api(create), undefined);
  rotated.resolve(tokens(2));
  await leaving;
  assert.equal(await pending, undefined);
  assert.equal(auth.current().status, 'signed-out');
  assert.equal(stored(), null);
  assert.deepEqual(calls.at(-1).body, { refreshToken: 'refresh-2' });
  assert.equal(calls.filter((call) => call.path === '/ddays').length, 1);
});

test('manual recovery keeps the correct refresh token on transient exchange or profile failure', async () => {
  for (const path of ['/auth/refresh', '/users/me']) {
    const { auth, stored, routes, calls } = fixture({ routes: { [path]: unavailable } });
    await auth.restore();
    assert.equal(auth.current().status, 'restore-failed');
    const valid = path === '/auth/refresh' ? 'refresh-0' : 'refresh-1';
    assert.equal(stored(), valid);
    delete routes[path];
    await auth.restore();
    assert.equal(calls.at(-2).body.refreshToken, valid);
    assert.equal(auth.current().status, 'signed-in');
  }
});

test('never reuses a consumed token when replacement storage, rotation or account checks fail', async () => {
  for (const options of [
    { overrides: { saveRefresh: async () => { throw new Error('storage'); } } },
    { routes: { '/auth/refresh': expired } },
    { routes: { '/auth/refresh': () => tokens(0) } },
    { routes: { '/users/me': () => Response.json({ ...user, id: 'other-user' }) } },
  ]) {
    const { auth, stored, calls } = fixture(options);
    await auth.restore();
    assert.equal(auth.current().status, 'expired');
    assert.equal(stored(), null);
    await auth.restore();
    assert.equal(calls.filter((call) => call.path === '/auth/refresh').length, 1);
  }
});

test('local logout after restoration failure does not send the questionable token again', async () => {
  const { auth, stored, calls } = fixture({ routes: { '/auth/refresh': unavailable } });
  await auth.restore();
  await auth.signOut();
  assert.equal(stored(), null);
  assert.equal(auth.current().status, 'signed-out');
  assert.equal(calls.length, 1);
});
