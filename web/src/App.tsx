import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';

import { ApiError, ddayQuery, toDday, TringQueryClient } from './api';
import { createAuthBridge, type AuthState, type SignedIn } from './auth';
import { getSeoulToday } from './calendar-date';
import { getDdayDetailPath, isDdayId, type Dday } from './dday';
import { DdayForm } from './DdayForm';
import { DeleteDday } from './DeleteDday';
import { DdayDetail, DdayList, DdayRetry } from './DdayViews';
import { resolveExampleId } from './dday-examples';
import { Login } from './Login';
import { appMode, dataEnabled, mockMode } from './mode';
import { MonthCalendar } from './MonthCalendar';
import { createNativeApi } from './native-api';
import { sessionEntry, syncSessionHistory } from './session-history';

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(message: string): void };
  }
}

const bridgeVersion = 1;
let documentId: string | undefined;
const calendarPath = '/';
const ddayListPath = '/ddays';
const exampleDetail = '/ddays/verification';
const ddayEntryPath = '/dday/new';

function getDetailId(path: string): string | undefined {
  return /^\/ddays\/([a-zA-Z0-9_-]{1,64})$/.exec(path)?.[1];
}

function getEditParent(path: string): string | undefined {
  const detail = path.endsWith('/edit') ? path.slice(0, -5) : '';
  return getDetailId(detail) ? detail : undefined;
}

function isFormOrDetail(path: string): boolean {
  return path === ddayEntryPath || Boolean(getDetailId(path) || getEditParent(path));
}

function getStackParent() {
  const parent: unknown = window.history.state?.tringParent;
  if (typeof parent === 'string' && parent === getEditParent(window.location.pathname)) return parent;
  if (parent === calendarPath || parent === ddayListPath) return parent;
  if (window.history.state?.tringDetail === true) return calendarPath;
}

function getBackPath(path: string): string | undefined {
  const editParent = getEditParent(path);
  if (editParent) return editParent;
  if (path === ddayListPath) return calendarPath;
  if (path === ddayEntryPath) return getStackParent() ?? calendarPath;
  if (getDetailId(path)) return getStackParent() ?? ddayListPath;
}

function showPage(path: string) {
  if (window.location.pathname === path) return;

  const current = window.location.pathname;
  if (getEditParent(path) === current) {
    window.history.pushState({ ...sessionEntry(window.history), tringParent: current }, '', path);
  } else if (isFormOrDetail(current)) {
    window.history.replaceState(window.history.state, '', path);
  } else {
    const tringParent = current === ddayListPath ? ddayListPath : calendarPath;
    const tringReturn = { path, scrollY: window.scrollY };
    window.history.replaceState({ ...window.history.state, tringReturn }, '');
    window.history.pushState({ ...sessionEntry(window.history), tringParent }, '', path);
  }
}

function goBackOnePage() {
  const backPath = getBackPath(window.location.pathname);
  if (!backPath) return;

  if (getStackParent() === backPath) {
    window.history.back();
  } else {
    window.history.replaceState(sessionEntry(window.history), '', backPath);
  }
}

