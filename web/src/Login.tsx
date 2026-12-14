import { useEffect, useState } from 'react';

import { allowsSignIn, type AuthState, type Provider } from './auth';
import apple from './login-assets/apple.png';
import google from './login-assets/google.png';
import kakao from './login-assets/kakao.svg';
import naver from './login-assets/naver.png';
import './login.css';

const buttons = {
  google: { icon: google, label: 'Google로 로그인' },
  apple: { icon: apple, label: 'Apple로 로그인' },
  kakao: { icon: kakao, label: '카카오 로그인' },
  naver: { icon: naver, label: '네이버 로그인' },
};

function LoginArtwork() {
  return (
    <svg className="login-art" aria-hidden="true" viewBox="0 0 240 156" fill="none">
      <ellipse cx="120" cy="134" rx="65" ry="7" fill="#eee6fe" />
      <ellipse cx="120" cy="77" rx="111" ry="39" transform="rotate(-20 120 77)" stroke="#cebbf1" strokeDasharray="3 5" />
      <g transform="rotate(-7 120 80)">
        <rect x="67" y="32" width="112" height="100" rx="20" fill="#b39add" />
        <rect x="64" y="26" width="112" height="100" rx="20" fill="white" stroke="#7654b3" strokeWidth="3" />
        <path d="M64 57V46a20 20 0 0 1 20-20h72a20 20 0 0 1 20 20v11Z" fill="#7654b3" />
        <path d="M91 16v22m58-22v22" stroke="#412c68" strokeWidth="8" strokeLinecap="round" />
        <path d="M120 110C108 102 96 93 96 82c0-13 16-19 24-8 8-11 24-5 24 8 0 11-12 20-24 28Z" fill="#ee8796" />
      </g>
      <path d="M40 27Q41 40 54 41 41 42 40 55 39 42 26 41 39 40 40 27Z" fill="#eba057" />
      <path d="M198 93Q199 111 217 112 199 113 198 131 197 113 179 112 197 111 198 93Z" fill="#a586de" />
      <circle cx="199" cy="34" r="6" fill="#a586de" />
      <circle cx="47" cy="112" r="5" fill="#ee8796" />
    </svg>
  );
}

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
        <LoginArtwork />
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
