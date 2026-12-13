type WebUrl = Pick<URL, 'href' | 'hostname' | 'origin' | 'password' | 'protocol' | 'username'>;

export function getWebUrl(
  value: string | undefined,
  Url: new (value: string) => WebUrl = URL,
  allowLoopbackHttp = false,
): WebUrl | undefined {
  if (!value) return;

  try {
    const url = new Url(value);
    if (url.username || url.password) return;

    const isLoopbackHttp = url.protocol === 'http:' &&
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1');

    if (url.protocol === 'https:' || (allowLoopbackHttp && isLoopbackHttp)) {
      return url;
    }
  } catch {
    return;
  }
}
