import { ApiError, TringQueryClient } from './api.ts';
import { isCalendarMonth } from './calendar-date.ts';
import { getDdayDateError, getDdayNameError, isDdayId, parseDdayDate } from './dday.ts';

type Bridge = { postMessage(message: string): void };
type Pending = { finish: (status: number, data?: unknown) => void; abort: () => void };

function apiCommand(path: string, { method = 'GET', body }: RequestInit) {
  const month = /^\/schedules\?year=(\d{4})&month=(\d{1,2})$/.exec(path);
  const detail = path.startsWith('/ddays/') && isDdayId(path.slice('/ddays/'.length));
  if (method === 'GET' && body == null && (
    (month && isCalendarMonth({ year: Number(month[1]), month: Number(month[2]) })) ||
    /^\/ddays\?page=\d+&size=20$/.test(path) || detail
  )) return { method, path };
  if (method === 'DELETE' && detail && body == null) return { method, path };
  if ((method === 'POST' && path === '/ddays') || (method === 'PUT' && detail)) {
    if (typeof body !== 'string') return;
    const entry = JSON.parse(body);
    if (typeof entry?.name !== 'string' || typeof entry.date !== 'string' ||
        getDdayNameError(entry.name) || getDdayDateError(parseDdayDate(entry.date))) return;
    return { method, path, body: { name: entry.name, date: entry.date } };
  }
}

// 각 로그인 세션이 요청과 캐시를 함께 소유한다. 이전 세션은 새 계정으로 요청을 재전송할 수 없다.
export function createNativeApi(bridge: Bridge, sessionId: string) {
  const pending = new Map<string, Pending>();
  let closed = false;

  async function send<T>(path: string, options: RequestInit = {}): Promise<T> {
    const { signal } = options;
    // StrictMode의 첫 구독이 바로 해제되면 네이티브 요청을 보내지 않는다.
    if (signal) await Promise.resolve();
    if (closed || signal?.aborted) throw new DOMException('요청이 취소되었습니다.', 'AbortError');
    const command = apiCommand(path, options);
    if (!command) throw new ApiError(400, '지원하지 않는 요청입니다.');
    const { method } = command;
    const id = crypto.randomUUID();
    return new Promise<T>((resolve, reject) => {
      function clear() {
        pending.delete(id);
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
      }
      function abort() {
        clear();
        reject(new DOMException('요청이 취소되었습니다.', 'AbortError'));
      }
      function finish(status: number, data?: unknown) {
        clear();
        if (status < 200 || status >= 300) {
          reject(new ApiError(status, '앱에서 요청을 처리하지 못했습니다.'));
        } else if (method === 'DELETE' && (status === 200 || status === 204)) {
          resolve(undefined as T);
        } else if ((status === 200 || status === 201) && data && typeof data === 'object') {
          resolve(data as T);
        } else {
          reject(new ApiError(0, '앱의 응답을 읽을 수 없습니다.'));
        }
      }
      const timer = setTimeout(() => finish(0), 60_000);
      pending.set(id, { finish, abort });
      signal?.addEventListener('abort', abort, { once: true });
      try {
        bridge.postMessage(JSON.stringify({ type: 'api-request', id, sessionId, ...command }));
      } catch {
        finish(0);
      }
    });
  }

  const client = new TringQueryClient(send);
  return {
    client,
    receive(value: unknown) {
      if (!value || typeof value !== 'object') return;
      const message = value as Record<string, unknown>;
      if (message.type !== 'api-response' || message.sessionId !== sessionId ||
          typeof message.id !== 'string' || typeof message.status !== 'number' ||
          !Number.isInteger(message.status)) return;
      pending.get(message.id)?.finish(message.status, message.data);
    },
    close() {
      closed = true;
      for (const request of pending.values()) request.abort();
      client.clear();
    },
  };
}
