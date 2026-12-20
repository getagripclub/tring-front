import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { authConfig, authEnvironment, nativeSettings } from '../src/auth-config.ts';
import { getWebUrl } from '../src/web-url.ts';

const project = new URL('../', import.meta.url);
const require = createRequire(import.meta.url);
const expoCli = require.resolve('@expo/cli', { paths: [require.resolve('expo/package.json')] });
const { getOriginalEnv, loadProjectEnv } = createRequire(expoCli)('@expo/env');
const [command, platform] = process.argv.slice(2);
if (!['--release', '--check-api', '--check', undefined].includes(command)
  || (command === '--check' && !['ios', 'android'].includes(platform))) {
  console.error('Usage: node scripts/auth-config.mjs [--release | --check-api | --check ios | --check android]');
  process.exit(1);
}

// Match Expo's environment loading in export:embed and the development commands.
process.env = getOriginalEnv();
loadProjectEnv(fileURLToPath(project), { mode: command ? 'production' : 'development', silent: true });

const env = authEnvironment();
if (command === '--check-api') {
  const { apiUrl } = authConfig({ ...env, mode: 'app' }, 'ios');
  if (!apiUrl) {
    console.error('error: Set EXPO_PUBLIC_API_URL to a valid HTTPS base URL.');
    process.exit(1);
  }

  for (const [path, expected] of [['/ping', 200], ['/users/me', 401]]) {
    try {
      const response = await fetch(`${apiUrl}${path}`, {
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
      await response.body?.cancel();
      if (response.status === expected) {
        console.log(`${path}: HTTP ${response.status}`);
      } else {
        console.error(`${path}: HTTP ${response.status}, expected ${expected}.`);
        process.exitCode = 1;
      }
    } catch {
      console.error(`${path}: Could not reach the API over HTTPS.`);
      process.exitCode = 1;
    }
  }
  process.exit(process.exitCode ?? 0);
}

const settings = nativeSettings(env);
if (command !== '--check') {
  writeFileSync(new URL('.env.native', project), Object.entries(settings).map(([name, value]) => `${name}=${value}\n`).join(''));
  process.exit(0);
}

const errors = [];
const webUrl = process.env.EXPO_PUBLIC_WEB_URL;
const { apiUrl, enabled } = authConfig({ ...env, mode: 'app' }, platform);
if (env.mode !== 'app') errors.push('EXPO_PUBLIC_TRING_MODE');
if (!webUrl || !/^https:\/\/[^/]/i.test(webUrl) || /[\\\s]/.test(webUrl) || !getWebUrl(webUrl)) {
  errors.push('EXPO_PUBLIC_WEB_URL');
}
if (!apiUrl) errors.push('EXPO_PUBLIC_API_URL');
if (apiUrl && enabled.length === 0) errors.push('OAuth provider');
if (/^(1|true|on|yes)$/i.test(process.env.EXPO_NO_CLIENT_ENV_VARS ?? '')) {
  errors.push('EXPO_NO_CLIENT_ENV_VARS');
}
if (errors.length > 0) {
  console.error(`error: Release configuration: ${errors.join(', ')}`);
  process.exit(1);
}

const buildSettings = platform === 'ios'
  ? { ...settings, CODE_SIGN_ENTITLEMENTS: settings.TRING_ENTITLEMENTS }
  : { TRING_KAKAO_SCHEME: settings.TRING_KAKAO_SCHEME };
const staleSettings = Object.entries(buildSettings)
  .filter(([name, value]) => process.env[name] !== value)
  .map(([name]) => name);
if (staleSettings.length > 0) {
  console.error(`error: Native OAuth settings: ${staleSettings.join(', ')}. Run pnpm --filter tring-mobile auth:configure --release and rebuild.`);
  process.exit(1);
}

if (platform === 'ios') {
  const { expo } = JSON.parse(readFileSync(new URL('app.json', project), 'utf8'));
  const iosSettings = {
    MARKETING_VERSION: expo.version,
    CURRENT_PROJECT_VERSION: expo.ios.buildNumber,
    PRODUCT_BUNDLE_IDENTIFIER: expo.ios.bundleIdentifier,
  };
  const mismatches = Object.entries(iosSettings)
    .filter(([name, value]) => process.env[name] !== value)
    .map(([name]) => name);
  if (mismatches.length > 0) {
    console.error(`error: Xcode settings must match mobile/app.json: ${mismatches.join(', ')}`);
    process.exit(1);
  }
}
