import { infiniteQueryOptions, queryOptions, type InfiniteData } from '@tanstack/react-query';

import type { CalendarMonth } from './calendar-date';
import type { CalendarHoliday } from './calendar-holidays';
import { parseDdayDate, type Dday } from './dday.ts';

export type DdayResponse = {
  id: string;
  name: string;
  date: string;
  days: number;
  createdAt: string;
  updatedAt: string;
};

export type DdayPageResponse = {
  content: DdayResponse[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
};

export type ScheduleResponse = CalendarMonth & {
  ddays: DdayResponse[];
  holidays: (Omit<CalendarHoliday, 'date'> & { date: string })[];
};

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, options);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(response.status, body?.error ?? response.statusText);
  }
  return response.json();
}

export function scheduleQuery({ year, month }: CalendarMonth) {
  return queryOptions({
    queryKey: ['schedules', year, month],
    queryFn: ({ signal }) => request<ScheduleResponse>(`/schedules?year=${year}&month=${month}`, { signal }),
  });
}

export function toDday(item: DdayResponse): Dday {
  const date = parseDdayDate(item.date);
  if (!date) throw new Error('디데이 기준일을 읽을 수 없습니다.');
  return { id: item.id, name: item.name, date };
}

export function collectDdays({ pages }: InfiniteData<DdayPageResponse>): Dday[] {
  const entries = new Map<string, Dday>();
  for (const { content } of pages) {
    for (const item of content) entries.set(item.id, toDday(item));
  }
  return Array.from(entries.values());
}

export function ddayListQuery(size = 20) {
  return infiniteQueryOptions({
    queryKey: ['ddays', 'list', size],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => request<DdayPageResponse>(`/ddays?page=${pageParam}&size=${size}`, { signal }),
    getNextPageParam: (lastPage) => lastPage.hasNext ? lastPage.page + 1 : undefined,
  });
}

export function ddayQuery(id: string) {
  return queryOptions({
    queryKey: ['ddays', 'detail', id],
    queryFn: ({ signal }) => request<DdayResponse>(`/ddays/${encodeURIComponent(id)}`, { signal }),
  });
}
