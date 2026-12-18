import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appReadyMessage, getNativeLinkRedirect, readWebMessage, widgetReadyMessage } from '../src/bridge.ts';
import { widgetOwner } from '../src/widget.ts';

const documentId = 'page-7';
const sessionId = 'login-11';
const base = { type: 'widget-request', documentId, sessionId };
const id = '6f1b1c3e-8a0d-4e2a-9c3b-1d2e3f4a5b6c';
const item = { id, name: '제주 여행', date: '2028-02-29' };
const parse = (value) => readWebMessage(JSON.stringify(value));

test('only the widget-capable bridge advertises selection and its URL opens the existing detail', () => {
  assert.ok(!appReadyMessage.capabilities.includes('dday-widget'));
  assert.deepEqual(widgetReadyMessage.capabilities, [...appReadyMessage.capabilities, 'dday-widget']);
  assert.equal(getNativeLinkRedirect('tring-dev:///ddays/' + id), '/?ddayId=' + id);
  const ready = { type: 'web-ready', mode: 'mock', version: 1, documentId };
  assert.deepEqual(parse(ready), { type: ready.type, mockDocumentId: documentId });
  assert.deepEqual(parse({ ...ready, mode: 'app' }), { type: ready.type, documentId });
});

test('accepts a single valid item, an id to remove, or a read without data', () => {
  for (const command of [
    { action: 'read' }, { action: 'remove', id },
    { action: 'select', ...item }, { action: 'update', ...item },
  ]) {
    const request = { ...base, ...command };
    assert.deepEqual(parse(request), request);
    assert.equal(parse({ ...request, token: 'extra' }), undefined);
  }
  for (const change of [
    { action: 'read' }, { action: 'remove' }, { action: 'delete' }, { id: '../other' },
    { sessionId: '' }, { documentId: undefined }, { name: ' ' }, { name: '가'.repeat(101) },
    { date: '2027-02-29' }, { date: '2027-01-01T00:00:00' },
  ]) {
    assert.equal(parse({ ...base, action: 'select', ...item, ...change }), undefined);
  }
});

test('binds selection to the active document and account, never sharing a session with mock pages', () => {
  const request = parse({ ...base, action: 'select', ...item });
  const auth = { status: 'signed-in', sessionId, user: { id: 'A' } };
  const owner = widgetOwner(request, documentId, auth, false);
  assert.ok(owner);
  assert.notEqual(widgetOwner(request, documentId, { ...auth, user: { id: 'B' } }, false), owner);
  assert.equal(widgetOwner(request, 'new-page', auth, false), undefined);
  assert.equal(widgetOwner(request, documentId, { ...auth, sessionId: 'next' }, false), undefined);
  for (const status of ['restoring', 'restore-failed', 'signed-out', 'signing-out', 'expired', 'unavailable']) {
    assert.equal(widgetOwner(request, documentId, { status }, false), undefined);
  }
  const mock = parse({ type: base.type, documentId, action: 'read' });
  const unavailable = { status: 'unavailable' };
  assert.equal(widgetOwner(mock, documentId, unavailable, true), 'mock');
  assert.equal(widgetOwner(mock, documentId, unavailable, false), undefined);
  assert.equal(widgetOwner(request, documentId, unavailable, true), undefined);
  assert.equal(widgetOwner(mock, documentId, auth, true), undefined);
  assert.equal(widgetOwner(mock, documentId, auth, false), undefined);
});
