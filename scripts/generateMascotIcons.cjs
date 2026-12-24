const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
const sharp = createRequire(path.join(root, 'web-app', 'package.json'))('sharp');
const logos = path.join(root, 'assets', 'web', 'logos');

// Trace of the cap, ear and face in mascot-ball-cream.png, closing the jaw above the collar.
function render(size, round = false) {
    const small = size <= 48;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048" viewBox="62 -40 560 560">
      ${round ? '<circle cx="342" cy="240" r="280" fill="#7a0033"/>' : '<rect x="62" y="-40" width="560" height="560" fill="#7a0033"/>'}
      <g fill="none" stroke="#f4e6cc" stroke-linejoin="round" stroke-linecap="round" stroke-width="${small ? 28 : 15}">
        <path d="M158 232 C147 104 207 49 311 49 Q414 47 451 86 Q466 109 482 183"/>
        <path d="M158 232 Q301 90 482 183 C511 206 584 231 570 249 C561 265 503 245 432 245 Q362 243 284 264 Q262 270 232 256 L179 236"/>
        <path d="M198 284 C186 180 83 259 120 318 Q139 352 189 325 C220 306 224 380 265 411 C320 456 435 442 470 384 Q498 336 498 254"/>
        ${small ? '' : '<path stroke-width="6" d="M148 263 C168 240 192 299 154 303 C132 303 142 274 164 291"/>'}
      </g>
      <g fill="#f4e6cc">
        <ellipse cx="318" cy="312" rx="${small ? 26 : 22}" ry="34"/>
        <ellipse cx="453" cy="314" rx="${small ? 26 : 21}" ry="35"/>
        ${small ? '' : '<path d="M264 310 C267 272 335 256 339 306 Q320 255 264 310 M408 310 C412 276 468 244 473 307 Q456 247 408 310 M384 306 L403 352 L386 377 L392 350Z"/>'}
      </g>
    </svg>`;
    const image = sharp(Buffer.from(svg)).resize(size);
    return (round ? image : image.removeAlpha()).png().toBuffer();
}

async function generate() {
    const sizes = [16, 32, 48];
    const images = await Promise.all(sizes.map(size => render(size, true)));
    const header = Buffer.alloc(6 + 16 * sizes.length);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(sizes.length, 4);
    let offset = header.length;
    images.forEach((image, i) => {
        const entry = 6 + 16 * i;
        header[entry] = header[entry + 1] = sizes[i];
        header.writeUInt16LE(1, entry + 4);
        header.writeUInt16LE(32, entry + 6);
        header.writeUInt32LE(image.length, entry + 8);
        header.writeUInt32LE(offset, entry + 12);
        offset += image.length;
    });
    fs.writeFileSync(path.join(logos, 'favicon.ico'), Buffer.concat([header, ...images]));
    fs.writeFileSync(path.join(logos, 'favicon-32.png'), images[1]);
    fs.writeFileSync(path.join(logos, 'apple-touch-icon.png'), await render(180));
    fs.writeFileSync(path.join(root, 'assets', 'app', 'img', 'logo', 'app-store-icon.png'), await render(1024));
}

generate().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
