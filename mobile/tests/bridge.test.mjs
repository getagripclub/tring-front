import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

import { appReadyMessage, getDetailId, getNativeLinkRedirect, readWebMessage, sendToAppPage, sendToWeb } from '../src/bridge.ts';

const origin = 'http://localhost:5173';

test('extracts a valid detail ID and rejects other route shapes', () => {
  assert.equal(getDetailId('/ddays/qa_72-check'), 'qa_72-check');
  assert.equal(getDetailId(`/ddays/${'a'.repeat(64)}`), 'a'.repeat(64));

  for (const path of [
    '/',
    '/ddays/',
    '/ddays/qa-check/more',
    '/ddays/qa%20check',
    `/ddays/${'a'.repeat(65)}`,
  ]) {
    assert.equal(getDetailId(path), undefined, path);
  }
});

test('accepts only a correctly typed readiness message for the advertised version', () => {
  const { version } = appReadyMessage;

  assert.deepEqual(readWebMessage(JSON.stringify({ type: 'web-ready', version })), { type: 'web-ready' });
  for (const data of [
    '{',
    'null',
    '[]',
    JSON.stringify({ type: 'app-ready', version }),
    JSON.stringify({ type: 'web-ready' }),
    JSON.stringify({ type: 'web-ready', version: String(version) }),
    JSON.stringify({ type: 'web-ready', version: version + 1 }),
  ]) {
    assert.equal(readWebMessage(data), undefined, data);
  }
});

test('parses a detail acknowledgement with a valid detail path', () => {
  const acknowledgement = { type: 'dday-opened', path: '/ddays/qa-check' };
  assert.deepEqual(readWebMessage(JSON.stringify(acknowledgement)), acknowledgement);

  for (const path of [undefined, 1, '/', '/ddays/', '/ddays/qa-check/more', 'https://outside.test/ddays/qa-check']) {
    assert.equal(readWebMessage(JSON.stringify({ type: 'dday-opened', path })), undefined, String(path));
  }
});

test('parses only boolean back-navigation capabilities', () => {
  for (const canGoBack of [true, false]) {
    const message = { type: 'navigation-state', canGoBack };
    assert.deepEqual(readWebMessage(JSON.stringify(message)), message);
  }

  for (const canGoBack of [undefined, 'true', 'false', 1, 0, null]) {
    const message = { type: 'navigation-state', canGoBack };
    assert.equal(readWebMessage(JSON.stringify(message)), undefined, String(canGoBack));
  }
});

test('accepts only provider selection without credentials or custom destinations', () => {
  assert.ok(appReadyMessage.capabilities.includes('auth'));
  for (const provider of ['google', 'apple', 'kakao', 'naver']) {
    const request = { type: 'sign-in', provider };
    assert.deepEqual(readWebMessage(JSON.stringify(request)), request);
  }
  for (const fields of [
    {}, { provider: null }, { provider: 'github' }, { provider: ['apple'] },
    { provider: 'google', token: 'injected' }, { provider: 'naver', url: 'https://outside.test' },
  ]) {
    assert.equal(readWebMessage(JSON.stringify({ type: 'sign-in', ...fields })), undefined);
  }
});

test('only app-ready documents can receive private messages, including after a reload at the same URL', () => {
  assert.ok(appReadyMessage.capabilities.includes('api'));
  const ready = { type: 'web-ready', version: 1, mode: 'app', documentId: 'page-1' };
  assert.deepEqual(readWebMessage(JSON.stringify(ready)), { type: 'web-ready', documentId: 'page-1' });
  for (const change of [{ mode: undefined }, { documentId: undefined }, { documentId: 'unsafe()' }]) {
    assert.deepEqual(readWebMessage(JSON.stringify({ ...ready, ...change })), { type: 'web-ready' });
  }
  const received = [];
  const page = {
    location: { origin },
    document: { documentElement: { dataset: {} } },
    dispatchEvent: (event) => received.push(event.detail),
  };
  page.top = page;
  const response = { type: 'api-response', id: '1', sessionId: 'login', status: 204 };
  const dispatch = () => runInNewContext(sendToAppPage(origin, 'page-1', response), { window: page, CustomEvent });
  dispatch();
  page.document.documentElement.dataset.tringDocument = 'page-2';
  dispatch();
  assert.equal(received.length, 0);
  page.document.documentElement.dataset.tringDocument = 'page-1';
  dispatch();
  assert.deepEqual(structuredClone(received), [response]);
});

