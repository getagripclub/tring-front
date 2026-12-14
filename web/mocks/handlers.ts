import { http, HttpResponse } from 'msw/http';

import type { DdayPageResponse, DdayResponse, ScheduleResponse } from '../src/api.ts';
import { formatIsoCalendarDate, getSeoulToday } from '../src/calendar-date.ts';
import { getDdayDays, type Dday } from '../src/dday.ts';
import { ddayExamples, holidayExamples } from '../src/dday-examples.ts';

const seedTime = '2026-11-30T08:55:00.123+09:00';
const jsonOptions = { headers: { 'Content-Type': 'application/json; charset=utf-8' } };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toResponse(dday: Dday): DdayResponse {
  return {
    ...dday,
    date: formatIsoCalendarDate(dday.date),
    days: getDdayDays(dday.date, getSeoulToday()),
    createdAt: seedTime,
    updatedAt: seedTime,
  };
}

function readInteger(value: string | null, fallback = NaN): number {
  if (value === null) return fallback;
  return /^\d+$/.test(value) && Number(value) <= 2147483647 ? Number(value) : NaN;
}

function badRequest(error: string) {
  return HttpResponse.json({ error }, { status: 400 });
}

export function createHandlers() {
  const ddays = structuredClone(ddayExamples);

  function sortedDdays() {
    return ddays.map(toResponse).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  }

  return [
    http.get('/schedules', ({ request }) => {
      const params = new URL(request.url).searchParams;
      const missing = ['year', 'month'].filter((field) => !params.get(field));
      if (missing.length) return badRequest(missing.map((field) => `${field} is required`).join('; '));

      const year = readInteger(params.get('year'));
      const month = readInteger(params.get('month'));
      if (!(year >= 1900 && year <= 2100)) return badRequest('year must be between 1900 and 2100');
      if (!(month >= 1 && month <= 12)) return badRequest('month must be between 1 and 12');

      const prefix = `${year}-${String(month).padStart(2, '0')}-`;
      return HttpResponse.json<ScheduleResponse>({
        year,
        month,
        ddays: sortedDdays().filter(({ date }) => date.startsWith(prefix)),
        holidays: holidayExamples
          .filter(({ date }) => date.year === year && date.month === month)
          .map((holiday) => ({ ...holiday, date: formatIsoCalendarDate(holiday.date) })),
      }, jsonOptions);
    }),

    http.get('/ddays', ({ request }) => {
      const params = new URL(request.url).searchParams;
      const page = readInteger(params.get('page'), 0);
      const size = Math.min(readInteger(params.get('size'), 20), 100);
      if (!(page >= 0)) return badRequest('page must be at least 0');
      if (!(size >= 1)) return badRequest('size must be at least 1');

      const offset = page * size;
      return HttpResponse.json<DdayPageResponse>({
        content: sortedDdays().slice(offset, offset + size),
        page,
        size,
        totalElements: ddays.length,
        totalPages: Math.ceil(ddays.length / size),
        hasNext: offset + size < ddays.length,
      }, jsonOptions);
    }),

    http.get('/ddays/:id', ({ params }) => {
      const id = String(params.id).toLowerCase();
      if (!uuidPattern.test(id)) return badRequest('id must be a UUID');
      const dday = ddays.find((entry) => entry.id === id);
      if (!dday) return HttpResponse.json({ error: 'D-Day was not found' }, { status: 404 });
      return HttpResponse.json(toResponse(dday), jsonOptions);
    }),
  ];
}
