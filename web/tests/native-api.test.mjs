import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MutationObserver, QueryObserver } from '@tanstack/react-query';

import { ddayListQuery, ddayQuery, deleteDdayMutation, saveDdayMutation, scheduleQuery, toDday } from '../src/api.ts';
import { createNativeApi } from '../src/native-api.ts';
import { sessionEntry, syncSessionHistory } from '../src/session-history.ts';

const entry = {
  id: '5db425df-9339-40e4-a5d5-da9224fb3c24', name: '시험', date: '2026-12-18', days: 4,
  createdAt: '2026-12-14T10:00:00+09:00', updatedAt: '2026-12-14T10:00:00+09:00',
};
const december = { year: 2026, month: 12 };
const monthQuery = scheduleQuery(december);
const detailQuery = ddayQuery(entry.id);
const detailPath = `/ddays/${entry.id}`;

function setup(t, sessionId = 'session-A') {
  const sent = [];
  const api = createNativeApi({ postMessage(text) { sent.push(JSON.parse(text)); } }, sessionId);
  t.after(() => api.close());
  return { ...api, sent };
}

function reply(request, status, data) {
  return { type: 'api-response', sessionId: request.sessionId, id: request.id, status, data };
}

test('월간·목록·상세를 앱으로 전송하고 응답 순서가 바뀌어도 요청 ID와 세션 ID로 구분한다', async (t) => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('앱에서는 웹의 /api를 호출하지 않는다'));
  const { client, sent, receive } = setup(t);
  const month = client.fetchQuery(monthQuery);
  const list = client.fetchInfiniteQuery(ddayListQuery());
  const detail = client.fetchQuery(detailQuery);
  await Promise.resolve();
  assert.deepEqual(sent.map(({ path }) => path), [
    '/schedules?year=2026&month=12', '/ddays?page=0&size=20', detailPath,
  ]);
  assert.equal(new Set(sent.map(({ id }) => id)).size, 3);
  for (const request of sent) {
    assert.equal(request.sessionId, 'session-A');
    assert.equal(request.method, 'GET');
    assert.equal(request.type, 'api-request');
    assert.equal(request.body, undefined);
  }

  receive({ ...reply(sent[2], 404), sessionId: 'session-B' });
  receive({ ...reply(sent[2], 404), id: 'unknown' });
  receive({ ...reply(sent[2], 404), type: 'auth-state' });
  receive(reply(sent[2], 200, entry));
  receive(reply(sent[2], 404));
  receive(reply(sent[1], 200, { content: [entry], page: 0, hasNext: false }));
  receive(reply(sent[0], 200, { ...december, ddays: [entry], holidays: [] }));
  assert.deepEqual(await detail, entry);
  assert.deepEqual((await list).pages[0].content, [entry]);
  assert.deepEqual((await month).ddays, [entry]);
  assert.equal(fetch.mock.callCount(), 0);
});

