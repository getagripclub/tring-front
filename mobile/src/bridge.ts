import { isProvider, type Provider } from './auth-config.ts';
import type { AuthState } from './auth.ts';
import { isMessageId, readApiRequest, type ApiRequest, type ApiResponse } from './api.ts';
import { readWidgetRequest, type WidgetRequest, type WidgetState } from './widget.ts';

const bridgeVersion = 1;

type WebMessage =
  | { type: 'web-ready'; documentId?: string; mockDocumentId?: string }
  | WidgetRequest
  | { type: 'sign-in'; provider: Provider }
  | { type: 'restore-session' }
  | { type: 'sign-out'; sessionId?: string }
  | ApiRequest
  | { type: 'dday-opened'; path: string }
  | { type: 'navigation-state'; canGoBack: boolean; tabBarVisible?: boolean };

export const accountTabEnabled = process.env.EXPO_PUBLIC_TRING_MODE === 'app';

export const appReadyMessage = {
  type: 'app-ready',
  version: bridgeVersion,
  capabilities: ['open-dday', 'auth', 'api', 'native-tabs', ...(accountTabEnabled ? ['account-tab'] : [])],
} as const;

export const widgetReadyMessage = {
  ...appReadyMessage,
  capabilities: [...appReadyMessage.capabilities, 'dday-widget'],
} as const;

type PublicMessage = typeof appReadyMessage | typeof widgetReadyMessage | { type: 'open-dday'; path: string } | { type: 'go-back' } | { type: 'tab-focused' }
  | { type: 'auth-state'; status: 'unavailable'; providers: [] };
type AppMessage = PublicMessage | AuthState | ApiResponse | WidgetState;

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
      if ('mode' in message && message.mode === 'app' && 'documentId' in message && isMessageId(message.documentId)) {
        return { type: message.type, documentId: message.documentId };
      }
      if ('mode' in message && message.mode === 'mock' && 'documentId' in message && isMessageId(message.documentId)) {
        return { type: message.type, mockDocumentId: message.documentId };
      }
      return { type: message.type };
    }

    if (message.type === 'widget-request') return readWidgetRequest(message);
    if (message.type === 'api-request') return readApiRequest(message);
    if (message.type === 'restore-session' && Object.keys(message).length === 1) return { type: message.type };
    if (message.type === 'sign-out') {
      if (Object.keys(message).length === 1) return { type: message.type };
      if (Object.keys(message).length === 2 && 'sessionId' in message && isMessageId(message.sessionId)) {
        return { type: message.type, sessionId: message.sessionId };
      }
    }

    if (message.type === 'sign-in' && 'provider' in message && isProvider(message.provider) &&
        Object.keys(message).length === 2) {
      return { type: message.type, provider: message.provider };
    }

    if (message.type === 'dday-opened' && 'path' in message && typeof message.path === 'string' && getDetailId(message.path)) {
      return { type: message.type, path: message.path };
    }

    if (message.type === 'navigation-state' && 'canGoBack' in message && typeof message.canGoBack === 'boolean') {
      const navigation = { type: message.type, canGoBack: message.canGoBack } as const;
      if (!('tabBarVisible' in message)) return navigation;
      if (typeof message.tabBarVisible === 'boolean') return { ...navigation, tabBarVisible: message.tabBarVisible };
    }
  } catch {
    return;
  }
}

export function sendToWeb(origin: string, ...messages: PublicMessage[]): string {
  return dispatch(origin, messages);
}

export function sendToAppPage(origin: string, documentId: string, ...messages: AppMessage[]): string {
  return dispatch(origin, messages, documentId);
}

function dispatch(origin: string, messages: AppMessage[], documentId?: string): string {
  const page = documentId === undefined ? '' :
    ' && window.document.documentElement.dataset.tringDocument === ' + JSON.stringify(documentId);
  return `
    if (window.top === window && window.location.origin === ${JSON.stringify(origin)}${page}) {
      for (const detail of ${JSON.stringify(messages)}) {
        window.dispatchEvent(new CustomEvent('tring:app-message', { detail }));
      }
    }
    true;
  `;
}
