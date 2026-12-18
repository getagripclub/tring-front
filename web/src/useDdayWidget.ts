import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { ApiError, ddayQuery } from './api';
import { formatIsoCalendarDate } from './calendar-date';
import { isDdayId, type Dday } from './dday';

type Command =
  | { action: 'read' }
  | { action: 'remove'; id: string }
  | { action: 'select' | 'update'; id: string; name: string; date: string };

export function useDdayWidget(documentId?: string, sessionId?: string) {
  const client = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>();
  const [error, setError] = useState(false);

  const send = useCallback((command: Command) => {
    if (!documentId) return;
    try {
      window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'widget-request', documentId, sessionId, ...command }));
    } catch {
      setError(true);
    }
  }, [documentId, sessionId]);

  useEffect(() => {
    if (!documentId) return;

    function receive(event: Event) {
      if (!(event instanceof CustomEvent)) return;
      const message = event.detail;
      if (message?.type === 'tab-focused') send({ action: 'read' });
      if (message?.type !== 'widget-state' || message.sessionId !== sessionId) return;
      if (message.error === true) setError(true);
      else if (message.selectedId === null || (typeof message.selectedId === 'string' && isDdayId(message.selectedId))) {
        setSelectedId(message.selectedId);
        setError(false);
      }
    }

    window.addEventListener('tring:app-message', receive);
    send({ action: 'read' });
    return () => window.removeEventListener('tring:app-message', receive);
  }, [documentId, sessionId, send]);

  // An edit updates the detail cache even if the form has already unmounted.
  // Cache eviction alone is never evidence that a D-day was deleted.
  useEffect(() => {
    if (!documentId || !selectedId) return;
    const id = selectedId;
    const detail = ddayQuery(id).queryKey;
    const stopDetail = client.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated' || event.query.queryKey[0] !== 'ddays' ||
          event.query.queryKey[1] !== 'detail' || event.query.queryKey[2] !== id) return;
      const { action } = event;
      if (action.type === 'error' && action.error instanceof ApiError && action.error.status === 404) {
        send({ action: 'remove', id });
      } else if (action.type === 'success') {
        const item = client.getQueryData(detail);
        if (item?.id === id) send({ action: 'update', id, name: item.name, date: item.date });
      }
    });
    const stopDelete = client.getMutationCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'success') return;
      const key = event.mutation.options.mutationKey;
      if (key?.[0] === 'ddays' && key[1] === 'delete' && key[2] === id) send({ action: 'remove', id });
    });
    return () => { stopDetail(); stopDelete(); };
  }, [client, documentId, selectedId, send]);

  function toggle(entry: Dday) {
    if (selectedId === undefined) send({ action: 'read' });
    else if (selectedId === entry.id) send({ action: 'remove', id: entry.id });
    else send({ action: 'select', id: entry.id, name: entry.name, date: formatIsoCalendarDate(entry.date) });
  }

  return documentId ? { selectedId, toggle, error } : undefined;
}