test('accepts only the defined restore and sign-out messages', () => {
  for (const item of [{ type: 'restore-session' }, { type: 'sign-out' }, { type: 'sign-out', sessionId: 'login' }]) {
    assert.deepEqual(readWebMessage(JSON.stringify(item)), item);
    assert.equal(readWebMessage(JSON.stringify({ ...item, token: 'injected' })), undefined);
  }
  assert.equal(readWebMessage(JSON.stringify({ type: 'sign-out', sessionId: null })), undefined);
});

test('redirects supported app links and routes to the detail parameter', () => {
  for (const link of [
    'tring-dev:///ddays/qa_72-check',
    'tring-dev://ddays/qa_72-check',
    'tring-dev://app/ddays/qa_72-check',
    '/ddays/qa_72-check',
    'ddays/qa_72-check',
  ]) {
    assert.equal(getNativeLinkRedirect(link), '/?ddayId=qa_72-check', link);
  }
});

test('redirects unsupported hosts, schemes, and detail paths to the app root', () => {
  for (const link of [
    'tring-dev://outside.test/ddays/qa-check',
    'tring-dev://fixture@app/ddays/qa-check',
    'tring-dev://app:4179/ddays/qa-check',
    'https://app/ddays/qa-check',
    'tring-dev:///ddays/',
    'tring-dev:///ddays/qa-check/more',
    'tring-dev:///settings',
  ]) {
    assert.equal(getNativeLinkRedirect(link), '/', link);
  }
});

function dispatchBridgeMessages(actualOrigin, topFrame, ...messages) {
  const received = [];
  const page = {
    location: { origin: actualOrigin },
    dispatchEvent: (event) => received.push({ type: event.type, detail: event.detail }),
  };
  page.top = topFrame ? page : {};

  runInNewContext(sendToWeb(origin, ...messages), { window: page, CustomEvent });
  return structuredClone(received);
}

test('dispatches readiness and the detail message in order to the configured top-level document', () => {
  const message = { type: 'open-dday', path: '/ddays/qa-check' };

  assert.deepEqual(dispatchBridgeMessages(origin, true, appReadyMessage, message), [
    { type: 'tring:app-message', detail: appReadyMessage },
    { type: 'tring:app-message', detail: message },
  ]);
});

test('dispatches a back command to the configured top-level document', () => {
  const message = { type: 'go-back' };
  assert.deepEqual(dispatchBridgeMessages(origin, true, message), [
    { type: 'tring:app-message', detail: message },
  ]);
});

test('blocks other origins and child frames even when the child origin matches', () => {
  for (const [actualOrigin, topFrame] of [
    ['https://localhost:5173', true],
    ['http://127.0.0.1:5173', true],
    ['http://localhost:5174', true],
    ['null', true],
    [origin, false],
  ]) {
    assert.deepEqual(dispatchBridgeMessages(actualOrigin, topFrame, appReadyMessage, { type: 'go-back' }), []);
  }
});

test('앱 로그인 모드에서만 웹에 내정보 탭을 알린다', () => {
  assert.equal(appReadyMessage.capabilities.includes('account-tab'), process.env.EXPO_PUBLIC_TRING_MODE === 'app');
});

test('native tabs accept explicit visibility and send focus only to the configured origin', () => {
  assert.ok(appReadyMessage.capabilities.includes('native-tabs'));
  const navigation = { type: 'navigation-state', canGoBack: false };
  for (const tabBarVisible of [true, false]) {
    const message = { ...navigation, tabBarVisible };
    assert.deepEqual(readWebMessage(JSON.stringify(message)), message);
  }
  for (const tabBarVisible of ['false', 1, null]) {
    assert.equal(readWebMessage(JSON.stringify({ ...navigation, tabBarVisible })), undefined);
  }
  const focused = { type: 'tab-focused' };
  assert.deepEqual(dispatchBridgeMessages(origin, true, focused), [{ type: 'tring:app-message', detail: focused }]);
  assert.deepEqual(dispatchBridgeMessages('https://outside.test', true, focused), []);
});
