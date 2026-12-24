const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const { PNG } = require('pngjs');
const palette = require('../brand/palette.json');
const config = require('../app.json');
const ink = Buffer.from(palette.cream.slice(1), 'hex');
const hash = data => crypto.createHash('sha256').update(data).digest('hex');

function inspectGif(buffer) {
  const data = Buffer.from(buffer);
  assert.match(data.toString('ascii', 0, 6), /^GIF8[79]a$/);
  let pos = 13, frames = 0, tables = 0;
  const durations = [];
  function colorTable(size) {
    tables++;
    for (let i = 0; i < size; i++) {
      assert.deepEqual(data.subarray(pos + i * 3, pos + i * 3 + 3), ink);
    }
    data.fill(0, pos, pos + size * 3);
    pos += size * 3;
  }
  function blocks() {
    while (true) {
      const length = data[pos++];
      if (!length) break;
      pos += length;
    }
  }
  if (data[10] & 128) colorTable(2 ** ((data[10] & 7) + 1));
  while (pos < data.length) {
    const marker = data[pos++];
    if (marker === 0x3b) break;
    if (marker === 0x21) {
      const label = data[pos++];
      if (label === 0xf9) durations.push(data.readUInt16LE(pos + 2) * 10);
      blocks();
    } else {
      assert.equal(marker, 0x2c);
      const packed = data[pos + 8];
      pos += 9;
      if (packed & 128) colorTable(2 ** ((packed & 7) + 1));
      pos++;
      blocks();
      frames++;
    }
  }
  assert.equal(pos, data.length);
  return { frames, tables, durations, normalizedHash: hash(data) };
}

function inspectPng(path, expectedAlphaHash, maxCompositeError = 0) {
  const image = PNG.sync.read(fs.readFileSync(require.resolve(path)));
  const alpha = Buffer.alloc(image.width * image.height);
  for (let i = 0, p = 0; i < image.data.length; i += 4, p++) {
    alpha[p] = image.data[i + 3];
    const error = Math.max(...[0, 1, 2].map(channel => Math.abs(image.data[i + channel] - ink[channel]) * alpha[p] / 255));
    if (error > maxCompositeError) {
      assert.fail(`${path}: unexpected ink at pixel ${p}`);
    }
  }
  assert.equal(hash(alpha), expectedAlphaHash);
}

test('all animated splash palettes match brand cream without changing frame data or timing', () => {
  const app = fs.readFileSync(require.resolve('../assets/app/gif/trobar.gif'));
  const web = fs.readFileSync(require.resolve('../public/gif/trobar.gif'));
  assert.deepEqual(web, app);
  const gif = inspectGif(app);
  assert.equal(gif.frames, 24);
  assert.equal(gif.tables, 1);
  assert.deepEqual(gif.durations, [120,100,120,100,120,100,120,100,120,120,100,120,100,120,100,120,100,120,120,100,120,100,120,120]);
  // Hash excludes palette bytes, but covers image data, timing, transparency and loop blocks.
  assert.equal(gif.normalizedHash, '9803e689dec42c959a757855ea73461199fb76e8b1dd93f53c27b5c0108b5ff7');
});

test('native head splash, fallback and wordmarks retain the brand cream', () => {
  inspectPng('../assets/app/img/logo/LOGO_blanc.png', '9df016df440b7801ef42fe27801cf5ee637272574132d08b5710c97961e8f25a');
  // Rasterization rounds partly transparent edge pixels; their composited error is at most 2/255.
  inspectPng('../assets/app/img/logo/mascot-head-cream.png', '9297056a64b8adb00f242239d7b3fe905569ce601a4f8eb01ea49d37d70fab7d', 2);
  inspectPng('../assets/app/img/logo/wordmark-circle-cream.png', '7e37ea369c16ce380b76098032310898321d945395e62b7cc506a6f69ef692ca', 2);
  inspectPng('../assets/web/logos/wordmark-cream.png', '32e05b6d2d946bea64d2618658f8db51dde8e9cf7329ccd2ed9216813274607d');
  const svg = fs.readFileSync(require.resolve('../public/brand/wordmark-cream.svg'), 'utf8');
  assert.match(svg, new RegExp(`fill="${palette.cream}"`, 'i'));
  assert.equal(svg, fs.readFileSync(require.resolve('../assets/web/logos/wordmark-cream.svg'), 'utf8'));
  const html = fs.readFileSync(require.resolve('../public/index.html'), 'utf8');
  assert.equal((html.match(/\/gif\/trobar\.gif\?ink=f4e6cc/g) || []).length, 2, 'preload and image must both bypass the old cached GIF');
  const splash = config.expo.plugins.find(p => Array.isArray(p) && p[0] === 'expo-splash-screen');
  assert.equal(splash[1].image, './assets/app/img/logo/LOGO_blanc.png');
  assert.equal(splash[1].ios.image, './assets/app/img/logo/mascot-head-cream.png');
  const pluginDir = path.join(path.dirname(require.resolve('expo-splash-screen/package.json')), 'plugin/build');
  const { getIosSplashConfig } = require(path.join(pluginDir, 'getIosSplashConfig'));
  const { getAndroidSplashConfig } = require(path.join(pluginDir, 'getAndroidSplashConfig'));
  assert.equal(getIosSplashConfig(splash[1]).image, splash[1].ios.image);
  assert.equal(getAndroidSplashConfig(splash[1]).image, splash[1].image);
  const whiteLogo = fs.readFileSync(require.resolve('../assets/web/logos/logo-white.png'));
  assert.equal(hash(whiteLogo), '63263ac6081f570e8501482949879e383cabe8224e7020565d4317c5eff82ee5');
});

test('registration success and native startup use the head-only asset', () => {
  const logo = fs.readFileSync(require.resolve('../assets/app/img/logo/logo-nav.jpg'));
  // This canonical asset is byte-identical to HEAD; this test does not recolor it.
  assert.equal(hash(logo), '1d0564f34642cdc16f923e6d65041723214e7175da02be9025c9fd8576aa6e3e');
  const report = fs.readFileSync(require.resolve('../app/src/screens/ReportBar/ReportBarScreen.tsx'), 'utf8');
  const startup = fs.readFileSync(require.resolve('../app/src/screens/Startup/StartupScreen.tsx'), 'utf8');
  const canonicalSource = "require('../../../../assets/app/img/logo/mascot-head-cream.png')";
  assert(report.includes(canonicalSource));
  assert(startup.includes(canonicalSource));
  assert.match(report, /<Image source=\{require\('[^']+mascot-head-cream\.png'\)\} accessibilityLabel="troBar" contentFit="contain"/);
});

test('iPhone and app icon variants contain the existing opaque head-only image', () => {
  const store = fs.readFileSync(require.resolve('../assets/app/img/logo/app-store-icon.png'));
  const icon = fs.readFileSync(require.resolve('../assets/app/img/logo/icon.png'));
  assert.equal(config.expo.ios.icon, './assets/app/img/logo/app-store-icon.png');
  assert.deepEqual(icon, store);
  assert.equal(hash(store), '6db9c8e7ecd68908aa310cb669e485f349dab9d465fb0f723cdbf9ee814b3348');
  const image = PNG.sync.read(store);
  assert.equal(image.width, 1024);
  assert.equal(image.height, 1024);
  for (let i = 3; i < image.data.length; i += 4) assert.equal(image.data[i], 255);
});
