import { useQuery } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';

import { ApiError, ddayQuery, toDday } from './api';
import { getSeoulToday } from './calendar-date';
import { getDdayDetailPath, isDdayId, type Dday } from './dday';
import { DdayForm } from './DdayForm';
import { DdayDetail, DdayList, DdayRetry } from './DdayViews';
import { resolveExampleId } from './dday-examples';
import { MonthCalendar } from './MonthCalendar';

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(message: string): void };
  }
}

const bridgeVersion = 1;
const calendarPath = '/';
const ddayListPath = '/ddays';
const exampleDetail = '/ddays/verification';
const ddayEntryPath = '/dday/new';

function getDetailId(path: string): string | undefined {
  return /^\/ddays\/([a-zA-Z0-9_-]{1,64})$/.exec(path)?.[1];
}

function isFormOrDetail(path: string): boolean {
  return path === ddayEntryPath || Boolean(getDetailId(path));
}

function getStackParent() {
  const parent: unknown = window.history.state?.tringParent;
  if (parent === calendarPath || parent === ddayListPath) return parent;
  if (window.history.state?.tringDetail === true) return calendarPath;
}

function getBackPath(path: string): string | undefined {
  if (path === ddayListPath) return calendarPath;
  if (path === ddayEntryPath) return getStackParent() ?? calendarPath;
  if (getDetailId(path)) return getStackParent() ?? ddayListPath;
}

function showPage(path: string) {
  if (window.location.pathname === path) return;

  const current = window.location.pathname;
  if (isFormOrDetail(current)) {
    window.history.replaceState(window.history.state, '', path);
  } else {
    const tringParent = current === ddayListPath ? ddayListPath : calendarPath;
    const tringReturn = { path, scrollY: window.scrollY };
    window.history.replaceState({ ...window.history.state, tringReturn }, '');
    window.history.pushState({ tringParent }, '', path);
  }
}

function goBackOnePage() {
  const backPath = getBackPath(window.location.pathname);
  if (!backPath) return;

  if (getStackParent() === backPath) {
    window.history.back();
  } else {
    window.history.replaceState(null, '', backPath);
  }
}

