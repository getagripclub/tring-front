export const providers = ['google', 'apple', 'kakao', 'naver'] as const;
export type Provider = typeof providers[number];

export function isProvider(value: unknown): value is Provider {
  return providers.some((provider) => provider === value);
}

export function authEnvironment() {
  return {
    mode: process.env.EXPO_PUBLIC_TRING_MODE,
    apiUrl: process.env.EXPO_PUBLIC_API_URL?.trim(),
    googleWebId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim(),
    googleIosId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim(),
    appleIos: process.env.EXPO_PUBLIC_APPLE_IOS_ENABLED === 'true',
    appleServiceId: process.env.EXPO_PUBLIC_APPLE_SERVICE_ID?.trim(),
    appleRedirect: process.env.EXPO_PUBLIC_APPLE_REDIRECT_URI?.trim(),
    kakaoKey: process.env.EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY?.trim(),
    naverId: process.env.EXPO_PUBLIC_NAVER_CLIENT_ID?.trim(),
    naverSecret: process.env.EXPO_PUBLIC_NAVER_MOBILE_CLIENT_SECRET?.trim(),
    naverScheme: process.env.EXPO_PUBLIC_NAVER_IOS_SCHEME?.trim() || 'tring-naver',
  };
}

type Environment = ReturnType<typeof authEnvironment>;
type UrlConstructor = new (url: string) => Pick<URL, 'protocol' | 'hostname' | 'username' | 'password' | 'href'>;

function httpsUrl(value: string | undefined, Url: UrlConstructor) {
  if (!value || !/^https:\/\//.test(value) || /[?#\\\s]/.test(value)) return;
  try {
    const url = new Url(value);
    if (url.protocol === 'https:' && url.hostname && !url.username && !url.password) return url.href;
  } catch {
    return;
  }
}

export function authConfig(env: Environment, platform: string, Url: UrlConstructor = URL) {
  const apiUrl = env.mode === 'app' ? httpsUrl(env.apiUrl, Url)?.replace(/\/+$/, '') : undefined;
  const enabled: Provider[] = [];
  const ios = platform === 'ios';
  const googleId = /^[\w-]+\.apps\.googleusercontent\.com$/;
  if (apiUrl && (ios || platform === 'android')) {
    if (googleId.test(env.googleWebId ?? '') && (!ios || googleId.test(env.googleIosId ?? ''))) enabled.push('google');
    if (ios ? env.appleIos : env.appleServiceId && httpsUrl(env.appleRedirect, Url)) enabled.push('apple');
    if (env.kakaoKey && /^[a-zA-Z0-9]+$/.test(env.kakaoKey)) enabled.push('kakao');
    if (env.naverId && env.naverSecret && (!ios || (
      /^[a-z][a-z0-9+.-]*$/.test(env.naverScheme) && !['tring-dev', 'exp+tring', 'com.example.tring', 'club.getagrip.tring', 'http', 'https'].includes(env.naverScheme)
    ))) enabled.push('naver');
  }
  return { apiUrl, enabled };
}

// Only callback schemes and the entitlement path belong in native build settings.
export function nativeSettings(env: Environment) {
  const { enabled } = authConfig(env, 'ios');
  return {
    TRING_GOOGLE_SCHEME: enabled.includes('google') ? env.googleIosId!.split('.').reverse().join('.') : 'tring-google-disabled',
    TRING_KAKAO_SCHEME: enabled.includes('kakao') ? `kakao${env.kakaoKey}` : 'tring-kakao-disabled',
    TRING_NAVER_SCHEME: enabled.includes('naver') ? env.naverScheme : 'tring-naver-disabled',
    TRING_ENTITLEMENTS: enabled.includes('apple') ? 'app/apple.entitlements' : 'app/app.entitlements',
  };
}
