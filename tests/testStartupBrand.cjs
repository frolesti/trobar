'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const screen = fs.readFileSync(path.join(root, 'app/src/screens/Startup/StartupScreen.tsx'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'app/src/screens/Startup/StartupScreen.styles.ts'), 'utf8');

test('startup keeps the web mark while native uses the circular brand variant', () => {
  assert.match(screen, /Platform\.OS === 'web'[\s\S]*logo-nav\.jpg[\s\S]*mascot-head-cream\.png/);
  assert.match(screen, /resizeMode=\{Platform\.OS === 'web' \? 'cover' : 'contain'\}/);
  assert.match(screen, /Platform\.OS === 'web'[\s\S]*wordmark-cream\.png[\s\S]*wordmark-circle-cream\.png/);
  assert.match(screen, /Platform\.OS !== 'web' && styles\.circularWordmark/);
  assert.match(screen, /accessibilityLabel="troBar"/);
  assert(fs.existsSync(path.join(root, 'assets/app/img/logo/wordmark-circle-cream.png')));
});

test('native startup wordmark fits around the circular image without changing the web dimensions', () => {
  assert.match(styles, /wordmark:\s*\{[^}]*width:\s*168[^}]*height:\s*60/s);
  assert.match(styles, /circularWordmark:\s*\{[^}]*width:\s*110[^}]*height:\s*59[^}]*marginTop:\s*-25/s);
});
