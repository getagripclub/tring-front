import type { CalendarDate } from './calendar-date';

export type CalendarHoliday = {
  date: CalendarDate;
  name: string;
  kind: 'rest' | 'national' | 'anniversary';
  isHoliday: boolean;
};

const kindLabels = { rest: '휴무일', national: '국경일', anniversary: '기념일' };

export function getHolidayLabel(holiday: CalendarHoliday): string {
  const label = kindLabels[holiday.kind];
  if (!holiday.isHoliday) return label;
  return holiday.kind === 'rest' ? '공휴일' : `${label} · 공휴일`;
}

export const holidayExamples: readonly CalendarHoliday[] = import.meta.env.DEV ? [
  { date: { year: 2026, month: 12, day: 1 }, name: '예시 기념일', kind: 'anniversary', isHoliday: false },
  { date: { year: 2026, month: 12, day: 3 }, name: '예시 휴무일', kind: 'rest', isHoliday: true },
] : [];