function shouldFollowLink(event: MouseEvent<HTMLAnchorElement>): boolean {
  return !event.defaultPrevented && event.button === 0 &&
    !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

export function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [selectedDate, setSelectedDate] = useState(getSeoulToday);
  const [savedId, setSavedId] = useState<string>();
  const [appConnected, setAppConnected] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const previousPath = useRef(pathname);
  const detailId = getDetailId(pathname);
  const entryId = import.meta.env.DEV && detailId ? resolveExampleId(detailId).toLowerCase() : '';
  const canLoadDetail = isDdayId(entryId);
  const detail = useQuery({ ...ddayQuery(entryId), enabled: canLoadDetail, select: toDday });
  const isMissingDetail = !canLoadDetail || (detail.error instanceof ApiError && detail.error.status === 404);
  const isDdayList = pathname === ddayListPath;
  const isDdayEntry = pathname === ddayEntryPath;
  const backPath = getBackPath(pathname);
  const canGoBack = Boolean(backPath);
  const headingText = detailId ? (isMissingDetail ? '디데이를 찾을 수 없습니다.' : detail.data?.name ?? '디데이 상세') :
    isDdayList ? '디데이 목록' : isDdayEntry ? '디데이 추가' : '트링';

  useEffect(() => {
    document.title = canGoBack ? `${headingText} | 트링` : '트링(TRING)';
  }, [canGoBack, headingText]);

  useLayoutEffect(() => {
    const initial = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => { window.history.scrollRestoration = initial; };
  }, []);

  useLayoutEffect(() => {
    const previous = previousPath.current;
    if (previous === pathname) return;
    previousPath.current = pathname;

    const destination = window.history.state?.tringReturn;
    const link = destination && Array.from(document.links).find((item) => item.pathname === destination.path);
    (link ?? heading.current)?.focus({ preventScroll: true });
    window.scrollTo(0, destination?.scrollY ?? 0);

    if (!(isFormOrDetail(pathname) || isFormOrDetail(previous)) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const entering = isFormOrDetail(pathname);
    const transition = heading.current?.closest('main')?.animate([
      { opacity: 0.55, transform: `translateX(${entering ? 18 : -14}px)` },
      { opacity: 1, transform: 'translateX(0)' },
    ], { duration: entering ? 200 : 175, easing: 'cubic-bezier(.2,.75,.25,1)' });
    return () => transition?.cancel();
  }, [pathname]);

  useEffect(() => {
    if (!savedId) return;
    const timer = window.setTimeout(() => setSavedId(undefined), 3500);
    return () => window.clearTimeout(timer);
  }, [savedId]);

  useEffect(() => {
    if (appConnected && window.top === window) {
      window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'navigation-state', canGoBack }));
    }
  }, [appConnected, canGoBack]);

  useEffect(() => {
    const bridge = window.top === window ? window.ReactNativeWebView : undefined;
    let canOpenDday = false;

    function updatePath() {
      setPathname(window.location.pathname);
    }

    function handleAppMessage(event: Event) {
      if (!(event instanceof CustomEvent)) return;
      const message: unknown = event.detail;
      if (!message || typeof message !== 'object' || !('type' in message)) return;

      if (message.type === 'app-ready') {
        canOpenDday = 'version' in message && message.version === bridgeVersion &&
          'capabilities' in message && Array.isArray(message.capabilities) && message.capabilities.includes('open-dday');
        setAppConnected(canOpenDday);
      }

      if (canOpenDday && message.type === 'open-dday' && 'path' in message &&
          typeof message.path === 'string' && getDetailId(message.path)) {
        showPage(message.path);
        updatePath();
        bridge?.postMessage(JSON.stringify({ type: 'dday-opened', path: message.path }));
      }

      if (canOpenDday && message.type === 'go-back') {
        goBackOnePage();
        updatePath();
      }
    }

    window.addEventListener('popstate', updatePath);
    if (bridge) {
      window.addEventListener('tring:app-message', handleAppMessage);
      bridge.postMessage(JSON.stringify({ type: 'web-ready', version: bridgeVersion }));
    }

    return () => {
      window.removeEventListener('popstate', updatePath);
      window.removeEventListener('tring:app-message', handleAppMessage);
    };
  }, []);

  function navigate(event: MouseEvent<HTMLAnchorElement>) {
    if (!shouldFollowLink(event)) return;
    event.preventDefault();
    setSavedId(undefined);
    showPage(event.currentTarget.pathname);
    setPathname(window.location.pathname);
  }

  function handleSaved(entry: Dday) {
    if (window.location.pathname !== ddayEntryPath) return;
    if (backPath === calendarPath) setSelectedDate(entry.date);
    setSavedId(entry.id);
    goBackOnePage();
    setPathname(window.location.pathname);
  }

  function goBack(event: MouseEvent<HTMLAnchorElement>) {
    if (!shouldFollowLink(event)) return;
    event.preventDefault();
    goBackOnePage();
    setPathname(window.location.pathname);
  }

  const today = getSeoulToday();
  const backLinkText = backPath === ddayListPath ? '디데이 목록으로 돌아가기' :
    detailId ? '홈으로 돌아가기' : '달력으로 돌아가기';

  return (
    <main className={`page${isDdayList ? ' dday-index' : detailId ? ' dday-detail' : isDdayEntry ? ' dday-entry' : ' calendar-page'}`}>
      {backPath ? (
        <nav className="dday-nav" aria-label="디데이">
          <a className="dday-back" href={backPath} onClick={goBack}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20">
              <path d="m12 4-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            {backLinkText}
          </a>
          {isDdayList ? (
            <a className="dday-add" href={ddayEntryPath} onClick={navigate}>
              <span aria-hidden="true">+</span>디데이 추가
            </a>
          ) : null}
        </nav>
      ) : null}
      <h1 id={isDdayEntry ? 'day-entry-heading' : undefined} ref={heading} tabIndex={-1} aria-live={detailId ? 'polite' : undefined}>
        {headingText}
      </h1>
      {isDdayEntry ? (
        <DdayForm initialDate={backPath === ddayListPath ? today : selectedDate} onSaved={handleSaved} />
      ) : isDdayList ? (
        <DdayList onNavigate={navigate} savedId={savedId} />
      ) : detailId ? (
        isMissingDetail ? (
          backPath !== ddayListPath ? <a href={ddayListPath} onClick={navigate}>디데이 목록으로 가기</a> : null
        ) : detail.isPending ? (
          <p className="dday-notice" role="status">디데이를 불러오는 중입니다.</p>
        ) : detail.isError ? (
          <DdayRetry message="디데이를 불러오지 못했습니다." retry={() => detail.refetch()} />
        ) : (
          <DdayDetail entry={detail.data} today={today} />
        )
      ) : (
        <MonthCalendar
          savedId={savedId}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          onNavigate={navigate}
          ddayAction={
            <nav className="dday-actions" aria-label="디데이">
              <a href={ddayListPath} onClick={navigate}>디데이 목록</a>
              <a className="dday-add" href={ddayEntryPath} onClick={navigate}>
                <span aria-hidden="true">+</span>디데이 추가
              </a>
            </nav>
          }
        />
      )}
      {savedId && !isFormOrDetail(pathname) ? (
        <div className="dday-saved" role="status">
          디데이를 저장했습니다.
          <a href={getDdayDetailPath(savedId)} onClick={navigate}>상세 보기</a>
        </div>
      ) : null}
      {import.meta.env.DEV ? (
        <footer className="bridge-verification">
          {!canGoBack ? <a href={exampleDetail} onClick={navigate}>검증용 디데이 열기</a> : null}
          {appConnected ? <p role="status">앱 연결됨</p> : null}
        </footer>
      ) : null}
    </main>
  );
}
