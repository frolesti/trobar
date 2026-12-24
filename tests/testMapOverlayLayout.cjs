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

test('one grana action fits beside GPS and systemic toasts sit above it at every supported inset', () => {
    for (const width of [320, 375, 430, 768, 1024, 1440]) {
        for (const safeBottomInset of [8, 34, 48]) for (const signedIn of [false, true]) for (const discoveryButtonHeight of [48, 64, 80]) {
            const context = { width, safeBottomInset, discoveryButtonHeight, insets: { left: 0, right: 0 }, user: signedIn ? { id: 'test' } : null };
            const keys = ['isDesktop', 'mobileFabBottom', 'mapControlsBottom', 'mapNoticeBottom', 'mapNoticeRight', 'mapNoticeLeft'];
            const layout = vm.runInNewContext(keys.map(key => `const ${key} = ${declarations[key]};`).join('\n')
                + '\n({mapControlsBottom, mapNoticeBottom, mapNoticeRight, mapNoticeLeft})', context);
            assert(layout.mapNoticeBottom >= layout.mapControlsBottom + discoveryButtonHeight + 16);
            assert(width - layout.mapNoticeRight - layout.mapNoticeLeft >= 224);
            assert(width - layout.mapNoticeRight < width - 20 - 48);
            assert(layout.mapControlsBottom >= safeBottomInset || width > 768);
        }
    }
    assert.equal((source.match(/onPress=\{handleScanToggle\}/g) || []).length, 1);
    assert.doesNotMatch(source, /getMapIcon\('(search|hide)'\)/);
    assert.match(source, /<AlertBannerHost\s+active=\{isFocused\}\s+bottomOffset=\{mapNoticeBottom\}/);
    assert.match(source, /horizontalInsets=\{\{ left: mapNoticeLeft, right: isDesktop \? 16 : insets\.right \+ 16 \}\}\s+fullWidth/);
    assert.match(source, /collapsedLeft=\{mapNoticeLeft\}/);
    assert.match(source, /collapsedWidth=\{isDesktop \? 368 : width - mapNoticeLeft - insets\.right - 16\}/);
    assert.match(source, /const availableBottom = height - mobileFabBottom - 48 - 16/);
    for (const insets of [{ left: 44, right: 0 }, { left: 0, right: 44 }, { left: 20, right: 20 }]) {
        const layout = vm.runInNewContext(
            `const isDesktop = false; const mapNoticeLeft = ${declarations.mapNoticeLeft}; const mapNoticeRight = ${declarations.mapNoticeRight}; ({mapNoticeLeft, mapNoticeRight})`,
            { insets },
        );
        assert.equal(layout.mapNoticeLeft, insets.left + 16);
        assert.equal(layout.mapNoticeRight, insets.right + 80);
    }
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
        scanAreaAllowed: true, isScanning: false, scanFailed: false, canRepeatScan: false, searchedRegions: [],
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
    context.scanAreaAllowed = false;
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

test('floating map controls keep 16px insets, paper surfaces and grana actions', () => {
    const stylesSource = fs.readFileSync(require.resolve('../app/src/screens/Map/MapScreen.styles.ts'), 'utf8');
    const module = { exports: {} };
    const grana = '#A50044';
    const paper = '#FFFAF3';
    vm.runInNewContext(compile(stylesSource), {
        module, exports: module.exports,
        require(name) {
            if (name === 'react-native') return {
                StyleSheet: { create: value => value },
                Platform: { select: value => value.web || value.default },
            };
            if (name.includes('sketchTheme')) return { SKETCH_THEME: { colors: { bg: paper, text: '#29121C', primary: grana } } };
            if (name.includes('editorialTheme')) return { EDITORIAL: { paper, brandCream: '#F4E6CC', grana, granaDeep: '#7A0033', hairline: '#DDCCD2', hairlineStrong: '#B9A6AE', ink: '#29121C', inkMuted: '#624B55' } };
            throw new Error(`Unexpected dependency ${name}`);
        },
    });
    const styles = module.exports.default;
    assert.deepEqual(
        [styles.topBarContainer.top, styles.topBarContainer.left, styles.topBarContainer.right],
        [16, 16, 16],
    );
    assert.equal(styles.fabGps.right, 16);
    assert.equal(styles.fabSettings.right, 16);
    assert.equal(styles.filterResults.marginHorizontal, 16);
    assert.equal(styles.settingsOverlay.padding, 16);
    for (const key of ['searchBar', 'avatarButton', 'headerIconButton', 'fabGps', 'fabSettings', 'filterChip']) {
        assert.equal(styles[key].backgroundColor, '#F4E6CC', `${key} uses the website beige`);
    }
    for (const key of ['webGuestFilterPanel']) {
        assert.equal(styles[key].backgroundColor, paper, `${key} remains a paper control surface`);
    }
    for (const key of ['filterChipActive', 'filterResults']) {
        assert.equal(styles[key].backgroundColor, '#7A0033', `${key} uses the shared map accent`);
    }
    for (const key of ['webGuestFilterButton']) {
        assert.equal(styles[key].backgroundColor, grana, `${key} remains a brand-grana action`);
    }
});
