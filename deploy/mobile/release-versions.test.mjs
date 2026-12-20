import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { readVersions, selectReleases } from './release-versions.mjs';

test('current Xcode Release app and widget agree with Expo', () => {
  assert.ok(readVersions(path => readFileSync(path, 'utf8'), 'ios').ios >= 1);
});
test('no change, each platform by itself, or both', () => {
  const before = { ios: 1, android: 2 };
  assert.deepEqual(selectReleases(before, before), { ios: false, android: false });
  assert.deepEqual(selectReleases(before, { ios: 2, android: 2 }), { ios: true, android: false });
  assert.deepEqual(selectReleases(before, { ios: 1, android: 3 }), { ios: false, android: true });
  assert.deepEqual(selectReleases(before, { ios: 3, android: 5 }), { ios: true, android: true });
});
test('build-number rollback cannot deploy either platform', () => {
  assert.throws(() => selectReleases({ ios: 2, android: 1 }, { ios: 1, android: 2 }), /decreased/);
  assert.throws(() => selectReleases({ ios: 1, android: 2 }, { ios: 2, android: 1 }), /decreased/);
});
test('Expo-only iOS bump cannot silently deploy the old CFBundleVersion', () => {
  assert.throws(() => readVersions(path => {
    const text = readFileSync(path, 'utf8');
    if (path !== 'mobile/app.json') return text;
    const config = JSON.parse(text);
    config.expo.ios.buildNumber = String(Number(config.expo.ios.buildNumber) + 1);
    return JSON.stringify(config);
  }, 'ios'), /CURRENT_PROJECT_VERSION must equal/);
});

test('Android decision never reads iOS project or iOS build number', () => {
  const got = readVersions(path => {
    assert.equal(path, 'mobile/app.json');
    return JSON.stringify({ expo: { ios: null, android: { versionCode: 43, package: 'club.example.tring' } } });
  }, 'android');
  assert.deepEqual(selectReleases({ android: 42 }, got, ['android']), { ios: false, android: true });
});
test('iOS decision ignores the Android configuration', () => {
  const got = readVersions(path => {
    const text = readFileSync(path, 'utf8');
    if (path !== 'mobile/app.json') return text;
    const config = JSON.parse(text);
    config.expo.android = null;
    return JSON.stringify(config);
  }, 'ios');
  assert.ok(got.ios >= 1);
});
