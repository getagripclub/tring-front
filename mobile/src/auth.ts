import type { Provider, authConfig } from './auth-config.ts';

type User = {
  id: string;
  email?: string | null;
  nickname?: string | null;
  createdAt: string;
};

export type AuthState = {
  type: 'auth-state';
  providers: Provider[];
} & (
  | { status: 'unavailable' | 'signed-out' }
  | { status: 'signing-in' | 'cancelled' | 'failed'; provider: Provider }
  | { status: 'signed-in'; provider: Provider; user: User }
);

export type Credential = { token: string; nonce?: string; name?: string };

type Dependencies = {
  config: ReturnType<typeof authConfig>;
  authorize: (provider: Provider) => Promise<Credential | null>;
  request: (url: string, init: RequestInit) => Promise<Pick<Response, 'status' | 'json'>>;
  saveRefresh: (token: string) => Promise<void>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parseSession(data: unknown) {
  if (!isRecord(data) || !isRecord(data.user)) throw new Error('Invalid session');
  const { accessToken, refreshToken, tokenType, expiresIn } = data;
  const { id, email, nickname, createdAt } = data.user;
  if (!nonempty(accessToken) || !nonempty(refreshToken) || tokenType !== 'Bearer' ||
      typeof expiresIn !== 'number' || !Number.isSafeInteger(expiresIn) || expiresIn <= 0 ||
      !nonempty(id) || !nonempty(createdAt) || !Number.isFinite(Date.parse(createdAt)) ||
      (email != null && typeof email !== 'string') || (nickname != null && typeof nickname !== 'string')) {
    throw new Error('Invalid session');
  }
  // Never forward the raw user object. Even nested fields can carry sensitive values.
  return { refreshToken, accessToken, expiresAt: Date.now() + expiresIn * 1000, user: { id, email, nickname, createdAt } };
}

async function exchange(request: Dependencies['request'], url: string, provider: Provider, credential: Credential) {
  const { token, nonce, name } = credential;
  if (!nonempty(token)) throw new Error('Missing credential');
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 15_000);
  try {
    const response = await request(`${url}/auth/oauth/${provider}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(provider === 'apple' ? { token, nonce, name } : { token }),
      credentials: 'omit',
      redirect: 'error',
      signal: abort.signal,
    });
    if (response.status !== 200) throw new Error('Exchange failed');
    return parseSession(await response.json());
  } finally {
    clearTimeout(timeout);
  }
}

export function createAuth({ config, authorize, request, saveRefresh }: Dependencies) {
  const { apiUrl, enabled } = config;
  const base = { type: 'auth-state', providers: enabled } as const;
  const listeners = new Set<(state: AuthState) => void>();
  let state: AuthState = { ...base, status: enabled.length ? 'signed-out' : 'unavailable' };
  let session: Omit<ReturnType<typeof parseSession>, 'refreshToken'> | undefined;

  function publish(next: AuthState) {
    state = next;
    listeners.forEach((listener) => listener(next));
  }

  async function signIn(provider: Provider) {
    if (!apiUrl || !enabled.includes(provider) || state.status === 'signing-in' || session) {
      publish(state);
      return;
    }
    publish({ ...base, status: 'signing-in', provider });
    try {
      const credential = await authorize(provider);
      if (credential === null) {
        publish({ ...base, status: 'cancelled', provider });
        return;
      }
      const { refreshToken, ...next } = await exchange(request, apiUrl, provider, credential);
      await saveRefresh(refreshToken);
      session = next;
      publish({ ...base, status: 'signed-in', provider, user: session.user });
    } catch {
      // Provider, network and Keychain errors may contain tokens or server details.
      publish({ ...base, status: 'failed', provider });
    }
  }

  return {
    signIn,
    current: () => state,
    subscribe(listener: (state: AuthState) => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
