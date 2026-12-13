import assert from 'node:assert/strict';
import { test } from 'node:test';

import { getMonthCells, getSeoulToday, shiftMonth } from '../src/calendar-date.ts';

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
