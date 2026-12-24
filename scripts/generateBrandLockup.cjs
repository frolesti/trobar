'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const sharp = createRequire(path.resolve(__dirname, '..', 'web-app', 'package.json'))('sharp');
const root = path.resolve(__dirname, '..');
const destination = path.join(root, 'assets', 'web', 'logos');

async function main() {
  for (const variant of ['grana', 'cream']) {
    const mascot = await sharp(path.join(destination, `mascot-ball-${variant}.png`))
      .trim().resize({ height: 630 }).png().toBuffer();
    const metadata = await sharp(mascot).metadata();
    const wordmark = fs.readFileSync(path.join(destination, `wordmark-${variant}.svg`), 'utf8');
    if (!wordmark.includes('Monofett') || /<text\b/.test(wordmark)) {
      throw new Error('The lockup requires the outlined Monofett wordmark.');
    }
    const paths = wordmark.match(/<g fill="[^"]+">([\s\S]*)<\/g>/)?.[0];
    if (!paths) throw new Error('Missing Monofett glyph paths.');
    const width = metadata.width / 3;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="320" viewBox="0 0 280 320" role="img" aria-label="troBar"><title>troBar — mascota i Monofett</title><image x="${(280 - width) / 2}" y="12" width="${width}" height="210" href="data:image/png;base64,${mascot.toString('base64')}"/><g transform="translate(15 222) scale(0.8928571429)">${paths}</g></svg>\n`;
    fs.writeFileSync(path.join(destination, `brand-lockup-${variant}.svg`), svg);
    await sharp(Buffer.from(svg)).resize(840, 960).png()
      .toFile(path.join(destination, `brand-lockup-${variant}.png`));
  }
  console.log('Generated transparent mascot + outlined Monofett lockups in cream and grana.');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
