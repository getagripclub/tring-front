import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const mobile = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, mobile));
const { expo } = JSON.parse(read('app.json'));

function checkPng(data, size, colorType) {
  assert.equal(data.toString('hex', 0, 8), '89504e470d0a1a0a');
  assert.equal(data.toString('ascii', 12, 16), 'IHDR');
  assert.equal(data.readUInt32BE(16), size);
  assert.equal(data.readUInt32BE(20), size);
  assert.equal(data[24], 8, '8-bit channels');
  assert.equal(data[25], colorType, 'PNG color type');
}

test('Expo와 Xcode가 같은 1024px RGB 앱 아이콘을 사용한다', () => {
  const catalog = 'ios/app/Images.xcassets/AppIcon.appiconset/';
  const { images } = JSON.parse(read(catalog + 'Contents.json'));
  const icon = images.find((item) => item.platform === 'ios' && item.size === '1024x1024' && !item.appearances);
  const png = read(expo.icon);
  checkPng(png, 1024, 2);
  assert.deepEqual(read(catalog + icon.filename), png);
});

test('Google Play 아이콘은 512px RGBA PNG이며 1MiB를 넘지 않는다', () => {
  const png = read('assets/google-play.png');
  checkPng(png, 512, 6);
  assert.ok(png.length <= 1024 * 1024);
});

test('Android 전경과 테마 아이콘은 투명도를 지원한다', () => {
  const { foregroundImage, monochromeImage } = expo.android.adaptiveIcon;
  checkPng(read(foregroundImage), 1024, 6);
  checkPng(read(monochromeImage), 432, 6);
  assert.deepEqual(read(monochromeImage), read('android/app/src/main/res/drawable-xxxhdpi/ic_launcher_monochrome.png'));
});

test('알림 원본은 96px RGBA이고 배경이 있는 문서용 미리보기와 분리한다', () => {
  checkPng(read('assets/notification-icon.png'), 96, 6);
  checkPng(read('assets/notification-preview.png'), 128, 6);
});

test('시작 이미지와 런처는 같은 대표색과 배율별 리소스를 사용한다', () => {
  const background = expo.android.adaptiveIcon.backgroundColor;
  const android = 'android/app/src/main/res/';
  const colors = read(android + 'values/colors.xml').toString();
  assert.equal(colors.match(/<color name="colorPrimary">([^<]+)<\/color>/)?.[1], background);
  for (const xml of ['drawable/splash_background', 'mipmap-anydpi-v26/ic_launcher', 'mipmap-anydpi-v26/ic_launcher_round']) {
    assert.match(read(android + xml + '.xml').toString(), /android:drawable="@color\/colorPrimary"/);
  }
  const storyboard = read('ios/app/SplashScreen.storyboard').toString();
  const channels = storyboard.match(/key="backgroundColor" red="([\d.]+)" green="([\d.]+)" blue="([\d.]+)"/);
  assert.ok(channels);
  assert.deepEqual(channels.slice(1).map((v) => Math.round(Number(v) * 255)), [...Buffer.from(background.slice(1), 'hex')]);
  checkPng(read('assets/splash-icon.png'), 1024, 6);
  for (const scale of [1, 2, 3]) {
    checkPng(read(`ios/app/Images.xcassets/SplashScreen.imageset/logo@${scale}x.png`), 112 * scale, 6);
  }
});
