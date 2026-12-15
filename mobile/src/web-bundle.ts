const commitPattern = /^[a-f0-9]{40}$/;
const manifestTimeoutMs = 2500;

export function readBundleVersion(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || !('version' in value)) return;
  return typeof value.version === 'string' && commitPattern.test(value.version) ? value.version : undefined;
}

export function bundleEntryUrl(origin: string, version: string, tab: 'calendar' | 'ddays'): string {
  if (!commitPattern.test(version)) throw new Error('Invalid web bundle version');
  return `${origin}/releases/${version}/${tab === 'ddays' ? '?tab=ddays' : ''}`;
}

const pending = new Map<string, Promise<string | undefined>>();

export function fetchBundleVersion(origin: string, send: typeof fetch = fetch): Promise<string | undefined> {
  const existing = pending.get(origin);
  if (existing) return existing;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), manifestTimeoutMs);
  const request = (async () => {
    try {
      const response = await send(`${origin}/version.json`, {
        signal: controller.signal,
        cache: 'no-store',
        redirect: 'error',
        headers: { Accept: 'application/json' },
      });
      if (response.ok) return readBundleVersion(await response.json());
    } catch {
      // Hosts without version manifests and offline starts keep the ordinary web URL.
    }
  })().finally(() => {
    clearTimeout(timer);
    pending.delete(origin);
  });
  pending.set(origin, request);
  return request;
}