function shouldFollowLink(event: MouseEvent<HTMLAnchorElement>): boolean {
  return !event.defaultPrevented && event.button === 0 &&
    !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

type Access = { auth: AuthState; client?: TringQueryClient };

export function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [appConnected, setAppConnected] = useState(false);
  const [{ auth, client }, setAccess] = useState<Access>(() => ({
    auth: { status: 'connecting', providers: [] },
    client: appMode ? undefined : new TringQueryClient(),
  }));
  const login = useRef<ReturnType<typeof createAuthBridge> | undefined>(undefined);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const canGoBack = Boolean(client && getBackPath(pathname));

  useLayoutEffect(() => {
    if (!client) document.title = '로그인 | 트링';
  }, [client]);

  useEffect(() => {
    if (appConnected && window.top === window) {
      window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'navigation-state', canGoBack }));
    }
  }, [appConnected, canGoBack]);

  useEffect(() => {
    const bridge = window.top === window ? window.ReactNativeWebView : undefined;
    let canOpenDday = false;
    let pendingDetail: string | undefined;
    let active: { account: SignedIn; api: ReturnType<typeof createNativeApi> } | undefined;

    function updateAuth(auth: AuthState) {
      if (active && (auth.status !== 'signed-in' || active.account.sessionId !== auth.sessionId ||
          active.account.user.id !== auth.user.id)) {
        active.api.close();
        active = undefined;
        pendingDetail = undefined;
        syncSessionHistory(window.history, undefined, true);
        window.scrollTo(0, 0);
      }

      if (auth.status === 'signed-in' && bridge) {
        active ??= { account: auth, api: createNativeApi(bridge, auth.sessionId) };
        syncSessionHistory(window.history, auth.sessionId);
      } else if (auth.status === 'signing-out' || auth.status === 'signed-out' || auth.status === 'expired') {
        syncSessionHistory(window.history);
      }
      setPathname(window.location.pathname);
      setAccess({ auth, client: active?.api.client });
    }

    const authBridge = appMode ? createAuthBridge(bridge, updateAuth) : undefined;
    login.current = authBridge;

    function updatePath() {
      if (appMode) syncSessionHistory(window.history, active?.account.sessionId);
      if (pendingDetail && !getEditParent(window.location.pathname)) {
        showPage(pendingDetail);
        bridge?.postMessage(JSON.stringify({ type: 'dday-opened', path: pendingDetail }));
        pendingDetail = undefined;
      }
      setPathname(window.location.pathname);
    }

    function handleAppMessage(event: Event) {
      if (!(event instanceof CustomEvent)) return;
      const message: unknown = event.detail;
      if (!message || typeof message !== 'object' || !('type' in message)) return;

      if (message.type === 'app-ready') {
        const capabilities = 'version' in message && message.version === bridgeVersion &&
          'capabilities' in message && Array.isArray(message.capabilities) ? message.capabilities : [];
        canOpenDday = capabilities.includes('open-dday');
        setAppConnected(canOpenDday);
        authBridge?.setCapabilities(capabilities);
      } else if (message.type === 'auth-state') {
        authBridge?.receive(message);
      } else if (message.type === 'api-response') {
        active?.api.receive(message);
      }

      if (canOpenDday && message.type === 'open-dday' && 'path' in message &&
          typeof message.path === 'string' && getDetailId(message.path)) {
        if (appMode) syncSessionHistory(window.history, active?.account.sessionId);
        deleteDialog.current?.close();
        // 수정 화면을 먼저 닫아 같은 상세가 방문 기록에 두 번 남지 않게 한다.
        if (getEditParent(window.location.pathname) && getStackParent()) {
          if (!pendingDetail) window.history.back();
          pendingDetail = message.path;
          return;
        }
        showPage(message.path);
        updatePath();
        bridge?.postMessage(JSON.stringify({ type: 'dday-opened', path: message.path }));
      }

      if (canOpenDday && (!appMode || active) && message.type === 'go-back') {
        if (deleteDialog.current?.open) {
          if (deleteDialog.current.getAttribute('aria-busy') !== 'true') deleteDialog.current.close();
          return;
        }
        goBackOnePage();
        updatePath();
      }
    }

    window.addEventListener('popstate', updatePath);
    if (bridge) {
      window.addEventListener('tring:app-message', handleAppMessage);
      if (appMode) {
        documentId ??= crypto.randomUUID();
        document.documentElement.dataset.tringDocument = documentId;
      }
      bridge.postMessage(JSON.stringify({
        type: 'web-ready', version: bridgeVersion, mode: appMode ? 'app' : undefined, documentId,
      }));
    }

    return () => {
      active?.api.close();
      login.current = undefined;
      window.removeEventListener('popstate', updatePath);
      window.removeEventListener('tring:app-message', handleAppMessage);
    };
  }, []);

  function signOut() {
    login.current?.signOut();
  }

  if (!client) {
    return appMode ? (
      <Login
        state={auth}
        onSignIn={(provider) => login.current?.signIn(provider)}
        onRestore={() => login.current?.restore()}
        onSignOut={signOut}
      />
    ) : null;
  }

  const account = auth.status === 'signed-in' ? auth : undefined;
  return (
    <QueryClientProvider client={client} key={account && `${account.sessionId}:${account.user.id}`}>
      <CalendarApp
        account={account}
        onSignOut={signOut}
        pathname={pathname}
        setPathname={setPathname}
        appConnected={appConnected}
        deleteDialog={deleteDialog}
      />
    </QueryClientProvider>
  );
}

type CalendarAppProps = {
  account?: SignedIn;
  onSignOut: () => void;
  pathname: string;
  setPathname: (path: string) => void;
  appConnected: boolean;
  deleteDialog: RefObject<HTMLDialogElement | null>;
};

