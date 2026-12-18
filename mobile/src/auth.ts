import { apiData, isRecord, readApiRequest, type ApiResponse } from './api.ts';
import type { Provider, authConfig } from './auth-config.ts';

type User = {
  id: string;
  email?: string | null;
  nickname?: string | null;
  createdAt: string;
};

export type AuthState = {
  type: 'auth-state';
  providers: readonly Provider[];
} & (
  | { status: 'unavailable' | 'signed-out' | 'restoring' | 'restore-failed' | 'signing-out' | 'expired' }
  | { status: 'signing-in' | 'cancelled' | 'failed'; provider: Provider }
  | { status: 'signed-in'; provider?: Provider; sessionId: string; user: User }
);

export type Credential = { token: string; nonce?: string; name?: string };

type Session = {
  sessionId: string;
  provider?: Provider;
  accessToken: string;
  expiresAt: number;
  user: User;
};

type Dependencies = {
  config: ReturnType<typeof authConfig>;
  authorize: (provider: Provider) => Promise<Credential | null>;
  resetProvider: (provider?: Provider) => Promise<void>;
  request: (url: string, init: RequestInit) => Promise<Pick<Response, 'status' | 'json'>>;
  newSessionId: () => Promise<string>;
  readRefresh: () => Promise<string | null>;
  saveRefresh: (token: string) => Promise<void>;
  clearRefresh: () => Promise<void>;
};

function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parseUser(data: unknown): User {
  if (!isRecord(data)) throw new Error('Invalid user');
  const { id, email, nickname, createdAt } = data;
  if (!nonempty(id) || !nonempty(createdAt) || !Number.isFinite(Date.parse(createdAt)) ||
      (email != null && typeof email !== 'string') || (nickname != null && typeof nickname !== 'string')) {
    throw new Error('Invalid user');
  }
  return { id, email, nickname, createdAt };
}

function parseSession(data: unknown) {
  if (!isRecord(data)) throw new Error('Invalid session');
  const { accessToken, refreshToken, tokenType, expiresIn } = data;
  if (!nonempty(accessToken) || !nonempty(refreshToken) || tokenType !== 'Bearer' ||
      typeof expiresIn !== 'number' || !Number.isSafeInteger(expiresIn) || expiresIn <= 0) {
    throw new Error('Invalid session');
  }
  return { refreshToken, accessToken, expiresAt: Date.now() + expiresIn * 1000, user: parseUser(data.user) };
}

