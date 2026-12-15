import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bundleEntryUrl, fetchBundleVersion, readBundleVersion } from '../src/web-bundle.ts';
import { bundleAppPath } from '../../web/src/bundle-entry.ts';

const alpha = 'a'.repeat(40);
const beta = 'b'.repeat(40);
const origin = 'https://tring-preview.pages.dev';

test('new CDN manifest switches to a distinct same-origin WebView bundle', async () => {
  let version = alpha;
  let requests = 0;
  const send = async (url, options) => {
    requests++;
    assert.equal(url, `${origin}/version.json`);
    assert.equal(options.cache, 'no-store');
    assert.equal(options.redirect, 'error');
    return Response.json({ version });
  };
  const initial = await Promise.all([fetchBundleVersion(origin, send), fetchBundleVersion(origin, send)]);
  assert.deepEqual(initial, [alpha, alpha]);
  assert.equal(requests, 1);
  version = beta;
  const latest = await fetchBundleVersion(origin, send);
  assert.equal(latest, beta);
  assert.equal(requests, 2);
  const uri = new URL(bundleEntryUrl(origin, latest, 'ddays'));
  assert.equal(uri.origin, origin);
  assert.equal(uri.pathname, `/releases/${beta}/`);
  assert.equal(bundleAppPath(uri), '/ddays');
});

test('missing or invalid manifests fall back and arbitrary route URLs are not accepted', async () => {
  assert.equal(await fetchBundleVersion(origin, async () => new Response(null, { status: 404 })), undefined);
  assert.equal(await fetchBundleVersion(origin, async () => { throw new Error('offline'); }), undefined);
  assert.equal(readBundleVersion({ version: '//evil.test' }), undefined);
  assert.throws(() => bundleEntryUrl(origin, '../other', 'calendar'));
  assert.equal(bundleAppPath(new URL(`${origin}/releases/${alpha}/?tab=//evil.test`)), '/');
  assert.equal(bundleAppPath(new URL(`${origin}/ddays`)), undefined);
});
