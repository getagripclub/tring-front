import type { Dday } from './dday';

export const ddayExamples: readonly Dday[] = import.meta.env.DEV ? [
  { id: 'verification', name: '디데이 연결 검증', date: { year: 2027, month: 1, day: 1 } },
  { id: 'calendar-review', name: '달력 사용 점검', date: { year: 2026, month: 12, day: 1 } },
] : [];
