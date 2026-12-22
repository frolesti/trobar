const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const brand = require('../app/src/theme/brandColors.json');
const theme = {
    granaDeep: brand.background, ink: '#202631', inkMuted: '#66707D',
    onBackground: '#FFFFFF', controlOnBackground: 'rgba(255,255,255,0.65)',
    danger: '#db0030',
};
const flatten = styles => Object.assign({}, ...[styles].flat(Infinity).filter(Boolean));
function harness(file, platform = 'web') {
    let cursor = 0;
    const state = [];
    const hooks = { ...React, useId: () => 'fixture', useRef(initial) {
        const index = cursor++;
        if (!(index in state)) state[index] = { current: initial };
        return state[index];
    }, useState(initial) {
        const index = cursor++;
        if (!(index in state)) state[index] = initial;
        return [state[index], value => { state[index] = value; }];
    } };
    const module = { exports: {} };
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve(`../app/src/components/${file}.tsx`), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
    }).outputText, { module, exports: module.exports, require(name) {
        if (name === 'react') return hooks;
        if (name === 'react-native') return {
            View: 'View', TextInput: 'TextInput', TouchableOpacity: 'TouchableOpacity',
            Switch: 'Switch',
            Platform: { OS: platform }, StyleSheet: { create: value => value, flatten },
        };
        if (name.endsWith('editorialTheme')) return { EDITORIAL: theme };
        if (name.endsWith('AppText')) return { __esModule: true, default: 'Text' };
        if (name.endsWith('AppAction')) return { __esModule: true, default: 'Action' };
        throw Error(name);
    } });
    return (props, ref) => { cursor = 0; const Component = module.exports.default; return Component.render ? Component.render(props, ref) : Component(props); };
}
test('shared actions retain semantics, refs, handlers, state and platform-sized targets', () => {
    for (const platform of ['web', 'ios', 'android']) {
        const render = harness('AppAction', platform);
        const ref = { current: null };
        let presses = 0, focus = 0, blur = 0;
        const props = { onPress: () => presses++, onFocus: () => focus++, onBlur: () => blur++,
            accessibilityRole: 'radio', accessibilityState: { checked: true, busy: true },
            style: { width: 28, height: 28, backgroundColor: '#FFF' } };
        let node = render(props, ref);
        assert.equal(node.props.ref, ref);
        assert.equal(node.props.accessibilityRole, 'radio');
        assert.equal(node.props.accessibilityState.checked, true);
        assert.equal(node.props.accessibilityState.busy, true);
        assert.equal(flatten(node.props.style).minHeight, platform === 'android' ? 48 : 44);
        assert.equal(flatten(node.props.style).minWidth, platform === 'android' ? 48 : 44);
        node.props.onFocus({});
        node = render(props, ref);
        if (platform === 'web') assert.equal(flatten(node.props.style).outlineWidth, 2);
        node.props.onPress();
        node.props.onBlur({});
        assert.equal(presses, 1); assert.equal(focus, 1); assert.equal(blur, 1);
        assert.equal(render({ ...props, disabled: true }).props.accessibilityState.disabled, true);
        assert.equal(render({ onPress() {} }).props.accessibilityRole, 'button');
        assert.equal(render({}).props.accessibilityRole, undefined, 'static date bands must not become fake buttons');
    }
});
test('selectable web actions activate once on Space release, not repeats, blur or disabled controls', () => {
    for (const role of ['switch', 'checkbox', 'radio', 'tab']) {
        const render = harness('AppAction');
        let clicks = 0, prevented = 0;
        const target = { click: () => clicks++ };
        const event = { key: ' ', target, currentTarget: target, preventDefault: () => prevented++, stopPropagation() {} };
        let node = render({ accessibilityRole: role, onPress() {} });
        node.props.onKeyDownCapture(event);
        node.props.onKeyDownCapture(event);
        assert.equal(clicks, 0);
        node.props.onKeyUpCapture(event);
        node.props.onKeyUpCapture(event);
        assert.equal(clicks, 1);
        node.props.onKeyDownCapture(event);
        node.props.onBlur({});
        node.props.onKeyUpCapture(event);
        assert.equal(clicks, 1);
        node = render({ accessibilityRole: role, disabled: true, onPress() {} });
        node.props.onKeyDownCapture(event);
        node.props.onKeyUpCapture(event);
        assert.equal(clicks, 1);
        assert(prevented > 0);
    }
    assert.equal(harness('AppAction', 'android')({ accessibilityRole: 'switch' }).props.onKeyDownCapture, undefined);
});
test('shared target floors preserve larger requested map controls and reject smaller targets', () => {
    for (const platform of ['web', 'ios', 'android']) {
        const render = harness('AppAction', platform);
        const larger = flatten(render({ style: { minHeight: 56, minWidth: 130 } }).props.style);
        assert.equal(larger.minHeight, 56);
        assert.equal(larger.minWidth, 130);
        const smaller = flatten(render({ style: { minHeight: 20, minWidth: 20 } }).props.style);
        assert.equal(smaller.minHeight, platform === 'android' ? 48 : 44);
        assert.equal(smaller.minWidth, platform === 'android' ? 48 : 44);
    }
});
test('shared inputs preserve drafts, native events, scaling, compound borders and visible labels', () => {
    const render = harness('AppInput');
    const ref = { current: null };
    let value = '', ended = 0, focused = 0;
    const props = { label: 'Nom', placeholder: 'Nom', value: 'Un nom llarg', surface: 'dark', style: { backgroundColor: '#FFFFFF', borderWidth: 1 },
        onChangeText: next => { value = next; }, onEndEditing: () => ended++, onFocus: () => focused++ };
    let field = render(props, ref);
    const label = field.props.children[0];
    let input = field.props.children[1];
    assert.equal(label.type, 'label');
    assert.equal(label.props.htmlFor, input.props.nativeID);
    assert.equal(input.props.placeholder, undefined, 'persistent labels do not repeat as placeholders');
    assert.equal(input.props.ref, ref);
    assert.equal(input.props.accessibilityLabel, 'Nom');
    assert.equal(flatten(input.props.style).minHeight, 48);
    assert.equal(flatten(input.props.style).borderColor, theme.inkMuted, 'white inputs need a light-surface border even on dark pages');
    assert.equal(input.props.allowFontScaling, undefined);
    assert.equal(input.props.maxFontSizeMultiplier, undefined);
    assert.equal(input.props.adjustsFontSizeToFit, undefined);
    input.props.onChangeText('Esborrany'); input.props.onEndEditing(); input.props.onFocus({});
    input = render(props, ref).props.children[1];
    assert.equal(value, 'Esborrany'); assert.equal(ended, 1); assert.equal(focused, 1);
    assert.equal(flatten(input.props.style).outlineWidth, 2);
    const compound = render({ style: { borderWidth: 0 }, surface: 'dark' });
    assert.equal(flatten(compound.props.style).borderWidth, 0);
    const error = render({ 'aria-invalid': true, 'aria-describedby': 'field-error', surface: 'dark' });
    assert.equal(error.props['aria-describedby'], 'field-error');
    assert.equal(flatten(error.props.style).borderWidth, 2);
});
test('switches expose a single large labelled target and preserve native paint without duplicate accessible controls', () => {
    for (const platform of ['web', 'ios', 'android']) {
        const render = harness('AppToggle', platform);
        const changes = [];
        const props = { value: false, onValueChange: value => changes.push(value), accessibilityLabel: 'Resultats en directe' };
        const node = render(props);
        assert.equal(node.props.accessibilityRole, 'switch');
        assert.equal(node.props.accessibilityLabel, props.accessibilityLabel);
        assert.equal(node.props['aria-checked'], false);
        assert(flatten(node.props.style).minHeight >= 48);
        assert(flatten(node.props.style).minWidth >= 48);
        node.props.onPress();
        assert.deepEqual(changes, [true]);
        render({ ...props, disabled: true }).props.onPress();
        assert.deepEqual(changes, [true]);
        if (platform !== 'web') {
            assert.equal(node.props.children.type, 'Switch');
            assert.equal(node.props.children.props.accessible, false);
            assert.equal(node.props.children.props.importantForAccessibility, 'no-hide-descendants');
        }
    }
});
function rgb(hex) { return hex.match(/[a-f\d]{2}/gi).map(value => parseInt(value, 16)); }
function contrast(a, b) {
    const luminance = color => color.map(value => {
        const s = value / 255; return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
    }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
    const [light, dark] = [luminance(a), luminance(b)].sort((a, b) => b - a);
    return (light + .05) / (dark + .05);
}
test('changed live text and functional boundaries meet their measured contrast thresholds', () => {
    for (const background of ['#8C003B', '#AD2857']) assert(contrast(rgb('#A9F0C0'), rgb(background)) >= 4.5);
    assert(contrast(rgb(theme.inkMuted), rgb('#FFFFFF')) >= 3);
    for (const background of [brand.background, '#8C003B', '#AD2857']) {
        const base = rgb(background);
        const surface = base.map(v => Math.round(255 * .06 + v * .94));
        const border = surface.map(v => Math.round(255 * .65 + v * .35));
        assert(contrast(border, surface) >= 3, background);
    }
});
