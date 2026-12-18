import assert from 'node:assert/strict';
import { test } from 'node:test';

import { getMonthCells, getSeoulToday, isCalendarMonth, shiftMonth } from '../src/calendar-date.ts';
import { countMarkers, getHolidayLabel } from '../src/calendar-holidays.ts';

test('uses Seoul midnight for the transition to a new year', () => {
  assert.deepEqual(getSeoulToday(new Date('2024-12-31T14:59:59.999Z')), { year: 2024, month: 12, day: 31 });
  assert.deepEqual(getSeoulToday(new Date('2024-12-31T15:00:00.000Z')), { year: 2025, month: 1, day: 1 });
});

test('uses the Seoul date across leap day and the end of February', () => {
  assert.deepEqual(getSeoulToday(new Date('2024-02-28T14:59:59.999Z')), { year: 2024, month: 2, day: 28 });
  assert.deepEqual(getSeoulToday(new Date('2024-02-28T15:00:00.000Z')), { year: 2024, month: 2, day: 29 });
  assert.deepEqual(getSeoulToday(new Date('2024-02-29T15:00:00.000Z')), { year: 2024, month: 3, day: 1 });
  assert.deepEqual(getSeoulToday(new Date('2025-02-28T15:00:00.000Z')), { year: 2025, month: 3, day: 1 });
});

test('moves across January and December in either direction', () => {
  const december = { year: 2024, month: 12 };
  const january = { year: 2025, month: 1 };

  assert.deepEqual(shiftMonth(december, 1), january);
  assert.deepEqual(shiftMonth(january, -1), december);
});

test('1900년 1월과 2100년 12월은 포함하고 그 밖의 월은 허용하지 않는다', () => {
  const start = { year: 1900, month: 1 };
  const end = { year: 2100, month: 12 };
  assert.deepEqual(shiftMonth({ year: 1900, month: 2 }, -1), start);
  assert.deepEqual(shiftMonth({ year: 2100, month: 11 }, 1), end);
  assert.equal(shiftMonth(start, -1), null);
  assert.equal(shiftMonth(end, 1), null);
  assert.equal(isCalendarMonth({ year: 1900, month: 0 }), false);
  assert.equal(isCalendarMonth({ year: 2100, month: 13 }), false);
  for (const [year, count] of [[1900, 28], [2000, 29], [2100, 28]]) {
    assert.equal(getMonthCells({ year, month: 2 }).filter(Boolean).length, count);
  }
});

test('국경일과 기념일은 쉬는 날인지와 구분해 집계한다', () => {
  const holidays = [
    { kind: 'national', isHoliday: true },
    { kind: 'anniversary', isHoliday: false },
    { kind: 'anniversary', isHoliday: true },
    { kind: 'rest', isHoliday: true },
    { kind: 'rest', isHoliday: false },
  ];
  assert.deepEqual(holidays.map(getHolidayLabel), ['국경일 · 공휴일', '기념일', '기념일 · 공휴일', '공휴일', '휴무일']);
  assert.deepEqual(Object.fromEntries(countMarkers(2, holidays)), {
    dday: 2, national: 1, anniversary: 2, holiday: 3, rest: 1,
  });
});

test('moves into February from either adjacent month', () => {
  const february = { year: 2024, month: 2 };

  assert.deepEqual(shiftMonth({ year: 2024, month: 1 }, 1), february);
  assert.deepEqual(shiftMonth({ year: 2024, month: 3 }, -1), february);
});

function assertMonthGrid(year, month, days, leadingBlanks, trailingBlanks) {
  const expectedDays = Array.from({ length: days }, (_, index) => ({ year, month, day: index + 1 }));
  const cells = getMonthCells({ year, month });

  assert.equal(cells.length % 7, 0);
  assert.deepEqual(cells, [
    ...Array(leadingBlanks).fill(null),
    ...expectedDays,
    ...Array(trailingBlanks).fill(null),
  ]);
}

test('places the 29 dates of leap-year February in Sunday-first weeks', () => {
  assertMonthGrid(2024, 2, 29, 4, 2);
});

test('places the 28 dates of common-year February in Sunday-first weeks', () => {
  assertMonthGrid(2025, 2, 28, 6, 1);
});

test('covers months that span four or six weeks', () => {
  assertMonthGrid(2026, 2, 28, 0, 0);
  assertMonthGrid(2020, 8, 31, 6, 5);
});
