import { isCalendarMonth, utcDate, type CalendarDate } from './calendar-date.ts';

export type Dday = { id: string; name: string; date: CalendarDate };
export const maxDdayNameLength = 100;

export function getDdayNameError(name: string): string | undefined {
  if (!name.trim()) return '제목을 입력해 주세요.';
  if (name.trim().length > maxDdayNameLength) return `제목은 ${maxDdayNameLength}자 이하로 입력해 주세요.`;
}

export function getDdayDateError(date: CalendarDate | null): string | undefined {
  if (!date) return '유효한 기준일을 입력해 주세요.';
  if (!isCalendarMonth(date)) return '1900년 1월 1일부터 2100년 12월 31일까지 입력해 주세요.';
}

export function isDdayId(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export function getDdayDetailPath(id: string): string {
  return `/ddays/${id}`;
}

const millisecondsPerDay = 24 * 60 * 60 * 1000;

export function parseDdayDate(value: string): CalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (year === 0) return null;

  const date = utcDate(year, month - 1, day);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) return null;

  return { year, month, day };
}

function getUtcTime({ year, month, day }: CalendarDate): number {
  return utcDate(year, month - 1, day).getTime();
}

export function getDdayDays(targetDate: CalendarDate, today: CalendarDate): number {
  return (getUtcTime(targetDate) - getUtcTime(today)) / millisecondsPerDay;
}

export function formatDdayLabel(targetDate: CalendarDate, today: CalendarDate): string {
  const days = getDdayDays(targetDate, today);
  if (days === 0) return 'D-Day';
  return days > 0 ? `D−${days}` : `D+${-days}`;
}
