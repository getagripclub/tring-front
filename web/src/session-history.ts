// 세션 식별자는 앱이 로그인마다 새로 만든 값이다. 계정 정보와 토큰은 방문 기록에 넣지 않는다.
export function sessionEntry(history: History) {
  const sessionId = history.state?.tringSession;
  return sessionId ? { tringSession: sessionId } : {};
}

export function syncSessionHistory(history: History, sessionId?: string, reset = false, root = '/') {
  const previous = history.state?.tringSession;
  if (reset || (previous && previous !== sessionId)) {
    history.replaceState(sessionId ? { tringSession: sessionId } : null, '', root);
  } else if (sessionId && !previous) {
    history.replaceState({ ...history.state, tringSession: sessionId }, '');
  }
}
