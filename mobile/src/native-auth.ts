import { fetch } from 'expo/fetch';
import { Platform } from 'react-native';
import { URL } from 'react-native-url-polyfill';

import { authConfig, authEnvironment, type Provider } from './auth-config';
import { createAuth, type Credential } from './auth';

const env = authEnvironment();
const config = authConfig(env, Platform.OS, URL);

function token(value: string | undefined | null): Credential {
  if (!value) throw new Error('Missing provider token');
  return { token: value };
}

async function appleLogin() {
  const { appleAuth, appleAuthAndroid } = await import('@invertase/react-native-apple-authentication');
  const { randomUUID } = await import('expo-crypto');
  const nonce = randomUUID();
  const state = randomUUID();
  if (Platform.OS === 'ios') {
    const result = await appleAuth.performRequest({
      requestedOperation: appleAuth.Operation.LOGIN,
      requestedScopes: [appleAuth.Scope.FULL_NAME, appleAuth.Scope.EMAIL],
      nonce,
      state,
    });
    if (result.state !== state) throw new Error('Invalid state');
    const name = [result.fullName?.givenName, result.fullName?.familyName].filter(Boolean).join(' ') || undefined;
    return { ...token(result.identityToken), nonce, name };
  }

  appleAuthAndroid.configure({
    clientId: env.appleServiceId!,
    redirectUri: env.appleRedirect!,
    responseType: appleAuthAndroid.ResponseType.ALL,
    scope: appleAuthAndroid.Scope.ALL,
    nonce,
    state,
  });
  const result = await appleAuthAndroid.signIn();
  if (result.state !== state) throw new Error('Invalid state');
  const name = [result.user?.name?.firstName, result.user?.name?.lastName].filter(Boolean).join(' ') || undefined;
  return { ...token(result.id_token), nonce, name };
}

async function googleSdk() {
  const { GoogleSignin } = await import('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId: env.googleWebId, iosClientId: env.googleIosId });
  return GoogleSignin;
}

async function naverSdk() {
  const { default: naver } = await import('@react-native-seoul/naver-login');
  naver.initialize({
    appName: '트링',
    consumerKey: env.naverId!,
    consumerSecret: env.naverSecret!,
    serviceUrlSchemeIOS: env.naverScheme,
  });
  return naver;
}

async function kakaoSdk() {
  const { initializeKakaoSDK } = await import('@react-native-kakao/core');
  await initializeKakaoSDK(env.kakaoKey!);
  return import('@react-native-kakao/user');
}

async function authorize(provider: Provider): Promise<Credential | null> {
  try {
    switch (provider) {
      case 'google': {
        const GoogleSignin = await googleSdk();
        if (Platform.OS === 'android') await GoogleSignin.hasPlayServices();
        const result = await GoogleSignin.signIn();
        return result.type === 'cancelled' ? null : token(result.data.idToken);
      }
      case 'apple':
        return await appleLogin();
      case 'kakao': {
        const { login } = await kakaoSdk();
        return token((await login({ useKakaoAccountLogin: true, prompts: ['SelectAccount'] })).accessToken);
      }
      case 'naver': {
        const naver = await naverSdk();
        const result = await naver.login();
        if (result.failureResponse?.isCancel) return null;
        return token(result.successResponse?.accessToken);
      }
    }
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
    if (provider === 'apple' && (code === '1001' || code === 'E_SIGNIN_CANCELLED_ERROR' ||
        (error instanceof Error && error.message === 'E_SIGNIN_CANCELLED_ERROR'))) return null;
    if (provider === 'kakao' && (code === 'Cancelled' || code === 'AccessDenied')) return null;
    throw error;
  }
}

async function resetProvider(provider?: Provider) {
  // The server does not return the provider on session restoration.
  await Promise.allSettled((provider ? [provider] : config.enabled).map(async (name) => {
    if (name === 'google') await (await googleSdk()).signOut();
    if (name === 'kakao') await (await kakaoSdk()).logout();
    if (name === 'naver') await (await naverSdk()).logout();
  }));
}

async function refreshKey() {
  if (!config.apiUrl) throw new Error('Missing API');
  const crypto = await import('expo-crypto');
  const environment = await crypto.digestStringAsync(crypto.CryptoDigestAlgorithm.SHA256, config.apiUrl);
  return 'tring.refresh.' + environment;
}

export const nativeAuth = createAuth({
  config,
  authorize,
  resetProvider,
  request: fetch,
  async newSessionId() {
    return (await import('expo-crypto')).randomUUID();
  },
  async readRefresh() {
    const store = await import('expo-secure-store');
    return store.getItemAsync(await refreshKey());
  },
  async saveRefresh(refreshToken) {
    const store = await import('expo-secure-store');
    await store.setItemAsync(await refreshKey(), refreshToken, {
      keychainAccessible: store.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  },
  async clearRefresh() {
    const store = await import('expo-secure-store');
    await store.deleteItemAsync(await refreshKey());
  },
});
