const providers = ['google', 'apple', 'kakao', 'naver'] as const;
export type Provider = typeof providers[number];

type User = { id: string; email?: string | null; nickname?: string | null; createdAt: string };
export type SignedIn = { status: 'signed-in'; sessionId: string; user: User };
type ProviderState = { providers: Provider[]; provider?: Provider };
export type AuthState =
  | { status: 'connecting' | 'app-required' | 'unsupported'; providers: [] }
  | (ProviderState & { status: 'signed-out' | 'signing-in' | 'failed' | 'cancelled' | 'unavailable' |
      'restoring' | 'restore-failed' | 'signing-out' | 'expired' })
  | (ProviderState & SignedIn);

function isProvider(value: unknown): value is Provider {
  return providers.some((provider) => value === provider);
}

function readUser(value: unknown): User | undefined {
  if (!value || typeof value !== 'object') return;
  const { id, email, nickname, createdAt } = value as Record<string, unknown>;
  if (typeof id !== 'string' || !id.trim() || typeof createdAt !== 'string' || !Number.isFinite(Date.parse(createdAt))) return;
  if (email != null && typeof email !== 'string') return;
  if (nickname != null && typeof nickname !== 'string') return;
  return { id, email, nickname, createdAt };
}

function readAuthState(value: unknown): AuthState | undefined {
  if (!value || typeof value !== 'object') return;
  const { type, status, providers: available, provider, user, sessionId } = value as Record<string, unknown>;
  if (type !== 'auth-state' || !Array.isArray(available) || !available.every(isProvider)) return;
  if (provider !== undefined && !isProvider(provider)) return;
  const options = { providers: [...new Set(available)], provider };
  switch (status) {
    case 'signed-in': {
      const account = readUser(user);
      if (account && typeof sessionId === 'string' && sessionId.trim()) return { ...options, status, sessionId, user: account };
      return;
    }
    case 'restoring':
    case 'restore-failed':
    case 'signing-out':
    case 'expired':
    case 'signed-out':
    case 'signing-in':
    case 'cancelled':
    case 'failed':
    case 'unavailable':
      return { ...options, status };
  }
}

export function allowsSignIn(status: AuthState['status']) {
  return status === 'signed-out' || status === 'expired' || status === 'cancelled' ||
    status === 'failed' || status === 'unavailable';
}

export function createAuthBridge(
  bridge: { postMessage(message: string): void } | undefined,
  notify: (state: AuthState) => void,
) {
  let supported = false;
  let state: AuthState = { status: 'connecting', providers: [] };

  function update(next: AuthState) {
    state = next;
    notify(next);
  }

  if (!bridge) update({ status: 'app-required', providers: [] });

  return {
    setCapabilities(capabilities: readonly string[]) {
      if (!bridge) return;
      supported = capabilities.includes('auth') && capabilities.includes('api');
      if (!supported) update({ status: 'unsupported', providers: [] });
    },
    receive(message: unknown) {
      if (!supported) return;
      const next = readAuthState(message);
      if (next) update(next);
      else if (state.status === 'signed-in') update({ status: 'unsupported', providers: [] });
    },
    restore() {
      if (!bridge || !supported || state.status !== 'restore-failed') return;
      const { providers } = state;
      update({ status: 'restoring', providers });
      try {
        bridge.postMessage(JSON.stringify({ type: 'restore-session' }));
      } catch {
        update({ status: 'restore-failed', providers });
      }
    },
    signOut() {
      if (!bridge || !supported || (state.status !== 'signed-in' && state.status !== 'restore-failed')) return;
      const sessionId = state.status === 'signed-in' ? state.sessionId : undefined;
      const { providers } = state;
      update({ status: 'signing-out', providers });
      try {
        bridge.postMessage(JSON.stringify({ type: 'sign-out', sessionId }));
      } catch {
        update({ status: 'restore-failed', providers });
      }
    },
    signIn(provider: Provider) {
      if (!bridge || !supported || !allowsSignIn(state.status)) return;
      if (!state.providers.some((item) => item === provider)) return;
      const { providers } = state;
      // 같은 프레임에서 두 번 눌러도 네이티브 인증 창은 한 번만 연다.
      update({ status: 'signing-in', providers, provider });
      try {
        bridge.postMessage(JSON.stringify({ type: 'sign-in', provider }));
      } catch {
        update({ status: 'failed', providers, provider });
      }
    },
  };
}
