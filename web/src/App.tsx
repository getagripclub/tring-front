import { useEffect, useRef, useState, type MouseEvent } from 'react';

import { getSeoulToday } from './calendar-date';
import { DdayForm } from './DdayForm';
import { MonthCalendar } from './MonthCalendar';

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(message: string): void };
  }
}

const bridgeVersion = 1;
const exampleDetail = '/ddays/verification';
const ddayEntryPath = '/dday/new';

function getDetailId(path: string): string | undefined {
  return /^\/ddays\/([a-zA-Z0-9_-]{1,64})$/.exec(path)?.[1];
}

function isChildPage(path: string): boolean {
  return path === ddayEntryPath || Boolean(getDetailId(path));
}

function showChildPage(path: string) {
  if (window.location.pathname === path) return;

  if (isChildPage(window.location.pathname)) {
    window.history.replaceState(window.history.state, '', path);
  } else {
    window.history.pushState({ tringDetail: true }, '', path);
  }
}

function goBackToHome() {
  if (window.history.state?.tringDetail) {
    window.history.back();
  } else {
    window.history.replaceState(null, '', '/');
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
  const isDdayEntry = pathname === ddayEntryPath;
  const canGoBack = isChildPage(pathname);
  const headingText = isDdayEntry ? '디데이 추가' : detailId ? '디데이 상세 검증' : '트링';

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
        showChildPage(message.path);
        updatePath();
        bridge?.postMessage(JSON.stringify({ type: 'dday-opened', path: message.path }));
      }

      if (canOpenDday && message.type === 'go-back' && isChildPage(window.location.pathname)) {
        goBackToHome();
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

  function openExample(event: MouseEvent<HTMLAnchorElement>) {
    if (!shouldFollowLink(event)) return;
    event.preventDefault();
    showChildPage(exampleDetail);
    setPathname(exampleDetail);
  }

  function openDdayEntry(event: MouseEvent<HTMLAnchorElement>) {
    if (!shouldFollowLink(event)) return;
    event.preventDefault();
    showChildPage(ddayEntryPath);
    setPathname(ddayEntryPath);
  }

  function returnHome(event: MouseEvent<HTMLAnchorElement>) {
    if (!shouldFollowLink(event)) return;
    event.preventDefault();
    goBackToHome();
    setPathname(window.location.pathname);
  }

  return (
    <main className="page">
      <h1 id={isDdayEntry ? 'day-entry-heading' : undefined} ref={heading} tabIndex={-1}>{headingText}</h1>
      {isDdayEntry ? (
        <DdayForm initialDate={selectedDate} />
      ) : detailId ? (
        <p>{detailId}</p>
      ) : (
        <MonthCalendar
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          ddayAction={<a href={ddayEntryPath} onClick={openDdayEntry}>디데이 추가</a>}
        />
      )}
      {canGoBack ? (
        <a href="/" onClick={returnHome}>{isDdayEntry ? '달력으로 돌아가기' : '홈으로 돌아가기'}</a>
      ) : null}
      {import.meta.env.DEV ? (
        <footer className="bridge-verification">
          {!canGoBack ? <a href={exampleDetail} onClick={openExample}>검증용 디데이 열기</a> : null}
          {appConnected ? <p role="status">앱 연결됨</p> : null}
        </footer>
      ) : null}
    </main>
  );
}
