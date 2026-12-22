const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const compile = code => ts.transpileModule(code, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
}).outputText;
function loadModule(file, dependencies = {}) {
    const module = { exports: {} };
    vm.runInNewContext(compile(fs.readFileSync(require.resolve(file), 'utf8')), {
        module, exports: module.exports, URL,
        require(name) {
            if (name in dependencies) return dependencies[name];
            throw new Error(`Unexpected dependency: ${name}`);
        },
    });
    return module.exports;
}
const { AMENITY_OPTIONS, AMENITY_CATEGORIES } = loadModule('../app/src/data/amenities.ts');
const { matchesBarFilters } = loadModule('../app/src/utils/barFilters.ts', {
    '../services/placesService': { isOpenNow: periods => periods?.[0]?.status },
    './barReservations': loadModule('../app/src/utils/barReservations.ts'),
});

test('all 16 model amenities have exactly one filter and a visible category', () => {
    const source = fs.readFileSync(require.resolve('../app/src/models/Bar.ts'), 'utf8');
    const ast = ts.createSourceFile('Bar.ts', source, ts.ScriptTarget.Latest, true);
    const type = ast.statements.find(node => ts.isTypeAliasDeclaration(node) && node.name.text === 'BarAmenity');
    const modelKeys = type.type.types.map(node => node.literal.text).sort();
    const filterKeys = Array.from(AMENITY_OPTIONS, option => option.key).sort();
    assert.equal(filterKeys.length, 16);
    assert.deepEqual(filterKeys, modelKeys);
    for (const option of AMENITY_OPTIONS) {
        assert(AMENITY_CATEGORIES.some(category => category.key === option.category));
    }
});

test('every amenity requires explicit data for both registered and discovered bars', () => {
    for (const { key } of AMENITY_OPTIONS) {
        for (const base of [{ id: 'registered', latitude: 41, longitude: 2 }, { id: 'discovered', lat: 41, lon: 2 }]) {
            const filters = new Set([key]);
            assert(matchesBarFilters({ ...base, amenities: [key] }, filters), key);
            assert(!matchesBarFilters({ ...base, amenities: [] }, filters), key);
            assert(!matchesBarFilters(base, filters), key);
            assert(matchesBarFilters(base, new Set()));
        }
    }
    assert(!matchesBarFilters({ amenities: ['sports_bar', 'multiple_screens'] }, new Set(['projector'])));
    assert(!matchesBarFilters({ amenities: ['wifi'] }, new Set(['wifi', 'accessible'])));
    assert(matchesBarFilters({ amenities: ['wifi', 'accessible'] }, new Set(['wifi', 'accessible'])));
});

test('open now excludes closed or unknown schedules, including discovered bars', () => {
    const filters = new Set(['open_now']);
    assert(matchesBarFilters({ openingPeriods: [{ status: true }] }, filters));
    assert(!matchesBarFilters({ openingPeriods: [{ status: false }] }, filters));
    assert(!matchesBarFilters({ isOpen: true }, filters));
    assert(!matchesBarFilters({ amenities: ['sports_bar'] }, filters));
    assert(!matchesBarFilters({ openingPeriods: [{ status: true }] }, new Set(['open_now', 'wifi'])));
    assert(matchesBarFilters({ openingPeriods: [{ status: true }], amenities: ['wifi'] }, new Set(['open_now', 'wifi'])));
});

test('reservation filters distinguish a booking amenity, online booking and per-match full status', () => {
    const premium = { tier: 'premium', reservationUrl: 'https://bar.example/reservar', fullMatchIds: ['men'] };
    assert(matchesBarFilters(premium, new Set()));
    assert(matchesBarFilters(premium, new Set(['reservations', 'online_reservations'])));
    assert(!matchesBarFilters({ amenities: ['reservations'] }, new Set(['online_reservations'])));
    assert(matchesBarFilters({ amenities: ['reservations'] }, new Set(['reservations'])));
    for (const bar of [
        { ...premium, tier: 'free' }, { ...premium, reservationUrl: 'javascript:alert(1)' }, {},
    ]) assert(!matchesBarFilters(bar, new Set(['online_reservations'])));
    assert(!matchesBarFilters(premium, new Set(['online_reservations', 'hide_full']), 'men'));
    assert(matchesBarFilters(premium, new Set(['online_reservations', 'hide_full']), 'women'));
    assert(matchesBarFilters(premium, new Set(['hide_full'])));
    assert(matchesBarFilters({}, new Set(['hide_full']), 'men'));
    assert(matchesBarFilters({ ...premium, tier: 'free' }, new Set(['hide_full']), 'men'));
    assert(!matchesBarFilters(premium, new Set(['online_reservations', 'wifi']), 'women'));
});

