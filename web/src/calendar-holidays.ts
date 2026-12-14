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
