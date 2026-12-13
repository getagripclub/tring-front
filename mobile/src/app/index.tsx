import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { URL } from 'react-native-url-polyfill';
import { WebView } from 'react-native-webview';

import { getWebUrl } from '../web-url';

const webUrl = getWebUrl(process.env.EXPO_PUBLIC_WEB_URL, URL, __DEV__);

export default function Index() {
  const [loadFailed, setLoadFailed] = useState(false);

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
        <WebView
          source={{ uri: webUrl.href }}
          originWhitelist={['*']}
          onShouldStartLoadWithRequest={({ isTopFrame, url }) => {
            if (getWebUrl(url, URL, __DEV__)?.origin === webUrl.origin) return true;
            if (isTopFrame !== false) openExternal(url);
            return false;
          }}
          onOpenWindow={({ nativeEvent }) => openExternal(nativeEvent.targetUrl)}
          mixedContentMode="never"
          onError={() => setLoadFailed(true)}
          onHttpError={() => setLoadFailed(true)}
          onContentProcessDidTerminate={() => setLoadFailed(true)}
          onRenderProcessGone={() => setLoadFailed(true)}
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
