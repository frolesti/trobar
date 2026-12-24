const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('Catalan pages disable the misplaced Barlow localized middle-dot glyph', () => {
  const document = read('web-app/pages/_document.tsx');
  const app = read('web-app/pages/_app.tsx');
  const css = read('web-app/styles/catalan.css');
  assert.match(document, /<Html lang="ca">/);
  const globalStyles = app.indexOf("import '../styles/globals.css'");
  assert.ok(globalStyles >= 0 && app.indexOf("import '../styles/catalan.css'") > globalStyles);
  assert.match(css, /html:lang\(ca\)\s+body\s*,\s*html:lang\(ca\)\s+:is\(button,\s*input,\s*select,\s*option,\s*textarea\)\s*\{[^}]*font-feature-settings:\s*["']locl["']\s+0/s);
  assert.match(read('web-app/components/Hero.tsx'), /col·laboratiu/);
});
