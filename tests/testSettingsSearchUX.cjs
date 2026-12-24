const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const path = require('node:path');
const compile = source => ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true,
} }).outputText;
const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];
const text = node => Array.isArray(node) ? node.map(text).join('') : node?.props ? text(node.props.children) : typeof node === 'string' ? node : '';

function mapHarness() {
    const source = fs.readFileSync(require.resolve('../app/src/screens/Map/MapScreen.tsx'), 'utf8');
    const ast = ts.createSourceFile('MapScreen.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const fragments = {};
    const names = ['searchNominatim', 'handleSearchInput', 'renderSearchDropdownOverlay'];
    function visit(node) {
        if (ts.isVariableDeclaration(node) && names.includes(node.name.getText(ast))) fragments[node.name.getText(ast)] = node.initializer.getText(ast);
        ts.forEachChild(node, visit);
    }
    visit(ast);
    let timerId = 0;
    const timers = new Map(), requests = [], selected = [];
    const context = {
        React, View: 'View', ScrollView: 'ScrollView', Text: 'Text', AppIcon: 'Icon',
        TouchableOpacity: 'Button', MapDataAttribution: 'Attribution', ActivityIndicator: 'Spinner',
        EDITORIAL: {}, Platform: { select: options => options.ios }, Keyboard: { dismiss() {} },
        isDesktop: false, height: 844, mobileDropdownTop: 88, mapNoticeLeft: 16, insets: { right: 0 },
        canFilterBars: false, searchFocused: true, showFiltersPanel: false, searchQuery: '', locationSearchState: 'idle',
        geoSuggestions: [], scannedBars: [], placeDetails: null, discoveredGoogleDetails: false,
        searchRequestRef: { current: 0 }, searchTimerRef: { current: null }, searchInputRef: { current: { blur() {} } },
        centerLocation: null, hiddenBarsRef: { current: [] }, isSameVenue: () => false,
        useCallback: callback => callback, console: { info() {} },
        setSearchQuery: value => { context.searchQuery = value; },
        setGeoSuggestions: value => { context.geoSuggestions = value; },
        setLocationSearchState: value => { context.locationSearchState = value; },
        setSearchFocused: value => { context.searchFocused = value; },
        setShowFiltersPanel: value => { context.showFiltersPanel = value; },
        setTimeout: callback => { timers.set(++timerId, callback); return timerId; },
        clearTimeout: id => timers.delete(id),
        searchMapLocations: () => new Promise((resolve, reject) => requests.push({ resolve, reject })),
        selectGeoSuggestion: value => selected.push(value),
    };
    vm.runInNewContext(compile(names.map(name => `globalThis.${name}=${fragments[name]};`).join('\n')), context);
    return { context, timers, requests, selected, render: () => context.renderSearchDropdownOverlay() };
}

test('search popup opens only for a started nonblank search, not focus or debounce', async () => {
    const h = mapHarness(), c = h.context;
    assert.equal(h.render(), null);
    c.handleSearchInput('  ');
    assert.equal(h.timers.size, 0);
    assert.equal(h.render(), null);
    c.handleSearchInput('Bo');
    assert.equal(h.render(), null);
    c.handleSearchInput('Bodega');
    assert.equal(h.timers.size, 0);
    assert.equal(c.locationSearchState, 'idle');
    assert.equal(h.render(), null);
    void c.searchNominatim(c.searchQuery);
    assert.equal(c.locationSearchState, 'loading');
    assert.match(text(h.render()), /Cercant llocs/);
    c.handleSearchInput('');
    h.requests[0].resolve({ suggestions: [{ display_name: 'Old result' }], partial: false });
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(h.render(), null);
    assert.equal(c.geoSuggestions.length, 0);
});

test('search distinguishes empty, error, partial and ready; retry and dismissal retain request fencing', async () => {
    const h = mapHarness(), c = h.context;
    c.searchQuery = 'Bodega';
    const first = c.searchNominatim(c.searchQuery);
    h.requests[0].resolve({ suggestions: [], partial: false });
    await first;
    assert.match(text(h.render()), /No hem trobat coincidències/);
    const retry = c.searchNominatim(c.searchQuery);
    const result = { display_name: 'Bodega, Barcelona', lat: 41, lon: 2, source: 'openstreetmap' };
    h.requests[1].resolve({ suggestions: [result], partial: true });
    await retry;
    assert.equal(c.locationSearchState, 'partial');
    assert.match(text(h.render()), /Algunes fonts no han respost/);
    assert(nodes(h.render()).find(node => node.type === 'Attribution').props.osmGeocoding);
    const button = nodes(h.render()).find(node => text(node) === 'Torna-ho a provar' && node.type === 'Button');
    button.props.onPress();
    assert.equal(c.locationSearchState, 'loading');
    assert.equal(c.geoSuggestions[0], result, 'usable content remains during retry');
    h.requests[2].reject(Error('fixture'));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(c.locationSearchState, 'error');
    assert.equal(c.geoSuggestions[0], result);
    const final = c.searchNominatim(c.searchQuery);
    nodes(h.render()).find(node => node.props.accessibilityLabel === 'Tanca la cerca').props.onPress();
    h.requests[3].resolve({ suggestions: [result], partial: false });
    await final;
    assert.equal(h.render(), null);
    assert.equal(c.locationSearchState, 'idle');
});

function settingsHarness({ fontScale = 1, width = 390 } = {}) {
    const slots = [], effects = [], writes = [], notices = [];
    let index = 0, dirty = true, tree, saveError = false, loadError = false, releaseSave;
    let permission = 'granted', registration = 'granted', waitSave = null;
    const prefs = { notifications: { matchReminder: 60, liveResults: true, newBarNearby: false, barPromotions: false }, display: { defaultCategory: 'masculino', searchRadius: 500 } };
    const hooks = { ...React,
        useState(initial) { const i = index++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; dirty = true; }]; },
        useRef(initial) { const i = index++; if (!(i in slots)) slots[i] = { current: initial }; return slots[i]; },
        useEffect(effect, deps) { const i = index++; if (!slots[i] || deps.some((value, j) => value !== slots[i][j])) { slots[i] = deps; effects.push(effect); } },
    };
    const theme = { masculine: '#8C003B', feminine: '#AD2857', fontRegular: 'Barlow_400Regular', fontBold: 'Barlow_600SemiBold', radius: { sm: 8 } };
    const native = { View: 'View', ActivityIndicator: 'Spinner', Alert: { alert() {} }, Linking: {}, Platform: { OS: 'ios', select: options => options.default },
        useWindowDimensions: () => ({ fontScale, width }), StyleSheet: { create: value => value } };
    function load(file) {
        const module = { exports: {} };
        vm.runInNewContext(compile(fs.readFileSync(file, 'utf8')), {
            module, exports: module.exports, console: { info() {} },
            require(name) {
                if (name === 'react') return hooks;
                if (name === 'react-native') return native;
                if (name.includes('SettingsModal.styles')) return { __esModule: true, default: load(path.join(path.dirname(file), 'SettingsModal.styles.ts')) };
                if (name.includes('editorialTheme')) return { EDITORIAL: theme };
                if (name.includes('sketchTheme')) return { SKETCH_THEME: { colors: {} } };
                if (name.includes('AuthContext')) return { useAuth: () => ({ user: { id: 'fixture' }, deleteAccount() {} }) };
                if (name.includes('TutorialContext')) return { useTutorialTarget: () => () => {} };
                if (name.includes('userService')) return {
                    getUserPreferences: async () => { if (loadError) throw Error('fixture'); return prefs; },
                    updateUserPreferences: async (_id, value) => { writes.push(value); await waitSave; if (saveError) throw Error('fixture'); },
                };
                if (name.includes('notificationService')) return {
                    requestNotificationPermission: async () => permission, registerPushNotifications: async () => registration,
                    saveNotificationArea: async () => true, clearNotificationArea: async () => {},
                };
                if (name.includes('UserProfile')) return { DEFAULT_PREFERENCES: prefs };
                if (name.includes('AlertBanner')) return { showAlert: value => notices.push(value) };
                if (name === '@react-navigation/native') return { useNavigation: () => ({ navigate() {} }) };
                if (name === 'expo-constants') return { __esModule: true, default: { expoConfig: { version: 'fixture' } } };
                return { __esModule: true, default: name.endsWith('AppAction') ? 'Button' : name.endsWith('AppToggle') ? 'Switch' : name.endsWith('AppText') ? 'Text' : name.endsWith('AppIcon') ? 'Icon' : 'Slider' };
            },
        });
        return module.exports.default;
    }
    const Screen = load(require.resolve('../app/src/screens/Profile/SettingsModal.tsx'));
    const expand = node => Array.isArray(node) ? node.map(expand) : node?.props
        ? typeof node.type === 'function' ? expand(node.type(node.props)) : { ...node, props: { ...node.props, children: expand(node.props.children) } } : node;
    const render = () => {
        for (let attempt = 0; dirty && attempt < 10; attempt++) {
            dirty = false; index = 0; tree = expand(Screen({ visible: true }));
            effects.splice(0).forEach(effect => effect());
        }
        return tree;
    };
    const flush = async () => { for (let turn = 0; turn < 12; turn++) { await Promise.resolve(); render(); } };
    return {
        render, flush, writes, notices,
        radio: label => nodes(render()).find(node => node.props.accessibilityRole === 'radio' && text(node) === label),
        toggle: label => nodes(render()).find(node => node.type === 'Switch' && node.props.accessibilityLabel === label),
        failSaves: value => { saveError = value; },
        failLoads: value => { loadError = value; },
        permission: value => { permission = value; },
        registration: value => { registration = value; },
        pause: () => { waitSave = new Promise(resolve => { releaseSave = resolve; }); return () => { waitSave = null; releaseSave(); }; },
    };
}

