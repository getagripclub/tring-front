import { http, HttpResponse } from 'msw/http';

import type { DdayPageResponse, DdayResponse, ScheduleResponse } from '../src/api.ts';
import { formatIsoCalendarDate, getSeoulToday, isCalendarMonth } from '../src/calendar-date.ts';
import { getDdayDays, isDdayId, maxDdayNameLength, parseDdayDate, type Dday } from '../src/dday.ts';
import { ddayExamples, holidayExamples } from '../src/dday-examples.ts';

const seedTime = '2026-11-30T08:55:00.123+09:00';
const jsonOptions = { headers: { 'Content-Type': 'application/json; charset=utf-8' } };

type StoredDday = Dday & { createdAt: string; updatedAt: string };

function toResponse(dday: StoredDday): DdayResponse {
  return {
    ...dday,
    date: formatIsoCalendarDate(dday.date),
    days: getDdayDays(dday.date, getSeoulToday()),
  };
}

function readInteger(value: string | null, fallback = NaN): number {
  if (value === null) return fallback;
  return /^\d+$/.test(value) && Number(value) <= 2147483647 ? Number(value) : NaN;
}

function badRequest(error: string) {
  return HttpResponse.json({ error }, { status: 400 });
}

function seoulTimestamp() {
  return new Date(Date.now() + 9 * 3_600_000).toISOString().replace('Z', '+09:00');
}

async function readDday(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return badRequest('request body is required');
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const date = typeof body.date === 'string' ? parseDdayDate(body.date) : null;
  if (!name) return badRequest('name is required');
  if (name.length > maxDdayNameLength) return badRequest(`name must be at most ${maxDdayNameLength} characters`);
  if (!date || !isCalendarMonth(date)) return badRequest('date must be between 1900-01-01 and 2100-12-31');
  return { name, date };
}

export function createHandlers() {
  const ddays = ddayExamples.map((dday) => ({ ...dday, createdAt: seedTime, updatedAt: seedTime }));

  function sortedDdays() {
    return ddays.map(toResponse).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  }

  function findDday(id: string) {
    if (!isDdayId(id)) return badRequest('id must be a UUID');
    return ddays.find((entry) => entry.id === id.toLowerCase()) ??
      HttpResponse.json({ error: 'D-Day was not found' }, { status: 404 });
  }

  return [
    http.post('/ddays', async ({ request }) => {
      const input = await readDday(request);
      if (input instanceof Response) return input;
      const now = seoulTimestamp();
      const entry = { id: crypto.randomUUID(), ...input, createdAt: now, updatedAt: now };
      ddays.push(entry);
      return HttpResponse.json(toResponse(entry), { ...jsonOptions, status: 201 });
    }),

    http.put('/ddays/:id', async ({ params, request }) => {
      const input = await readDday(request);
      if (input instanceof Response) return input;
      const entry = findDday(String(params.id));
      if (entry instanceof Response) return entry;
      Object.assign(entry, input, { updatedAt: seoulTimestamp() });
      return HttpResponse.json(toResponse(entry), jsonOptions);
    }),

    http.delete('/ddays/:id', ({ params }) => {
      const entry = findDday(String(params.id));
      if (entry instanceof Response) return entry;
      ddays.splice(ddays.indexOf(entry), 1);
      return new HttpResponse(null, { status: 204 });
    }),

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
      const entry = findDday(String(params.id));
      if (entry instanceof Response) return entry;
      return HttpResponse.json(toResponse(entry), jsonOptions);
    }),
  ];
}
