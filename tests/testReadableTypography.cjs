const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const appRoot = path.join(root, 'app', 'src');
const sourceExtensions = new Set(['.ts', '.tsx', '.js', '.jsx', '.css', '.scss']);

function filesUnder(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) return filesUnder(file);
        return sourceExtensions.has(path.extname(file)) ? [file] : [];
    });
}

test('visible app text styles do not fall below 14px', () => {
    const files = [path.join(root, 'App.tsx'), ...filesUnder(appRoot)];
    const violations = [];
    const patterns = [
        /\bfontSize\s*:\s*(\d+(?:\.\d+)?)/g,
        /\bfont-size\s*:\s*(\d+(?:\.\d+)?)px\b/g,
    ];
    for (const file of files) {
        const source = fs.readFileSync(file, 'utf8');
        for (const pattern of patterns) {
            for (const match of source.matchAll(pattern)) {
                if (Number(match[1]) >= 14) continue;
                const line = source.slice(0, match.index).split(/\r?\n/).length;
                violations.push(`${path.relative(root, file).replace(/\\/g, '/')}:${line} (${match[1]}px)`);
            }
        }
    }
    assert.deepEqual(violations, [], `Small app text needs an explicit, reviewed exception:\n${violations.join('\n')}`);
});

test('app and web share the body, sports and logo families while web adds its editorial heading family', () => {
    const app = fs.readFileSync(path.join(root, 'App.tsx'), 'utf8');
    const theme = fs.readFileSync(path.join(appRoot, 'theme', 'editorialTheme.ts'), 'utf8');
    const legacy = fs.readFileSync(path.join(appRoot, 'screens', 'Map', 'MapScreen.styles.ts'), 'utf8');
    const web = fs.readFileSync(path.join(root, 'web-app', 'styles', 'globals.css'), 'utf8');
    const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    assert.doesNotMatch(`${app}\n${theme}\n${legacy}`, /\bLora\b/);
    assert.equal(packageJson.dependencies['@expo-google-fonts/lora'], undefined);
    assert.match(theme, /fontRegular:\s*'Barlow_400Regular'/);
    assert.match(theme, /fontSport:\s*'BarlowCondensed_700Bold'/);
    assert.match(theme, /fontDisplay:\s*'Monofett'/);
    const faces = Array.from(web.matchAll(/@font-face\s*\{[^}]*font-family:\s*'([^']+)'/gs), match => match[1]);
    assert.deepEqual([...new Set(faces)].sort(), ['Barlow', 'Barlow Condensed', 'Fraunces', 'Monofett']);
});
