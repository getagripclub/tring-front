import { URL } from 'react-native-url-polyfill';

import { getNativeLinkRedirect } from '../bridge';

export function redirectSystemPath({ path }: { path: string }): string {
  return getNativeLinkRedirect(path, URL);
}
