import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { getResponse } from 'msw';

import { createHandlers } from '../mocks/handlers.ts';
import { ApiError, collectDdays, ddayListQuery, ddayQuery, groupSchedules, request, scheduleQuery, toDday } from '../src/api.ts';
import { resolveExampleId } from '../src/dday-examples.ts';

function setup(t) {
  const handlers = createHandlers();
  const origin = 'http://localhost';
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.match(path, /^\/api\//);
    const incoming = new Request(origin + path.slice(4), options);
    return getResponse(handlers, incoming, { baseUrl: origin });
  });
  return new QueryClient();
}

test('WebView가 월간 일정 JSON을 직접 열 때 UTF-8로 읽을 수 있다', async (t) => {
  setup(t);
  const response = await fetch('/api/schedules?year=2026&month=12');
  assert.equal(response.headers.get('content-type'), 'application/json; charset=utf-8');
});

test('월간 일정, 목록, 상세가 같은 날짜와 UUID를 반환한다', async (t) => {
  const client = setup(t);
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-11-26T15:00:00Z') });
  const month = await client.fetchQuery(scheduleQuery({ year: 2026, month: 12 }));
  const { pages: [page] } = await client.fetchInfiniteQuery(ddayListQuery());
  const detail = await client.fetchQuery(ddayQuery(resolveExampleId('calendar-review')));
  assert.deepEqual(detail, {
    id: resolveExampleId('calendar-review'),
    name: '달력 사용 점검',
    date: '2026-12-01',
    days: 4,
    createdAt: '2026-11-30T08:55:00.123+09:00',
    updatedAt: '2026-11-30T08:55:00.123+09:00',
  });
  assert.deepEqual(month, {
    year: 2026,
    month: 12,
    ddays: [detail],
    holidays: [
      { date: '2026-12-01', name: '예시 기념일', kind: 'anniversary', isHoliday: false },
      { date: '2026-12-03', name: '예시 휴무일', kind: 'rest', isHoliday: true },
    ],
  });
  assert.deepEqual(page.content[0], detail);
  assert.deepEqual(await client.fetchQuery(scheduleQuery({ year: 2027, month: 2 })), {
    year: 2027, month: 2, ddays: [], holidays: [],
  });
});

test('같은 날짜의 디데이와 휴일은 한 묶음으로 읽고 월이 어긋난 항목을 거부한다', async (t) => {
  const client = setup(t);
  const month = await client.fetchQuery(scheduleQuery({ year: 2026, month: 12 }));
  const days = groupSchedules(month);
  assert.equal(days.get(1).ddays[0].id, resolveExampleId('calendar-review'));
  assert.equal(days.get(1).holidays[0].name, '예시 기념일');
  assert.equal(days.get(2), undefined);
  assert.equal(days.get(3).holidays[0].isHoliday, true);
  assert.throws(() => groupSchedules({ ...month, month: 11 }));
});

test('지원 범위 밖 일정은 요청하지 않는다', async (t) => {
  const client = setup(t);
  await assert.rejects(client.fetchQuery(scheduleQuery({ year: 1899, month: 12 })));
  await assert.rejects(client.fetchQuery(scheduleQuery({ year: 2101, month: 1 })));
  assert.equal(fetch.mock.callCount(), 0);
  await client.fetchQuery(scheduleQuery({ year: 1900, month: 1 }));
  await client.fetchQuery(scheduleQuery({ year: 2100, month: 12 }));
  assert.equal(fetch.mock.callCount(), 2);
});

test('월을 바꾸면 이전 요청을 취소하고 뒤늦은 응답은 현재 일정에 반영하지 않는다', async (t) => {
  const client = setup(t);
  const december = scheduleQuery({ year: 2026, month: 12 });
  const january = scheduleQuery({ year: 2027, month: 1 });
  const delayed = Promise.withResolvers();
  fetch.mock.mockImplementationOnce(() => delayed.promise);
  const observer = new QueryObserver(client, december);
  t.after(observer.subscribe(() => {}));
  const signal = fetch.mock.calls[0].arguments[1].signal;
  observer.setOptions(january);
  assert.equal(signal.aborted, true);
  await client.fetchQuery(january);
  delayed.resolve(Response.json({ year: 2026, month: 12, ddays: [], holidays: [] }));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(observer.getCurrentResult().data.ddays[0].id, resolveExampleId('verification'));
  assert.equal(client.getQueryData(december.queryKey), undefined);
});

