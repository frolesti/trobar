const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const read = file => fs.readFileSync(require.resolve(`../${file}`), 'utf8');
function load(source, require) {
    const module = { exports: {} };
    vm.runInNewContext(ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
    }).outputText, { module, exports: module.exports, require });
    return module.exports;
}
const svgModule = load(read('app/src/theme/mapControlIcons.ts'));
const decodeSvg = uri => {
    assert.match(uri, /^data:image\/svg\+xml;base64,/);
    const base64 = uri.split(',')[1];
    const text = Buffer.from(base64, 'base64').toString('ascii');
    assert.equal(Buffer.from(text, 'ascii').toString('base64'), base64, 'portable encoding matches native-compatible base64 including padding');
    return text;
};
test('all map centre-line icons retain at least two design units at every used size', () => {
    for (const name of Object.keys(svgModule.MAP_CONTROL_SHAPES)) for (const size of [14, 16, 18, 20, 22, 24, 26, 30, 32]) {
        const svg = decodeSvg(svgModule.mapControlSvg(name, size, '#7A0033', 1));
        const stroke = Number(svg.match(/stroke-width="([^"]+)"/)[1]);
        const viewBox = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
        assert(Math.abs(stroke * size / viewBox[2] - 2) < 1e-10, `${name}, ${size}`);
        assert.match(svg, /stroke="#7A0033"/);
    }
    assert.equal(svgModule.mapControlSvg('google', 20, '#7A0033', 2), undefined, 'logos never use stroke geometry');
    const up = decodeSvg(svgModule.mapControlSvg('thumb-up', 20, '#7A0033', 2));
    const outline = decodeSvg(svgModule.mapControlSvg('thumbs-up', 20, '#7A0033', 2));
    assert.match(up, /fill="#7A0033"/);
    assert.match(outline, /fill="none"/, 'selection differs by shape, not just color');
});

test('every configured map amenity has explicit adjustable geometry', () => {
    const { AMENITY_OPTIONS } = load(read('app/src/data/amenities.ts'));
    const aliases = { television: 'tv', 'trophy-outline': 'award' };
    for (const option of AMENITY_OPTIONS) assert(svgModule.mapControlSvg(aliases[option.icon] || option.icon, 16, '#624B55', 2), option.icon);
});

test('opt-in AppIcon uses fixed-size SVGs and a scalable first-line box; ordinary glyphs and logos remain unchanged', () => {
    const Feather = Object.assign(() => null, { glyphMap: { clock: 1 } });
    const Icon = load(read('app/src/components/AppIcon.tsx'), name => {
        if (name === 'react') return React;
        if (name === 'react-native') return { Image: 'Image', Text: 'Text', View: 'View' };
        if (name === 'expo-image') return { Image: 'VectorImage' };
        if (name === '@expo/vector-icons') return { Feather, MaterialCommunityIcons: Feather };
        if (name.includes('mapControlIcons')) return svgModule;
        if (name.includes('iconSources')) return { ICON_SOURCES: { google: 'google-logo' } };
        return { EDITORIAL: { ink: '#29121C', fontRegular: 'Barlow_400Regular' } };
    }).default;
    assert.equal(Icon({ name: 'clock' }).type, Feather);
    assert.equal(Icon({ name: 'google', strokeWidth: 2 }).type, 'Image');
    const rowIcon = Icon({ name: 'clock', size: 14, strokeWidth: 2, inlineLineHeight: 20 });
    const sizer = rowIcon.props.children[0];
    assert.equal(sizer.props.style.lineHeight, 20);
    assert.equal(sizer.props.allowFontScaling, undefined, 'do not disable scaling');
    assert.equal(sizer.props.accessible, false);
    assert.equal(rowIcon.props['aria-hidden'], true);
    const svg = rowIcon.props.children[1].props.children;
    assert.equal(svg.type, 'VectorImage');
    assert.equal(svg.props.style[0].width, 14);
    assert.equal(svg.props.style[0].height, 14);
    assert.equal(svg.props.transition, 0);
});

test('functional map outlines are 2 while decorative separators and surfaces retain their existing rules', () => {
    const styles = load(read('app/src/screens/Map/MapScreen.styles.ts'), name => name === 'react-native'
        ? { StyleSheet: { create: x => x, absoluteFill: {} }, Platform: { select: x => x.web } }
        : name.includes('sketchTheme') ? { SKETCH_THEME: { colors: {} } } : { EDITORIAL: {} }).default;
    for (const key of ['searchBar', 'filterChip', 'fabGps', 'fabSettings', 'avatarButton', 'headerIconButton', 'webSelectContainer', 'settingsActionPrimary', 'settingsActionSecondary']) {
        assert.equal(styles[key].borderWidth, 2, key);
    }
    assert.equal(styles.desktopSidebar.borderRightWidth, 1);
    assert.equal(styles.bottomSheet.borderTopWidth, 1);
    assert.equal(styles.topBarContainer.left, 16);
    assert.equal(styles.topBarContainer.right, 16);
});

test('map links keep continuous text and underline, with web thickness and scalable offset', () => {
    const source = read('app/src/components/BarCommunityVotes.tsx');
    assert.match(source, /textDecorationThickness: 2/);
    assert.match(source, /textUnderlineOffset: '0\.3em'/);
    assert.match(source, /textDecorationLine: 'underline'/);
    assert.match(source, /textDecorationSkipInk: 'auto'/);
    assert.match(source, /Informa d’un problema<\/Text>/);
    assert.match(source, /textUnderlineOffset: '0\.4em'/);
    assert.match(source, /paddingBottom: 4, borderBottomWidth: 2/);
    assert.doesNotMatch(source, /allowFontScaling=\{false\}/);
    assert.match(source, /activeOpacity=\{mapCard \? 0\.8 : undefined\}/);
    assert.match(read('app/src/components/BarCard.tsx'), /activeOpacity=\{0\.8\}/);
});
