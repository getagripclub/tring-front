type Input = { name: string; date: string };
export type ApiRequest = {
  type: 'api-request';
  id: string;
  sessionId: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  body?: Input;
};
export type ApiResponse = {
  type: 'api-response';
  id: string;
  sessionId: string;
  status: number;
  data?: unknown;
};

export const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const monthly = /^\/schedules\?year=(\d{4})&month=([1-9]|1[0-2])$/;
const list = /^\/ddays\?page=(0|[1-9]\d{0,9})&size=([1-9]\d?|100)$/;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isMessageId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9._:-]{1,128}$/.test(value);
}

export function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function readApiRequest(message: unknown): ApiRequest | undefined {
  if (!isRecord(message) || message.type !== 'api-request') return;
  const { type, id, sessionId, method, path, body } = message;
  if (!isMessageId(id) || !isMessageId(sessionId) || typeof path !== 'string') return;
  const detail = path.startsWith('/ddays/') && uuid.test(path.slice('/ddays/'.length));
  if (method === 'POST' || method === 'PUT') {
    if ((method === 'POST' ? path !== '/ddays' : !detail) || Object.keys(message).length !== 6 ||
        !isRecord(body) || Object.keys(body).length !== 2 || typeof body.name !== 'string' || !isDate(body.date)) return;
    const name = body.name.trim();
    if (!name || name.length > 100 || body.date < '1900-01-01' || body.date > '2100-12-31') return;
    return { type, id, sessionId, method, path, body: { name, date: body.date } };
  }
  if (Object.keys(message).length !== 5) return;
  if (method === 'GET') {
    const month = monthly.exec(path);
    const page = list.exec(path);
    if (!detail && !(month && Number(month[1]) >= 1900 && Number(month[1]) <= 2100) &&
        !(page && Number(page[1]) <= 2147483647)) return;
  } else if (method !== 'DELETE' || !detail) {
    return;
  }
  return { type, id, sessionId, method, path };
}

function dday(item: unknown) {
  if (!isRecord(item)) throw new Error('Invalid D-day');
  const { id, date, name, days, createdAt, updatedAt } = item;
  if (typeof id !== 'string' || !uuid.test(id) || !isDate(date) || typeof name !== 'string' ||
      !Number.isInteger(days) || typeof createdAt !== 'string' || typeof updatedAt !== 'string') {
    throw new Error('Invalid D-day');
  }
  return { id, date, name, days, createdAt, updatedAt };
}

function holiday(item: unknown) {
  if (!isRecord(item)) throw new Error('Invalid holiday');
  const { date, name, isHoliday, kind } = item;
  if (!isDate(date) || typeof name !== 'string' || typeof isHoliday !== 'boolean' ||
      (kind !== 'rest' && kind !== 'national' && kind !== 'anniversary')) throw new Error('Invalid holiday');
  return { date, name, isHoliday, kind };
}

// Construct every result from permitted fields, including nested arrays. No raw server payload crosses the bridge.
export function apiData(path: string, data: unknown) {
  if (!isRecord(data)) throw new Error('Invalid response');
  const monthQuery = monthly.exec(path);
  if (monthQuery) {
    const { year, month, ddays, holidays } = data;
    if (year !== Number(monthQuery[1]) || month !== Number(monthQuery[2]) ||
        !Array.isArray(ddays) || !Array.isArray(holidays)) throw new Error('Invalid schedule');
    return { year, month, ddays: ddays.map(dday), holidays: holidays.map(holiday) };
  }
  const pageQuery = list.exec(path);
  if (pageQuery) {
    const { content, page, size, totalElements, totalPages, hasNext } = data;
    if (page !== Number(pageQuery[1]) || size !== Number(pageQuery[2]) || !Number.isSafeInteger(totalElements) ||
        !Number.isSafeInteger(totalPages) || typeof hasNext !== 'boolean' || !Array.isArray(content)) throw new Error('Invalid page');
    return { content: content.map(dday), page, size, totalElements, totalPages, hasNext };
  }
  const item = dday(data);
  if (path !== '/ddays' && path.toLowerCase() !== '/ddays/' + item.id.toLowerCase()) throw new Error('Unexpected D-day');
  return item;
}
