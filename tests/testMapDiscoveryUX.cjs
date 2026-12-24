const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const compile = source => ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
}).outputText;

function ownerMapHarness() {
    const source = fs.readFileSync(require.resolve('../app/src/screens/Map/MapScreen.tsx'), 'utf8');
    const ast = ts.createSourceFile('MapScreen.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const fragments = {};
    function visit(node) {
        if (ts.isVariableDeclaration(node) && ['focusOwnedBar', 'fetchRoute'].includes(node.name.getText(ast))) {
            fragments[node.name.getText(ast)] = node.initializer.getText(ast);
        }
        if (ts.isCallExpression(node) && node.expression.getText(ast) === 'useFocusEffect' && node.getText(ast).includes('getOwnedBar(user.id)')) {
            fragments.load = node.arguments[0].arguments[0].getText(ast);
        }
        if (ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect') {
            if (node.getText(ast).includes('!ownerBar || !mapReady')) fragments.apply = node.arguments[0].getText(ast);
            if (node.getText(ast).includes('Requesting foreground permissions')) fragments.gps = node.arguments[0].getText(ast);
        }
        ts.forEachChild(node, visit);
    }
    visit(ast);
    assert.equal(Object.keys(fragments).length, 5);
    const cameras = [], selections = [], requests = [], notices = [];
    const context = {
        user: { id: 'owner', role: 'bar_owner' }, ownerBar: null, mapReady: false, userLocation: null,
        ownerEntryHandledRef: { current: false }, lastRegionRef: { current: null }, routeRequestId: { current: 0 },
        hiddenBarsRef: { current: [] },
        MAP_REGION_DELTA: 0.008, useCallback: callback => callback, ownerDemoCopy: bar => bar,
        mapRefNative: { current: { animateToRegion: region => cameras.push(region) } },
        setCenterLocation: value => { context.centerLocation = value; }, setVisibleBounds() {}, setCurrentZoom() {}, setSearchQuery() {},
        setShowBarProfile: value => { context.expanded = value; }, handleSelectBar: bar => selections.push(bar),
        setOwnerBar: value => { context.ownerBar = value; },
        setLocationResolved: value => { context.locationResolved = value; },
        getOwnedBar: () => new Promise(resolve => requests.push(resolve)),
        showAlert: value => notices.push(value), console: { info() {} },
        Location: { requestForegroundPermissionsAsync() { throw new Error('owner entry must not request GPS'); } },
    };
    vm.runInNewContext(compile(Object.entries(fragments).map(([name, value]) => `globalThis.${name} = ${value};`).join('\n')), context);
    return { context, cameras, selections, requests, notices };
}

test('owner entry waits for real map readiness then centers and selects only the compact owned-bar card', async () => {
    for (const readyFirst of [true, false]) {
        const { context, cameras, selections, requests } = ownerMapHarness();
        context.gps();
        const cleanup = context.load();
        context.mapReady = readyFirst;
        context.apply();
        assert.equal(cameras.length, 0);
        const bar = { id: 'owned', name: 'El meu local', latitude: 41.56, longitude: 2.01 };
        requests[0](bar);
        await Promise.resolve();
        context.apply();
        assert.equal(cameras.length, readyFirst ? 1 : 0);
        context.mapReady = true;
        context.apply();
        context.apply();
        assert.equal(cameras.length, 1);
        assert.equal(cameras[0].latitude, bar.latitude);
        assert.equal(cameras[0].longitude, bar.longitude);
        assert.equal(cameras[0].latitudeDelta, 0.008);
        assert.equal(selections[0], bar);
        assert.equal(context.expanded, false);
        await context.fetchRoute(bar);
        assert.equal(context.routeRequestId.current, 1, 'invalidate stale routes without making a paid request from the bar to itself');
        cleanup();
    }
});

test('late owner lookup cannot override explicit GPS choice, blurred screens or invalid coordinates', async () => {
    const bar = { id: 'owned', latitude: 41, longitude: 2 };
    for (const choice of ['gps', 'blur', 'invalid', 'hidden', 'hidden-before-subscription']) {
        const { context, cameras, requests, notices } = ownerMapHarness();
        const cleanup = context.load();
        context.mapReady = true;
        if (choice === 'gps') context.ownerEntryHandledRef.current = true;
        if (choice === 'blur') cleanup();
        if (choice === 'hidden') context.hiddenBarsRef.current = [bar];
        requests[0](choice === 'invalid' ? { ...bar, latitude: 91 }
            : choice === 'hidden-before-subscription' ? { ...bar, moderationHidden: true } : bar);
        await Promise.resolve();
        context.apply();
        assert.equal(cameras.length, 0);
        assert.equal(notices.length, choice === 'invalid' ? 1 : 0);
        if (choice === 'blur') assert.equal(context.ownerBar, null);
    }
});

test('initial GPS waits for map readiness, applies once, and never overrides manual exploration or an unmounted screen', async () => {
    const source = fs.readFileSync(require.resolve('../app/src/screens/Map/MapScreen.tsx'), 'utf8');
    const ast = ts.createSourceFile('MapScreen.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let flush;
    function find(node) {
        if (ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect'
            && node.arguments[0]?.getText(ast).includes('!pendingInitialRegionRef.current')) flush = node.arguments[0].getText(ast);
        ts.forEachChild(node, find);
    }
    find(ast);
    assert(flush);
    for (const scenario of ['ready-first', 'position-first', 'gesture', 'unmount', 'denied']) {
        const { context, cameras } = ownerMapHarness();
        let release;
        Object.assign(context, {
            user: null, mapReady: scenario === 'ready-first',
            mapReadyRef: { current: scenario === 'ready-first' },
            mapInteractedRef: { current: false }, initialLocationAppliedRef: { current: false },
            pendingInitialRegionRef: { current: null }, searchRadiusRef: { current: 5 },
            radiusToLatDelta: km => km * 0.012, CAMP_NOU_FALLBACK: { latitude: 41.38, longitude: 2.12 },
            Platform: { OS: 'ios' }, setUserLocation: value => { context.userLocation = value; },
            console: { info() {}, log() {} },
            Location: {
                requestForegroundPermissionsAsync: async () => ({ status: scenario === 'denied' ? 'denied' : 'granted' }),
                getCurrentPositionAsync: () => new Promise(resolve => { release = resolve; }),
            },
        });
        vm.runInNewContext(compile(`globalThis.flushInitial = ${flush};`), context);
        const cleanup = context.gps();
        await new Promise(resolve => setImmediate(resolve));
        if (scenario === 'gesture') context.mapInteractedRef.current = true;
        if (scenario === 'unmount') cleanup();
        if (release) release({ coords: { latitude: 41.5, longitude: 2.2 } });
        await new Promise(resolve => setImmediate(resolve));
        context.flushInitial();
        if (scenario !== 'ready-first') assert.equal(cameras.length, 0);
        context.mapReady = true;
        context.mapReadyRef.current = true;
        context.flushInitial();
        context.flushInitial();
        assert.equal(cameras.length, ['gesture', 'unmount'].includes(scenario) ? 0 : 1, scenario);
        if (scenario === 'denied') assert.equal(context.userLocation, null, 'fallback map position must not masquerade as real GPS');
        cleanup();
    }
});

test('web Google map initializes with supported stable options, without resetting pan/zoom on parent renders', () => {
    const source = fs.readFileSync(require.resolve('../app/src/shims/react-native-maps.web.tsx'), 'utf8');
    let index = 0;
    const memos = [];
    let refIndex = 0;
    const refs = [], effects = [], interactionOptions = [];
    const hooks = {
        ...React, useEffect: effect => effects.push(effect), useImperativeHandle() {},
        useRef(initial) { const position = refIndex++; return refs[position] ??= { current: initial }; },
        useState: () => [true, () => {}], useCallback: callback => callback,
        useMemo(factory, deps) {
            const position = index++;
            const previous = memos[position];
            if (!previous || deps.some((value, i) => value !== previous.deps[i])) memos[position] = { deps, value: factory() };
            return memos[position].value;
        },
    };
    const module = { exports: {} };
    const centers = [], resizes = [];
    vm.runInNewContext(compile(source), {
        exports: module.exports, process: { env: { EXPO_PUBLIC_GOOGLE_MAPS_API_KEY: 'test-key' } },
        window: { google: { maps: { ControlPosition: { LEFT_BOTTOM: 6 }, event: { trigger: (_map, event) => resizes.push(event) } } } },
        require(name) {
            if (name.endsWith('AppAction')) return { __esModule: true, default: 'TouchableOpacity' };
            if (name === 'react') return hooks;
            if (name === 'react-native') return { View: 'View', StyleSheet: require('react-native-web').StyleSheet };
            if (name === '@react-google-maps/api') return { GoogleMap: 'GoogleMap', OverlayView: 'OverlayView', useJsApiLoader: () => ({ isLoaded: true }) };
            return { __esModule: true, default: 'Component' };
        },
    });
    const render = props => { index = 0; refIndex = 0; effects.length = 0; return module.exports.default.render(props, null); };
    const wrapper = render({ initialRegion: { latitude: 41.38, longitude: 2.17, latitudeDelta: 0.05 } });
    const first = wrapper.props.children;
    first.props.onLoad({
        getDiv: () => ({ addEventListener() {}, removeEventListener() {} }),
        setCenter: center => centers.push(center),
        setOptions: options => interactionOptions.push(options),
    });
    wrapper.props.onLayout();
    wrapper.props.onLayout();
    assert.deepEqual(resizes, ['resize', 'resize']);
    assert.equal(centers.length, 0, 'resizing after font loads or keyboard changes must not reset the map center');
    assert.equal(first.props.options.center.lat, 41.38);
    assert.equal(first.props.options.center.lng, 2.17);
    assert.equal(first.props.options.zoom, 13);
    assert.equal(first.props.defaultCenter, undefined);
    assert.equal(first.props.defaultZoom, undefined);
    assert.equal(first.props.center, undefined);
    assert.equal(first.props.zoom, undefined);
    const next = render({ initialRegion: { latitude: 42, longitude: 3, latitudeDelta: 1 }, scrollEnabled: false, zoomEnabled: false }).props.children;
    effects.forEach(effect => effect());
    assert.equal(interactionOptions.at(-1).gestureHandling, 'none');
    assert.equal(interactionOptions.at(-1).zoomControl, false, 'loading removes keyboard-accessible zoom controls too');
    assert.equal(interactionOptions.at(-1).center, undefined, 'locking interactions must preserve the requested viewport');
    assert.equal(interactionOptions.at(-1).zoom, undefined);
    assert.equal(next.props.options, first.props.options, 'stable options do not reset user pan/zoom on idle-driven parent renders');
    render({});
    effects.forEach(effect => effect());
    assert.equal(interactionOptions.at(-1).gestureHandling, 'greedy');
    assert.equal(interactionOptions.at(-1).zoomControl, true, 'cancelling or finishing restores map controls');
    assert(!source.includes('setTimeout(recenter'), 'do not repeatedly recenter on artificial timers');
});

test('web map projects real pin coordinates and preserves or restores the exact viewport zoom', async () => {
    let api;
    const effects = [], listeners = new Map();
    let gestures = 0, touches = 0;
    const container = {
        clientWidth: 390, clientHeight: 844,
        addEventListener: (name, callback) => listeners.set(name, callback),
        removeEventListener: name => listeners.delete(name),
    };
    const hooks = { ...React,
        useEffect: effect => effects.push(effect), useImperativeHandle(_ref, factory) { api = factory(); },
        useRef: value => ({ current: value }), useState: () => [true, () => {}],
        useCallback: callback => callback, useMemo: factory => factory(), useContext: () => ({}),
    };
    class LatLng {
        constructor(latitude, longitude) { this.latitude = latitude; this.longitude = longitude; }
        lat() { return this.latitude; }
        lng() { return this.longitude; }
    }
    const module = { exports: {} };
    vm.runInNewContext(compile(fs.readFileSync(require.resolve('../app/src/shims/react-native-maps.web.tsx'), 'utf8')), {
        exports: module.exports, process: { env: { EXPO_PUBLIC_GOOGLE_MAPS_API_KEY: 'test-key' } },
        window: { google: { maps: { LatLng, Point: class { constructor(x, y) { this.x = x; this.y = y; } }, ControlPosition: { LEFT_BOTTOM: 6 } } } },
        require(name) {
            if (name === 'react') return hooks;
            if (name === 'react-native') return { View: 'View', StyleSheet: require('react-native-web').StyleSheet };
            if (name === '@react-google-maps/api') return { GoogleMap: 'GoogleMap', OverlayView: 'OverlayView', useJsApiLoader: () => ({ isLoaded: true }) };
            return { __esModule: true, default: 'Component' };
        },
    });
    const mapElement = module.exports.default.render({ onPanDrag: () => gestures++, onTouchStart: () => touches++ }, null).props.children;
    await assert.rejects(api.pointForCoordinate({ latitude: 0, longitude: 0 }), /not ready/);
    let zoom = 14;
    const zooms = [], pans = [];
    mapElement.props.onLoad({
        setOptions() {},
        getDiv: () => container,
        getCenter: () => new LatLng(0, 0), getZoom: () => zoom,
        setZoom: value => { zooms.push(value); zoom = value; mapElement.props.onZoomChanged(); }, panTo: value => pans.push(value),
        getProjection: () => ({
            fromLatLngToPoint: point => ({ x: point.lng() + 128, y: 128 - point.lat() }),
            fromPointToLatLng: point => new LatLng(128 - point.y, point.x - 128),
        }),
    });
    const cleanups = effects.map(effect => effect()).filter(Boolean);
    const center = await api.pointForCoordinate({ latitude: 0, longitude: 0 });
    assert.deepEqual({ ...center }, { x: 195, y: 422 });
    const nearby = await api.pointForCoordinate({ latitude: 1 / 2 ** zoom, longitude: 1 / 2 ** zoom });
    assert.deepEqual({ ...nearby }, { x: 196, y: 421 });
    const roundTrip = await api.coordinateForPoint(nearby);
    assert.deepEqual({ ...roundTrip }, { latitude: 1 / 2 ** zoom, longitude: 1 / 2 ** zoom });
    const region = { latitude: 41.4, longitude: 2.1, latitudeDelta: 0.05, longitudeDelta: 360 * 390 / (256 * 2 ** 14) };
    api.animateToRegion(region);
    assert.equal(zooms.length, 0, 'selection must not change the existing zoom');
    assert.deepEqual({ ...pans[0] }, { lat: 41.4, lng: 2.1 });
    zoom = 16;
    api.animateToRegion(region);
    assert.equal(zoom, 14, 'closing restores the previous zoom even after the user zoomed while the card was open');
    assert.equal(gestures, 0, 'programmatic region changes must not count as user gestures');
    listeners.get('pointerdown')();
    assert.equal(touches, 1, 'a pending initial location must be cancelled before the map handles a click');
    mapElement.props.onZoomChanged();
    assert.equal(gestures, 1, 'native web zoom controls must invalidate the pre-selection viewport');
    api.animateCamera({ zoom: 13 });
    assert.equal(gestures, 1);
    listeners.get('wheel')();
    assert.equal(gestures, 2, 'wheel zoom is a manual gesture even without dragging');
    listeners.get('keydown')({ key: 'Enter' });
    mapElement.props.onZoomChanged();
    assert.equal(gestures, 3, 'keyboard-operated map controls are manual gestures too');
    cleanups.forEach(cleanup => cleanup());
    assert.equal(listeners.size, 0);
    const marker = module.exports.Marker({ coordinate: { latitude: 0, longitude: 0 }, anchor: { x: 0.5, y: 1 }, children: 'pin' });
    assert.equal(marker.props.getPixelPositionOffset, undefined, 'an early zero-size overlay measurement must not misplace loaded images');
    assert.equal(marker.props.children.props.style.transform, 'translate(-50%, -100%)');
});

test('one map mounts immediately with the original platform provider, without focus remounts or timed provider changes', () => {
    const source = fs.readFileSync(require.resolve('../app/src/screens/Map/MapScreen.tsx'), 'utf8');
    const ast = ts.createSourceFile('MapScreen.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let map, timeoutEffect;
    const visit = node => {
        if (ts.isJsxOpeningElement(node) && node.tagName.getText(ast) === 'MapView') map = node;
        if (ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect'
            && node.getText(ast).includes('Map did not report readiness')) timeoutEffect = node.arguments[0].getText(ast);
        ts.forEachChild(node, visit);
    };
    visit(ast);
    assert(map);
    assert(ts.isJsxElement(map.parent.parent), 'the map must not be gated behind focus, layout, GPS or data readiness');
    assert(!source.includes('setNativeMapMounted'));
    assert(!source.includes('nativeMapVisitedRef'));
    assert(!source.includes('useDeviceMap'));
    assert(!source.includes('canMountMap'));
    const attributes = map.attributes.properties;
    const attribute = name => attributes.find(item => item.name?.getText(ast) === name);
    assert(!attribute('onLayout'), 'layout is not proof that cartography is ready');
    assert.equal(attribute('key').initializer.expression.getText(ast), 'nativeMapRevision');
    const camera = { latitude: 0, longitude: 0, latitudeDelta: 0.01, longitudeDelta: 0.02 };
    const context = {
        nativeMapRevision: 1, nativeMapRevisionRef: { current: 1 },
        lastRegionRef: { current: camera }, setMapReady: value => { context.ready = value; },
        setMapLoadFailed: value => { context.failed = value; },
    };
    vm.runInNewContext(compile(`globalThis.region = ${attribute('initialRegion').initializer.expression.getText(ast)};
        globalThis.readyCallback = ${attribute('onMapReady').initializer.expression.getText(ast)};`), context);
    assert.equal(context.region, camera);
    context.readyCallback();
    assert.equal(context.ready, true);
    assert.equal(context.failed, false);
    context.ready = false;
    context.nativeMapRevisionRef.current = 2;
    context.readyCallback();
    assert.equal(context.ready, false, 'ignore stale callbacks after an explicit user retry');
    assert(timeoutEffect);
    let timeoutCallback, delay, cleared;
    const timerContext = {
        mapReady: false, nativeMapRevision: 1, Platform: { OS: 'ios' }, console: { info() {} },
        setNativeMapRevision() { throw new Error('timeouts must never remount or switch the provider'); },
        setMapLoadFailed(value) { timerContext.failed = value; },
        setTimeout(callback, milliseconds) { timeoutCallback = callback; delay = milliseconds; return 42; },
        clearTimeout(id) { cleared = id; },
    };
    vm.runInNewContext(compile(`globalThis.effect = ${timeoutEffect};`), timerContext);
    const cleanup = timerContext.effect();
    assert.equal(delay, 8000, 'this is an error watchdog, not a delay before mounting');
    timeoutCallback();
    assert.equal(timerContext.failed, true);
    cleanup();
    assert.equal(cleared, 42);
    timerContext.mapReady = true;
    delay = null;
    assert.equal(timerContext.effect(), undefined);
    assert.equal(delay, null);
    assert(source.includes("useScreenLoading('MapScreen', false)"), 'a global opaque splash must not occlude native map rendering');
    assert(source.includes('collapsable={false}'));
    assert(source.includes("label: 'Torna-ho a provar'"));
    for (const platform of ['ios', 'android', 'web']) {
        for (const role of ['bar_owner', 'user']) {
            const style = { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 };
            const providerContext = { user: { role }, PROVIDER_GOOGLE: 'google', CUSTOM_MAP_STYLE: ['google-style'], Platform: { OS: platform }, styles: { map: style } };
            vm.runInNewContext(compile(`globalThis.provider = ${attribute('provider').initializer.expression.getText(ast)};
                globalThis.style = ${attribute('style').initializer.expression.getText(ast)};
                globalThis.customStyle = ${attribute('customMapStyle').initializer.expression.getText(ast)};`), providerContext);
            assert.equal(providerContext.provider, platform === 'android' ? 'google' : undefined);
            assert.equal(providerContext.style, style);
            assert.equal(providerContext.customStyle, platform === 'ios' ? undefined : providerContext.CUSTOM_MAP_STYLE);
        }
    }
});

test('stale named searches cannot overwrite newer results or reopen a dismissed dropdown', async () => {
    const source = fs.readFileSync(require.resolve('../app/src/screens/Map/MapScreen.tsx'), 'utf8');
    const ast = ts.createSourceFile('MapScreen.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let declaration;
    const visit = node => {
        if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'searchNominatim') declaration = node;
        ts.forEachChild(node, visit);
    };
    visit(ast);
    const requests = [];
    const rendered = [];
    const notices = [];
    const states = [];
    const searchRequestRef = { current: 0 };
    const module = { exports: {} };
    vm.runInNewContext(compile(`export const ${declaration.getText(ast)};`), {
        exports: module.exports, useCallback: callback => callback, searchRequestRef,
        centerLocation: { latitude: 41, longitude: 2 },
        setGeoSuggestions: value => rendered.push(value),
        setLocationSearchState: value => states.push(value),
        searchMapLocations: () => new Promise(resolve => requests.push(resolve)),
        showAlert: notice => notices.push(notice), console: { info() {} },
    });
    const first = module.exports.searchNominatim('Old bar');
    const second = module.exports.searchNominatim('New bar');
    requests[1]({ suggestions: ['new'], partial: false });
    await second;
    requests[0]({ suggestions: ['old'], partial: false });
    await first;
    assert.deepEqual(rendered, [['new']]);
    const third = module.exports.searchNominatim('Dismissed');
    searchRequestRef.current++;
    requests[2]({ suggestions: ['dismissed'], partial: false });
    await third;
    assert.deepEqual(rendered, [['new']]);
    const partial = module.exports.searchNominatim('Available bar');
    requests[3]({ suggestions: ['available'], partial: true });
    await partial;
    assert.deepEqual(rendered.at(-1), ['available']);
    assert.equal(notices.length, 0, 'partial provider failure must not interrupt usable results');
    const empty = module.exports.searchNominatim('Missing bar');
    requests[4]({ suggestions: [], partial: true });
    await empty;
    assert.equal(notices.length, 0, 'search status belongs in the dropdown, not a second toast');
    assert.equal(states.at(-1), 'error', 'partial provider failure cannot claim no matches exist');
    const missing = module.exports.searchNominatim('No matches');
    requests[5]({ suggestions: [], partial: false });
    await missing;
    assert.equal(states.at(-1), 'empty');
    const loading = module.exports.searchNominatim('Tignes');
    assert.equal(states.at(-1), 'loading');
    requests[6]({ suggestions: [{ display_name: 'Tignes' }], partial: false });
    await loading;
    assert.equal(states.at(-1), 'ready');
});

test('discovery renders one readable loading panel over the entire map, not a second status popup', () => {
    const source = fs.readFileSync(require.resolve('../app/src/screens/Map/MapScreen.tsx'), 'utf8');
    const ast = ts.createSourceFile('MapScreen.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let loading, notice;
    const visit = node => {
        if (ts.isJsxExpression(node) && node.expression) {
            const text = node.expression.getText(ast);
            if (text.startsWith('isScanning && <View') && text.includes('testID="map-discovery-loading"')) loading = text;
            if (text.startsWith('!mapLoadFailed && !selectedLocation') && text.includes('onPress={handleScanToggle}')) notice = text;
        }
        ts.forEachChild(node, visit);
    };
    visit(ast);
    assert(loading && notice, 'exercise the actual loading and notice render branches');
    const native = require('react-native-web');
    const theme = { exports: {} };
    vm.runInNewContext(compile(fs.readFileSync(require.resolve('../app/src/theme/editorialTheme.ts'), 'utf8')), {
        exports: theme.exports,
        require(name) {
            if (name === 'react-native') return native;
            if (name === './brandColors.json') return require('../app/src/theme/brandColors.json');
            if (name === '../../../brand/palette.json') return require('../brand/palette.json');
            throw new Error(`Unexpected theme import: ${name}`);
        },
    });
    let cancelled = 0;
    const context = {
        React, View: 'View', Text: 'Text', TouchableOpacity: 'TouchableOpacity',
        UserNotice: 'UserNotice', ActivityIndicator: 'ActivityIndicator', Feather: 'Feather', AppIcon: 'Icon',
        StyleSheet: native.StyleSheet, EDITORIAL: theme.exports.EDITORIAL,
        isScanning: true, isDesktop: false, mobileHeaderHeight: 260,
        mapLoadFailed: false, transientAlertVisible: false, selectedLocation: null,
        scanAreaAllowed: true, canRepeatScan: true, searchedRegions: [], scanFailed: false,
        mapNoticeBottom: 88, mapControlsBottom: 24, mapNoticeLeft: 16, mapNoticeRight: 80,
        matchIdFromNav: null, tutorialKind: null, tutorialDiscoveredBar: null,
        discoveryTarget() {}, reportTarget() {}, handleScanToggle: () => cancelled++,
    };
    vm.runInNewContext(compile(`globalThis.render = () => <>{${notice}}{${loading}}</>;`), context);
    const textOf = node => React.isValidElement(node)
        ? [node.props.message, ...React.Children.toArray(node.props.children).flatMap(textOf)].filter(Boolean)
        : typeof node === 'string' ? [node] : [];
    for (const desktop of [false, true]) {
        context.isDesktop = desktop;
        const tree = context.render();
        assert.equal(textOf(tree).filter(text => text === 'Buscant bars sense registrar…').length, 0, 'loading text belongs only to the systemic toast');
        const overlay = tree.props.children[1];
        for (const edge of ['top', 'bottom', 'left', 'right']) assert.equal(overlay.props.style[edge], 0);
        assert.equal(overlay.props.children, undefined, 'no loading popup or separate modal content');
        const action = tree.props.children[0].props.children.props.children;
        assert.equal(action.props.accessibilityLabel, 'Cancel·la la cerca');
        assert(action.props.style.minHeight >= 48);
        action.props.onPress();
    }
    assert.equal(cancelled, 2);
    context.isScanning = false;
    const idle = context.render();
    assert.equal(idle.props.children[1], false);
    assert.equal(textOf(idle).includes('Torna a cercar en aquesta zona'), true);
    context.canRepeatScan = false;
    context.scanAreaAllowed = false;
    const control = () => context.render().props.children[0].props.children.props.children;
    assert.deepEqual(textOf(control()), ['Apropa el mapa per cercar bars']);
    assert.equal(control().type, 'View');
    assert.equal(control().props.onPress, undefined);
    context.isScanning = true;
    assert.equal(control().props.accessibilityLabel, 'Cancel·la la cerca');
    context.isScanning = false;
    context.searchedRegions = [{}];
    assert.equal(control().props.accessibilityLabel, 'Amaga bars no registrats');
    context.scanAreaAllowed = true;
    for (const [searchedRegions, expected] of [[[], 'Cerca bars'], [[{}], 'Amaga bars no registrats']]) {
        context.searchedRegions = searchedRegions;
        assert.equal(context.render().props.children[0].props.children.props.children.props.accessibilityLabel, expected);
    }
    context.scanFailed = true;
    assert.equal(context.render().props.children[0].props.children.props.children.props.accessibilityLabel, 'Torna a cercar en aquesta zona');
});

test('manual discovery shows the same results for partial coverage and retains actionable total-failure errors', async () => {
    const source = fs.readFileSync(require.resolve('../app/src/screens/Map/MapScreen.tsx'), 'utf8');
    const ast = ts.createSourceFile('MapScreen.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let scan, cancel;
    const visit = node => {
        if (ts.isFunctionDeclaration(node) && node.name?.text === 'handleManualScan') scan = node.getText(ast);
        if (ts.isFunctionDeclaration(node) && node.name?.text === 'cancelManualScan') cancel = node.getText(ast);
        ts.forEachChild(node, visit);
    };
    visit(ast);
    const messages = [], rendered = [], errors = [], busy = [], searchedRegions = [], alerts = [];
    let discovery = { bars: [{ id: 'new-bar' }], partial: false };
    let failure;
    class OSMSearchError extends Error {}
    const timers = new Map();
    let timerId = 0;
    const context = {
        centerLocation: { latitude: 41, longitude: 2 }, isScanning: false, searchRadiusKm: 1,
        scanRegion: { latitude: 41, longitude: 2, latitudeDelta: 0.01, longitudeDelta: 0.01 },
        scanBounds: { south: 40.995, north: 41.005, west: 1.995, east: 2.005 }, scanAreaAllowed: false,
        scanPendingRef: { current: false }, setSearchedRegions: update => {
            const next = update(searchedRegions);
            searchedRegions.splice(0, searchedRegions.length, ...next);
        },
        scanRequestRef: { current: 0 }, scanTimeoutRef: { current: null },
        setTimeout: callback => { timers.set(++timerId, callback); return timerId; },
        clearTimeout: id => timers.delete(id),
        visibleBounds: null, bars: [], OSMSearchError,
        hiddenBarsRef: { current: [] },
        setIsScanning: value => busy.push(value), setScanMessage: value => messages.push(value),
        setScanFailed() {}, showAlert: value => alerts.push(value), dismissAlert() {},
        discoverMapBars: async () => { if (failure) throw failure; return discovery; },
        isSameVenue: () => false, mergeDiscoveredBars: (previous, next) => [...previous, ...next],
        setScannedBars: update => rendered.push(update([])),
        console: { info: (...args) => errors.push(args) },
    };
    vm.runInNewContext(compile(`${cancel}\n${scan}\nglobalThis.scan = handleManualScan; globalThis.cancel = cancelManualScan;`), context);
    await context.scan();
    assert.equal(busy.length, 0);
    assert.equal(rendered.length, 0);
    context.scanAreaAllowed = true;
    await context.scan();
    assert.equal(alerts.length, 0, 'discovery progress and cancellation belong only to the yellow action, with no red toast');
    const completeMessage = messages.at(-1);
    discovery.partial = true;
    await context.scan();
    assert.equal(messages.at(-1), completeMessage);
    assert.deepEqual(rendered[0], rendered[1]);
    assert.match(completeMessage, /1 local sense registrar/);
    discovery = { bars: [], partial: true };
    await context.scan();
    assert.match(messages.at(-1), /No hem trobat locals nous/);
    failure = new Error('All providers timed out');
    await context.scan();
    assert.match(messages.at(-1), /Torna-ho a provar/);
    assert.equal(errors.length, 1);
    assert.deepEqual(busy, [true, false, true, false, true, false, true, false]);
    assert.equal(searchedRegions.length, 3, 'empty successful searches count, but failures leave searched coverage unchanged');
    let release, requests = 0, retained = [{ id: 'existing-result' }];
    failure = null;
    context.discoverMapBars = () => { requests++; return new Promise(resolve => { release = resolve; }); };
    context.setScannedBars = update => { retained = update(retained); };
    const requested = context.scanRegion;
    const first = context.scan();
    assert.equal(messages.at(-1), null, 'starting discovery clears the ordinary notice instead of duplicating the loading panel');
    context.scanRegion = { ...requested, latitude: 42 };
    await context.scan();
    assert.equal(requests, 1, 'a synchronous busy guard prevents duplicate taps');
    release({ bars: [{ id: 'new-area-result' }], partial: false });
    await first;
    assert.equal(searchedRegions.at(-1), requested, 'finishing an old-area request must not mark the new viewport as searched');
    assert.deepEqual(retained.map(bar => bar.id), ['existing-result', 'new-area-result']);
    assert.equal(timers.size, 0, 'successful and failed requests clear their wait timers');
    const coverageCount = searchedRegions.length;
    const cancelled = context.scan();
    const late = release;
    context.cancel();
    assert.equal(busy.at(-1), false, 'cancel immediately unlocks the map');
    assert.equal(timers.size, 0);
    const newer = context.scan();
    const currentRelease = release;
    late({ bars: [{ id: 'cancelled-result' }], partial: false });
    await cancelled;
    assert.equal(busy.at(-1), true, 'an old completion cannot unlock a newer request');
    assert.equal(searchedRegions.length, coverageCount);
    assert(!retained.some(bar => bar.id === 'cancelled-result'));
    currentRelease({ bars: [], partial: false });
    await newer;
    const timedOut = context.scan();
    [...timers.values()][0]();
    assert.equal(busy.at(-1), false);
    assert.match(messages.at(-1), /trigant massa/);
    release({ bars: [{ id: 'late-timeout' }], partial: false });
    await timedOut;
    assert(!retained.some(bar => bar.id === 'late-timeout'));
    const blurred = context.scan();
    context.cancel(false);
    assert.equal(busy.at(-1), false, 'leaving the screen clears its busy state');
    release({ bars: [{ id: 'late-blur' }], partial: false });
    await blurred;
    assert(!retained.some(bar => bar.id === 'late-blur'));
});

test('unregistered popup accepts zero coordinates, preserves Place ID and address, blocks duplicate reports and cleans navigation timers', async () => {
    const slots = [], callbacks = [], calls = [], timers = new Map(), cleanups = [];
    let cursor = 0, release, timerId = 0;
    const hooks = { ...React,
        useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = value; }]; },
        useRef(initial) { const i = cursor++; if (!(i in slots)) slots[i] = { current: initial }; return slots[i]; },
        useEffect(effect) { const i = cursor++; if (!(i in slots)) { slots[i] = true; callbacks.push(effect); } },
    };
    const module = { exports: {} };
    vm.runInNewContext(compile(fs.readFileSync(require.resolve('../app/src/screens/ReportBar/ReportBarScreen.tsx'), 'utf8')), {
        exports: module.exports, setTimeout: callback => { timers.set(++timerId, callback); return timerId; }, clearTimeout: id => timers.delete(id),
        console: { info() {} },
        require(name) {
            if (name === 'react') return hooks;
            if (name === 'react-native') return {
                Linking: { openURL: async url => calls.push(['open', url]) },
                View: 'View', TouchableOpacity: 'TouchableOpacity', ScrollView: 'ScrollView', ActivityIndicator: 'ActivityIndicator',
                useWindowDimensions: () => ({ height: 800 }),
                Animated: { Value: class {}, View: 'AnimatedView', spring() {}, timing() {}, parallel: () => ({ start: callback => callback?.() }) },
                Easing: { in: value => value, back() {} },
            };
            if (name === '@react-navigation/native') return { useIsFocused: () => true };
            if (name === '@expo/vector-icons') return { Feather: 'Feather' };
            if (name === 'expo-image') return { Image: 'Image' };
            if (/\.(png|jpe?g)$/i.test(name)) return name;
            if (name.endsWith('editorialTheme')) return { EDITORIAL: {} };
            if (name.endsWith('AuthContext')) return { useAuth: () => ({ user: { id: 'alice' } }) };
            if (name.endsWith('barService')) return { addUserReportedBar: (...args) => { calls.push(['report', ...args]); return new Promise(resolve => { release = resolve; }); } };
            if (name.endsWith('placesService')) return { fetchBarPlaceDetails: async (...args) => {
                calls.push(['details', ...args]);
                return { formattedAddress: 'Major, Terrassa' };
            } };
            if (name.endsWith('AlertBanner')) return { __esModule: true, default: 'AlertBanner', showAlert: value => calls.push(['notice', value]) };
            if (name.endsWith('AppText')) return { __esModule: true, default: 'Text' };
            if (name.endsWith('BarCard')) return { __esModule: true, default: 'BarCard' };
            if (name.endsWith('UserNotice')) return { __esModule: true, default: 'UserNotice' };
            if (name.endsWith('AppAction')) return { __esModule: true, default: 'TouchableOpacity' };
            if (name.endsWith('AppIcon')) return { __esModule: true, default: 'Icon' };
            throw new Error(`Unexpected dependency ${name}`);
        },
    });
    const props = { navigation: { navigate: () => calls.push(['navigate']), goBack: () => calls.push(['close']) },
        route: { params: { osmBar: { id: 'google_fixture', name: 'Local', googlePlaceId: 'fixture', lat: 0, lon: 0, tags: { 'addr:street': 'Major', 'addr:city': 'Terrassa' } } } } };
    const nodes = node => !React.isValidElement(node) ? [] : [node, ...React.Children.toArray(node.props.children).flatMap(nodes)];
    const detailCredits = [];
    const render = (extra = {}) => { cursor = 0; return nodes(module.exports.ReportBarContent({
        osmBar: props.route.params.osmBar,
        onClose: props.navigation.goBack,
        onRegistered: props.navigation.navigate,
        onGoogleDetailsChange: value => detailCredits.push(value),
        ...extra,
    })); };
    const google = { ...props.route.params.osmBar, source: 'google', name: 'Local pendent de confirmar', googlePlaceId: 'id&x', lon: -2.5 };
    const links = nodes => nodes.filter(n => n.props.accessibilityRole === 'link');
    const generic = render({ osmBar: google });
    const cleanup = callbacks[0]();
    assert.equal(calls.length, 0, 'no Places request or automatic navigation');
    assert.equal(generic.find(n => n.type === 'BarCard').props.address, undefined);
    assert.equal(links(generic).length, 1);
    assert.equal(links(render({ osmBar: google, attributionInMap: true })).length, 1);
    await links(generic)[0].props.onPress();
    assert.deepEqual(calls, [['open', 'https://www.google.com/maps/search/?api=1&query=0,-2.5&query_place_id=id%26x']]);
    for (const change of [{ source: 'osm' }, { name: 'Local' }, { googlePlaceId: ' ' }, { lat: 91 }, { lon: NaN }]) {
        assert.equal(links(render({ osmBar: { ...google, ...change } })).length, 0);
    }
    cleanup();
    slots.length = callbacks.length = detailCredits.length = calls.length = 0;
    let tree = render();
    callbacks.forEach(callback => cleanups.push(callback()));
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls[0], ['details', 'Local', 0, 0, 'fixture']);
    tree = render();
    assert.deepEqual(detailCredits, [false, true], 'notify the shared map footer once Google details are visible');
    assert(tree.some(node => node.type === 'Text' && node.props.children === 'Google Maps'), 'standalone report retains Google credit');
    assert(!render({ attributionInMap: true }).some(node => node.type === 'Text' && node.props.children === 'Google Maps'), 'embedded map card does not duplicate the map footer');
    const previewCard = render({ readOnly: true }).find(node => node.type === 'BarCard');
    assert.equal(previewCard.props.confirmationDisabled, true);
    await previewCard.props.onConfirm();
    assert.equal(calls.filter(call => call[0] === 'report').length, 0, 'tutorial previews never register a real bar');
    const card = tree.find(node => node.type === 'BarCard');
    assert.equal(card.props.address, 'Major, Terrassa');
    const measuredCard = tree.find(node => node.type === 'View' && typeof node.props.onLayout === 'function' && nodes(node).some(child => child.type === 'BarCard'));
    measuredCard.props.onLayout({ nativeEvent: { layout: { height: 420 } } });
    card.props.onConfirm();
    assert.equal(calls.filter(call => call[0] === 'report').length, 0, 'first action only explains the consequence, never writes data');
    let confirmation = render().find(node => node.props.testID === 'bar-registration-confirmation');
    assert(confirmation);
    const styledName = '𝐂𝐚𝐟𝐞̀ Major';
    const normalized = render({ osmBar: { ...props.route.params.osmBar, name: styledName } });
    assert(normalized.some(node => node.type === 'Text' && node.props.children === 'Cafè Major'));
    assert.equal(confirmation.props.style.minHeight, 420, 'confirmation keeps the measured first step as its minimum and may grow');
    assert.equal(confirmation.props.style.height, undefined);
    assert.equal(nodes(confirmation).find(node => node.props.accessibilityLabel === 'Confirma el local').props.style.marginTop, 'auto');
    const back = nodes(confirmation).find(node => node.type === 'TouchableOpacity' && node.props.accessibilityLabel === 'Torna enrere');
    assert.equal(back.props.style.width, 48);
    assert.equal(back.props.style.height, 48);
    const [backAction, heading] = confirmation.props.children;
    assert.equal(backAction.props.accessibilityLabel, 'Torna enrere');
    assert.equal(heading.props.accessibilityRole, 'header');
    assert.equal(confirmation.props.style.flexDirection ?? 'column', 'column');
    assert(nodes(back).some(node => node.type === 'Icon' && node.props.name === 'arrow-back'));
    back.props.onPress();
    assert(render().some(node => node.type === 'BarCard'));
    assert.equal(calls.filter(call => call[0] === 'report').length, 0);
    render().find(node => node.type === 'BarCard').props.onConfirm();
    confirmation = render().find(node => node.props.testID === 'bar-registration-confirmation');
    const confirm = nodes(confirmation).find(node => node.props.accessibilityLabel === 'Confirma el local');
    const first = confirm.props.onPress();
    const second = confirm.props.onPress();
    card.props.onCancel();
    assert.equal(calls.filter(call => call[0] === 'report').length, 1);
    assert.equal(calls.filter(call => call[0] === 'close').length, 0);
    release();
    await Promise.all([first, second]);
    assert.equal(timers.size, 1);
    const success = render().find(node => node.props.testID === 'bar-registration-success');
    assert(success);
    assert(nodes(success).some(node => node.type === 'Image' && node.props.accessibilityLabel === 'troBar'), 'success exposes one accessible logo');
    assert(!nodes(success).some(node => node.type === 'Feather'), 'no generic check mark');
    assert.equal(success.props.accessibilityLiveRegion, 'polite');
    assert(!render().some(node => node.type === 'UserNotice'), 'success uses the existing popup surface, not another card');
    assert.equal(success.props.style.backgroundColor, undefined);
    assert.equal(success.props.style.borderWidth, undefined);
    cleanups.forEach(cleanup => cleanup?.());
    assert.equal(detailCredits.at(-1), false, 'clear detail attribution when the popup closes');
    assert.equal(timers.size, 0);
    assert.equal(calls.filter(call => call[0] === 'navigate').length, 0);
});
