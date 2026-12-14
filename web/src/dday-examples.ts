import type { CalendarHoliday } from './calendar-holidays.ts';
import type { Dday } from './dday.ts';

const verificationId = '6f1b1c3e-8a0d-4e2a-9c3b-1d2e3f4a5b6c';
const calendarReviewId = '98bb8a4f-4aaf-4d7c-aa1a-d1ff876b3973';

export function resolveExampleId(id: string): string {
  if (id === 'verification') return verificationId;
  if (id === 'calendar-review') return calendarReviewId;
  return id;
}

export const ddayExamples: readonly Dday[] = [
  { id: verificationId, name: '디데이 연결 검증', date: { year: 2027, month: 1, day: 1 } },
  { id: calendarReviewId, name: '달력 사용 점검', date: { year: 2026, month: 12, day: 1 } },
];

export const holidayExamples: readonly CalendarHoliday[] = [
  { date: { year: 2026, month: 12, day: 1 }, name: '예시 기념일', kind: 'anniversary', isHoliday: false },
  { date: { year: 2026, month: 12, day: 3 }, name: '예시 휴무일', kind: 'rest', isHoliday: true },
];
