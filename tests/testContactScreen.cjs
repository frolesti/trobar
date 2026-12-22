const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];
const text = node => Array.isArray(node) ? node.map(text).join('') : node?.props ? (node.props.message || '') + text(node.props.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : '';
function harness(authenticated = true, bar, reducedMotion = true) {
    const slots = [], calls = [], announcements = [], animations = [], focused = [], scrolled = [], effects = [];
    let motionListener;
    let index = 0, ids = 0, fail = false, release = null;
    const hooks = { ...React,
        useState(initial) { const i = index++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }]; },
        useRef(initial) { const i = index++; if (!(i in slots)) slots[i] = { current: initial }; return slots[i]; },
        useEffect(effect, deps) {
            const i = index++, previous = slots[i];
            if (!previous || deps.some((value, j) => value !== previous[j])) { slots[i] = deps; effects.push(effect); }
        },
    };
    const moduleStub = { exports: {} };
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../app/src/screens/Contact/ContactScreen.tsx'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
    }).outputText, { module: moduleStub, exports: moduleStub.exports, console: { error() {}, info() {} }, require(name) {
        if (name === 'react') return hooks;
        if (name.endsWith('AppAction')) return { __esModule: true, default: 'TouchableOpacity' };
        if (name.endsWith('AppInput')) return { __esModule: true, default: 'TextInput' };
        if (name === 'react-native') return {
            ...Object.fromEntries(['View', 'ScrollView', 'TextInput', 'TouchableOpacity', 'ActivityIndicator', 'KeyboardAvoidingView'].map(key => [key, key])),
            Platform: { OS: 'web' }, StyleSheet: { create: value => value },
            AccessibilityInfo: {
                isReduceMotionEnabled: async () => reducedMotion,
                addEventListener: (_name, listener) => { motionListener = listener; return { remove() {} }; },
                announceForAccessibility: value => announcements.push(value),
            },
            Animated: {
                View: 'Animated.View', Value: class { stopAnimation() {} setValue() {} },
                timing: (_value, options) => options,
                sequence: steps => ({ start: () => animations.push(steps) }),
            },
        };
        if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
        if (name === '@react-navigation/native') return { useNavigation: () => ({ navigate: route => calls.push(route) }), useRoute: () => ({ params: bar ? { bar } : undefined }) };
        if (name === 'expo-status-bar') return { StatusBar: 'StatusBar' };
        if (name === 'expo-constants') return { __esModule: true, default: { expoConfig: { version: '1.0.0' } } };
        if (name === 'expo-crypto') return { randomUUID: () => `uuid-${++ids}` };
        if (name.includes('AuthContext')) return { useAuth: () => ({ user: authenticated ? { id: 'alice', email: 'alice@example.test' } : null }) };
        if (name.includes('editorialTheme')) return { EDITORIAL: {} };
        if (name.endsWith('UserNotice')) return { __esModule: true, default: 'UserNotice' };
        if (name.includes('contactService')) return { submitContact: async data => {
            calls.push(data);
            if (release) await new Promise(resolve => { release = resolve; });
            if (fail) throw new Error('Backend unavailable');
            return data.requestId;
        } };
        if (name.includes('errorHandler')) return { getUserFriendlyError: () => 'No s’ha pogut enviar' };
        return { __esModule: true, default: name.endsWith('AppText') ? 'Text' : 'AppIcon' };
    } });
    const render = () => {
        index = 0;
        const tree = moduleStub.exports.default();
        for (const node of nodes(tree)) {
            if (node.type === 'TextInput' && node.props.ref) node.props.ref.current = { focus: () => focused.push(node.props.accessibilityLabel) };
            if (node.type === 'ScrollView' && node.props.ref) node.props.ref.current = { scrollTo: value => scrolled.push(value) };
        }
        effects.splice(0).forEach(effect => effect());
        return tree;
    };
    const find = predicate => nodes(render()).find(predicate);
    return {
        calls, announcements, animations, focused, scrolled, render, text: () => text(render()),
        motion: value => motionListener(value),
        field: label => find(node => node.props.accessibilityLabel === label),
        button: label => find(node => node.type === 'TouchableOpacity' && text(node) === label),
        consent: () => find(node => node.props.accessibilityRole === 'checkbox'),
        fail: value => { fail = value; },
        pause: () => { release = true; return () => { const resolve = release; release = null; resolve(); }; },
    };
}
function fill(ui) {
    ui.field('Assumpte').props.onChangeText('  No es veu un partit  ');
    ui.field('Missatge').props.onChangeText('  Explico els passos per reproduir la incidència.  ');
    ui.consent().props.onPress();
}