test('reminder reflows and saves exactly one of the four existing lead times', async () => {
    const options = [['Desactivat', 0], ['30 min', 30], ['1 hora', 60], ['2 hores', 120]];
    for (const width of [320, 390]) {
        const h = settingsHarness({ width });
        h.render(); await h.flush();
        for (const [label, minutes] of options) {
            const radio = h.radio(label);
            assert.equal(radio.props.style[1].flexBasis, width === 320 ? '46%' : minutes === 0 ? '28%' : '21%');
            radio.props.onPress(); await h.flush();
            assert.equal(h.writes.at(-1).notifications.matchReminder, minutes);
            for (const [name] of options) assert.equal(h.radio(name).props['aria-checked'], name === label);
        }
    }
});

test('settings preserve confirmed selections through pending, duplicate, failed and retried saves', async () => {
    const h = settingsHarness();
    h.render(); await h.flush();
    assert.doesNotMatch(text(h.render()), /avisos remots encara no estan disponibles/);
    assert.match(text(h.render()), /Encara no disponibles/);
    const release = h.pause();
    h.radio('30 min').props.onPress();
    h.radio('30 min').props.onPress();
    await h.flush();
    assert.equal(h.writes.length, 1);
    assert.equal(h.radio('1 hora').props.accessibilityState.checked, true);
    assert.equal(h.radio('30 min').props.disabled, true);
    release(); await h.flush();
    assert.equal(h.radio('30 min').props.accessibilityState.checked, true);
    h.failSaves(true);
    h.radio('2 hores').props.onPress(); await h.flush();
    assert.equal(h.radio('30 min').props.accessibilityState.checked, true);
    assert.match(h.notices.at(-1).message, /No s’ha pogut desar/);
    h.failSaves(false);
    h.radio('2 hores').props.onPress(); await h.flush();
    assert.equal(h.radio('2 hores').props.accessibilityState.checked, true);
});

