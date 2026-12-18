const bundlePath = /^\/releases\/[a-f0-9]{40}\/(?:index\.html)?$/;

export function bundleAppPath(location: Pick<Location, 'pathname' | 'search'>): string | undefined {
  if (!bundlePath.test(location.pathname)) return;
  return new URLSearchParams(location.search).get('tab') === 'ddays' ? '/ddays' : '/';
}
