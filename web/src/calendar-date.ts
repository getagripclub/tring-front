export type CalendarMonth = { year: number; month: number };
export type CalendarDate = CalendarMonth & { day: number };

export const firstCalendarYear = 1900;
export const lastCalendarYear = 2100;

const seoulDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Seoul',
  calendar: 'gregory',
  numberingSystem: 'latn',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

export function utcDate(year: number, monthIndex: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, monthIndex, day);
  return date;
}

export function formatCalendarDate({ year, month, day }: CalendarDate): string {
  return `${year}년 ${month}월 ${day}일`;
}

export function formatIsoCalendarDate({ year, month, day }: CalendarDate): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getSeoulToday(now = new Date()): CalendarDate {
  const parts = Object.fromEntries(seoulDateFormatter.formatToParts(now).map(({ type, value }) => [type, value]));
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
}

export function isCalendarMonth({ year, month }: CalendarMonth): boolean {
  return Number.isInteger(year) && year >= firstCalendarYear && year <= lastCalendarYear &&
    Number.isInteger(month) && month >= 1 && month <= 12;
}

export function selectMonth(current: CalendarDate, target: CalendarMonth): CalendarDate {
  if (!isCalendarMonth(target) || (current.year === target.year && current.month === target.month)) return current;
  return { year: target.year, month: target.month, day: 1 };
}

export function shiftMonth({ year, month }: CalendarMonth, offset: number): CalendarMonth | null {
  const date = utcDate(year, month - 1 + offset, 1);
  const result = { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
  return isCalendarMonth(result) ? result : null;
}

export function getMonthCells({ year, month }: CalendarMonth): (CalendarDate | null)[] {
  const firstWeekday = utcDate(year, month - 1, 1).getUTCDay();
  const daysInMonth = utcDate(year, month, 0).getUTCDate();
  const cellCount = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  return Array.from({ length: cellCount }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day >= 1 && day <= daysInMonth ? { year, month, day } : null;
  });
}
