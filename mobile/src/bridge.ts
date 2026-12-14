import { isProvider, type Provider } from './auth-config.ts';
import type { AuthState } from './auth.ts';

const bridgeVersion = 1;

type WebMessage =
  | { type: 'web-ready' }
  | { type: 'sign-in'; provider: Provider }
  | { type: 'dday-opened'; path: string }
  | { type: 'navigation-state'; canGoBack: boolean };

export const appReadyMessage = {
  type: 'app-ready',
  version: bridgeVersion,
  capabilities: ['open-dday', 'auth'],
} as const;

type AppMessage = typeof appReadyMessage | AuthState | { type: 'open-dday'; path: string } | { type: 'go-back' };

export function getDetailId(path: string): string | undefined {
  return /^\/ddays\/([a-zA-Z0-9_-]{1,64})$/.exec(path)?.[1];
}

export function getNativeLinkRedirect(
  path: string,
  Url: new (path: string, base: string) => Pick<URL, 'protocol' | 'hostname' | 'pathname' | 'port' | 'username' | 'password'> = URL,
): string {
  try {
    const url = new Url(path, 'tring-dev://app');
    if (url.protocol !== 'tring-dev:' || url.username || url.password || url.port) return '/';

    const { hostname, pathname } = url;
    if (hostname && hostname !== 'app' && hostname !== 'ddays') return '/';

    const detailPath = hostname === 'ddays' ? `/ddays${pathname}` : pathname;
    const id = getDetailId(detailPath);
    return id ? `/?ddayId=${id}` : '/';
  } catch {
    return '/';
  }
}

export function readWebMessage(data: string): WebMessage | undefined {
  try {
    const message: unknown = JSON.parse(data);
    if (!message || typeof message !== 'object' || !('type' in message)) return;

    if (message.type === 'web-ready' && 'version' in message && message.version === bridgeVersion) {
      return { type: message.type };
    }

    if (message.type === 'sign-in' && 'provider' in message && isProvider(message.provider) &&
        Object.keys(message).length === 2) {
      return { type: message.type, provider: message.provider };
    }

    if (message.type === 'dday-opened' && 'path' in message && typeof message.path === 'string' && getDetailId(message.path)) {
      return { type: message.type, path: message.path };
    }

    if (message.type === 'navigation-state' && 'canGoBack' in message && typeof message.canGoBack === 'boolean') {
      return { type: message.type, canGoBack: message.canGoBack };
    }
  } catch {
    return;
  }
}

export function sendToWeb(origin: string, ...messages: AppMessage[]): string {
  return `
    if (window.top === window && window.location.origin === ${JSON.stringify(origin)}) {
      for (const detail of ${JSON.stringify(messages)}) {
        window.dispatchEvent(new CustomEvent('tring:app-message', { detail }));
      }
    }
    true;
  `;
}
