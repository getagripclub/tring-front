export const appMode = import.meta.env.VITE_TRING_MODE === 'app';
export const mockMode = import.meta.env.DEV && !import.meta.env.VITE_TRING_MODE;
export const dataEnabled = mockMode || appMode;
