const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('pngjs');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('effective red pin bodies use grana shades and the verified crest retains its colors', () => {
    const sources = read('app/src/utils/mapIcons.ts');
    assert.match(sources, /registered: require\('\.\.\/\.\.\/\.\.\/assets\/app\/img\/map-icons\/map-pin-registered-3d\.png'\)/);
    assert.match(sources, /premium: require\('\.\.\/\.\.\/\.\.\/assets\/app\/img\/map-icons\/map-pin-premium-grana-3d\.png'\)/);
    assert.match(sources, /discovered: require\('\.\.\/\.\.\/\.\.\/assets\/app\/img\/map-icons\/map-pin-unregistered-white-3d\.png'\)/);
    for (const file of ['map-pin-registered-3d.png', 'map-pin-premium-grana-3d.png']) {
        const png = PNG.sync.read(fs.readFileSync(path.join(root, 'assets/app/img/map-icons', file)));
        const pixel = (x, y) => Array.from(png.data.subarray((y * png.width + x) * 4, (y * png.width + x) * 4 + 4));
        assert.equal(png.width, 400);
        assert.equal(png.height, 400);
        for (const [x, y] of [[150, 130], [200, 230], [200, 275]]) {
            const [r, g, b, a] = pixel(x, y);
            assert.equal(a, 255);
            assert.equal(g, 0);
            assert(Math.abs(b / r - 51 / 122) < 0.02, `${file} (${x},${y}) should shade the grana background`);
        }
        if (file.includes('premium')) assert.deepEqual(pixel(280, 80), [223, 40, 48, 255], 'the crest red is not recolored');
    }
});

test('active map icon is larger without underlining its label or changing recentering', () => {
    const map = read('app/src/screens/Map/MapScreen.tsx');
    const start = map.indexOf('accessibilityLabel="Mapa, centrar a la meva ubicació"');
    const end = map.indexOf('</TouchableOpacity>', start);
    const control = map.slice(start, end);
    assert(start > 0 && end > start);
    assert.match(map.slice(start - 300, start), /onPress=\{centerMapToGPS\}/);
    assert.match(control, /accessibilityState=\{\{ selected: true, disabled: isScanning \}\}/);
    assert.match(control, /<AppIcon name="map-pin" size=\{30\} strokeWidth=\{2\}/);
    assert(!control.includes('textDecorationLine'));
    const owner = read('app/src/components/OwnerBottomNav.tsx');
    assert.match(owner, /tab\.key === 'map' && active === 'map' \? 28 : 23/);
    assert.match(owner, /accessibilityState=\{\{ selected: active === tab\.key \}\}/);
});
