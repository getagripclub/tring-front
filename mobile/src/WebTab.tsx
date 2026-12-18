import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Linking, NativeModules, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { URL } from 'react-native-url-polyfill';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { appReadyMessage, getDetailId, readWebMessage, sendToAppPage, sendToWeb, widgetReadyMessage } from './bridge';
import { colors } from './colors';
import { nativeAuth } from './native-auth';
import { bundleEntryUrl, fetchBundleVersion } from './web-bundle';
import { getWebUrl } from './web-url';
import { accountOwner, widgetOwner, type WidgetState, type WidgetStore } from './widget';

const webUrl = getWebUrl(process.env.EXPO_PUBLIC_WEB_URL, URL, __DEV__);
const bundleOrigin = webUrl?.protocol === 'https:' && process.env.EXPO_PUBLIC_TRING_WEB_BUNDLES === 'true'
  ? webUrl.origin : undefined;

const widget: WidgetStore | undefined = Platform.OS === 'ios' ? NativeModules.DdayWidgetBridge : undefined;
const mockWidget = __DEV__ && !process.env.EXPO_PUBLIC_TRING_MODE && webUrl?.protocol === 'http:';

export const TabBarVisibility = createContext<(visible: boolean) => void>(() => {});

export function WebTab({ tab }: { tab: 'calendar' | 'ddays' }) {
  const focused = useIsFocused();
  const setTabBarVisible = useContext(TabBarVisibility);
  const [showTabs, setShowTabs] = useState(tab === 'ddays');
  const [version, setVersion] = useState<string | null | undefined>(bundleOrigin ? undefined : null);
  const [latestVersion, setLatestVersion] = useState<string>();
  const activeVersion = useRef<string | null | undefined>(version);
  const fallbackUri = webUrl && tab === 'ddays' ? webUrl.origin + '/ddays' : webUrl?.href;
  const uri = bundleOrigin && version ? bundleEntryUrl(bundleOrigin, version, tab) : fallbackUri;
  const [loadFailed, setLoadFailed] = useState(false);
  const webView = useRef<WebView<object>>(null);
  const canGoBack = useRef(false);
  const canGoBackInWeb = useRef(false);
  const bridgeReady = useRef(false);
  const appPage = useRef<string | undefined>(undefined);
  const widgetPage = useRef<string | undefined>(undefined);
  const router = useRouter();
  const { ddayId } = useLocalSearchParams<{ ddayId?: string }>();
  const detailPath = typeof ddayId === 'string' ? `/ddays/${ddayId}` : '';
  const pendingPath = tab === 'calendar' && getDetailId(detailPath) ? detailPath : undefined;

  useEffect(() => {
    if (!bundleOrigin || !focused) return;
    const origin = bundleOrigin;
    let cancelled = false;

    async function refresh() {
      const latest = await fetchBundleVersion(origin);
      if (cancelled) return;
      if (activeVersion.current === undefined) {
        activeVersion.current = latest ?? null;
        setVersion(activeVersion.current);
      }
      if (latest) setLatestVersion(latest);
    }

    void refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [focused]);

  function applyWebBundle() {
    if (!latestVersion) return;
    canGoBack.current = false;
    canGoBackInWeb.current = false;
    bridgeReady.current = false;
    appPage.current = undefined;
    activeVersion.current = latestVersion;
    setVersion(latestVersion);
    setLoadFailed(false);
  }

  useEffect(() => nativeAuth.subscribe((state) => {
    if (widget && tab === 'calendar' && !mockWidget && state.status !== 'restoring' && state.status !== 'restore-failed') {
      // Also invalidate the shared snapshot when the web document has gone away.
      const owner = state.status === 'signed-in' ? accountOwner(state.user.id) : '';
      void widget.apply('read', owner, {}).catch(() => {});
    }
    if (webUrl && appPage.current) {
      webView.current?.injectJavaScript(sendToAppPage(webUrl.origin, appPage.current, state));
    }
  }), [tab]);

  useLayoutEffect(() => {
    if (focused) setTabBarVisible(showTabs);
  }, [focused, setTabBarVisible, showTabs]);

  useEffect(() => {
    if (!focused) return;
    if (webUrl && bridgeReady.current) {
      webView.current?.injectJavaScript(sendToWeb(webUrl.origin, { type: 'tab-focused' }));
    }

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!webView.current) return false;

      if (webUrl && canGoBackInWeb.current) {
        webView.current.injectJavaScript(sendToWeb(webUrl.origin, { type: 'go-back' }));
        return true;
      }

      if (bridgeReady.current || !canGoBack.current) return false;
      webView.current.goBack();
      return true;
    });
    return () => subscription.remove();
  }, [focused]);

  useEffect(() => {
    if (focused && webUrl && bridgeReady.current && pendingPath) {
      webView.current?.injectJavaScript(sendToWeb(webUrl.origin, { type: 'open-dday', path: pendingPath }));
    }
  }, [focused, pendingPath]);

  function handleLoadFailure() {
    canGoBack.current = false;
    canGoBackInWeb.current = false;
    bridgeReady.current = false;
    appPage.current = undefined;
    setShowTabs(tab === 'ddays');
    setLoadFailed(true);
  }

  function handleWebMessage({ nativeEvent }: WebViewMessageEvent) {
    if ('isTopFrame' in nativeEvent && nativeEvent.isTopFrame === false) return;
    if (!webUrl || getWebUrl(nativeEvent.url, URL, __DEV__)?.origin !== webUrl.origin) return;

    const message = readWebMessage(nativeEvent.data);
    if (message?.type === 'web-ready') {
      bridgeReady.current = true;
      appPage.current = message.documentId;
      widgetPage.current = mockWidget ? message.mockDocumentId : message.documentId;
      const ready = widget && widgetPage.current ? widgetReadyMessage : appReadyMessage;
      const detail = pendingPath ? [{ type: 'open-dday' as const, path: pendingPath }] : [];
      const script = appPage.current
        ? sendToAppPage(webUrl.origin, appPage.current, ready, nativeAuth.current(), ...detail)
        : sendToWeb(webUrl.origin, ready, { type: 'auth-state', status: 'unavailable', providers: [] }, ...detail);

      webView.current?.injectJavaScript(script);
      if (appPage.current && nativeAuth.current().status === 'restoring') void nativeAuth.restore();
    } else if (message?.type === 'widget-request' && widget && bridgeReady.current) {
      const owner = widgetOwner(message, widgetPage.current, nativeAuth.current(), mockWidget);
      if (!owner) return;
      const { action, sessionId, documentId, type: _type, ...item } = message;
      const reply = (state: WidgetState) => {
        if (bridgeReady.current && widgetOwner(message, widgetPage.current, nativeAuth.current(), mockWidget) === owner) {
          webView.current?.injectJavaScript(sendToAppPage(webUrl.origin, documentId, state));
        }
      };
      void widget.apply(action, owner, item).then(
        (selectedId) => reply({ type: 'widget-state', sessionId, selectedId: selectedId ?? null }),
        () => reply({ type: 'widget-state', sessionId, error: true }),
      );
    } else if (message?.type === 'sign-in' && appPage.current) {
      void nativeAuth.signIn(message.provider);
    } else if (message?.type === 'restore-session' && appPage.current) {
      void nativeAuth.restore();
    } else if (message?.type === 'sign-out' && appPage.current) {
      void nativeAuth.signOut(message.sessionId);
    } else if (message?.type === 'api-request' && appPage.current) {
      const page = appPage.current;
      void nativeAuth.api(message).then((response) => {
        const current = nativeAuth.current();
        if (response && appPage.current === page && current.status === 'signed-in' && current.sessionId === response.sessionId) {
          webView.current?.injectJavaScript(sendToAppPage(webUrl.origin, page, response));
        }
      });
    } else if (message?.type === 'dday-opened' && bridgeReady.current && message.path === pendingPath) {
      router.setParams({ ddayId: undefined });
    } else if (message?.type === 'navigation-state' && bridgeReady.current) {
      canGoBackInWeb.current = message.canGoBack;
      setShowTabs(message.tabBarVisible === true);
    }
  }

  function openExternal(url: string) {
    const destination = getWebUrl(url, URL);
    if (destination && destination.origin !== webUrl?.origin) {
      void Linking.openURL(destination.href).catch(() => {
        // A browser can be unavailable on a test device.
      });
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      {version !== undefined && latestVersion && latestVersion !== version && !loadFailed && focused ? (
        <Pressable accessibilityRole="button" style={styles.update} onPress={applyWebBundle}>
          <Text style={styles.buttonLabel}>새 버전 열기 (작성 중인 내용은 먼저 저장해 주세요)</Text>
        </Pressable>
      ) : null}
      {version === undefined ? (
        <View style={styles.notice}><Text style={styles.description}>트링 웹을 준비하고 있어요.</Text></View>
      ) : webUrl && uri && !loadFailed ? (
        <WebView<object>
          key={version ?? 'default'}
          ref={webView}
          style={styles.screen}
          source={{ uri }}
          contentInsetAdjustmentBehavior="automatic"
          originWhitelist={['*']}
          onShouldStartLoadWithRequest={({ isTopFrame, url }) => {
            if (isTopFrame === false) return false;
            if (getWebUrl(url, URL, __DEV__)?.origin === webUrl.origin) {
              // Android also fires onLoadStart for history.pushState within the same document.
              appPage.current = undefined;
              bridgeReady.current = false;
              canGoBackInWeb.current = false;
              return true;
            }
            openExternal(url);
            return false;
          }}
          onOpenWindow={({ nativeEvent }) => openExternal(nativeEvent.targetUrl)}
          onNavigationStateChange={(navigation) => {
            canGoBack.current = navigation.canGoBack;
          }}
          onMessage={handleWebMessage}
          mixedContentMode="never"
          onError={handleLoadFailure}
          onHttpError={handleLoadFailure}
          onContentProcessDidTerminate={handleLoadFailure}
          onRenderProcessGone={handleLoadFailure}
        />
      ) : (
        <View style={styles.notice}>
          <Text accessibilityRole="header" style={styles.title}>
            {webUrl ? '트링에 연결할 수 없어요' : '트링 웹 주소를 설정해 주세요'}
          </Text>
          {webUrl ? (
            <>
              <Text style={styles.description}>인터넷 연결을 확인한 뒤 다시 시도해 주세요.</Text>
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
                onPress={() => {
                  if (latestVersion && latestVersion !== version) applyWebBundle();
                  else if (version) { activeVersion.current = null; setVersion(null); }
                  setLoadFailed(false);
                }}
              >
                <Text style={styles.buttonLabel}>다시 시도</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  notice: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 16,
  },
  title: { color: colors.text, fontSize: 24, lineHeight: 32, fontWeight: '700', textAlign: 'center' },
  description: { color: colors.muted, fontSize: 16, lineHeight: 24, textAlign: 'center' },
  update: { padding: 12, backgroundColor: colors.primary },
  button: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  buttonPressed: { backgroundColor: colors.pressed },
  buttonLabel: { color: '#fff', fontSize: 16, lineHeight: 24, fontWeight: '600' },
});
