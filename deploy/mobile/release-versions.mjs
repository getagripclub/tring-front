import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const iosProject = 'mobile/ios/app.xcodeproj/project.pbxproj';
const appPlist = 'mobile/ios/app/Info.plist';

function number(value, label, limit = Number.MAX_SAFE_INTEGER) {
  if (!/^[1-9][0-9]*$/.test(String(value)) || !Number.isSafeInteger(Number(value)) || Number(value) > limit) {
    throw new Error(label + ' must be a positive integer within its platform limit');
  }
  return Number(value);
}

export function readVersions(read, platform) {
  const { expo } = JSON.parse(read('mobile/app.json'));
  if (!['ios', 'android'].includes(platform)) throw new Error('Unknown release platform');
  if (platform === 'android') {
    return {
      android: number(expo.android.versionCode, 'Android versionCode', 2_100_000_000),
      androidPackage: expo.android.package,
    };
  }
  const ios = number(expo.ios.buildNumber, 'iOS buildNumber');
  const plist = read(appPlist);
  const expression = plist.match(/<key>CFBundleVersion<\/key>\s*<string>([^<]+)<\/string>/)?.[1];
  if (expression !== '$(CURRENT_PROJECT_VERSION)') {
    throw new Error('iOS app Info.plist must resolve CFBundleVersion from CURRENT_PROJECT_VERSION');
  }

  // Match the Release build settings for each of the app and widget targets, not Debug.
  const releaseBlocks = [...read(iosProject).matchAll(
    /\/\* Release \*\/ = \{\s+isa = XCBuildConfiguration;([\s\S]*?)\n\s*name = Release;\s*\};/g,
  )].map(match => match[1]);
  for (const bundle of [expo.ios.bundleIdentifier, expo.ios.bundleIdentifier + '.DdayWidget']) {
    const matches = releaseBlocks.filter(block =>
      block.match(/PRODUCT_BUNDLE_IDENTIFIER = "?([^";\s]+)"?;/)?.[1] === bundle);
    if (matches.length !== 1 ||
        number(matches[0].match(/CURRENT_PROJECT_VERSION = "?([0-9]+)"?;/)?.[1], bundle) !== ios) {
      throw new Error(bundle + ' Release CURRENT_PROJECT_VERSION must equal the Expo iOS buildNumber');
    }
  }
  return { ios };
}

export function selectReleases(before, after, platforms = ['ios', 'android']) {
  const result = { ios: false, android: false };
  for (const platform of platforms) {
    if (after[platform] < before[platform]) throw new Error(platform + ' build number decreased');
    result[platform] = after[platform] > before[platform];
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [before, after, platform] = process.argv.slice(2);
  if (![before, after].every(sha => /^[0-9a-f]{40}$/.test(sha ?? ''))) throw new Error('Expected two commit SHAs');
  const versions = sha => readVersions(path =>
    execFileSync('git', ['show', sha + ':' + path], { encoding: 'utf8' }), platform);
  const next = versions(after);
  const selected = selectReleases(versions(before), next, [platform]);
  if (platform === 'ios') {
    process.stdout.write('ios=' + selected.ios + '\n');
    process.exit(0);
  }
  const packageName = next.androidPackage;
  if (!/^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/.test(packageName)) {
    throw new Error('Invalid Android application ID');
  }
  process.stdout.write('android=' + selected.android + '\nandroid_number=' + next.android + '\nandroid_package=' + packageName + '\n');
}
