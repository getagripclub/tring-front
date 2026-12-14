export const appMode = import.meta.env.VITE_TRING_MODE === 'app';
export const mockMode = import.meta.env.DEV && !import.meta.env.VITE_TRING_MODE;

// 앱에서 실제 API가 연결되기 전에는 정적 미리보기와 같은 범위로 동작한다.
export const dataEnabled = mockMode;