function CalendarApp({ account, onSignOut, pathname, setPathname, appConnected, deleteDialog }: CalendarAppProps) {
  const [selectedDate, setSelectedDate] = useState(getSeoulToday);
  const [savedId, setSavedId] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  const previousPath = useRef(pathname);
  const editParent = getEditParent(pathname);
  const detailId = getDetailId(editParent ?? pathname);
  const entryId = detailId ? (mockMode ? resolveExampleId(detailId) : detailId).toLowerCase() : '';
  const canLoadDetail = dataEnabled && isDdayId(entryId);
  const detail = useQuery({
    ...ddayQuery(entryId), enabled: canLoadDetail, select: toDday,
    refetchOnWindowFocus: !editParent,
    refetchOnReconnect: !editParent,
  });
  const isMissingDetail = !canLoadDetail || (detail.error instanceof ApiError && detail.error.status === 404);
  const isDdayList = pathname === ddayListPath;
  const isDdayEntry = pathname === ddayEntryPath;
  const isForm = isDdayEntry || Boolean(editParent);
  const backPath = getBackPath(pathname);
  const canGoBack = Boolean(backPath);
  const headingText = detailId ? (isMissingDetail ? '디데이를 찾을 수 없습니다.' :
    editParent ? '디데이 수정' : detail.data?.name ?? '디데이 상세') :
    isDdayList ? '디데이 목록' : isDdayEntry ? '디데이 추가' : '트링';

  useLayoutEffect(() => {
    const title = account && detailId ? '디데이' : headingText;
    document.title = canGoBack ? `${title} | 트링` : '트링(TRING)';
  }, [account, canGoBack, detailId, headingText]);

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
    const entering = isFormOrDetail(pathname) && getEditParent(previous) !== pathname;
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

  function navigate(event: MouseEvent<HTMLAnchorElement>) {
    if (!shouldFollowLink(event)) return;
    event.preventDefault();
    setSavedId(undefined);
    showPage(event.currentTarget.pathname);
    setPathname(window.location.pathname);
  }

  function handleSaved(entry: Dday) {
    if (window.location.pathname !== pathname) return;
    if (backPath === calendarPath) setSelectedDate(entry.date);
    setSavedId(entry.id);
    goBackOnePage();
    setPathname(window.location.pathname);
  }

  function handleDeleted() {
    if (window.location.pathname !== pathname) return;
    setSavedId(undefined);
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
  const backLinkText = editParent ? '취소' : backPath === ddayListPath ? '디데이 목록으로 돌아가기' :
    detailId ? '홈으로 돌아가기' : '달력으로 돌아가기';

  return (
    <main className={`page${isDdayList ? ' dday-index' : isForm ? ' dday-entry' : detailId ? ' dday-detail' : ' calendar-page'}`}>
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
          {dataEnabled && detailId && !editParent && detail.isSuccess ? (
            <a className="dday-edit" href={`${pathname}/edit`} onClick={navigate}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                <path d="M4 16 17 3l4 4L8 20l-5 1 1-5ZM14 6l4 4" />
              </svg>
              수정
            </a>
          ) : null}
        </nav>
      ) : null}
      <h1 id={isForm ? 'day-entry-heading' : undefined} ref={heading} tabIndex={-1} aria-live={detailId ? 'polite' : undefined}>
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
        ) : editParent ? (
          <DdayForm key={entryId} existing={detail.data} initialDate={detail.data.date} onSaved={handleSaved} />
        ) : (
          <>
            <DdayDetail entry={detail.data} today={today} />
            {savedId === entryId ? <p className="dday-updated" role="status">수정했습니다.</p> : null}
            {dataEnabled ? (
              <DeleteDday key={pathname} entry={detail.data} dialog={deleteDialog} onDeleted={handleDeleted} />
            ) : null}
          </>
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
      {account && !backPath ? (
        <section className="account-panel" aria-label="내 계정">
          <div>
            <span>내 계정</span>
            <strong>{account.user.nickname || account.user.email || '트링 사용자'}</strong>
            {account.user.nickname && account.user.email ? <span>{account.user.email}</span> : null}
          </div>
          <button type="button" onClick={onSignOut}>로그아웃</button>
        </section>
      ) : null}
      {mockMode ? (
        <footer className="bridge-verification">
          {!canGoBack ? <a href={exampleDetail} onClick={navigate}>검증용 디데이 열기</a> : null}
          {appConnected ? <p role="status">앱 연결됨</p> : null}
        </footer>
      ) : null}
    </main>
  );
}