test('unsupported, denied and blocked registration never imply remote delivery success', async () => {
    for (const result of ['unsupported', 'denied', 'blocked', 'error']) {
        const h = settingsHarness();
        h.render(); await h.flush();
        h.registration(result);
        h.toggle('Nous bars a prop').props.onValueChange(true); await h.flush();
        assert.equal(h.writes.length, 1);
        assert.equal(h.toggle('Nous bars a prop').props.value, true);
        assert.match(h.notices.at(-1).message, /preferència s’ha desat/);
        assert.doesNotMatch(h.notices.at(-1).message, /avisos activats|rebràs/i);
    }
    const denied = settingsHarness();
    denied.render(); await denied.flush();
    denied.permission('denied');
    denied.toggle('Nous bars a prop').props.onValueChange(true); await denied.flush();
    assert.equal(denied.writes.length, 0);
    assert.equal(denied.toggle('Nous bars a prop').props.value, false);
});

test('preferences load failure can be retried; enlarged controls reflow and stay selectable without color', async () => {
    const h = settingsHarness({ fontScale: 2, width: 320 });
    h.failLoads(true); h.render(); await h.flush();
    const retry = nodes(h.render()).find(node => node.type === 'Button' && text(node) === 'Torna a carregar les preferències');
    assert(retry);
    assert.equal(h.radio('1 hora').props.disabled, true);
    h.failLoads(false); retry.props.onPress(); await h.flush();
    assert.equal(h.radio('1 hora').props.disabled, false);
    assert.equal(h.radio('1 hora').props.style[1].flexBasis, '100%');
    for (const [selected, unselected] of [['1 hora', '30 min'], ['Masculí', 'Femení']]) {
        const active = h.radio(selected), inactive = h.radio(unselected);
        assert.equal(active.props.accessibilityState.checked, true);
        assert.equal(inactive.props.accessibilityState.checked, false);
        assert.equal(active.props['aria-checked'], true);
        assert.equal(nodes(active).some(node => node.type === 'Icon'), false);
        assert.equal(Object.assign({}, ...active.props.style).backgroundColor, '#FFFFFF');
        assert.equal(Object.assign({}, ...inactive.props.style).backgroundColor, unselected === 'Femení' ? '#AD2857' : 'transparent');
        const activeText = nodes(active).find(node => node.type === 'Text');
        const inactiveText = nodes(inactive).find(node => node.type === 'Text');
        assert.equal(activeText.props.style[1].fontFamily, 'Barlow_600SemiBold');
        assert.equal(inactiveText.props.style[0].fontFamily, 'Barlow_400Regular');
        assert.equal(activeText.props.style[0].fontSize, 16);
    }
    assert.equal(h.toggle('Resultats en directe').props.outlined, true);
});

test('category selection keeps the confirmed value on failure and changes after retry', async () => {
    const h = settingsHarness();
    h.render(); await h.flush();
    h.failSaves(true);
    h.radio('Femení').props.onPress(); await h.flush();
    assert.equal(h.radio('Masculí').props.accessibilityState.checked, true);
    assert.equal(h.radio('Femení').props.accessibilityState.checked, false);
    assert.match(h.notices.at(-1).message, /No s'ha pogut desar/);
    h.failSaves(false);
    h.radio('Femení').props.onPress(); await h.flush();
    assert.equal(h.radio('Femení').props.accessibilityState.checked, true);
    assert.equal(h.radio('Masculí').props.accessibilityState.checked, false);
});

test('profile omits local testing while keeping real notification settings', async () => {
    const h = settingsHarness();
    h.render(); await h.flush();
    assert.doesNotMatch(text(h.render()), /Prova local|Prova notificació/);
    assert(h.toggle('Resultats en directe'));
    assert(h.radio('1 hora'));
});
