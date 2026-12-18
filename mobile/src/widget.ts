import { isDate, isMessageId, isRecord, uuid } from './api.ts';
import type { AuthState } from './auth.ts';

export type WidgetRequest = {
  type: 'widget-request';
  documentId: string;
  sessionId?: string;
} & (
  | { action: 'read' }
  | { action: 'remove'; id: string }
  | { action: 'select' | 'update'; id: string; name: string; date: string }
);

export type WidgetState = { type: 'widget-state'; sessionId?: string } &
  ({ selectedId: string | null } | { error: true });

export function readWidgetRequest(value: unknown): WidgetRequest | undefined {
  if (!isRecord(value) || value.type !== 'widget-request') return;
  const { documentId, sessionId, action, id, name, date } = value;
  if (!isMessageId(documentId) || (sessionId !== undefined && !isMessageId(sessionId))) return;
  const base = { type: 'widget-request', documentId, ...(sessionId && { sessionId }) } as const;
  const extra = Object.keys(value).length - Object.keys(base).length - 1;
  if (action === 'read' && extra === 0) return { ...base, action };
  if (typeof id !== 'string' || !uuid.test(id)) return;
  if (action === 'remove' && extra === 1) return { ...base, action, id };
  if ((action === 'select' || action === 'update') && extra === 3 && isDate(date) &&
      typeof name === 'string' && name.trim() && name.trim().length <= 100) {
    return { ...base, action, id, name: name.trim(), date };
  }
}

export function accountOwner(userId: string) {
  return JSON.stringify([process.env.EXPO_PUBLIC_API_URL, userId]);
}

export function widgetOwner(request: WidgetRequest, documentId: string | undefined, auth: AuthState, mock: boolean) {
  if (request.documentId !== documentId) return;
  if (mock) return !request.sessionId && auth.status === 'unavailable' ? 'mock' : undefined;
  if (auth.status === 'signed-in' && request.sessionId === auth.sessionId) return accountOwner(auth.user.id);
}

export type WidgetStore = {
  apply(action: WidgetRequest['action'], owner: string, item: { id?: string; name?: string; date?: string }): Promise<string | undefined>;
};
