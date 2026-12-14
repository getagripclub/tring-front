import type { CalendarDate } from './calendar-date';

export type CalendarHoliday = {
  date: CalendarDate;
  name: string;
  kind: 'rest' | 'national' | 'anniversary';
  isHoliday: boolean;
};

const kindLabels = { rest: '휴무일', national: '국경일', anniversary: '기념일' };

export const markerLabels = { dday: '디데이', ...kindLabels, holiday: '공휴일' };
export type Marker = keyof typeof markerLabels;

export function countMarkers(ddays: number, holidays: readonly CalendarHoliday[]) {
  const counts = new Map<Marker, number>();
  if (ddays) counts.set('dday', ddays);
  for (const { kind, isHoliday } of holidays) {
    if (kind !== 'rest' || !isHoliday) counts.set(kind, (counts.get(kind) ?? 0) + 1);
    if (isHoliday) counts.set('holiday', (counts.get('holiday') ?? 0) + 1);
  }
  return counts;
}

export function getHolidayLabel(holiday: CalendarHoliday): string {
  const label = kindLabels[holiday.kind];
  if (!holiday.isHoliday) return label;
  return holiday.kind === 'rest' ? '공휴일' : `${label} · 공휴일`;
}
