const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

test('competition switches reset rendered history and restore the load-previous control', async () => {
    let currentUser = null;
    let focused = true;
    let defaultCategory = 'all';
    let pendingPreferences = null;
    let championsUpcoming = true;
    let updateBars;
    let fetchHistory = async () => [];
    const alerts = [];
    const slots = [];
    let hookIndex = 0;
    let dirty = true;
    let pendingEffects = [];
    const sameDependencies = (previous, current) => previous && current && previous.length === current.length && previous.every((value, index) => Object.is(value, current[index]));
    const hooks = {
        ...React,
        useState: initial => {
            const index = hookIndex++;
            if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
            return [slots[index], value => {
                const next = typeof value === 'function' ? value(slots[index]) : value;
                if (!Object.is(next, slots[index])) { slots[index] = next; dirty = true; }
            }];
        },
        useRef: initial => {
            const index = hookIndex++;
            if (!(index in slots)) slots[index] = { current: initial };
            return slots[index];
        },
        useMemo: (compute, dependencies) => {
            const index = hookIndex++;
            if (!sameDependencies(slots[index]?.dependencies, dependencies)) slots[index] = { dependencies, value: compute() };
            return slots[index].value;
        },
        useEffect: (effect, dependencies) => {
            const index = hookIndex++;
            if (!sameDependencies(slots[index]?.dependencies, dependencies)) {
                pendingEffects.push(() => {
                    slots[index]?.cleanup?.();
                    slots[index] = { dependencies, cleanup: effect() };
                });
            }
        },
    };
    hooks.useCallback = (callback, dependencies) => hooks.useMemo(() => callback, dependencies);
    hooks.useLayoutEffect = hooks.useEffect;
    const fixture = (id, league, date) => ({ id, league, competition: { id: league, name: league === '1' ? 'Primera Division' : 'Champions League' }, date, category: 'masculino', homeTeam: 'Barcelona', awayTeam: 'Opponent' });
    const champions = Array.from({ length: 15 }, (_, index) => fixture(`cl-${index}`, '2', new Date(2025, 0, index + 1)));
    champions.push(fixture('cl-next', '2', new Date('2070-01-01')));
    const league = [fixture('league-old', '1', new Date('2025-02-01')), fixture('league-next', '1', new Date('2070-01-02')), fixture('league-next-month', '1', new Date('2070-02-02'))];
    const female = { ...fixture('female-next', '1', new Date('2070-03-01')), category: 'femenino' };
    const womensChampions = { ...fixture('wcl-next', '4', new Date('2070-03-02')), category: 'femenino', competition: { id: '4', name: "UEFA Women's Champions League" } };
    const source = fs.readFileSync(require('node:path').join(__dirname, '../app/src/screens/Matches/MatchesScreen.tsx'), 'utf8');
    const moduleStub = { exports: {} };
    const competitionModule = { exports: {} };
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../app/src/utils/competition.ts'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText, { module: competitionModule, exports: competitionModule.exports, require: name => name });
    vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText, {
        module: moduleStub, exports: moduleStub.exports, Date, Map, Set, console,
        setTimeout: () => 0, clearTimeout: () => {}, requestAnimationFrame: callback => callback(),
        require: name => {
            if (name === 'react') return hooks;
            if (name.endsWith('AppAction')) return { __esModule: true, default: 'TouchableOpacity' };
            if (name === 'expo-image') return { Image: 'Image' };
            if (name.includes('utils/competition')) return competitionModule.exports;
            if (name === 'react-native') return { ...Object.fromEntries(['View', 'FlatList', 'TouchableOpacity', 'ActivityIndicator', 'RefreshControl', 'ScrollView'].map(key => [key, key])), Platform: { OS: 'web' } };
            if (name === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
            if (name === '@react-navigation/native') return { useIsFocused: () => focused };
            if (name === 'expo-status-bar') return { StatusBar: 'StatusBar' };
            if (name.includes('AuthContext')) return { useAuth: () => ({ user: currentUser }) };
            if (name.includes('SplashContext')) return { useScreenLoading: () => {} };
            if (name.includes('TutorialContext')) return { useTutorialTarget: () => () => {} };
            if (name === 'firebase/firestore') return { collection: () => 'competitions', getDocs: async () => ({ forEach: callback => ['1', '2', '3', '4'].forEach(id => callback({ id, data: () => ({ name: id === '1' ? 'Primera Division' : id === '2' ? 'Champions League' : id === '4' ? "UEFA Women's Champions League" : 'Copa del Rey' }) })) }) };
            if (name.includes('matchService')) return { fetchAllMatches: async () => ({ matches: [champions.at(-1), ...league.slice(1), female] }), subscribeToMatchUpdates: () => () => {}, fetchCompetitionMatches: async ids => ids.includes('2') ? championsUpcoming ? [...champions, ...(ids.includes('4') ? [womensChampions] : [])] : champions.slice(0, -1) : ids.includes('3') ? [] : league, fetchPastMatches: (...args) => fetchHistory(...args) };
            if (name.includes('barService')) return { subscribeToBars: callback => { updateBars = callback; callback([]); return () => {}; } };
            if (name.includes('matchBroadcast')) {
                const helpers = { exports: {} };
                vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../app/src/utils/matchBroadcast.ts'), 'utf8'), {
                    compilerOptions: { module: ts.ModuleKind.CommonJS },
                }).outputText, { exports: helpers.exports });
                return helpers.exports;
            }
            if (name.includes('matchHistory')) return { previousMatchPage: (matches, before, count) => matches.filter(match => match.date < before).sort((first, second) => second.date - first.date).slice(0, count).reverse() };
            if (name.includes('editorialTheme')) return { EDITORIAL: { masculine: '#8C003B', feminine: '#AD2857', granaDeep: '#7a0033', fontBold: 'bold', fontRegular: 'regular' } };
            if (name.includes('AlertBanner')) return { showAlert: alert => alerts.push(alert) };
            if (name.includes('userService')) return { getUserPreferences: async () => pendingPreferences || ({ display: { defaultCategory } }) };
            if (name.includes('webScreenStyles') || name.includes('config/firebase') || name.includes('userService')) return {};
            return { __esModule: true, default: name.endsWith('MatchCard') ? 'MatchCard' : name.endsWith('AppIcon') ? 'AppIcon' : 'Text' };
        },
    });
    const Screen = moduleStub.exports.default;
    const navigationCalls = [];
    const navigation = { popTo: (...args) => navigationCalls.push(args) };
    let tree;
    const settle = async () => {
        for (let attempt = 0; attempt < 20; attempt++) {
            if (dirty) {
                dirty = false;
                hookIndex = 0;
                tree = Screen({ navigation });
                const effects = pendingEffects;
                pendingEffects = [];
                effects.forEach(effect => effect());
            }
            await new Promise(resolve => setImmediate(resolve));
            if (!dirty && !pendingEffects.length) return;
        }
        throw new Error('Screen did not settle');
    };
    const elements = node => Array.isArray(node) ? node.flatMap(elements) : node?.props ? [node, ...elements(node.props.children)] : [];
    const text = node => Array.isArray(node) ? node.map(text).join('') : node?.props ? text(node.props.children) : typeof node === 'string' ? node : '';
    const pressCompetition = async label => {
        const button = elements(tree).find(node => node.type === 'TouchableOpacity' && (text(node) === label || node.props.accessibilityLabel === label));
        assert(button, `Missing filter ${label}`);
        button.props.onPress();
        await settle();
        const categoryRow = elements(tree).find(node => node.props.testID === 'match-category-filters');
        const competitionRow = elements(tree).find(node => node.props.testID === 'match-competition-filters');
        assert(categoryRow && competitionRow);
        assert(elements(tree).indexOf(categoryRow) < elements(tree).indexOf(competitionRow));
        assert.equal(elements(categoryRow).filter(node => node.type === 'TouchableOpacity').length, 2);
        const competitions = elements(competitionRow).filter(node => node.type === 'TouchableOpacity');
        assert(competitions.length > 0);
        assert(competitions.every(node => !node.props.style.borderWidth && node.props.style.minHeight >= 48));
    };
    const list = () => elements(tree).find(node => node.type === 'FlatList');
    const ids = () => Array.from(list().props.data).filter(item => !item.type).map(item => item.id);
    await settle();
    assert(list().props.style.flat().some(style => style?.overflowAnchor === 'none'), 'web history must not double-compensate browser scroll anchoring');
    const card = id => list().props.renderItem({ item: list().props.data.find(item => item.id === id) });
    assert.equal(card('league-next').props.hasBroadcast, false);
    updateBars([{ id: 'test', ownerId: 'review', isTestData: true, broadcastingMatches: ['league-next'] }]);
    await settle();
    assert.equal(card('league-next').props.hasBroadcast, false);
    updateBars([{ id: 'real', ownerId: 'owner', broadcastingMatches: ['league-next'] }]);
    await settle();
    assert.equal(card('league-next').props.hasBroadcast, true);
    assert.equal(card('cl-next').props.hasBroadcast, false);
    updateBars([]);
    await settle();
    assert.equal(card('league-next').props.hasBroadcast, false, 'withdrawal is reflected without reopening the screen');
    await pressCompetition('Champions');
    assert.deepEqual(ids(), ['cl-next', 'wcl-next']);
    await list().props.ListHeaderComponent.props.onPress();
    await settle();
    assert.equal(ids().filter(id => id.startsWith('cl-') && id !== 'cl-next').length, 10);
    await pressCompetition('Lliga');
    assert.deepEqual(ids(), ['league-next', 'league-next-month']);
    const footer = list().props.ListFooterComponent;
    assert.match(text(footer.type(footer.props)), /No hi ha més partits programats/);
    assert.equal(elements(footer.type(footer.props)).some(node => node.type === 'AppIcon'), false);
    list().props.renderItem({ item: list().props.data.find(item => item.id === 'league-next') }).props.onPress();
    assert.deepEqual(JSON.parse(JSON.stringify(navigationCalls)), [['Map', { matchId: 'league-next' }]], 'returning with a filter must pop the existing Map rather than push a new screen');
    const months = Array.from(list().props.data).filter(item => item.type === 'month');
    assert.deepEqual(months.map(item => item.id), ['month-2070-1', 'month-2070-2']);
    assert.match(months[0].label, /gener.*2070/);
    assert.match(months[1].label, /febrer.*2070/);
    const monthHeader = list().props.renderItem({ item: months[0], index: 0 });
    assert.equal(monthHeader.props.style.paddingTop, 4);
    assert.equal(list().props.renderItem({ item: months[1], index: 2 }).props.style.paddingTop, 12);
    assert.equal(text(monthHeader), 'Gener del 2070');
    assert.equal(monthHeader.props.style.borderTopWidth, undefined);
    const seasonHeader = list().props.renderItem({ item: { type: 'season', season: '2069/2070' } });
    assert.equal(elements(seasonHeader).some(node => node.props.style?.height === 1), false);
    assert.equal(list().props.ListHeaderComponent.props.accessibilityLabel, 'Carrega 10 partits anteriors');
    await pressCompetition('Champions');
    assert.deepEqual(ids(), ['cl-next', 'wcl-next']);
    championsUpcoming = false;
    await pressCompetition('Champions');
    await pressCompetition('Champions');
    assert.deepEqual(ids(), []);
    const noUpcoming = list().props.ListEmptyComponent;
    assert.match(text(noUpcoming.type(noUpcoming.props)), /No hi ha més partits programats/);
    assert.match(text(noUpcoming.type(noUpcoming.props)), /encreuaments.*confirmats/);
    await list().props.ListHeaderComponent.props.onPress();
    await settle();
    assert.equal(ids().length, 10);
    const historyFooter = list().props.ListFooterComponent;
    assert.match(text(historyFooter.type(historyFooter.props)), /No hi ha més partits programats/);
    assert.equal(elements(historyFooter.type(historyFooter.props)).some(node => node.type === 'AppIcon'), false);
    championsUpcoming = true;
    await pressCompetition('Copa');
    assert.deepEqual(ids(), []);
    const historyControl = list().props.ListHeaderComponent;
    assert.equal(historyControl.props.style.height, 44);
    assert.equal(historyControl.props.style.flexShrink, 0);
    assert.equal(historyControl.props.style.backgroundColor, undefined);
    assert.equal(historyControl.props.style.borderRadius, undefined);
    assert.equal(list().props.ListHeaderComponentStyle.minHeight, 54);
    assert.equal(elements(historyControl).find(node => node.type === 'AppIcon').props.name, 'chevrons-up');
    const empty = list().props.ListEmptyComponent.type(list().props.ListEmptyComponent.props);
    assert.match(text(empty), /No hi ha més partits programats/);
    assert.match(text(empty), /encreuaments.*confirmats/);
    assert.equal(elements(empty).filter(node => node.type === 'AppIcon').length, 0);
    await pressCompetition('Copa');
    for (const [label, color] of [['Masculí', '#8C003B'], ['Femení', '#AD2857']]) {
        const tab = elements(tree).find(node => node.type === 'TouchableOpacity' && text(node) === label);
        assert.equal(tab.props.style.backgroundColor, color);
        assert.equal(elements(tab).some(node => node.type === 'View'), false);
    }
    const tab = label => elements(tree).find(node => node.type === 'TouchableOpacity' && text(node) === label);
    assert.equal(tab('Tots'), undefined);
    await pressCompetition('Masculí');
    assert.equal(tab('Masculí').props.accessibilityState.selected, true);
    assert.equal(tab('Masculí').props.style.backgroundColor, '#FFFFFF');
    assert.equal(elements(tab('Masculí')).some(node => node.type === 'AppIcon'), false);
    assert.equal(elements(tab('Masculí')).find(node => node.type === 'Text').props.style.fontFamily, 'bold');
    assert.equal(ids().includes('female-next'), false);
    await pressCompetition('Masculí');
    assert.equal(tab('Masculí').props.accessibilityState.selected, false);
    assert.equal(ids().includes('female-next'), true);
    await pressCompetition('Femení');
    assert.equal(tab('Femení').props.style.backgroundColor, '#FFFFFF');
    assert.equal(tab('Femení').props['aria-pressed'], true);
    assert.equal(elements(tab('Femení')).some(node => node.type === 'AppIcon'), false);
    assert.deepEqual(ids(), ['female-next']);
    await pressCompetition('Femení');
    assert.equal(tab('Femení').props['aria-pressed'], false);
    assert.equal(ids().includes('cl-next'), true);
    currentUser = { id: 'profile-user' };
    defaultCategory = 'femenino';
    dirty = true;
    await settle();
    assert.equal(tab('Femení').props.accessibilityState.selected, true);
    await pressCompetition('Femení');
    assert.equal(tab('Femení').props.accessibilityState.selected, false);
    assert.equal(defaultCategory, 'femenino');
    focused = false;
    dirty = true;
    await settle();
    defaultCategory = 'all';
    focused = true;
    dirty = true;
    await settle();
    assert.equal(tab('Masculí').props.accessibilityState.selected, false);
    assert.equal(tab('Femení').props.accessibilityState.selected, false);
    assert.equal(ids().includes('female-next'), true);
    let completePreferences;
    pendingPreferences = new Promise(resolve => { completePreferences = resolve; });
    currentUser = { id: 'slow-profile' };
    dirty = true;
    await settle();
    await pressCompetition('Masculí');
    completePreferences({ display: { defaultCategory: 'femenino' } });
    await settle();
    assert.equal(tab('Masculí').props.accessibilityState.selected, true);
    assert.equal(tab('Femení').props.accessibilityState.selected, false);
    await pressCompetition('Champions');
    assert.deepEqual(ids(), ['cl-next']);
    await pressCompetition('Femení');
    assert.deepEqual(ids(), ['wcl-next'], 'one Champions filter selects the female competition when gender changes');
    const competitionButtons = elements(tree).filter(node => node.props.accessibilityLabel && ['Lliga', 'Champions', 'Copa'].includes(node.props.accessibilityLabel));
    assert.equal(competitionButtons.length, 3);
    const genderButtons = elements(tree).filter(node => node.props.accessibilityRole === 'button' && ['Masculí', 'Femení'].includes(text(node)));
    assert(genderButtons.every(node => node.props.style.height === competitionButtons[0].props.style.height));
    assert(competitionButtons.every(node => node.props.style.minHeight >= 44 && !node.props.style.height));
    assert(competitionButtons.every(node => elements(node).some(child => child.type === 'Image')));
    assert(competitionButtons.every(node => text(node) === ''), 'competition filters are logo-only with accessible names');
    await pressCompetition('Femení');
    assert.deepEqual(ids(), ['cl-next', 'wcl-next'], 'no gender means both competitions, not only the men');
    await pressCompetition('Champions');
    let rejectOld, resolveNew;
    fetchHistory = () => new Promise((resolve, reject) => {
        if (!rejectOld) rejectOld = reject;
        else resolveNew = resolve;
    });
    const oldRequest = list().props.ListHeaderComponent.props.onPress();
    await settle();
    await pressCompetition('Femení');
    await pressCompetition('Femení');
    const newRequest = list().props.ListHeaderComponent.props.onPress();
    await settle();
    rejectOld(new Error('old scope failure'));
    await oldRequest;
    await settle();
    assert.equal(alerts.length, 0, 'old failure cannot show an alert after A→B→A');
    assert.equal(list().props.ListHeaderComponent.props.disabled, true, 'old completion cannot release the new request');
    resolveNew([fixture('fresh-history', '1', new Date('2025-01-01'))]);
    await newRequest;
    await settle();
    assert(ids().includes('fresh-history'));
    assert.equal(list().props.ListHeaderComponent, undefined, 'a short page ends history normally');
    await pressCompetition('Femení');
    await pressCompetition('Femení');
    fetchHistory = async () => { throw new Error('test network failure'); };
    await list().props.ListHeaderComponent.props.onPress();
    await settle();
    assert.match(alerts.at(-1).message, /No hem pogut carregar els partits anteriors/);
    assert.equal(list().props.ListHeaderComponent.props.disabled, false, 'failed load can be retried');
    assert(ids().includes('cl-next'), 'failed load keeps existing matches');
    fetchHistory = async () => [fixture('retry-history', '1', new Date('2025-01-02'))];
    await list().props.ListHeaderComponent.props.onPress();
    await settle();
    assert(ids().includes('retry-history'), 'retry adds the successfully loaded page');
});