test('앱 등록·수정은 이름과 날짜만 보내고 삭제의 빈 응답을 처리한다', async (t) => {
  const { client, sent, receive } = setup(t);
  const save = new MutationObserver(client, saveDdayMutation());
  const creating = save.mutate({ name: entry.name, date: entry.date, extra: 'discard' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(sent[0], {
    type: 'api-request', id: sent[0].id, sessionId: 'session-A', method: 'POST', path: '/ddays',
    body: { name: entry.name, date: entry.date },
  });
  receive(reply(sent[0], 201, entry));
  await creating;
  const updated = { ...entry, date: '2027-01-08' };
  const edit = new MutationObserver(client, saveDdayMutation(toDday(entry)));
  const editing = edit.mutate({ name: updated.name, date: updated.date });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(sent[1].method, 'PUT');
  assert.equal(sent[1].path, detailPath);
  assert.deepEqual(sent[1].body, { name: updated.name, date: updated.date });
  receive(reply(sent[1], 200, updated));
  await editing;
  assert.deepEqual(client.getQueryData(detailQuery.queryKey), updated);

  const remove = new MutationObserver(client, deleteDdayMutation(toDday(updated)));
  const deleting = remove.mutate();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(sent[2].method, 'DELETE');
  assert.equal(sent[2].path, detailPath);
  receive(reply(sent[2], 204));
  assert.equal(await deleting, undefined);
  assert.equal(client.getQueryData(detailQuery.queryKey), undefined);
  const empty = client.send(detailPath, { method: 'DELETE' });
  receive(reply(sent[3], 200));
  assert.equal(await empty, undefined);
});

test('허용하지 않은 주소·메서드·등록 데이터는 브리지로 보내지 않는다', async (t) => {
  const { client, sent } = setup(t);
  for (const [path, method, input] of [
    ['/auth/refresh', 'POST'], ['/ddays/verification'], ['/ddays?page=0&size=100'],
    ['/schedules?year=2101&month=1'], ['/schedules?year=2026&month=13'],
    [detailPath, 'PATCH'], [detailPath, 'DELETE', entry],
    ['/ddays', 'POST', { name: '', date: entry.date }],
    [detailPath, 'PUT', { name: '시험', date: '2101-01-01' }],
  ]) {
    await assert.rejects(client.send(path, { method, body: JSON.stringify(input) }), { status: 400 });
  }
  assert.deepEqual(sent, []);
});

test('요청 취소와 뒤늦은 응답은 같은 세션에서 다시 보낸 요청에 영향을 주지 않는다', async (t) => {
  const { client, sent, receive } = setup(t);
  const abort = new AbortController();
  const pending = client.send(detailPath, { signal: abort.signal });
  await Promise.resolve();
  abort.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  await assert.rejects(client.send(detailPath, { signal: abort.signal }), { name: 'AbortError' });
  const next = client.send(detailPath);
  assert.notEqual(sent[0].id, sent[1].id);
  receive(reply(sent[0], 404));
  receive(reply(sent[1], 200, entry));
  assert.deepEqual(await next, entry);
});

test('브리지 단절, 네트워크 실패, 시간 초과와 404를 처리하고 쓰기를 자동 재전송하지 않는다', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { client, sent, receive } = setup(t);
  const broken = createNativeApi({ postMessage() { throw new Error('disconnected'); } }, 'session-B');
  await assert.rejects(broken.client.send(detailPath), { status: 0 });
  broken.close();
  for (const status of [0, 401, 404, 503]) {
    const pending = client.send(detailPath);
    receive(reply(sent.at(-1), status, { error: 'discard' }));
    await assert.rejects(pending, { status, message: '앱에서 요청을 처리하지 못했습니다.' });
  }
  const deleting = client.send(detailPath, { method: 'DELETE' });
  t.mock.timers.tick(60_000);
  await assert.rejects(deleting, { status: 0 });
  assert.equal(sent.length, 5);
});

test('세션을 닫으면 이전 캐시와 진행 중인 쓰기가 제거되고 새 계정에 전달되지 않는다', async (t) => {
  const first = setup(t);
  first.client.setQueryData(detailQuery.queryKey, entry);
  const save = new MutationObserver(first.client, saveDdayMutation(toDday(entry)));
  const updating = save.mutate({ name: '새 제목', date: entry.date });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(first.sent.length, 1);
  first.close();
  await assert.rejects(updating, { name: 'AbortError' });
  assert.equal(first.client.getMutationCache().getAll().length, 0);
  assert.equal(first.client.getQueryCache().getAll().length, 0);
  await assert.rejects(first.client.send(detailPath), { name: 'AbortError' });

  const next = setup(t, 'session-B');
  const reading = next.client.fetchQuery(detailQuery);
  await Promise.resolve();
  const stale = reply(first.sent[0], 200, entry);
  first.receive(stale);
  next.receive(stale);
  next.receive({ ...stale, id: next.sent[0].id });
  assert.equal(next.client.getQueryData(detailQuery.queryKey), undefined);
  next.receive(reply(next.sent[0], 404));
  await assert.rejects(reading, { status: 404 });
  assert.equal(next.client.getQueryData(detailQuery.queryKey), undefined);
});

test('새 웹 문서가 같은 세션을 복원해도 이전 요청 ID를 재사용하지 않는다', async (t) => {
  const original = setup(t);
  const restored = setup(t);
  const old = original.client.send(detailPath);
  const next = restored.client.send(detailPath);
  assert.notEqual(original.sent[0].id, restored.sent[0].id);
  restored.receive(reply(original.sent[0], 404));
  restored.receive(reply(restored.sent[0], 200, entry));
  original.close();
  await assert.rejects(old, { name: 'AbortError' });
  assert.deepEqual(await next, entry);
});

test('처음 받은 딥링크는 보존하고 다른 세션의 뒤로 가기와 스크롤 복귀 정보는 홈으로 대체한다', () => {
  const history = {
    path: detailPath,
    state: { tringParent: '/ddays' },
    replaceState(state, _unused, path) {
      this.state = state;
      if (path) this.path = path;
    },
  };
  syncSessionHistory(history, 'session-A');
  assert.equal(history.path, detailPath);
  assert.deepEqual(sessionEntry(history), { tringSession: 'session-A' });
  history.state.tringReturn = { path: detailPath, scrollY: 88 };
  syncSessionHistory(history, 'session-A');
  assert.equal(history.state.tringReturn.scrollY, 88);
  syncSessionHistory(history, 'session-B');
  assert.equal(history.path, '/');
  assert.deepEqual(history.state, { tringSession: 'session-B' });
  syncSessionHistory(history, undefined, true);
  assert.equal(history.state, null);
});

test('첫 구독을 즉시 해제하고 같은 조회를 다시 구독하면 앱 요청은 한 번만 전달한다', async (t) => {
  const { client, sent, receive } = setup(t);
  const observer = new QueryObserver(client, monthQuery);
  const dispose = observer.subscribe(() => {});
  dispose();
  const unsubscribe = observer.subscribe(() => {});
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(sent.length, 1);
  receive(reply(sent[0], 200, { ...december, ddays: [], holidays: [] }));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(observer.getCurrentResult().isSuccess, true);
  unsubscribe();
});

test('디데이 탭은 로그아웃과 계정 변경 시 이전 상세와 스크롤 정보를 비우고 목록으로 돌아간다', () => {
  const history = {
    path: detailPath,
    state: { tringSession: 'A', tringReturn: { path: detailPath, scrollY: 88 } },
    replaceState(state, _unused, path) {
      this.state = state;
      this.path = path;
    },
  };
  syncSessionHistory(history, 'B', false, '/ddays');
  assert.equal(history.path, '/ddays');
  assert.deepEqual(history.state, { tringSession: 'B' });
  history.path = '/dday/new';
  syncSessionHistory(history, undefined, true, '/ddays');
  assert.equal(history.path, '/ddays');
  assert.equal(history.state, null);
});
