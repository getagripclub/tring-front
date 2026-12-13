import { useEffect, useRef, useState, type MouseEvent } from 'react';

import { getSeoulToday } from './calendar-date';
import { MonthCalendar } from './MonthCalendar';

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(message: string): void };
  }
}

const bridgeVersion = 1;
const exampleDetail = '/ddays/verification';

function getDetailId(path: string): string | undefined {
  return /^\/ddays\/([a-zA-Z0-9_-]{1,64})$/.exec(path)?.[1];
}

function showDetail(path: string) {
  if (window.location.pathname === path) return;

  if (getDetailId(window.location.pathname)) {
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
  const canGoBack = Boolean(detailId);

  useEffect(() => {
    document.title = detailId ? '디데이 상세 검증 | 트링' : '트링(TRING)';
    if (previousPath.current !== pathname) {
      heading.current?.focus({ preventScroll: true });
      previousPath.current = pathname;
    }
  }, [detailId, pathname]);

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
        showDetail(message.path);
        updatePath();
        bridge?.postMessage(JSON.stringify({ type: 'dday-opened', path: message.path }));
      }

      if (canOpenDday && message.type === 'go-back' && getDetailId(window.location.pathname)) {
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
    showDetail(exampleDetail);
    setPathname(exampleDetail);
  }

  function returnHome(event: MouseEvent<HTMLAnchorElement>) {
    if (!shouldFollowLink(event)) return;
    event.preventDefault();
    goBackToHome();
    setPathname(window.location.pathname);
  }

  return (
    <main className="page">
      <h1 ref={heading} tabIndex={-1}>{detailId ? '디데이 상세 검증' : '트링'}</h1>
      {detailId ? (
        <>
          <p>{detailId}</p>
          <a href="/" onClick={returnHome}>홈으로 돌아가기</a>
        </>
      ) : (
        <MonthCalendar selectedDate={selectedDate} onSelectDate={setSelectedDate} />
      )}
      {import.meta.env.DEV ? (
        <footer className="bridge-verification">
          {!detailId ? <a href={exampleDetail} onClick={openExample}>검증용 디데이 열기</a> : null}
          {appConnected ? <p role="status">앱 연결됨</p> : null}
        </footer>
      ) : null}
    </main>
  );
}
