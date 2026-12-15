import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './styles.css';
import { App } from './App';
import { bundleAppPath } from './bundle-entry';

const appPath = bundleAppPath(window.location);
if (appPath) window.history.replaceState(window.history.state, '', appPath);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