test('디데이 날짜 차이를 서울 자정마다 다시 계산한다', async (t) => {
  const client = setup(t);
  const query = ddayQuery(resolveExampleId('verification'));
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-31T14:59:59.999Z') });
  assert.equal((await client.fetchQuery(query)).days, 1);
  t.mock.timers.tick(1);
  assert.equal((await client.fetchQuery(query)).days, 0);
  t.mock.timers.tick(86_400_000);
  assert.equal((await client.fetchQuery(query)).days, -1);
});

test('목록은 날짜순으로 페이지를 나누고 마지막 페이지 이후에는 빈 배열을 반환한다', async (t) => {
  const client = setup(t);
  const { pages } = await client.fetchInfiniteQuery({ ...ddayListQuery(1), pages: 3 });
  const [first, second] = pages;
  assert.equal(pages.length, 2);
  const { content, ...pagination } = await request('/ddays');
  assert.deepEqual(pagination, { page: 0, size: 20, totalElements: 2, totalPages: 1, hasNext: false });
  assert.deepEqual(content, [...first.content, ...second.content]);
  assert.deepEqual(content.map(({ id }) => id), [resolveExampleId('calendar-review'), resolveExampleId('verification')]);
  assert.equal(first.totalPages, 2);
  assert.equal(first.hasNext, true);
  assert.equal(second.hasNext, false);
  assert.deepEqual((await request('/ddays?page=2&size=1')).content, []);
  assert.equal((await request('/ddays?size=101')).size, 100);
});

test('페이지 경계에서 중복된 UUID는 한 번만 보여 주고 기존 범위 밖 날짜는 보존한다', () => {
  const before = { id: resolveExampleId('calendar-review'), name: '기록', date: '1899-12-31' };
  const after = { id: resolveExampleId('verification'), name: '계획', date: '2101-01-01' };
  const entries = collectDdays({ pages: [{ content: [before] }, { content: [before, after] }] });
  assert.deepEqual(entries, [
    { ...before, date: { year: 1899, month: 12, day: 31 } },
    { ...after, date: { year: 2101, month: 1, day: 1 } },
  ]);
  assert.throws(() => toDday({ ...after, date: '2100-02-29' }));
});

test('목록을 조회하지 않고 상세만 열고 실패하면 같은 ID로 다시 시도한다', async (t) => {
  const client = setup(t);
  const id = resolveExampleId('verification');
  fetch.mock.mockImplementationOnce(async () => Response.json({ error: 'unavailable' }, { status: 503 }));
  await assert.rejects(client.fetchQuery(ddayQuery(id)), { status: 503 });
  assert.equal((await client.fetchQuery(ddayQuery(id))).id, id);
  assert.deepEqual(fetch.mock.calls.map(({ arguments: [path] }) => path), [`/api/ddays/${id}`, `/api/ddays/${id}`]);
});

test('월간 일정은 누락한 연도와 월을 순서대로 안내한다', async (t) => {
  setup(t);
  for (const [path, message] of [
    ['/schedules?month=1', 'year is required'],
    ['/schedules?year=2026', 'month is required'],
    ['/schedules', 'year is required; month is required'],
  ]) {
    await assert.rejects(request(path), { status: 400, message });
  }
});

test('월과 페이지 범위, UUID 형식 오류와 존재하지 않는 디데이를 구분한다', async (t) => {
  const client = setup(t);
  for (const path of [
    '/schedules?year=1899&month=12', '/schedules?year=2101&month=1',
    '/schedules?year=2026&month=0', '/schedules?year=2026&month=13',
    '/ddays?page=-1', '/ddays?size=0', '/ddays?size=2.5', '/ddays/verification',
  ]) {
    await assert.rejects(request(path), (error) => error instanceof ApiError && error.status === 400, path);
  }
  await assert.rejects(client.fetchQuery(ddayQuery('00000000-0000-4000-8000-000000000000')), {
    status: 404, message: 'D-Day was not found',
  });
});