export function createAuth(deps: Dependencies) {
  const { apiUrl, enabled } = deps.config;
  const base = { type: 'auth-state', providers: enabled } as const;
  const listeners = new Set<(state: AuthState) => void>();
  const pending = new Set<string>();
  let state: AuthState = { ...base, status: apiUrl && enabled.length ? 'restoring' : 'unavailable' };
  let session: Session | undefined;
  let rotating: Promise<void> | undefined;
  let cleanupPending = false;

  function publish(next: AuthState) {
    state = next;
    listeners.forEach((listener) => listener(next));
  }

  async function send(path: string, method: string, body?: object, accessToken?: string) {
    if (!apiUrl) throw new Error('Unavailable');
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 15_000);
    try {
      const response = await deps.request(apiUrl + path, {
        method,
        headers: {
          ...(body && { 'Content-Type': 'application/json' }),
          ...(accessToken && { Authorization: 'Bearer ' + accessToken }),
        },
        body: body && JSON.stringify(body),
        credentials: 'omit',
        redirect: 'error',
        signal: abort.signal,
      });
      const { status } = response;
      const data = (status === 200 || status === 201) && path !== '/auth/logout'
        ? await response.json().catch(() => undefined) : undefined;
      return { status, data };
    } finally {
      clearTimeout(timeout);
    }
  }

  async function revoke(refreshToken: string) {
    await send('/auth/logout', 'POST', { refreshToken }).catch(() => undefined);
  }

  function signingOut() {
    return state.status === 'signing-out';
  }

  async function close(status: 'expired' | 'signed-out', remote: boolean) {
    const provider = session?.provider;
    session = undefined;
    publish({ ...base, status: 'signing-out' });
    // An in-flight exchange may already have consumed the old refresh token.
    if (remote) await rotating;
    const token = remote ? await deps.readRefresh().catch(() => null) : null;
    cleanupPending = true;
    try {
      await deps.clearRefresh();
      cleanupPending = false;
    } catch {
      // A retry should clear the old account, never restore it.
    }
    await Promise.allSettled([token && revoke(token), deps.resetProvider(provider)]);
    publish({ ...base, status: cleanupPending ? 'restore-failed' : status });
  }

  async function signOut(sessionId?: string) {
    if (state.status === 'signed-in' && sessionId === state.sessionId) await close('signed-out', true);
    else if (state.status === 'restore-failed' && !sessionId) await close('signed-out', false);
  }

  function recoverableFailure() {
    if (signingOut()) return;
    session = undefined;
    publish({ ...base, status: 'restore-failed' });
  }

  async function install(data: unknown, provider?: Provider, previous?: Session, usedToken?: string) {
    const { refreshToken, ...next } = parseSession(data);
    if (refreshToken === usedToken || (previous && previous.user.id !== next.user.id)) {
      throw new Error('Invalid rotation');
    }
    try {
      await deps.saveRefresh(refreshToken);
    } catch {
      await revoke(refreshToken);
      throw new Error('Could not save session');
    }
    if (signingOut()) return;
    if (!previous) {
      // The token was already replaced. A transient profile failure must retain the new refresh token.
      const profile = await send('/users/me', 'GET', undefined, next.accessToken).catch(() => undefined);
      if (!profile || profile.status === 0 || profile.status === 429 || profile.status >= 500) {
        recoverableFailure();
        return;
      }
      if (profile.status !== 200) throw new Error('Session rejected');
      const user = parseUser(profile.data);
      if (user.id !== next.user.id) throw new Error('Unexpected account');
      next.user = user;
    }
    const sessionId = previous?.sessionId ?? await deps.newSessionId();
    if (signingOut()) return;
    session = { ...next, sessionId, provider };
    publish({ ...base, status: 'signed-in', provider, sessionId, user: next.user });
  }

  async function signIn(provider: Provider) {
    if (!apiUrl || !enabled.includes(provider) || !['signed-out', 'failed', 'cancelled', 'expired'].includes(state.status)) return;
    publish({ ...base, status: 'signing-in', provider });
    try {
      const credential = await deps.authorize(provider);
      if (credential === null) {
        publish({ ...base, status: 'cancelled', provider });
        return;
      }
      const { token, nonce, name } = credential;
      if (!nonempty(token)) throw new Error('Missing credential');
      const result = await send('/auth/oauth/' + provider, 'POST', provider === 'apple' ? { token, nonce, name } : { token });
      if (result.status !== 200) throw new Error('Exchange failed');
      await install(result.data, provider);
    } catch {
      // Provider, network and Keychain errors may contain tokens or server details.
      await deps.clearRefresh().catch(() => { cleanupPending = true; });
      publish(cleanupPending ? { ...base, status: 'restore-failed' } : { ...base, status: 'failed', provider });
    }
  }

  async function rotate() {
    const previous = session;
    let old: string | null;
    try {
      old = await deps.readRefresh();
      if (signingOut()) return;
      if (!old) {
        session = undefined;
        publish({ ...base, status: previous ? 'expired' : 'signed-out' });
        return;
      }
      // Remove the one-use credential before dispatch, so a crash or failed replacement cannot replay it.
      await deps.clearRefresh();
    } catch {
      recoverableFailure();
      return;
    }
    const result = await send('/auth/refresh', 'POST', { refreshToken: old }).catch(() => undefined);
    try {
      if (!result || result.status === 0 || result.status === 429 || result.status >= 500) {
        // Never automatically retry a refresh after an uncertain network outcome.
        await deps.saveRefresh(old);
        recoverableFailure();
        return;
      }
      if (result.status !== 200) throw new Error('Refresh rejected');
      await install(result.data, previous?.provider, previous, old);
    } catch {
      if (!signingOut()) await close('expired', false);
    }
  }

  function renew() {
    rotating ??= rotate().finally(() => { rotating = undefined; });
    return rotating;
  }

  async function restore() {
    if (state.status !== 'restoring' && state.status !== 'restore-failed') return;
    if (cleanupPending) return close('signed-out', false);
    if (state.status !== 'restoring') publish({ ...base, status: 'restoring' });
    await renew();
  }

  async function api(message: unknown): Promise<ApiResponse | undefined> {
    const input = readApiRequest(message);
    if (!input) return;
    const { id, sessionId, path, method, body } = input;
    const key = sessionId + ':' + id;
    if (!session || session.sessionId !== sessionId || pending.has(key)) return;
    pending.add(key);
    const reply = (status: number, data?: unknown): ApiResponse | undefined => session?.sessionId === sessionId
      ? { type: 'api-response', id, sessionId, status, ...(data !== undefined && { data }) } : undefined;
    try {
      if (rotating) await rotating;
      else if (session.expiresAt <= Date.now()) await renew();
      if (session?.sessionId !== sessionId) return;
      const sent = session;
      let response = await send(path, method, body, sent.accessToken);
      if (response.status === 401 && session?.sessionId === sessionId) {
        // A delayed 401 may refer to the previous access token. Join an existing
        // rotation or use its replacement, even if the server issued an identical JWT.
        if (session === sent || rotating) await renew();
        if (session?.sessionId !== sessionId) return;
        const retry = session;
        response = await send(path, method, body, retry.accessToken);
        if (response.status === 401 && session === retry && !rotating) await close('expired', true);
      }
      if (response.status < 200 || response.status >= 300) return reply(response.status);
      if (method === 'DELETE') return reply(response.status === 204 || response.status === 200 ? 204 : 502);
      if (response.status !== 200 && !(method === 'POST' && response.status === 201)) return reply(502);
      try {
        return reply(response.status, apiData(path, response.data));
      } catch {
        return reply(502);
      }
    } catch {
      return reply(0);
    } finally {
      pending.delete(key);
    }
  }

  return {
    signIn, signOut, restore, api,
    current: () => state,
    subscribe(listener: (state: AuthState) => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
