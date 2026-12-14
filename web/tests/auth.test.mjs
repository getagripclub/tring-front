import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createAuthBridge } from '../src/auth.ts';

const providers = ['google', 'apple', 'kakao', 'naver'];
const signedOut = { type: 'auth-state', status: 'signed-out', providers };
const user = { id: 'account-id', nickname: '트링', email: null, createdAt: '2026-12-14T09:00:00+09:00' };

function setup() {
  const sent = [];
  const states = [];
  const login = createAuthBridge({ postMessage: (data) => sent.push(JSON.parse(data)) }, (state) => states.push(state));
  return { login, sent, states };
}

test('앱이 없거나 auth 기능을 지원하지 않으면 로그인 요청을 보내지 않는다', () => {
  let current;
  const browser = createAuthBridge(undefined, (state) => { current = state; });
  browser.setSupported(true);
  browser.receive(signedOut);
  assert.equal(current.status, 'app-required');

  const { login, sent, states } = setup();
  login.receive(signedOut);
  login.signIn('google');
  assert.equal(states.length, 0);
  login.setSupported(false);
  login.receive(signedOut);
  login.signIn('google');
  assert.equal(states.at(-1).status, 'unsupported');
  assert.deepEqual(sent, []);
});

test('앱이 허용한 제공자만 한 번씩 표시하고 진행 중에는 다른 제공자도 요청하지 않는다', () => {
  const { login, sent, states } = setup();
  login.setSupported(true);
  login.receive({ ...signedOut, providers: ['apple', 'apple'] });
  assert.deepEqual(states.at(-1).providers, ['apple']);
  login.signIn('google');
  assert.equal(sent.length, 0);
  login.signIn('apple');
  login.signIn('apple');
  login.receive({ ...signedOut, status: 'signing-in', provider: 'apple' });
  login.signIn('kakao');
  assert.equal(states.at(-1).status, 'signing-in');
  assert.deepEqual(sent, [{ type: 'sign-in', provider: 'apple' }]);
});

test('설정 누락 시 요청을 막고 취소나 실패 후 사용자가 고른 제공자로 재시도한다', () => {
  const { login, sent, states } = setup();
  login.setSupported(true);
  login.receive({ ...signedOut, status: 'unavailable', providers: [] });
  login.signIn('apple');
  assert.deepEqual(sent, []);
  login.receive(signedOut);
  for (const [i, provider] of providers.entries()) {
    login.signIn(provider);
    assert.equal(states.at(-1).status, 'signing-in');
    const status = i % 2 ? 'failed' : 'cancelled';
    login.receive({ ...signedOut, status, provider });
    assert.equal(states.at(-1).status, status);
    assert.equal(sent.length, i + 1);
  }
  assert.deepEqual(sent, providers.map((provider) => ({ type: 'sign-in', provider })));
});

test('형식이 다른 메시지로 로그인되지 않으며 사용자 필드만 읽는다', () => {
  const { login, sent, states } = setup();
  login.setSupported(true);
  const signedIn = { ...signedOut, status: 'signed-in', user };
  for (const message of [
    null, {}, { ...signedIn, type: 'app-ready' }, { ...signedIn, status: 'invalid' },
    { ...signedIn, providers: ['unsupported'] }, { ...signedIn, provider: 'unsupported' },
    { ...signedIn, user: undefined }, { ...signedIn, user: { ...user, id: '' } },
    { ...signedIn, user: { ...user, email: [] } }, { ...signedIn, user: { ...user, createdAt: null } },
  ]) login.receive(message);
  assert.deepEqual(states, []);
  login.receive({ ...signedIn, accessToken: 'discard', user: { ...user, refreshToken: 'discard' } });
  assert.deepEqual(states.at(-1), { status: 'signed-in', providers, provider: undefined, user });
  login.signIn('google');
  assert.deepEqual(sent, []);
  login.receive(signedOut);
  assert.equal(states.at(-1).user, undefined);
});

test('브리지 전송이 실패하면 다시 요청할 수 있다', () => {
  let current;
  let attempts = 0;
  const login = createAuthBridge({
    postMessage() {
      attempts += 1;
      if (attempts === 1) throw new Error('disconnected');
    },
  }, (state) => { current = state; });
  login.setSupported(true);
  login.receive(signedOut);
  login.signIn('naver');
  assert.equal(current.status, 'failed');
  login.signIn('naver');
  assert.equal(current.status, 'signing-in');
  assert.equal(attempts, 2);
});
