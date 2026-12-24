'use strict';

// Reposition the existing outlined Monofett glyphs on a circle; no font substitution.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const root = path.resolve(__dirname, '..');
function circularWordmark(file) {
  const source = fs.readFileSync(path.join(root, 'assets/web/logos', file), 'utf8');
  let count = 0;
  const glyphs = source.replace(
    /translate\([\d.]+ [\d.]+\) rotate\(-?[\d.]+\)/g,
    () => {
      const degrees = -48 + count++ * 19.2;
      const radians = degrees * Math.PI / 180;
      return `translate(${(140 + 140 * Math.sin(radians)).toFixed(3)} ${(140 * Math.cos(radians)).toFixed(3)}) rotate(${(-degrees).toFixed(3)})`;
    },
  );
  if (count !== 6) throw new Error(`Expected six outlined brand glyphs in ${file}.`);
  return glyphs.replace('width="280" height="100" viewBox="0 0 280 100"', 'width="280" height="150" viewBox="0 0 280 150"');
}

const cream = circularWordmark('wordmark-cream.svg');
const grana = circularWordmark('wordmark-grana.svg');
fs.writeFileSync(path.join(root, 'assets/web/logos/wordmark-circle-cream.svg'), cream);
fs.writeFileSync(path.join(root, 'assets/web/logos/wordmark-circle-grana.svg'), grana);
sharp(Buffer.from(cream)).resize(840, 450).png()
  .toFile(path.join(root, 'assets/app/img/logo/wordmark-circle-cream.png'))
  .catch(error => { console.error(error); process.exitCode = 1; });
