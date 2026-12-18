import assert from 'node:assert/strict';
import { test } from 'node:test';

import { getWebUrl } from '../src/web-url.ts';

const loopbackUrls = [
  ['http://localhost:4179/detail.html', 'http://localhost:4179'],
  ['http://127.0.0.1:4179/detail.html', 'http://127.0.0.1:4179'],
  ['http://127.1:4179/detail.html', 'http://127.0.0.1:4179'],
];

test('accepts credential-free HTTPS in both modes and preserves the target', () => {
  const input = 'https://TRING-WEB.example.test:443/detail.html?step=1#section';
  const href = 'https://tring-web.example.test/detail.html?step=1#section';

  assert.equal(getWebUrl(input)?.href, href);
  assert.equal(getWebUrl(input, URL, true)?.href, href);
});

test('permits normalized loopback HTTP only when explicitly enabled', () => {
  for (const [input, origin] of loopbackUrls) {
    assert.equal(getWebUrl(input), undefined, input);
    assert.equal(getWebUrl(input, URL, false), undefined, input);
    assert.equal(getWebUrl(input, URL, true)?.origin, origin, input);
  }
});

test('rejects HTTP destinations outside the configured loopback host set in both modes', () => {
  const otherHosts = [
    'http://localhost.example.test:4179/',
    'http://sub.localhost:4179/',
    'http://127.0.0.2:4179/',
    'http://10.0.2.2:4179/',
    'http://[::1]:4179/',
    'http://tring-web.example.test/',
  ];

  for (const input of otherHosts) {
    assert.equal(getWebUrl(input), undefined, input);
    assert.equal(getWebUrl(input, URL, true), undefined, input);
  }
});

test('rejects invalid input, credentials, and other schemes in both modes', () => {
  const invalidUrls = [
    undefined,
    '',
    '/detail.html',
    'https://',
    'https://tring-web.example.test:invalid/',
    'https://qa@tring-web.example.test/',
    'https://:fixture@tring-web.example.test/',
    'http://qa@localhost:4179/',
    'http://:fixture@127.0.0.1:4179/',
    'about:blank',
    'file:///tmp/tring-webview/index.html',
    'blob:https://tring-web.example.test/fixture',
  ];

  for (const input of invalidUrls) {
    assert.equal(getWebUrl(input), undefined, String(input));
    assert.equal(getWebUrl(input, URL, true), undefined, String(input));
  }
});