test('contact offers sign-in for guests and validates fields and consent before sending', async () => {
    const guest = harness(false);
    assert.equal(guest.field('Assumpte'), undefined);
    guest.button('Inicia sessió per contactar').props.onPress();
    assert.deepEqual(guest.calls, ['Login']);
    const ui = harness();
    await ui.button('Envia consulta').props.onPress();
    assert.equal(ui.calls.length, 0);
    assert(ui.text().includes('20 a 5.000'));
    ui.field('Assumpte').props.onChangeText('Assumpte vàlid');
    ui.field('Missatge').props.onChangeText('Un missatge vàlid amb més de vint caràcters.');
    await ui.button('Envia consulta').props.onPress();
    assert.equal(ui.consent().props['aria-invalid'], true);
    assert.match(ui.consent().props.accessibilityHint, /Cal acceptar/);
    assert.match(ui.announcements.at(-1), /Cal acceptar/);
    assert.equal(nodes(ui.render()).filter(node => node.type === 'UserNotice').length, 0);
    assert.equal(ui.text().includes('alice@example.test'), false);
    assert.equal(ui.calls.length, 0);
});

test('validation focuses the first invalid field, keeps consent feedback local and respects motion preferences', async () => {
    const ui = harness(true, undefined, false);
    await ui.button('Envia consulta').props.onPress();
    assert.deepEqual(ui.focused, ['Assumpte']);
    assert.equal(ui.animations.length, 0);
    ui.field('Assumpte').props.onChangeText('Una consulta');
    await ui.button('Envia consulta').props.onPress();
    assert.equal(ui.focused.at(-1), 'Missatge');
    ui.field('Missatge').props.onChangeText('Una consulta amb prou informació.');
    await ui.button('Envia consulta').props.onPress();
    assert.equal(ui.animations.length, 1);
    assert.equal(ui.animations[0].length, 5);
    assert.equal(ui.scrolled.length, 1);
    assert.equal(ui.consent().props['aria-invalid'], true, 'invalid consent persists across rendering');
    ui.motion(true);
    await ui.button('Envia consulta').props.onPress();
    assert.equal(ui.animations.length, 1, 'reduced motion disables the supplemental shake');
    assert.equal(ui.scrolled.at(-1).animated, false);
    assert.equal(ui.calls.length, 0);
    ui.consent().props.onPress();
    assert.equal(ui.consent().props['aria-invalid'], false);
});

test('message boundary is enforced and a changed report reason never silently truncates the draft', async () => {
    const ui = harness(true, { id: 'bar-123', name: 'Bar del carrer' });
    const tree = ui.render();
    const frame = nodes(tree).find(node => node.type === 'View'
        && nodes(node).some(child => child.props.nativeID === 'contact-message-count')
        && nodes(node).some(child => child.props.accessibilityLabel === 'Missatge')
        && !nodes(node).some(child => child.props.accessibilityLabel === 'Assumpte'));
    assert(frame, 'count is contained by the same frame as the message only');
    ui.button('El local ha tancat').props.onPress();
    const draft = 'x'.repeat(ui.field('Missatge').props.maxLength + 1);
    ui.field('Missatge').props.onChangeText(draft);
    ui.button('L’adreça no és correcta').props.onPress();
    assert.equal(ui.field('Missatge').props.value, draft);
    assert(draft.length > ui.field('Missatge').props.maxLength);
    ui.consent().props.onPress();
    await ui.button('Envia avís').props.onPress();
    assert.equal(ui.field('Missatge').props['aria-invalid'], true);
    assert.equal(ui.calls.length, 0);
    assert(!ui.text().includes('alice@example.test'));
});

