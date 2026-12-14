import { QueryClient, infiniteQueryOptions, mutationOptions, queryOptions, type InfiniteData } from '@tanstack/react-query';

import { isCalendarMonth, type CalendarDate, type CalendarMonth } from './calendar-date.ts';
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
  if (response.status === 204) return undefined as T;
  return response.json();
}

export class TringQueryClient extends QueryClient {
  readonly send: typeof request;

  constructor(send: typeof request = request) {
    super({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    this.send = send;
  }
}

function transport(client: QueryClient) {
  return client instanceof TringQueryClient ? client.send : request;
}

export function scheduleQuery({ year, month }: CalendarMonth) {
  return queryOptions({
    queryKey: ['schedules', year, month],
    queryFn: async ({ signal, client }) => {
      if (!isCalendarMonth({ year, month })) throw new Error('달력에서 지원하지 않는 월입니다.');
      const schedule = await transport(client)<ScheduleResponse>(`/schedules?year=${year}&month=${month}`, { signal });
      if (schedule.year !== year || schedule.month !== month) throw new Error('요청한 월과 일정이 일치하지 않습니다.');
      return schedule;
    },
  });
}

export function groupSchedules({ year, month, ddays, holidays }: ScheduleResponse) {
  const days = new Map<number, { ddays: Dday[]; holidays: CalendarHoliday[] }>();
  function itemsFor(date: CalendarDate) {
    if (date.year !== year || date.month !== month) throw new Error('일정 날짜가 잘못되었습니다.');
    const items = days.get(date.day) ?? { ddays: [], holidays: [] };
    days.set(date.day, items);
    return items;
  }

  for (const item of ddays) {
    const dday = toDday(item);
    itemsFor(dday.date).ddays.push(dday);
  }
  for (const item of holidays) {
    const date = parseDdayDate(item.date);
    if (!date) throw new Error('특일 날짜를 읽을 수 없습니다.');
    itemsFor(date).holidays.push({ ...item, date });
  }
  return days;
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
    queryFn: ({ pageParam, signal, client }) => transport(client)<DdayPageResponse>(`/ddays?page=${pageParam}&size=${size}`, { signal }),
    getNextPageParam: (lastPage) => lastPage.hasNext ? lastPage.page + 1 : undefined,
  });
}

export function ddayQuery(id: string) {
  return queryOptions({
    queryKey: ['ddays', 'detail', id],
    queryFn: ({ signal, client }) => transport(client)<DdayResponse>(`/ddays/${encodeURIComponent(id)}`, { signal }),
  });
}

export function saveDdayMutation(previous?: Dday) {
  return mutationOptions({
    mutationKey: ['ddays', 'save', previous?.id],
    retry: false,
    networkMode: 'always',
    mutationFn: (input: { name: string; date: string }, { client }) => transport(client)<DdayResponse>(previous ? `/ddays/${previous.id}` : '/ddays', {
      method: previous ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }),
    onSuccess: async (saved, _input, _result, { client }) => {
      const entry = toDday(saved);
      const detail = ddayQuery(entry.id).queryKey;
      const months = [scheduleQuery(entry.date).queryKey];
      if (previous && isCalendarMonth(previous.date) &&
          (previous.date.year !== entry.date.year || previous.date.month !== entry.date.month)) {
        months.push(scheduleQuery(previous.date).queryKey);
      }
      const list = ['ddays', 'list'];
      await Promise.all([detail, list, ...months].map((queryKey) => client.cancelQueries({ queryKey })));
      client.setQueryData(detail, saved);
      for (const queryKey of months) {
        client.setQueryData(queryKey, (data) => {
          if (!data) return;
          const ddays = data.ddays.filter(({ id }) => id !== entry.id);
          if (data.year === entry.date.year && data.month === entry.date.month) {
            ddays.push(saved);
            ddays.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
          }
          return { ...data, ddays };
        });
        void client.invalidateQueries({ queryKey });
      }
      void client.invalidateQueries({ queryKey: list, refetchType: previous ? 'all' : 'active' });
    },
  });
}

export function deleteDdayMutation(entry: Dday) {
  return mutationOptions({
    mutationKey: ['ddays', 'delete', entry.id],
    retry: false,
    networkMode: 'always',
    mutationFn: (_input: void, { client }) => transport(client)<void>(`/ddays/${entry.id}`, { method: 'DELETE' }),
    onSuccess: async (_data, _input, _result, { client }) => {
      const detail = ddayQuery(entry.id).queryKey;
      const list = ['ddays', 'list'];
      const month = scheduleQuery(entry.date).queryKey;
      await Promise.all([detail, list, month].map((queryKey) => client.cancelQueries({ queryKey })));
      client.removeQueries({ queryKey: detail });
      client.setQueryData(month, (data) => data && {
        ...data,
        ddays: data.ddays.filter(({ id }) => id !== entry.id),
      });
      client.setQueriesData<InfiniteData<DdayPageResponse>>({ queryKey: list }, (data) => {
        if (!data || !data.pages.some(({ content }) => content.some(({ id }) => id === entry.id))) return data;
        return {
          ...data,
          pages: data.pages.map((page) => {
            const totalElements = page.totalElements - 1;
            const totalPages = Math.ceil(totalElements / page.size);
            return {
              ...page,
              content: page.content.filter(({ id }) => id !== entry.id),
              totalElements,
              totalPages,
              hasNext: page.page + 1 < totalPages,
            };
          }),
        };
      });
      void client.invalidateQueries({ queryKey: month });
      void client.invalidateQueries({ queryKey: list, refetchType: 'all' });
    },
  });
}
