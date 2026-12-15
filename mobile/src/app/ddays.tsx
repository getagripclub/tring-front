import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';

import { WebTab } from '../WebTab';

export default function Ddays() {
  const focused = useIsFocused();
  const [visited, setVisited] = useState(false);

  // 로그인 전에는 두 번째 WebView를 열지 않고 첫 방문 이후에는 스크롤을 유지한다.
  useEffect(() => {
    if (focused) setVisited(true);
  }, [focused]);

  return focused || visited ? <WebTab tab="ddays" /> : null;
}
