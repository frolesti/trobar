const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

function harness() {
    let status = 'loading', cleanup;
    const timers = new Map();
    const errors = [];
    const module = { exports: {} };
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../app/src/components/VenuePhotoGallery.tsx'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
    }).outputText, { exports: module.exports, console: { info: (...args) => errors.push(args) },
        setTimeout: callback => { timers.set(1, callback); return 1; }, clearTimeout: id => timers.delete(id),
        require(name) {
        if (name === 'react') return { ...React, useState: () => [status, value => { status = value; }],
            useEffect: effect => { cleanup?.(); cleanup = effect(); } };
        if (name === 'react-native') return Object.fromEntries(['ActivityIndicator', 'Image', 'ScrollView', 'Text', 'View'].map(type => [type, type]));
        if (name === '@expo/vector-icons') return { Feather: 'Feather' };
        if (name.endsWith('AppIcon')) return { __esModule: true, default: 'AppIcon' };
        if (name.includes('editorialTheme')) return { EDITORIAL: { granaDeep: '#7a0033', inkMuted: '#624b55', onBackground: '#fffaf3', onBackgroundMuted: '#F4E6CC' } };
        throw new Error(name);
    } });
    return { errors, timers, render: props => module.exports.default({ name: 'Local', height: 96, photoWidth: 152, photos: [], ...props }) };
}
const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];

for (const light of [false, true]) {
const surface = light ? 'light' : 'dark';
test(`${surface} gallery geometry is identical while loading, empty and after receiving photos`, () => {
    const ui = harness();
    for (const state of [{ loading: true }, {}, { photos: ['one'] }, { photos: ['one', 'two', 'three'] }]) {
        const props = { ...state, light };
        const tree = ui.render(props);
        assert.equal(tree.props.style.height, 96);
        if (state.photos?.length > 1) assert(!nodes(tree).some(node => node.type === 'Text'), 'no counter over the photos');
        assert.equal(ui.render({ ...props, height: 72 }).props.style.height, 72);
    }
    const loading = nodes(ui.render({ loading: true, light }));
    assert(loading.some(node => node.props.accessibilityLabel === 'Carregant fotos'));
    assert.equal(loading.find(node => node.type === 'ActivityIndicator').props.color, light ? '#7a0033' : '#fffaf3');
    const empty = nodes(ui.render({ light }));
    assert(empty.some(node => node.props.accessibilityLabel === 'Sense fotos disponibles'));
    const icon = empty.find(node => node.type === (light ? 'AppIcon' : 'Feather'));
    assert(icon);
    assert.equal(icon.props.color, light ? '#624b55' : '#F4E6CC');
    assert.equal(icon.props.strokeWidth, light ? 2 : undefined);
});

test(`${surface} single images fill the viewport, multiple photos scroll only horizontally`, () => {
    const ui = harness();
    const single = nodes(ui.render({ photos: ['one'], light })).find(node => node.type === 'ScrollView');
    assert.equal(single.props.scrollEnabled, false);
    assert.equal(single.props.children[0].props.style.width, '100%');
    const multiple = nodes(ui.render({ photos: ['one', 'two', 'three'], light })).find(node => node.type === 'ScrollView');
    assert.equal(multiple.props.horizontal, true);
    assert.equal(multiple.props.directionalLockEnabled, true);
    assert.equal(multiple.props.scrollEnabled, true);
    assert(multiple.props.children.every(tile => tile.props.style.width === 152 && tile.props.style.height === 96));
});

test(`${surface} failed photo requests are logged and show an explicit state without changing the tile size`, () => {
    const ui = harness();
    const photo = nodes(ui.render({ photos: ['broken'], light })).find(node => typeof node.type === 'function');
    const image = nodes(photo.type(photo.props)).find(node => node.type === 'Image');
    assert.equal(image.type, 'Image');
    image.props.onError({ nativeEvent: { error: 'network unavailable' } });
    assert.equal(ui.errors.length, 1);
    assert.equal(photo.type(photo.props).props.accessibilityLabel, 'Foto no disponible');
    const icon = nodes(photo.type(photo.props)).find(node => node.type === (light ? 'AppIcon' : 'Feather'));
    assert(icon);
    assert.equal(icon.props.strokeWidth, light ? 2 : undefined);
    assert.equal(ui.render({ photos: ['broken'], light }).props.style.height, 96);
    assert.equal(ui.timers.size, 0, 'an explicit failure must cancel the loading timeout');
});

test(`${surface} photos show progress until the image actually loads; stalled requests stop spinning`, () => {
    const ui = harness();
    const photo = nodes(ui.render({ photos: ['slow'], light })).find(node => typeof node.type === 'function');
    let rendered = photo.type(photo.props);
    assert(nodes(rendered).some(node => node.type === 'ActivityIndicator'));
    assert.equal(nodes(rendered).find(node => node.type === 'ActivityIndicator').props.color, light ? '#7a0033' : '#fffaf3');
    nodes(rendered).find(node => node.type === 'Image').props.onLoad();
    rendered = photo.type(photo.props);
    assert(!nodes(rendered).some(node => node.type === 'ActivityIndicator'));
    assert.equal(ui.timers.size, 0);
    const stalled = harness();
    const tile = nodes(stalled.render({ photos: ['stalled'], light })).find(node => typeof node.type === 'function');
    tile.type(tile.props);
    stalled.timers.get(1)();
    assert.equal(tile.type(tile.props).props.accessibilityLabel, 'Foto no disponible');
    assert.equal(stalled.errors.length, 1);
    assert.equal(stalled.timers.size, 0);
    assert(nodes(ui.render({ loading: true, light })).some(node => node.type === 'ActivityIndicator'));
});
}
