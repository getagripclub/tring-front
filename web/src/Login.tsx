import { useEffect, useState } from 'react';

import { allowsSignIn, type AuthState, type Provider } from './auth';
import apple from './assets/brands/apple.png';
import google from './assets/brands/google.png';
import kakao from './assets/brands/kakao.svg';
import naver from './assets/brands/naver.png';
import loginArtwork from './assets/illustrations/login.svg';
import './login.css';

const buttons = {
  google: { icon: google, label: 'Google로 로그인' },
  apple: { icon: apple, label: 'Apple로 로그인' },
  kakao: { icon: kakao, label: '카카오 로그인' },
  naver: { icon: naver, label: '네이버 로그인' },
};

function messageFor(state: AuthState, delayed: boolean) {
  switch (state.status) {
    case 'connecting':
      return delayed ? '앱에서 로그인 상태를 확인하지 못했어요.' : '로그인 상태를 확인하고 있어요.';
    case 'app-required':
      return '휴대폰에서 트링 앱을 열어 로그인해 주세요.';
    case 'unsupported':
      return '로그인을 지원하는 최신 버전의 트링 앱을 사용해 주세요.';
    case 'restoring':
      return '이 기기에 저장된 계정을 확인하고 있어요.';
    case 'restore-failed':
      return '계정을 확인하지 못했어요. 연결을 확인하고 다시 시도해 주세요.';
    case 'signing-out':
      return '이 기기에서 로그아웃하고 있어요.';
    case 'expired':
      return '로그인이 만료됐어요. 다시 로그인해 주세요.';
    case 'signing-in':
      return '인증 창에서 로그인을 완료해 주세요.';
    case 'cancelled':
      return '로그인을 취소했어요. 원하는 계정을 다시 선택해 주세요.';
    case 'failed':
      return '로그인하지 못했어요. 잠시 후 다시 시도해 주세요.';
    case 'unavailable':
      if (state.providers.length) return '지금은 이 계정으로 로그인할 수 없어요. 잠시 후 다시 시도해 주세요.';
  }
  if (!state.providers.length) return '이 앱에 설정된 로그인 방법이 없어요.';
  return '로그인할 계정을 선택해 주세요.';
}

type LoginProps = {
  state: AuthState;
  onSignIn: (provider: Provider) => void;
  onRestore: () => void;
  onSignOut: () => void;
};

export function Login({ state, onSignIn, onRestore, onSignOut }: LoginProps) {
  const [delayed, setDelayed] = useState(false);
  const busy = state.status === 'signing-in' || state.status === 'restoring' || state.status === 'signing-out';
  const showProviders = allowsSignIn(state.status) || state.status === 'signing-in';

  useEffect(() => {
    if (state.status !== 'connecting') return;
    const timer = window.setTimeout(() => setDelayed(true), 5000);
    return () => window.clearTimeout(timer);
  }, [state.status]);

  return (
    <main className="login-page">
      <div className="login-content">
        <img className="login-art" src={loginArtwork} width="240" height="156" alt="" />
        <h1 aria-label="트링 로그인">tring</h1>
        <p className="login-tagline">기억하고 싶은 날을 한눈에</p>
        <p className="login-message" role="status" aria-atomic="true">
          {busy ? <span className="login-spinner" aria-hidden="true" /> : null}
          {messageFor(state, delayed)}
        </p>
        <div className="login-actions" role="group" aria-label="계정 연결" aria-busy={busy}>
          {state.status === 'restore-failed' ? (
            <>
              <button type="button" className="login-button" onClick={onRestore}>다시 시도</button>
              <button type="button" className="login-button login-secondary" onClick={onSignOut}>이 기기에서 로그아웃</button>
            </>
          ) : null}
          {showProviders && state.providers.map((provider) => (
            <button
              key={provider}
              type="button"
              className={`login-button login-${provider}`}
              disabled={busy}
              aria-busy={state.status === 'signing-in' && state.provider === provider}
              onClick={() => onSignIn(provider)}
            >
              <img src={buttons[provider].icon} alt="" />
              <span>{buttons[provider].label}</span>
            </button>
          ))}
          {state.status === 'connecting' && delayed ? (
            <button type="button" className="login-button" onClick={() => window.location.reload()}>다시 시도</button>
          ) : null}
        </div>
      </div>
    </main>
  );
}
