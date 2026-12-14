import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { URL } from 'react-native-url-polyfill';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { appReadyMessage, getDetailId, readWebMessage, sendToWeb } from '../bridge';
import { nativeAuth } from '../native-auth';
import { getWebUrl } from '../web-url';

const webUrl = getWebUrl(process.env.EXPO_PUBLIC_WEB_URL, URL, __DEV__);

export default function Index() {
  const [loadFailed, setLoadFailed] = useState(false);
  const webView = useRef<WebView<object>>(null);
  const canGoBack = useRef(false);
  const canGoBackInWeb = useRef(false);
  const bridgeReady = useRef(false);
  const router = useRouter();
  const { ddayId } = useLocalSearchParams<{ ddayId?: string }>();
  const detailPath = typeof ddayId === 'string' ? `/ddays/${ddayId}` : '';
  const pendingPath = getDetailId(detailPath) ? detailPath : undefined;

  useEffect(() => nativeAuth.subscribe((state) => {
    if (webUrl && bridgeReady.current) {
      webView.current?.injectJavaScript(sendToWeb(webUrl.origin, state));
    }
  }), []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!webView.current) return false;

      if (webUrl && canGoBackInWeb.current) {
        webView.current.injectJavaScript(sendToWeb(webUrl.origin, { type: 'go-back' }));
        return true;
      }

      if (!canGoBack.current) return false;
      webView.current.goBack();
      return true;
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (webUrl && bridgeReady.current && pendingPath) {
      webView.current?.injectJavaScript(sendToWeb(webUrl.origin, { type: 'open-dday', path: pendingPath }));
    }
  }, [pendingPath]);

  function handleLoadFailure() {
    canGoBack.current = false;
    canGoBackInWeb.current = false;
    bridgeReady.current = false;
    setLoadFailed(true);
  }

  function handleWebMessage({ nativeEvent }: WebViewMessageEvent) {
    if ('isTopFrame' in nativeEvent && nativeEvent.isTopFrame === false) return;
    if (!webUrl || getWebUrl(nativeEvent.url, URL, __DEV__)?.origin !== webUrl.origin) return;

    const message = readWebMessage(nativeEvent.data);
    if (message?.type === 'web-ready') {
      bridgeReady.current = true;
      const script = pendingPath
        ? sendToWeb(webUrl.origin, appReadyMessage, nativeAuth.current(), { type: 'open-dday', path: pendingPath })
        : sendToWeb(webUrl.origin, appReadyMessage, nativeAuth.current());

      webView.current?.injectJavaScript(script);
    } else if (message?.type === 'sign-in' && bridgeReady.current) {
      void nativeAuth.signIn(message.provider);
    } else if (message?.type === 'dday-opened' && bridgeReady.current && message.path === pendingPath) {
      router.setParams({ ddayId: undefined });
    } else if (message?.type === 'navigation-state' && bridgeReady.current) {
      canGoBackInWeb.current = message.canGoBack;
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
    <SafeAreaView style={styles.screen}>
      {webUrl && !loadFailed ? (
        <WebView<object>
          ref={webView}
          source={{ uri: webUrl.href }}
          originWhitelist={['*']}
          onShouldStartLoadWithRequest={({ isTopFrame, url }) => {
            if (isTopFrame === false) return false;
            if (getWebUrl(url, URL, __DEV__)?.origin === webUrl.origin) return true;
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
              <Text>인터넷 연결을 확인한 뒤 다시 시도해 주세요.</Text>
              <Pressable
                accessibilityRole="button"
                style={styles.button}
                onPress={() => setLoadFailed(false)}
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
  screen: { flex: 1, backgroundColor: '#fff' },
  notice: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 16,
  },
  title: { fontSize: 20, fontWeight: '600', textAlign: 'center' },
  button: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 20,
    borderRadius: 8,
    backgroundColor: '#7654B3',
  },
  buttonLabel: { color: '#fff', fontWeight: '600' },
});
