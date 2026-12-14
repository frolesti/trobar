const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(require.resolve('../app/src/screens/Map/MapScreen.tsx'), 'utf8');
const ast = ts.createSourceFile('MapScreen.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const declarations = {};
function visit(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
        declarations[node.name.text] = node.initializer.getText(ast);
    }
    ts.forEachChild(node, visit);
}
visit(ast);
const compile = code => ts.transpileModule(code, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;

test('one yellow action fits beside GPS and systemic toasts sit above it at every supported inset', () => {
    for (const width of [320, 375, 430, 768, 1024, 1440]) {
        for (const safeBottomInset of [8, 34, 48]) for (const signedIn of [false, true]) {
            const context = { width, safeBottomInset, user: signedIn ? { id: 'test' } : null };
            const keys = ['isDesktop', 'mobileFabBottom', 'mapControlsBottom', 'mapNoticeBottom', 'mapNoticeRight', 'mapNoticeLeft'];
            const layout = vm.runInNewContext(keys.map(key => `const ${key} = ${declarations[key]};`).join('\n')
                + '\n({mapControlsBottom, mapNoticeBottom, mapNoticeRight, mapNoticeLeft})', context);
            assert(layout.mapNoticeBottom >= layout.mapControlsBottom + 48 + 16);
            assert(width - layout.mapNoticeRight - layout.mapNoticeLeft >= 224);
            assert(width - layout.mapNoticeRight < width - 20 - 48);
            assert(layout.mapControlsBottom >= safeBottomInset || width > 768);
        }
    }
    assert.equal((source.match(/onPress=\{handleScanToggle\}/g) || []).length, 1);
    assert.doesNotMatch(source, /getMapIcon\('(search|hide)'\)/);
    assert.match(source, /<AlertBannerHost\s+active=\{isFocused\}\s+bottomOffset=\{mapNoticeBottom\}/);
    assert.match(source, /horizontalInsets=\{\{ left: mapNoticeLeft, right: mapNoticeLeft \}\}\s+fullWidth/);
});

test('scan results use the systemic bottom toast rather than a second locally rendered notice', () => {
    const calls = [];
    const notify = vm.runInNewContext(compile(`(${declarations.setScanMessage})`), {
        showAlert: value => calls.push(value),
    });
    notify(null);
    assert.equal(calls.length, 0);
    notify('28 locals sense registrar.');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].position, 'bottom');
    assert.equal(calls[0].message, '28 locals sense registrar.');
    assert.doesNotMatch(source, /message=\{scanMessage|message=\{matchNotice/);
});

test('discovery action searches, repeats, retries, hides and cancels without losing unrelated results', () => {
    const calls = [];
    const context = {
        isScanning: false, scanFailed: false, canRepeatScan: false, searchedRegions: [],
        handleManualScan: () => calls.push('search'), cancelManualScan: () => calls.push('cancel'),
        setScannedBars: value => calls.push(['bars', value]),
        setSearchedRegions: value => calls.push(['regions', value]), setScanMessage() {}, setScanFailed() {},
    };
    const act = vm.runInNewContext(compile(`(${declarations.handleScanToggle})`), context);
    act();
    assert.equal(calls.pop(), 'search');
    context.searchedRegions = [{}];
    context.canRepeatScan = true;
    act();
    assert.equal(calls.pop(), 'search');
    context.canRepeatScan = false;
    context.scanFailed = true;
    act();
    assert.equal(calls.pop(), 'search');
    context.scanFailed = false;
    act();
    assert.deepEqual(JSON.parse(JSON.stringify(calls)), [['bars', []], ['regions', []]]);
    calls.length = 0;
    context.isScanning = true;
    act();
    assert.deepEqual(calls, ['cancel']);
});

test('GPS remains the only circular app control and retains its accessible target', () => {
    const stylesSource = fs.readFileSync(require.resolve('../app/src/screens/Map/MapScreen.styles.ts'), 'utf8');
    const module = { exports: {} };
    vm.runInNewContext(compile(stylesSource), {
        module, exports: module.exports,
        require(name) {
            if (name === 'react-native') return { StyleSheet: { create: value => value }, Platform: { select: value => value.web } };
            if (name.includes('sketchTheme')) return { SKETCH_THEME: { colors: {} } };
            if (name.includes('editorialTheme')) return { EDITORIAL: {} };
            throw new Error(`Unexpected dependency ${name}`);
        },
    });
    const fab = module.exports.default.fabGps;
    assert.equal(fab.width, 48);
    assert.equal(fab.height, 48);
    assert.equal(source.split("source={getMapIcon('target')}").length - 1, 2, 'mobile and desktop GPS remain');
    assert.match(source, /testID="confirmed-bar-pin" source=\{getMapIcon\('registered'\)\}/);
    assert.match(source, /testID="discovered-bar-pin" source=\{getMapIcon\('discovered'\)\}/);
});