test('filter panel renders every checkbox, active state, all groups and working reset/results actions', () => {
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
    let activeFilters = new Set(['wifi']);
    let visible = true;
    const actions = new Map();
    const container = ({ children, testID, accessibilityRole, accessibilityLabel, accessibilityState, onPress, disabled }) => {
        if (onPress) actions.set(accessibilityLabel || testID || 'results', onPress);
        return React.createElement(accessibilityRole === 'checkbox' ? 'button' : 'div', {
            'data-testid': testID, role: accessibilityRole, 'aria-label': accessibilityLabel,
            'aria-checked': accessibilityState?.checked,
            'aria-disabled': accessibilityState?.disabled, disabled,
        }, children);
    };
    const context = {
        React, AMENITY_OPTIONS, AMENITY_CATEGORIES, useMemo: fn => fn(), useCallback: fn => fn,
        View: container, TouchableOpacity: container, ScrollView: container, Text: container,
        MaterialCommunityIcons: () => null, Feather: () => null, AppIcon: () => null,
        Platform: { select: () => ({}) }, EDITORIAL: {}, styles: {},
        activeFilters, selectedMatch: { id: 'men' }, nextMatch: null, height: 844, mobileDropdownTop: 66, safeBottomInset: 34,
        setActiveFilters: value => {
            activeFilters = typeof value === 'function' ? value(activeFilters) : value;
            context.activeFilters = activeFilters;
        },
        setShowFiltersPanel: value => { visible = value; },
        toggleFilter() {}, filtersTarget() {},
    };
    const panel = vm.runInNewContext(compile(
        `const FILTER_OPTIONS = ${declarations.FILTER_OPTIONS}; (${declarations.renderFiltersPanel})`,
    ), context);
    context.toggleFilter = vm.runInNewContext(compile(`(${declarations.toggleFilter})`), context);
    const html = renderToStaticMarkup(panel());
    assert.equal((html.match(/role="checkbox"/g) || []).length, 19);
    assert(html.includes('Disponibilitat'));
    assert(html.includes('Reserves'));
    assert(html.includes('Amb reserva en línia'));
    assert(html.includes('Amaga complets'));
    assert(html.indexOf('map-filter-reservations') < html.indexOf('Esports'));
    for (const option of AMENITY_OPTIONS) {
        assert(html.includes(`data-testid="map-filter-${option.key}"`));
        assert(html.includes(option.label));
    }
    for (const category of AMENITY_CATEGORIES) assert(html.includes(category.label));
    assert.match(html, /aria-label="WiFi" aria-checked="true"/);
    assert(html.includes('1 filtre'));
    for (const label of ['Oberts ara', 'Amaga complets', 'Amb reserva en línia', ...AMENITY_OPTIONS.map(option => option.label)]) {
        actions.get(label)();
    }
    assert.equal(activeFilters.size, 18);
    const selectedHtml = renderToStaticMarkup(panel());
    assert(selectedHtml.includes('La resta no garanteix places.'));
    context.selectedMatch = null;
    assert.match(renderToStaticMarkup(panel()), /aria-label="Amaga complets" aria-checked="true" aria-disabled="true" disabled=""/);
    actions.get('Neteja tots els filtres')();
    assert.equal(activeFilters.size, 0);
    actions.get('Mostra els resultats dels filtres')();
    assert.equal(visible, false);
    assert.match(source, /showsVerticalScrollIndicator=\{true\}/);
    assert.equal((source.match(/matchesBarFilters\(bar, activeFilters, \(selectedMatch \|\| nextMatch\)\?\.id\)/g) || []).length, 2);
});

test('live availability updates automatically without selected filters, stops on blur and fails closed with feedback', () => {
    const source = fs.readFileSync(require.resolve('../app/src/screens/Map/MapScreen.tsx'), 'utf8');
    const ast = ts.createSourceFile('MapScreen.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let effect;
    function visit(node) {
        if (ts.isCallExpression(node) && node.expression.getText(ast) === 'useEffect'
            && node.arguments[0]?.getText(ast).includes('Bar availability subscription failed')) effect = node.arguments[0].getText(ast);
        ts.forEachChild(node, visit);
    }
    visit(ast);
    let subscribed = 0, stopped = 0, failure, update;
    const notices = [], logs = [];
    const context = {
        isFocused: true, needsLiveReservations: true, activeFilters: new Set(['wifi', 'reservations', 'online_reservations', 'hide_full']),
        setBars: bars => { context.bars = bars; },
        setLiveBars: bars => { context.liveBars = bars; },
        setBarAvailabilityReady: value => { context.ready = value; }, setInitialBarsLoaded() {},
        console: { info: (...args) => logs.push(args) },
        subscribeToBars: (onUpdate, error) => { subscribed++; update = onUpdate; failure = error; return () => { stopped++; }; },
        setActiveFilters: value => { context.activeFilters = typeof value === 'function' ? value(context.activeFilters) : value; },
        showAlert: notice => notices.push(notice),
    };
    const run = vm.runInNewContext(compile(`(${effect})`), context);
    const cleanup = run();
    assert.equal(subscribed, 1);
    const registered = [{ id: 'real', ownerId: 'owner', broadcastingMatches: ['confirmed'] }];
    update(registered);
    assert.equal(context.bars, registered);
    assert.equal(context.liveBars, registered);
    assert.equal(context.ready, true);
    failure(new Error('Offline'));
    assert.deepEqual([...context.activeFilters], []);
    assert.equal(context.liveBars.length, 0);
    assert.equal(context.bars, registered, 'a listener failure preserves loaded pins');
    assert.equal(notices[0].tone, 'error');
    assert.equal(logs.length, 1);
    cleanup();
    assert.equal(stopped, 1);
    context.isFocused = false;
    assert.equal(run(), undefined);
    context.isFocused = true;
    context.needsLiveReservations = false;
    run()();
    assert.equal(subscribed, 2, 'availability must listen even without an active reservation filter');
});
