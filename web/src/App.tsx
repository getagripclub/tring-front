import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';

import { ApiError, ddayQuery, toDday, TringQueryClient } from './api';
import { createAuthBridge, type AuthState, type SignedIn } from './auth';
import { getSeoulToday } from './calendar-date';
import { ChevronLeft, DdayIcon, Pencil, Plus } from './components/icons';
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
import { useDdayWidget } from './useDdayWidget';

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(message: string): void };
  }
}

const bridgeVersion = 1;
let documentId: string | undefined;
const calendarPath = '/';
const accountPath = '/account';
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
  if (path === ddayListPath || (appMode && path === accountPath)) return calendarPath;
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
  const version = import.meta.env.VITE_WEB_RELEASE;
  if (version === 'A' || version === 'B') {
    return (
      <main className="release-screen" data-version={version}>
        <h1>트링 웹 검증 {version}</h1>
      </main>
    );
  }

  return <TringApp />;
}

function TringApp() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [{ nativeTabs, accountTab }, setTabs] = useState({ nativeTabs: false, accountTab: false });
  const [widgetPage, setWidgetPage] = useState<string>();
  const [appConnected, setAppConnected] = useState(false);
  const [{ auth, client }, setAccess] = useState<Access>(() => ({
    auth: { status: 'connecting', providers: [] },
    client: appMode ? undefined : new TringQueryClient(),
  }));
  const login = useRef<ReturnType<typeof createAuthBridge> | undefined>(undefined);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const tabBarVisible = Boolean(nativeTabs && client && (pathname === calendarPath || pathname === ddayListPath));
  const canGoBack = Boolean(client && (monthPickerOpen || (!tabBarVisible && getBackPath(pathname))));

  useLayoutEffect(() => {
    if (!client) document.title = '로그인 | 트링';
  }, [client]);

  useEffect(() => {
    if (appConnected && window.top === window) {
      window.ReactNativeWebView?.postMessage(JSON.stringify({ type: 'navigation-state', canGoBack, tabBarVisible }));
    }
  }, [appConnected, canGoBack, tabBarVisible]);

  const refreshTab = useEffectEvent(() => {
    if (tabBarVisible && dataEnabled) {
      void client?.refetchQueries({ type: 'active' }, { cancelRefetch: false });
    }
  });

  useEffect(() => {
    const bridge = window.top === window ? window.ReactNativeWebView : undefined;
    let canOpenDday = false;
    let tabRoot = calendarPath;
    let pendingDetail: string | undefined;
    let active: { account: SignedIn; api: ReturnType<typeof createNativeApi> } | undefined;

    function syncHistory(reset = false) {
      if (appMode) syncSessionHistory(window.history, active?.account.sessionId, reset, tabRoot);
    }

    function updateAuth(auth: AuthState) {
      if (active && (auth.status !== 'signed-in' || active.account.sessionId !== auth.sessionId ||
          active.account.user.id !== auth.user.id)) {
        active.api.close();
        active = undefined;
        setMonthPickerOpen(false);
        pendingDetail = undefined;
        syncHistory(true);
        window.scrollTo(0, 0);
      }

      if (auth.status === 'signed-in' && bridge) {
        active ??= { account: auth, api: createNativeApi(bridge, auth.sessionId) };
        syncHistory();
      } else if (auth.status === 'signing-out' || auth.status === 'signed-out' || auth.status === 'expired') {
        syncHistory();
      }
      setPathname(window.location.pathname);
      setAccess({ auth, client: active?.api.client });
    }

    const authBridge = appMode ? createAuthBridge(bridge, updateAuth) : undefined;
    login.current = authBridge;

    function updatePath() {
      setMonthPickerOpen(false);
      syncHistory();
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
        const hasTabs = canOpenDday && capabilities.includes('native-tabs');
        if (hasTabs && window.location.pathname === ddayListPath) tabRoot = ddayListPath;
        setTabs({ nativeTabs: hasTabs, accountTab: hasTabs && capabilities.includes('account-tab') });
        setWidgetPage(capabilities.includes('dday-widget') ? documentId : undefined);
        setAppConnected(canOpenDday);
        authBridge?.setCapabilities(capabilities);
      } else if (message.type === 'tab-focused') {
        refreshTab();
      } else if (message.type === 'auth-state') {
        authBridge?.receive(message);
      } else if (message.type === 'api-response') {
        active?.api.receive(message);
      }

      if (canOpenDday && message.type === 'open-dday' && 'path' in message &&
          typeof message.path === 'string' && getDetailId(message.path)) {
        syncHistory();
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
        if (window.location.pathname === tabRoot) {
          setMonthPickerOpen(false);
          return;
        }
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
      if (appMode || (mockMode && typeof crypto.randomUUID === 'function')) {
        documentId ??= crypto.randomUUID();
        document.documentElement.dataset.tringDocument = documentId;
      }
      bridge.postMessage(JSON.stringify({
        type: 'web-ready', version: bridgeVersion, mode: appMode ? 'app' : mockMode ? 'mock' : undefined, documentId,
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
        nativeTabs={nativeTabs}
        accountTab={accountTab}
        widgetPage={widgetPage}
        deleteDialog={deleteDialog}
        monthPickerOpen={monthPickerOpen}
        onMonthPickerChange={setMonthPickerOpen}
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
  nativeTabs: boolean;
  accountTab: boolean;
  widgetPage?: string;
  deleteDialog: RefObject<HTMLDialogElement | null>;
  monthPickerOpen: boolean;
  onMonthPickerChange: (open: boolean) => void;
};

function CalendarApp({
  account, onSignOut, pathname, setPathname, appConnected, nativeTabs, accountTab, widgetPage, deleteDialog,
  monthPickerOpen, onMonthPickerChange,
}: CalendarAppProps) {
  const widget = useDdayWidget(widgetPage, account?.sessionId);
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
  const isAccount = pathname === accountPath && account !== undefined;
  const isDdayEntry = pathname === ddayEntryPath;
  const isForm = isDdayEntry || Boolean(editParent);
  const backPath = nativeTabs && isDdayList ? undefined : getBackPath(pathname);
  const canGoBack = Boolean(backPath);
  const headingText = detailId ? (isMissingDetail ? '디데이를 찾을 수 없습니다.' :
    editParent ? '디데이 수정' : detail.data?.name ?? '디데이 상세') :
    isDdayList ? '디데이 목록' : isDdayEntry ? '디데이 추가' : isAccount ? '내정보' : '트링';

  useLayoutEffect(() => {
    const title = account && detailId ? '디데이' : headingText;
    document.title = canGoBack || isDdayList ? `${title} | 트링` : '트링(TRING)';
  }, [account, canGoBack, detailId, headingText, isDdayList]);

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

  const addDday = (
    <a className="action action-primary" href={ddayEntryPath} onClick={navigate}>
      <Plus size={20} aria-hidden="true" />디데이 추가
    </a>
  );
  const title = (
    <h1 id={isForm ? 'day-entry-heading' : undefined} ref={heading} tabIndex={-1} aria-live={detailId ? 'polite' : undefined}>
      {headingText}
    </h1>
  );

  const pageClass = isDdayList ? 'dday-index' : isForm ? 'dday-entry' : detailId ? 'dday-detail' :
    isAccount ? 'account-page' : 'calendar-page';
  return (
    <main className={`page ${pageClass}`}>
      {backPath ? (
        <nav className="dday-nav" aria-label={isAccount ? '내정보' : '디데이'}>
          <a className="dday-back" href={backPath} onClick={goBack}>
            <ChevronLeft size={20} aria-hidden="true" />
            {backLinkText}
          </a>
          {isDdayList ? addDday : null}
          {dataEnabled && detailId && !editParent && detail.isSuccess ? (
            <a className="action" href={`${pathname}/edit`} onClick={navigate}>
              <Pencil size={20} aria-hidden="true" />
              수정
            </a>
          ) : null}
        </nav>
      ) : null}
      {nativeTabs && isDdayList ? (
        <header className="dday-actions dday-list-header">{title}{addDday}</header>
      ) : title}
      {isAccount ? (
        <>
          <section className="account-panel" aria-label="내 계정">
            <DdayIcon width={48} height={48} aria-hidden="true" />
            <div>
              <strong>{account.user.nickname || account.user.email || '트링 사용자'}</strong>
              {account.user.nickname && account.user.email ? <span>{account.user.email}</span> : null}
            </div>
          </section>
          <button type="button" className="action" onClick={onSignOut}>로그아웃</button>
        </>
      ) : isDdayEntry ? (
        <DdayForm initialDate={backPath === ddayListPath ? today : selectedDate} onSaved={handleSaved} />
      ) : isDdayList ? (
        <DdayList onNavigate={navigate} savedId={savedId} />
      ) : detailId ? (
        isMissingDetail ? (
          !nativeTabs && backPath !== ddayListPath ? <a href={ddayListPath} onClick={navigate}>디데이 목록으로 가기</a> : null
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
              <div className="dday-manage">
                {widget ? (
                  <button
                    type="button"
                    className="action"
                    disabled={widget.selectedId === undefined && !widget.error}
                    onClick={() => widget.toggle(detail.data)}
                  >
                    <DdayIcon width={20} height={20} aria-hidden="true" />
                    {widget.selectedId === undefined && widget.error ? '다시 시도' :
                      widget.selectedId === entryId ? '위젯에서 해제' : '위젯에 표시'}
                  </button>
                ) : null}
                <DeleteDday key={pathname} entry={detail.data} dialog={deleteDialog} onDeleted={handleDeleted} />
              </div>
            ) : null}
            {widget?.error ? (
              <p className="dday-error" role="alert">위젯에 연결하지 못했습니다. 다시 시도해 주세요.</p>
            ) : null}
          </>
        )
      ) : (
        <MonthCalendar
          savedId={savedId}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          monthPickerOpen={monthPickerOpen}
          onMonthPickerChange={onMonthPickerChange}
          onNavigate={navigate}
          ddayAction={
            <nav className="dday-actions" aria-label="달력 메뉴">
              {!nativeTabs ? <a href={ddayListPath} onClick={navigate}>디데이 목록</a> : null}
              {account && !accountTab ? <a href={accountPath} onClick={navigate}>내정보</a> : null}
              {addDday}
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
      {mockMode ? (
        <footer className="bridge-verification">
          {pathname === calendarPath ? <a href={exampleDetail} onClick={navigate}>검증용 디데이 열기</a> : null}
          {appConnected ? <p role="status">앱 연결됨</p> : null}
        </footer>
      ) : null}
    </main>
  );
}