test('failed contact preserves drafts and retry identity; edits obtain a new identity', async () => {
    const ui = harness();
    fill(ui);
    ui.fail(true);
    await ui.button('Envia consulta').props.onPress();
    assert(ui.text().includes('No s’ha pogut enviar'));
    assert.equal(ui.field('Assumpte').props.value, '  No es veu un partit  ');
    await ui.button('Envia consulta').props.onPress();
    assert.equal(ui.calls[0].requestId, ui.calls[1].requestId);
    ui.field('Assumpte').props.onChangeText('Assumpte corregit');
    ui.fail(false);
    await ui.button('Envia consulta').props.onPress();
    assert.notEqual(ui.calls[2].requestId, ui.calls[1].requestId);
    assert(ui.text().includes('Consulta enviada'));
    assert(ui.text().includes(ui.calls[2].requestId));
    assert.equal(ui.field('Missatge'), undefined);
});

test('contact blocks duplicate taps while sending and only confirms after backend success', async () => {
    const ui = harness();
    fill(ui);
    const resume = ui.pause();
    const button = ui.button('Envia consulta');
    const first = button.props.onPress();
    await button.props.onPress();
    assert.equal(ui.calls.length, 1);
    assert.equal(ui.calls[0].subject, 'No es veu un partit');
    assert(!ui.text().includes('Consulta enviada'));
    assert.equal(ui.field('Missatge').props.editable, false);
    resume();
    await first;
    assert(ui.text().includes('Consulta enviada'));
});

test('venue problem reports keep the issue as subject and send only optional details as the message', async () => {
    const ui = harness(true, { id: 'bar-123', name: 'Bar del carrer' });
    assert(ui.text().includes('Informar d’un problema'));
    assert(ui.text().includes('Bar del carrer'));
    ui.button('No es pot veure el Barça').props.onPress();
    assert.equal(ui.field('Assumpte').props.value, 'No es pot veure el Barça');
    assert.equal(ui.field('Assumpte').props.editable, false);
    ui.consent().props.onPress();
    await ui.button('Envia avís').props.onPress();
    assert.equal(ui.calls.length, 1);
    assert.equal(ui.calls[0].kind, 'issue');
    assert.equal(ui.calls[0].barId, 'bar-123');
    assert.equal(ui.calls[0].subject, 'No es pot veure el Barça');
    assert.equal(ui.calls[0].message, '');
    assert(ui.text().includes('Avís enviat'));
});

test('venue report details remain optional and never include the issue or venue in the message body', async () => {
    const ui = harness(true, { id: 'bar-123', name: 'Bar del carrer' });
    ui.button('No es pot veure el Barça').props.onPress();
    ui.field('Missatge').props.onChangeText('La pantalla del local no funciona.');
    ui.consent().props.onPress();
    await ui.button('Envia avís').props.onPress();
    assert.deepEqual({
        subject: ui.calls[0].subject,
        message: ui.calls[0].message,
        barId: ui.calls[0].barId,
    }, {
        subject: 'No es pot veure el Barça',
        message: 'La pantalla del local no funciona.',
        barId: 'bar-123',
    });
});

test('privacy follows the submit action in both forms and can be opened without sending or losing the draft', () => {
    for (const bar of [undefined, { id: 'bar-123', name: 'Bar del carrer' }]) {
        const ui = harness(true, bar);
        ui.field('Missatge').props.onChangeText('Una explicació que encara no he enviat.');
        const controls = nodes(ui.render());
        const consent = controls.findIndex(node => node.props.accessibilityRole === 'checkbox');
        const submit = controls.findIndex(node => node.props.onPress && text(node) === (bar ? 'Envia avís' : 'Envia consulta'));
        const privacy = controls.findIndex(node => node.props.accessibilityRole === 'link' && text(node) === 'Política de privacitat');
        assert(consent < submit && submit < privacy);
        controls[privacy].props.onPress();
        assert.deepEqual(ui.calls, ['PrivacyPolicy']);
        assert.equal(ui.field('Missatge').props.value, 'Una explicació que encara no he enviat.');
    }
});
