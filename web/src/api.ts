import { queryOptions } from '@tanstack/react-query';

import type { CalendarMonth } from './calendar-date';
import type { CalendarHoliday } from './calendar-holidays';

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

export function ddayPageQuery(page = 0, size = 20) {
  return queryOptions({
    queryKey: ['ddays', 'list', page, size],
    queryFn: ({ signal }) => request<DdayPageResponse>(`/ddays?page=${page}&size=${size}`, { signal }),
  });
}

export function ddayQuery(id: string) {
  return queryOptions({
    queryKey: ['ddays', 'detail', id],
    queryFn: ({ signal }) => request<DdayResponse>(`/ddays/${encodeURIComponent(id)}`, { signal }),
  });
}
