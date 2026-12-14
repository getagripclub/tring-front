import { useEffect, useRef, useState, type MouseEvent } from 'react';

import { getSeoulToday } from './calendar-date';
import { DdayForm } from './DdayForm';
import { DdayDetail, DdayList } from './DdayViews';
import { ddayExamples, holidayExamples, resolveExampleId } from './dday-examples';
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
const ddays = import.meta.env.DEV ? ddayExamples : [];
const holidays = import.meta.env.DEV ? holidayExamples : [];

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
  const [appConnected, setAppConnected] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const previousPath = useRef(pathname);
  const detailId = getDetailId(pathname);
  const entryId = import.meta.env.DEV && detailId ? resolveExampleId(detailId) : detailId;
  const detail = ddays.find(({ id }) => id === entryId);
  const isMissingDetail = Boolean(detailId) && !detail;
  const isDdayList = pathname === ddayListPath;
  const isDdayEntry = pathname === ddayEntryPath;
  const backPath = getBackPath(pathname);
  const canGoBack = Boolean(backPath);
  const headingText = detail?.name ?? (isMissingDetail ? '디데이를 찾을 수 없습니다.' :
    isDdayList ? '디데이 목록' : isDdayEntry ? '디데이 추가' : '트링');

  useEffect(() => {
    document.title = canGoBack ? `${headingText} | 트링` : '트링(TRING)';
    if (previousPath.current !== pathname) {
      heading.current?.focus({ preventScroll: true });
      previousPath.current = pathname;
    }
  }, [canGoBack, headingText, pathname]);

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
    showPage(event.currentTarget.pathname);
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
    <main className="page">
      <h1 id={isDdayEntry ? 'day-entry-heading' : undefined} ref={heading} tabIndex={-1}>{headingText}</h1>
      {isDdayEntry ? (
        <DdayForm initialDate={backPath === ddayListPath ? today : selectedDate} />
      ) : isDdayList ? (
        <DdayList entries={ddays} today={today} entryPath={ddayEntryPath} onNavigate={navigate} />
      ) : detailId ? (
        detail ? <DdayDetail entry={detail} today={today} /> :
          backPath !== ddayListPath ? <a href={ddayListPath} onClick={navigate}>디데이 목록으로 가기</a> : null
      ) : (
        <MonthCalendar
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          onNavigate={navigate}
          ddays={ddays}
          holidays={holidays}
          ddayAction={
            <nav className="dday-actions" aria-label="디데이">
              <a href={ddayListPath} onClick={navigate}>디데이 목록</a>
              <a href={ddayEntryPath} onClick={navigate}>디데이 추가</a>
            </nav>
          }
        />
      )}
      {backPath ? (
        <div>
          <a href={backPath} onClick={goBack}>{backLinkText}</a>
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
