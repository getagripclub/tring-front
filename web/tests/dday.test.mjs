import assert from 'node:assert/strict';
import { test } from 'node:test';

import { getSeoulToday } from '../src/calendar-date.ts';
import { formatDdayLabel, getDdayDateError, getDdayNameError, parseDdayDate } from '../src/dday.ts';

test('입력 폼은 제목 양쪽 공백을 제외하고 100자까지 허용한다', () => {
  assert.ok(getDdayNameError('   '));
  assert.ok(getDdayNameError('가'.repeat(101)));
  assert.equal(getDdayNameError(`  ${'가'.repeat(100)}  `), undefined);
});

test('입력 폼은 유효한 날짜 중 1900년부터 2100년까지만 허용한다', () => {
  for (const value of ['1899-12-31', '2101-01-01', '1900-02-29', '2100-02-29', '']) {
    assert.ok(getDdayDateError(parseDdayDate(value)), value);
  }
  for (const value of ['1900-01-01', '2100-12-31', '2000-02-29']) {
    assert.equal(getDdayDateError(parseDdayDate(value)), undefined, value);
  }
});

test('parses valid dates and preserves early calendar years', () => {
  assert.deepEqual(parseDdayDate('0001-01-01'), { year: 1, month: 1, day: 1 });
  assert.deepEqual(parseDdayDate('0099-04-30'), { year: 99, month: 4, day: 30 });
  assert.deepEqual(parseDdayDate('2000-02-29'), { year: 2000, month: 2, day: 29 });
  assert.deepEqual(parseDdayDate('2024-02-29'), { year: 2024, month: 2, day: 29 });
  assert.deepEqual(parseDdayDate('9999-12-31'), { year: 9999, month: 12, day: 31 });
});

test('rejects missing values and dates outside the exact input format', () => {
  for (const value of ['', ' ', ' 2024-02-29', '2024-02-29 ', '2024-2-29', '2024-02-29T00:00:00Z', '10000-01-01']) {
    assert.equal(parseDdayDate(value), null, JSON.stringify(value));
  }
});

test('rejects impossible calendar dates instead of normalizing them', () => {
  for (const value of ['0000-01-01', '1900-02-29', '2025-02-29', '2024-04-31', '2024-01-00', '2024-13-01']) {
    assert.equal(parseDdayDate(value), null, value);
  }
});

test('changes from D− to D-Day to D+ when the calendar date changes at Seoul midnight', () => {
  const targetDate = { year: 2025, month: 1, day: 1 };
  const before = getSeoulToday(new Date('2024-12-31T14:59:59.999Z'));
  const onTargetDay = getSeoulToday(new Date('2024-12-31T15:00:00.000Z'));
  const after = getSeoulToday(new Date('2025-01-01T15:00:00.000Z'));

  assert.equal(formatDdayLabel(targetDate, before), 'D−1');
  assert.equal(formatDdayLabel(targetDate, onTargetDay), 'D-Day');
  assert.equal(formatDdayLabel(targetDate, after), 'D+1');
});

test('counts the leap day in both directions across February and March', () => {
  const february28 = { year: 2024, month: 2, day: 28 };
  const march1 = { year: 2024, month: 3, day: 1 };

  assert.equal(formatDdayLabel(march1, february28), 'D−2');
  assert.equal(formatDdayLabel(february28, march1), 'D+2');
});

test('counts dates across year boundaries, including calendar years below 100', () => {
  assert.equal(formatDdayLabel({ year: 2025, month: 1, day: 2 }, { year: 2024, month: 12, day: 31 }), 'D−2');
  assert.equal(formatDdayLabel({ year: 100, month: 1, day: 1 }, { year: 99, month: 12, day: 31 }), 'D−1');
});
