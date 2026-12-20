import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/auth-config.mjs', import.meta.url));
const { expo } = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
const appEnv = {
  EXPO_PUBLIC_TRING_MODE: 'app',
  EXPO_PUBLIC_WEB_URL: 'https://web.example.test',
  EXPO_PUBLIC_API_URL: 'https://api.example.test/dday',
};
const iosSettings = {
  EXPO_PUBLIC_APPLE_IOS_ENABLED: 'true',
  TRING_GOOGLE_SCHEME: 'tring-google-disabled',
  TRING_KAKAO_SCHEME: 'tring-kakao-disabled',
  TRING_NAVER_SCHEME: 'tring-naver-disabled',
  TRING_ENTITLEMENTS: 'app/apple.entitlements',
  CODE_SIGN_ENTITLEMENTS: 'app/apple.entitlements',
  MARKETING_VERSION: expo.version,
  CURRENT_PROJECT_VERSION: expo.ios.buildNumber,
  PRODUCT_BUNDLE_IDENTIFIER: expo.ios.bundleIdentifier,
};

function check(platform, env) {
  return spawnSync(process.execPath, [script, '--check', platform], {
    env: { EXPO_NO_DOTENV: '1', ...env },
    encoding: 'utf8',
  });
}

function checkApi(apiUrl, statuses) {
  const mock = `
    const statuses = ${JSON.stringify(statuses)};
    globalThis.fetch = async (url, options) => {
      if (!url.startsWith('https://api.example.test/') || options.redirect !== 'manual') {
        throw new Error('Unexpected API request');
      }
      return new Response(null, { status: statuses[new URL(url).pathname] ?? 404 });
    };
  `;
  return spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(mock)}`, script, '--check-api'], {
    env: { EXPO_NO_DOTENV: '1', EXPO_PUBLIC_API_URL: apiUrl },
    encoding: 'utf8',
  });
}

test('accepts the release API when the prefixed health and anonymous user routes respond as expected', () => {
  const result = checkApi(appEnv.EXPO_PUBLIC_API_URL + '/', { '/dday/ping': 200, '/dday/users/me': 401 });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /\/ping: HTTP 200/);
  assert.match(result.stdout, /\/users\/me: HTTP 401/);
});

test('rejects HTTP URLs, redirects and a successful anonymous user response', () => {
  const insecure = checkApi('http://api.example.test/dday', {});
  assert.equal(insecure.status, 1);
  assert.match(insecure.stderr, /valid HTTPS base URL/);

  const result = checkApi(appEnv.EXPO_PUBLIC_API_URL, { '/dday/ping': 302, '/dday/users/me': 200 });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /\/ping: HTTP 302, expected 200/);
  assert.match(result.stderr, /\/users\/me: HTTP 200, expected 401/);
});

test('rejects missing app mode and insecure URLs without printing supplied values', () => {
  const address = 'http://fixture.example.test/dday';
  const result = check('android', { EXPO_PUBLIC_WEB_URL: address, EXPO_PUBLIC_API_URL: address });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /EXPO_PUBLIC_TRING_MODE, EXPO_PUBLIC_WEB_URL, EXPO_PUBLIC_API_URL/);
  assert.ok(!result.stderr.includes(address));
});

test('validates provider availability and the applied Android callback scheme', () => {
  const iosOnly = check('android', { ...appEnv, EXPO_PUBLIC_APPLE_IOS_ENABLED: 'true' });
  assert.equal(iosOnly.status, 1);
  assert.match(iosOnly.stderr, /OAuth provider/);

  const android = { ...appEnv, EXPO_PUBLIC_KAKAO_NATIVE_APP_KEY: 'fixtureKey' };
  const stale = check('android', { ...android, TRING_KAKAO_SCHEME: 'tring-kakao-disabled' });
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /Native OAuth settings: TRING_KAKAO_SCHEME/);
  assert.ok(!stale.stderr.includes('fixtureKey'));

  const result = check('android', { ...android, TRING_KAKAO_SCHEME: 'kakaofixtureKey' });
  assert.equal(result.status, 0, result.stderr);
});

test('validates the applied iOS entitlements and version against Expo', () => {
  const valid = { ...appEnv, ...iosSettings };
  const wrongEntitlements = check('ios', { ...valid, CODE_SIGN_ENTITLEMENTS: 'app/app.entitlements' });
  assert.equal(wrongEntitlements.status, 1);
  assert.match(wrongEntitlements.stderr, /Native OAuth settings: CODE_SIGN_ENTITLEMENTS/);

  const wrongVersion = check('ios', { ...valid, MARKETING_VERSION: '99.1.2' });
  assert.equal(wrongVersion.status, 1);
  assert.match(wrongVersion.stderr, /MARKETING_VERSION/);
  assert.ok(!wrongVersion.stderr.includes('99.1.2'));

  const result = check('ios', valid);
  assert.equal(result.status, 0, result.stderr);
});
