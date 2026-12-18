import assert from 'node:assert/strict';
import { test } from 'node:test';

import { apiData } from '../src/api.ts';
import { readWebMessage } from '../src/bridge.ts';

const uuid = '6f1b1c3e-8a0d-4e2a-9c3b-1d2e3f4a5b6c';
const detail = '/ddays/' + uuid;
const monthly = '/schedules?year=2026&month=12';
const list = '/ddays?page=0&size=20';
const body = { name: '첫날', date: '2024-02-29' };
const request = { type: 'api-request', id: 'qa:1', sessionId: 'login', method: 'GET', path: detail };
const parse = (delta) => readWebMessage(JSON.stringify({ ...request, ...delta }));

test('accepts only supported API paths with constrained methods, page parameters, dates and names', () => {
  for (const path of [detail, monthly, list, '/schedules?year=1900&month=1', '/schedules?year=2100&month=12']) {
    assert.deepEqual(parse({ path }), { ...request, path });
  }
  assert.equal(parse({ method: 'DELETE' }).method, 'DELETE');
  for (const [method, path] of [['POST', '/ddays'], ['PUT', detail]]) {
    for (const date of ['1900-01-01', '2024-02-29', '2100-12-31']) {
      const name = '가'.repeat(100);
      assert.deepEqual(parse({ method, path, body: { name: ' ' + name + ' ', date } }).body, { name, date });
    }
    for (const invalid of [
      undefined, null, {}, { ...body, name: ' ' }, { ...body, name: '가'.repeat(101) }, { ...body, owner: 'other' },
      { ...body, date: '2023-02-29' }, { ...body, date: '1899-12-31' }, { ...body, date: '2101-01-01' },
    ]) {
      assert.equal(parse({ method, path, body: invalid }), undefined);
    }
  }
});

test('rejects URL, header, auth, query and method injection before sending anything', () => {
  for (const path of [
    'https://outside.test' + list, '//outside.test', '/users/me', '/auth/refresh', '/ddays/../users/me',
    '/ddays/verification', detail + '/extra', detail + '?secret=1', detail + '#x', detail + '%2f', detail + '\n',
    '/schedules?year=1899&month=12', '/schedules?year=2100&month=13', '/schedules?year=2101&month=1',
    '/ddays?page=-1&size=1', '/ddays?page=0&size=0', '/ddays?page=0&size=101', '/ddays?page=2147483648&size=1',
    list + '&size=1', list + '&sort=name,asc', '/ddays',
  ]) assert.equal(parse({ path }), undefined, path);
  for (const delta of [
    { id: ' ' }, { sessionId: '' }, { method: 'PATCH', body }, { method: 'POST', body },
    { headers: { Authorization: 'Bearer secret' } }, { body }, { method: 'DELETE', path: monthly },
    { method: 'DELETE', body }, { method: 'PUT', path: '/ddays', body }, { url: 'https://outside.test' },
  ]) assert.equal(parse(delta), undefined);
});

test('copies only the expected nested response fields, including for dates outside the input range', () => {
  const createdAt = '2026-12-01T09:00:00+09:00';
  const item = { id: uuid, ...body, days: 1, createdAt, updatedAt: createdAt };
  const extra = { accessToken: 'secret', user: { id: 'secret' } };
  const raw = { ...item, ...extra };
  const page = { page: 0, size: 20, totalPages: 1, totalElements: 1, hasNext: false };
  assert.deepEqual(apiData(detail, { ...raw, date: '1800-01-01' }), { ...item, date: '1800-01-01' });
  assert.deepEqual(apiData(list, { ...page, ...extra, content: [raw] }), { ...page, content: [item] });
  const special = { name: '첫날', date: '2026-12-01', isHoliday: false, kind: 'anniversary' };
  const result = apiData(monthly, { year: 2026, month: 12, ddays: [raw], holidays: [{ ...special, ...extra }], ...extra });
  assert.deepEqual(result, { year: 2026, month: 12, ddays: [item], holidays: [special] });
  assert.throws(() => apiData(monthly, { ...result, month: 11 }));
  assert.throws(() => apiData(detail, { ...item, name: extra }));
});
