const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function loadCard(component = 'MatchCard', react = React, clock = Date, nativeOverrides = {}, timers = {}) {
    const source = fs.readFileSync(path.join(__dirname, `../app/src/components/${component}.tsx`), 'utf8');
    const moduleStub = { exports: {} };
    const container = ({ children, style, accessibilityLabel }) => {
        const flat = Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
        return React.createElement('div', { 'data-background': flat.backgroundColor, 'data-category': flat.borderTopColor, 'data-direction': flat.flexDirection, 'aria-label': accessibilityLabel }, children);
    };
    const text = ({ children }) => React.createElement('span', null, children);
    vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText, {
        module: moduleStub, exports: moduleStub.exports, Date: clock,
        setTimeout: timers.setTimeout || (callback => { callback(); return 1; }),
        clearTimeout: timers.clearTimeout || (() => {}),
        require: name => {
            if (name === 'react') return react;
            if (name === './AppAction') return { __esModule: true, default: container };
            if (name === 'react-native') return { useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1 }), View: container, TouchableOpacity: container, Platform: { OS: 'web' }, PanResponder: { create: handlers => ({ panHandlers: handlers }) }, StyleSheet: { create: value => value }, Animated: { View: container, Value: class { setValue() {} stopAnimation() {} interpolate() { return 0; } }, timing: () => ({ start: callback => callback?.({ finished: true }), stop() {} }) }, ...nativeOverrides };
            if (name === 'expo-image') return { Image: props => React.createElement('img', { alt: props.accessibilityLabel, 'data-tint': props.tintColor }) };
            if (name === '@expo/vector-icons') return { Feather: 'Feather' };
            if (name === './AppText') return { default: text, __esModule: true };
            if (name === './AppIcon') return { default: 'Icon', __esModule: true };
            if (name === './MatchCard') return { default: loadCard(), __esModule: true };
            if (name.includes('editorialTheme')) return { EDITORIAL: { matchMasculine: '#F4E6CC', matchFeminine: '#fffaf3', granaDeep: '#7a0033', onBackground: '#FFFFFF', brandCream: '#F4E6CC', matchday: '#F4D35E', blueSoft: '#E5F3FB' } };
            if (name.includes('teamName') || name.includes('utils/competition')) {
                const module = { exports: {} };
                vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../app/src/components', `${name}.ts`), 'utf8'), {
                    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
                }).outputText, { exports: module.exports, require: asset => asset });
                return module.exports;
            }
            if (name.includes('womenTeamCrests')) return { getWomenTeamCrest: () => undefined };
            if (name.includes('utils/barcelona')) {
                const module = { exports: {} };
                vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../app/src/utils/barcelona.ts'), 'utf8'), {
                    compilerOptions: { module: ts.ModuleKind.CommonJS },
                }).outputText, { module, exports: module.exports });
                return module.exports;
            }
            if (name.includes('mapMatches')) {
                const module = { exports: {} };
                vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../app/src/utils/mapMatches.ts'), 'utf8'), {
                    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
                }).outputText, { module, exports: module.exports });
                return module.exports;
            }
            if (name.endsWith('.png')) return name;
            throw new Error(`Unexpected import: ${name}`);
        },
    });

    return moduleStub.exports.default;
}

test('deck reserves its reveal in a non-animated front frame, separate from the absolute back card', () => {
        let refIndex = 0, stateIndex = 0;
        const refs = [], states = [];
        const hooks = {
            ...React, useEffect() {}, useLayoutEffect() {}, useMemo: create => create(),
            useRef(value) { const i = refIndex++; return refs[i] ||= { current: value }; },
            useState(value) { const i = stateIndex++; if (!(i in states)) states[i] = value; return [states[i], next => { states[i] = next; }]; },
        };
        const Stack = loadCard('MatchCardStack', hooks);
        const men = { id: 'men', category: 'masculino', date: new Date('2030-10-10') };
        const women = { ...men, id: 'women', category: 'FEMENI' };
        const render = (match, alternativeMatch) => { refIndex = 0; stateIndex = 0; return Stack({ match, alternativeMatch, onSwitchMatch() {}, onToggleFilter() {} }); };
        for (const height of [0, 130, 180, 260, 140]) {
            for (const [front, back] of [[men, women], [women, men]]) {
                const tree = render(front, back);
                assert.equal(tree.props.collapsable, false);
                assert.equal(tree.props.style.paddingTop, undefined);
                assert.equal(tree.props.style.paddingRight, undefined);
                assert.equal(tree.props.style.flexShrink, 0);
                const [rear, frame] = tree.props.children;
                const foreground = frame.props.children;
                assert.equal(frame.props.style[1].paddingTop, 48);
                assert.equal(frame.props.style[0].zIndex, 2);
                assert.equal(frame.props.collapsable, false);
                assert.equal(rear.props.style[0].zIndex, 1);
                assert.equal(rear.props.style[0].top, 0);
                assert.equal(rear.props.style[0].position, 'absolute');
                assert.equal(rear.props.collapsable, false);
                assert.equal(foreground.props.style.marginTop, undefined);
            }
        }
        assert.equal(render(men, null).props.children[1].props.style[1].paddingTop, 0);
        assert.equal(render(men, women).props.children.filter(Boolean).length, 2, 'two cards without a visible switch action');
        render(men, women).props.children[0].props.children.props.onHeaderLayout({ nativeEvent: { layout: { height: 84 } } });
        assert.equal(render(men, women).props.children[1].props.style[1].paddingTop, 84, 'large text in the back header is not clipped');
});

test('a calendar-only stack omits filter actions and retains an accessible match switch', () => {
    const hooks = { ...React, useEffect() {}, useLayoutEffect() {}, useMemo: create => create(),
        useRef: current => ({ current }), useState: current => [current, () => {}] };
    const Stack = loadCard('MatchCardStack', hooks);
    const match = { id: 'men', homeTeam: 'Barcelona', awayTeam: 'Opponent', date: new Date('2030-10-10') };
    const tree = Stack({ match, alternativeMatch: { ...match, id: 'women' }, onSwitchMatch() {} });
    const card = tree.props.children[1].props.children.props.children;
    assert.equal(card.props.onToggleFilter, undefined);
    assert.equal(card.props.switchControl, undefined);
    assert.equal(typeof card.props.onSwitchMatch, 'function');
    const Card = loadCard('MatchCard', { ...React, memo: component => component, useState: initial => [initial, () => {}] });
    const content = Card(card.props);
    function descendants(node) { return Array.isArray(node) ? node.flatMap(descendants) : node?.props ? [node, ...descendants(node.props.children)] : []; }
    assert(!descendants(content).some(node => /Aplica filtre|Treu filtre/.test(node.props.accessibilityLabel || '')));
    assert(!descendants(content).some(node => node.props.children === 'Masculí'));
});

test('Supercopa keeps its own name and semifinal label instead of the Copa del Rey logo', () => {
    const Card = loadCard();
    const html = renderToStaticMarkup(React.createElement(Card, { match: {
        id: 'supercopa', date: new Date('2027-02-02T19:00:00Z'),
        homeTeam: 'FC Barcelona', awayTeam: 'Atlético de Madrid',
        competition: { id: 'supercup', name: 'Supercopa de España' },
        stage: 'SEMI_FINALS', timeConfirmed: true, category: 'masculino', status: 'scheduled',
    } }));
    assert.match(html, /Supercopa de España/);
    assert.match(html, /Semifinals/);
    assert(!html.includes('Copa del Rey'));
});

test('carousel sizing reaches the actual compact card surface without changing default card sizing', () => {
    const Card = loadCard('MatchCard', { ...React, memo: component => component, useState: initial => [initial, () => {}] });
    const match = {
        id: 'fixture', homeTeam: 'Barcelona', awayTeam: 'Opponent',
        date: new Date('2030-10-10T18:30:00Z'),
        competition: { id: 'cup', name: 'Champions League' }, stage: 'LEAGUE_STAGE',
    };
    const style = { flex: 1 };
    for (const compact of [false, true]) {
        const card = Card({ match, compact, style });
        assert.equal(card.props.style.at(-1), style);
        const normal = Card({ match, compact });
        assert.equal(normal.props.style.at(-1), undefined);
    }
});
test('result has exactly one competition logo between the goals and no duplicate competition text', () => {
    const Card = loadCard();
    const html = renderToStaticMarkup(React.createElement(Card, { match: {
        id: 'match', homeTeam: 'Barcelona', awayTeam: 'Getafe', date: new Date('2026-10-10'),
        league: '1', competition: { id: '1', name: 'Primera Division' }, homeScore: 3, awayScore: 0, status: 'finished',
    } }));
    assert.match(html, /<span>3<\/span><div[^>]*><img alt="La Liga" data-tint="#7a0033"\/><\/div><span>0<\/span>/);
    assert.equal((html.match(/alt="La Liga"/g) || []).length, 1);
    assert(!html.includes('>La Liga<'));
    assert(!html.includes('>Primera Division<'));
    assert(!html.includes('>Final<'));
    assert(!html.includes('Troba bars'));
    assert.doesNotMatch(html, />(Masculí|Femení)</);
    assert.match(html, /aria-label="Barcelona - Getafe, masculí, Victòria del Barça,/);
});

test('large native text reflows teams vertically without shrinking the match text', () => {
    const Card = loadCard('MatchCard', React, Date, { useWindowDimensions: () => ({ width: 320, height: 568, fontScale: 2 }) });
    const html = renderToStaticMarkup(React.createElement(Card, { match: {
        id: 'large', homeTeam: 'FC Barcelona Femení', awayTeam: 'Club amb un nom molt llarg',
        date: new Date('2030-10-10T18:30:00Z'), category: 'femenino', status: 'scheduled',
    } }));
    assert(html.includes('data-direction="column"'));
    assert(html.includes('FC Barcelona Femení'));
    assert(html.includes('Club amb un nom molt llarg'));
});

test('upcoming matches show a short date above teams and a full accessible date', () => {
    const Card = loadCard();
    const html = renderToStaticMarkup(React.createElement(Card, { match: {
        id: 'future', homeTeam: 'Barcelona', awayTeam: 'Getafe', date: new Date('2030-10-10T18:30:00Z'),
        league: '1', competition: { id: '1', name: 'Primera Division' }, status: 'scheduled',
    } }));
    assert(!html.includes('–'));
    assert(html.includes('2030'));
    const visibleText = html.replace(/<[^>]+>/g, '');
    assert.match(visibleText, /10\/10\/30.*Barcelona/);
    assert.equal((html.match(/alt="La Liga"/g) || []).length, 1);
    assert(!visibleText.includes('La Liga'));
});

test('finished knockout fixtures keep the phase without the redundant final status', () => {
    const Card = loadCard();
    for (const stage of ['LAST_16', 'QUARTER_FINALS', 'FINAL']) {
        const html = renderToStaticMarkup(React.createElement(Card, { match: {
            id: 'cup', homeTeam: 'Barcelona', awayTeam: 'Opponent', date: new Date('2026-01-01'),
            competition: { id: 'cup', name: 'Copa del Rey' }, status: 'finished',
            homeScore: 3, awayScore: 0, stage,
        } }));
        assert.equal((html.match(/>Final</g) || []).length, stage === 'FINAL' ? 1 : 0);
        assert(html.includes(stage === 'LAST_16' ? 'Vuitens de final' : stage === 'QUARTER_FINALS' ? 'Quarts de final' : 'Final'));
    }
});

test('find bars only appears for eligible upcoming fixtures, not finished or postponed matches', () => {
    const Card = loadCard();
    const match = { id: 'future', homeTeam: 'Barcelona', awayTeam: 'Getafe', date: new Date('2030-10-10'), league: '1', status: 'scheduled' };
    const render = (hasBroadcast, status = 'scheduled') => renderToStaticMarkup(React.createElement(Card, { match: { ...match, status }, hasBroadcast, onPress: () => {}, grana: true }));
    assert(render(true).includes('Troba bars'));
    assert(!render(false).includes('Troba bars'));
    assert(!render(true, 'finished').includes('Troba bars'));
    assert(!render(true, 'postponed').includes('Troba bars'));
});

test('match cards keep both beige surfaces and announce categories without visible labels', () => {
    const Card = loadCard();
    const render = category => renderToStaticMarkup(React.createElement(Card, { grana: true, match: { id: 'fixture', category, homeTeam: 'Barcelona', awayTeam: 'Opponent', date: new Date('2030-10-10'), league: '1' } }));
    const men = render('masculino');
    const women = render('femenino');
    assert(men.includes('data-background="#F4E6CC"'));
    assert(women.includes('data-background="#fffaf3"'));
    assert(!men.includes('data-category='));
    assert(!women.includes('data-category='));
    assert(men.includes('aria-label="Barcelona - Opponent, masculí,'));
    assert(women.includes('aria-label="Barcelona - Opponent, femení,'));
    assert.doesNotMatch(men + women, />(Masculí|Femení)</);
});

test('all card sizes and match states show the competition logo, without duplicate text', () => {
    const Card = loadCard();
    for (const compact of [false, true]) for (const status of ['scheduled', 'live', 'finished', 'postponed']) {
        const html = renderToStaticMarkup(React.createElement(Card, { compact, match: {
            id: 'champions', homeTeam: 'Barcelona', awayTeam: 'PSG', date: new Date('2030-10-10T18:30:00Z'),
            competition: { id: '2', name: 'UEFA Champions League' }, status,
            ...(status === 'finished' ? { homeScore: 2, awayScore: 1 } : {}),
        } }));
        assert.equal((html.match(/alt="UEFA Champions League"/g) || []).length, 1);
        assert(!html.includes('>UEFA Champions League<'));
        assert(!html.includes('data-background="#FFFFFF"'));
    }
});

test('map cards expose category and switching actions on their actual filter controls', () => {
    const Card = loadCard('MatchCard', { ...React, memo: component => component, useState: initial => [initial, () => {}] });
    const match = { id: 'm', category: 'femenino', homeTeam: 'Barcelona', awayTeam: 'Chelsea', date: new Date('2030-10-10'), competition: { name: 'Champions League' } };
    let switches = 0, filters = 0;
    const tree = Card({ match, compact: true, onToggleFilter: () => filters++, onSwitchMatch: () => switches++ });
    function descendants(node) { return Array.isArray(node) ? node.flatMap(descendants) : node?.props ? [node, ...descendants(node.props.children)] : []; }
    const controls = descendants(tree).filter(node => node.props.accessibilityLabel?.startsWith('Aplica filtre'));
    assert.equal(controls.length, 2);
    for (const control of controls) {
        assert.match(control.props.accessibilityLabel, /femení/);
        assert.equal(control.props.accessibilityActions.length, 2);
        control.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } });
        control.props.onAccessibilityAction({ nativeEvent: { actionName: 'decrement' } });
        let prevented = false;
        control.props.onKeyDownCapture({ key: 'ArrowDown', preventDefault() { prevented = true; } });
        assert(prevented);
    }
    controls[0].props.onPress();
    assert.equal(switches, 6);
    assert.equal(filters, 1);
    for (const compact of [false, true]) {
        const card = Card({ match, compact, mapSurface: compact });
        const nodes = descendants(card);
        assert(!nodes.some(node => node.props.children === 'Femení'));
        assert(nodes.some(node => /femení/.test(node.props.accessibilityLabel || '')));
    }
    for (const [category, label] of [['femenino', 'femení'], ['masculino', 'masculí']]) {
        for (const isFilter of [false, true]) {
            const nodes = descendants(Card({ match: { ...match, category }, compact: true, mapSurface: true, isFilter, onToggleFilter() {} }));
            assert(!nodes.some(node => ['Femení', 'Masculí'].includes(node.props.children)));
            const control = nodes.find(node => node.props.accessibilityLabel?.startsWith(isFilter ? 'Treu filtre' : 'Aplica filtre'));
            assert.match(control.props.accessibilityLabel, new RegExp(label));
            assert.equal(control.props.accessibilityState.selected, isFilter);
            assert.equal(control.props['aria-pressed'], isFilter);
        }
    }
});

test('map cards have one continuous beige surface including the date', () => {
    const Card = loadCard();
    const render = category => renderToStaticMarkup(React.createElement(Card, {
        compact: true, mapSurface: true, isNextMatch: true,
        match: {
            id: `next-${category}`, category, homeTeam: 'Barcelona', awayTeam: 'Opponent',
            date: new Date('2030-10-10T18:30:00Z'), competition: { name: 'Primera Division' }, matchday: 18,
        },
    }));
    const men = render('masculino');
    const women = render('femenino');
    assert(men.includes('data-background="#F4E6CC"'), 'the card remains on the map beige');
    assert(women.includes('data-background="#fffaf3"'));
    for (const [html, category] of [[men, 'masculí'], [women, 'femení']]) {
        assert(html.includes('Proper partit'));
        assert(html.includes('>J18<') && html.includes('Jornada 18'));
        assert(html.includes(`Barcelona - Opponent, ${category}`), 'the category remains available to assistive technology');
        assert.equal((html.match(/data-background=/g) || []).length, 1);
        assert.doesNotMatch(html, />(Masculí|Femení)</);
    }
});

test('finished match outcome labels stay accessible and do not alter category paint', () => {
    const Card = loadCard();
    const render = (homeScore, awayScore) => renderToStaticMarkup(React.createElement(Card, {
        match: {
            id: 'result', category: 'masculino', homeTeam: 'Barcelona', awayTeam: 'Opponent',
            date: new Date('2026-10-10'), homeScore, awayScore, status: 'finished',
        },
    }));
    const outcomes = [
        [3, 0, 'Victòria'],
        [0, 3, 'Derrota'],
        [1, 1, 'Empat'],
    ];
    for (const [home, away, label] of outcomes) {
        const html = render(home, away);
        const paints = Array.from(html.matchAll(/data-background="([^"]+)"/g), match => match[1]);
        assert(paints.length > 0);
        assert.deepEqual([...new Set(paints)], ['#F4E6CC']);
        assert(html.includes(`${label} del Barça`));
        assert(!html.includes(`>${label}<`));
    }
});

test('competition text appears only when no logo exists, never as a replacement after a failed logo', () => {
    let index = 0;
    const state = [];
    const hooks = { ...React, memo: component => component, useState(initial) { const i = index++; if (!(i in state)) state[i] = initial; return [state[i], value => { state[i] = value; }]; } };
    const Card = loadCard('MatchCard', hooks);
    const base = { id: 'm', homeTeam: 'Barcelona', awayTeam: 'Chelsea', date: new Date('2030-10-10') };
    const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];
    const render = competition => { index = 0; return nodes(Card({ match: { ...base, competition } })); };
    for (const [name, asset] of [['Primera Division', 'liga.png'], ['Champions League', 'champions.png'], ['Women Champions League', 'champions-w.png'], ['Copa del Rey', 'copa-del-rey.png'], ['Copa de la Reina', 'copa-reina.png'], ['Liga F', 'ligaf.png']]) {
        const image = render({ name }).find(node => typeof node.props.source === 'string' && node.props.source.endsWith(asset));
        assert(image, name);
    }
    for (const [name, asset] of [['Supercopa de España', 'supercopa.png'], ['Supercopa Femenina', 'supercopa-f.png']]) {
        assert(render({ name }).some(node => node.props.source?.endsWith?.(asset)), name);
    }
    let tree = render({ name: 'Torneig', logo: 'https://example.test/logo.png' });
    const remote = tree.find(node => node.props.source?.uri === 'https://example.test/logo.png');
    assert(remote);
    remote.props.onError();
    tree = render({ name: 'Torneig', logo: 'https://example.test/logo.png' });
    assert(!tree.some(node => node.props.source?.uri));
    assert(!tree.some(node => node.props.children === 'Torneig'));
    assert(!tree.some(node => node.type === 'Feather' && node.props.name === 'award'));
    tree = render({ name: 'Torneig', logo: 'https://example.test/new.png' });
    assert(tree.some(node => node.props.source?.uri === 'https://example.test/new.png'));
    tree = render({ name: 'Unknown cup' });
    assert(tree.some(node => node.props.children === 'Unknown cup'));
    assert(tree.some(node => node.props.children === 'vs'));
    assert(!tree.some(node => node.type === 'Feather' && node.props.name === 'award'));
    index = 0;
    tree = nodes(Card({ match: { ...base, competition: { name: 'Unknown cup' }, status: 'finished', homeScore: 2, awayScore: 0 } }));
    assert(tree.some(node => node.props.children === 'Unknown cup'));
    assert(tree.some(node => node.props.children === '–'));
    assert(!tree.some(node => node.type === 'Feather' && node.props.name === 'award'));
});

test('finished match outcome is labelled only when the Barça side and valid score are known', () => {
    const Card = loadCard();
    const base = { id: 'result', homeTeam: 'FC Barcelona', awayTeam: 'Opponent', date: new Date('2026-01-01'), status: 'finished' };
    const render = overrides => renderToStaticMarkup(React.createElement(Card, { match: { ...base, ...overrides } }));
    assert(render({ homeScore: 3, awayScore: 1 }).includes('Victòria del Barça'));
    assert(render({ homeScore: 1, awayScore: 3 }).includes('Derrota del Barça'));
    assert(render({ homeScore: 1, awayScore: 1 }).includes('Empat del Barça'));
    assert(render({ homeTeam: 'Opponent', awayTeam: 'FC Barcelona', homeScore: 1, awayScore: 3 }).includes('Victòria del Barça'));
    for (const overrides of [{ homeScore: -1, awayScore: 0 }, { homeScore: 1 }, { homeScore: 1, awayScore: 0, status: 'live' }, { homeTeam: 'Other', homeScore: 1, awayScore: 0 }]) {
        assert(!/(Victòria|Derrota|Empat) del Barça/.test(render(overrides)));
    }
});

test('knockout labels only reflect explicitly provided leg and outcome metadata', () => {
    const Card = loadCard();
    const base = { id: 'tie', homeTeam: 'FC Barcelona', awayTeam: 'Opponent', date: new Date('2026-01-01'), status: 'finished', homeScore: 3, awayScore: 0, stage: 'SEMI_FINALS' };
    const render = extra => renderToStaticMarkup(React.createElement(Card, { match: { ...base, ...extra } }));
    assert(!/>(Anada|Tornada|Classificat|Eliminat)</.test(render({})));
    assert.match(render({ knockoutLeg: 1, knockoutOutcome: 'advanced' }), /Classificat: Barça/);
    assert.match(render({ knockoutLeg: 2, knockoutOutcome: 'eliminated' }), /Eliminat: Barça/);
    assert(!/>(Anada|Tornada|Classificat|Eliminat)</.test(render({ knockoutLeg: 3, knockoutOutcome: 'unknown' })));
});

test('knockout labels retain accessible context on compact and list cards', () => {
    const Card = loadCard('MatchCard', { ...React, memo: component => component, useState: initial => [initial, () => {}] });
    const match = { id: 'tie', homeTeam: 'FC Barcelona', awayTeam: 'Opponent', date: new Date('2026-01-01'), status: 'finished', homeScore: 3, awayScore: 0, knockoutLeg: 2, knockoutOutcome: 'advanced' };
    const descendants = node => Array.isArray(node) ? node.flatMap(descendants) : node?.props ? [node, ...descendants(node.props.children)] : [];
    const compact = descendants(Card({ match, compact: true, onToggleFilter() {} }));
    assert(compact.some(node => /Aplica filtre:.*Tornada.*Victòria del Barça.*Classificat: Barça/.test(node.props.accessibilityLabel || '')));
    const list = descendants(Card({ match }));
    assert(list.some(node => /FC Barcelona - Opponent, masculí, Tornada/.test(node.props.accessibilityLabel || '')));
    assert(list.some(node => /Victòria del Barça.*Classificat: Barça/.test(node.props.accessibilityLabel || '')));
});

test('outcomes and knockout status have no visual decoration but retain accessible labels', () => {
    const Card = loadCard('MatchCard', { ...React, memo: component => component, useState: initial => [initial, () => {}] });
    const base = { id: 'result', homeTeam: 'Barcelona', awayTeam: 'Opponent', date: new Date('2026-01-01'), status: 'finished' };
    const descendants = node => Array.isArray(node) ? node.flatMap(descendants) : node?.props ? [node, ...descendants(node.props.children)] : [];
    for (const [homeScore, awayScore, label] of [
        [3, 1, 'Victòria'],
        [1, 1, 'Empat'],
        [0, 2, 'Derrota'],
    ]) {
        const card = Card({ match: { ...base, homeScore, awayScore } });
        const nodes = descendants(card);
        assert(nodes.some(node => (node.props.accessibilityLabel || '').includes(`${label} del Barça`)));
        assert(!nodes.some(node => /match-outcome-(border|indicator)/.test(node.props.testID || '')));
        assert(!nodes.some(node => node.props.testID === 'match-outcome-indicator'));
        assert(!JSON.stringify(card).includes('backgroundImage'));
    }
    const classification = descendants(Card({ match: {
        ...base, homeScore: 3, awayScore: 1, knockoutOutcome: 'advanced',
    } }));
    assert(classification.some(node => (node.props.accessibilityLabel || '').includes('Classificat: Barça')));
    const eliminated = descendants(Card({ match: { ...base, homeScore: 0, awayScore: 2, knockoutOutcome: 'eliminated' } }));
    assert(eliminated.some(node => (node.props.accessibilityLabel || '').includes('Eliminat: Barça')));
    assert(![...classification, ...eliminated].some(node => /match-outcome-(border|indicator)/.test(node.props.testID || '')));
    const selected = Card({ match: { ...base, homeScore: 3, awayScore: 1 }, compact: true, isFilter: true });
    const plain = Card({ match: base, compact: true, mapSurface: true });
    assert(Object.assign({}, ...selected.props.style).borderWidth > Object.assign({}, ...plain.props.style).borderWidth, 'selected/filter state remains independently visible');
    const live = descendants(Card({ match: { ...base, status: 'live', homeScore: 3, awayScore: 1 } }));
    assert(!live.some(node => node.props.testID === 'match-outcome-border'));
});

test('unknown kickoffs show only the confirmation message and explicit phases are translated', () => {
    const Card = loadCard();
    const match = { id: 'future', homeTeam: 'Barcelona', awayTeam: 'Opponent', date: new Date('2030-10-10T00:00:00Z'), status: 'scheduled' };
    for (const compact of [false, true]) {
        const html = renderToStaticMarkup(React.createElement(Card, { compact, match: { ...match, stage: 'QUARTER_FINALS' } }));
        assert(html.includes('Horari per confirmar'));
        assert(html.includes('Quarts de final'));
        assert(!html.includes('--:--'));
        assert(!html.includes('>00:00<'));
        const explicit = renderToStaticMarkup(React.createElement(Card, { compact, match: { ...match, date: new Date('2030-10-10T18:00:00Z'), timeConfirmed: false, stage: 'LEAGUE_STAGE' } }));
        assert(explicit.includes('Horari per confirmar'));
        assert(explicit.includes('Fase de lliga'));
    }
    const unknown = renderToStaticMarkup(React.createElement(Card, { match }));
    assert(!unknown.includes('Fase de grups'));
});

test('date and phase share the top row above the smaller next-match label', () => {
    const Card = loadCard('MatchCard', { ...React, useState: initial => [initial, () => {}], memo: component => component });
    function nodes(node) { return Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : []; }
    for (const compact of [true, false]) {
        const tree = Card({ compact, mapSurface: compact, isNextMatch: compact, match: {
            homeTeam: 'Barcelona', awayTeam: 'Getafe', date: new Date('2030-10-10'), status: 'scheduled',
            competition: { name: 'Champions League' }, stage: 'SEMI_FINALS', knockoutLeg: 1,
        } });
        const row = nodes(tree).find(n => n.props.style?.flexDirection === 'row' && nodes(n).some(c => c.props.children === 'Anada'));
        assert(row && nodes(row).some(c => c.props.children === '1/2'));
        const date = row.props.children[0];
        assert.match(date.props.children, /10\/10\/30/);
        assert(!nodes(row).some(c => c.props.children === 'Proper partit'));
        if (compact) assert(nodes(tree).find(c => c.props.children === 'Proper partit').props.style.fontSize < date.props.style.fontSize);
    }
});

test('compact upcoming card displays the next match label once when requested', () => {
    const Card = loadCard();
    const html = renderToStaticMarkup(React.createElement(Card, { compact: true, isNextMatch: true, onToggleFilter: () => {}, match: {
        id: 'future', homeTeam: 'Barcelona', awayTeam: 'Getafe', date: new Date('2030-10-10'), status: 'scheduled',
    } }));
    assert.equal((html.match(/>Proper partit</g) || []).length, 1);
});

test('both compact and list cards display matchdays and give knockout phases priority over a round number', () => {
    const Card = loadCard();
    const match = { id: 'phase', homeTeam: 'Barcelona', awayTeam: 'Opponent', date: new Date('2030-10-10') };
    for (const compact of [false, true]) {
        for (const day of [2, 10, 18]) {
            const html = renderToStaticMarkup(React.createElement(Card, { compact, match: { ...match, stage: 'REGULAR_SEASON', matchday: day } }));
            assert(html.includes(`Jornada ${day}`));
            assert(html.includes(`>J${day}<`));
        }
        for (const round of ['Jornada 18', 'Regular Season - 18', '18']) {
            const html = renderToStaticMarkup(React.createElement(Card, { compact, match: { ...match, round } }));
            assert(html.includes('Jornada 18'));
        }
        const knockout = renderToStaticMarkup(React.createElement(Card, { compact, match: { ...match, stage: 'QUARTER_FINALS', matchday: 4 } }));
        assert(knockout.includes('Quarts de final'));
        assert(knockout.includes('>1/4<'));
        assert(!knockout.includes('Jornada 4'));
        const explicitRound = renderToStaticMarkup(React.createElement(Card, { compact, match: {
            ...match, stage: 'LEAGUE_STAGE', round: 'QUARTER_FINALS', matchday: 4,
        } }));
        assert(explicitRound.includes('Quarts de final'));
        assert(!explicitRound.includes('Jornada 4'));
        const unknown = renderToStaticMarkup(React.createElement(Card, { compact, match }));
        assert(!unknown.includes('Jornada'));
    }
});

test('early cup rounds and preliminary rounds always have visible phase labels', () => {
    const Card = loadCard();
    for (const [stage, label] of [['FIRST_ROUND', '1a ronda'], ['SECOND_ROUND', '2a ronda'], ['THIRD_ROUND', '3a ronda'],
        ['FOURTH_ROUND', '4a ronda'], ['LAST_64', 'Trenta-dosens de final'], ['PRELIMINARY_ROUND', 'Ronda preliminar']]) {
        const html = renderToStaticMarkup(React.createElement(Card, { match: {
            id: 'cup', homeTeam: 'Barcelona', awayTeam: 'Opponent', date: new Date('2030-01-01'),
            competition: { id: 'cup', name: 'Copa del Rey' }, status: 'scheduled', stage,
        } }));
        assert(html.includes(label), `missing ${stage}`);
    }
});

test('compact card taps only toggle the match filter and have no separate action row', () => {
    const Card = loadCard('MatchCard', { ...React, useState: initial => [initial, () => {}] });
    let switches = 0;
    let filters = 0;
    const tree = Card.type({ compact: true, onSwitchMatch: () => switches++, onToggleFilter: () => filters++, match: {
        id: 'future', homeTeam: 'Barcelona', awayTeam: 'Getafe', date: new Date('2030-10-10'), status: 'scheduled',
    } });
    const elements = node => Array.isArray(node) ? node.flatMap(elements) : node?.props ? [node, ...elements(node.props.children)] : [];
    const controls = elements(tree).filter(node => node.props.onPress);
    controls.find(node => node.props.accessibilityLabel.startsWith('Aplica filtre')).props.onPress();
    assert.equal(filters, 1);
    assert.equal(switches, 0);
    assert(!renderToStaticMarkup(React.createElement(Card, { compact: true, onToggleFilter() {}, match: { id: 'future', homeTeam: 'Barcelona', awayTeam: 'Getafe', date: new Date('2030-10-10') } })).includes('Troba bars'));
});

test('map stack keeps its gesture and accessible switch independent of filter taps', () => {
    const Stack = loadCard('MatchCardStack');
    const match = { id: 'men', category: 'masculino', homeTeam: 'Barcelona', awayTeam: 'Getafe', date: new Date('2030-10-10'), status: 'scheduled' };
    const alternativeMatch = { ...match, id: 'women', category: 'femenino', awayTeam: 'Chelsea' };
    const html = renderToStaticMarkup(React.createElement(Stack, { match, alternativeMatch, onSwitchMatch: () => {}, onToggleFilter: () => {} }));
    assert.equal((html.match(/>Chelsea</g) || []).length, 1, 'the alternative has one representation, not a preview plus a second card');
    assert.equal((html.match(/>Getafe</g) || []).length, 1);
    assert(html.includes('data-background="#F4E6CC"'));
    assert(!html.includes('Troba bars'));
    assert.doesNotMatch(html, />(Masculí|Femení)</);
    assert(!html.includes('Filtre actiu'));
    assert(!html.includes('Canviar de partit'));
    assert(html.includes('masculí'));
    const single = renderToStaticMarkup(React.createElement(Stack, { match, alternativeMatch: null, onToggleFilter: () => {} }));
    assert(!single.includes('Mostrar Barcelona - Chelsea'));
    let now = 1000;
    class Clock extends Date { static now() { return now; } }
    const hooks = { ...React, useMemo: factory => factory(), useRef: value => ({ current: value }), useState: value => [value, () => {}], useEffect() {}, useLayoutEffect() {} };
    const SwipeStack = loadCard('MatchCardStack', hooks, Clock);
    let switches = 0;
    let filters = 0;
    const tree = SwipeStack({ match, alternativeMatch, isFilter: true, onSwitchMatch: () => switches++, onToggleFilter: () => filters++ });
    const backCard = tree.props.children[0];
    assert.equal(backCard.props['aria-hidden'], true);
    assert.equal(backCard.props.children.props.match.id, 'women');
    assert.equal(backCard.props.children.props.isFilter, false, 'the alternative is never highlighted as selected');
    const frontLayer = tree.props.children[1].props.children;
    const frontCard = frontLayer.props.children;
    assert.equal(frontCard.props.isFilter, true, 'only the foreground match carries the active filter');
    const transforms = frontLayer.props.style.transform;
    assert('translateY' in transforms[0]);
    assert(!transforms.some(transform => 'translateX' in transform));
    const gesture = tree.props;
    const move = (dy, dx = 0, numberActiveTouches = 1) => ({ dx, dy, numberActiveTouches, vx: 0, vy: 0 });
    assert.equal(gesture.onStartShouldSetPanResponderCapture(), false);
    assert.equal(gesture.onMoveShouldSetPanResponderCapture(null, move(65)), true);
    assert.equal(gesture.onMoveShouldSetPanResponderCapture(null, move(6)), false);
    assert.equal(gesture.onMoveShouldSetPanResponderCapture(null, move(10, 65)), false);
    assert.equal(gesture.onMoveShouldSetPanResponderCapture(null, move(65, 0, 2)), false);
    gesture.onStartShouldSetPanResponderCapture();
    assert.equal(gesture.onMoveShouldSetPanResponderCapture(null, move(-10)), true);
    gesture.onPanResponderGrant();
    gesture.onPanResponderMove(null, move(-55));
    gesture.onPanResponderRelease(null, move(-55));
    frontCard.props.onToggleFilter();
    assert.equal(filters, 0, 'a swipe release must not activate the filter');
    assert.equal(switches, 1, 'a swipe release must not also activate the switch button');
    gesture.onPanResponderRelease(null, move(65));
    assert.equal(switches, 2);
    gesture.onPanResponderRelease(null, move(10));
    assert.equal(switches, 2);
    gesture.onPanResponderRelease(null, { ...move(20), vy: 0.8 });
    assert.equal(switches, 2, 'velocity alone cannot commit a card that has not crossed the position threshold');
    gesture.onStartShouldSetPanResponderCapture();
    frontCard.props.onLongPress();
    frontCard.props.onToggleFilter();
    assert.equal(filters, 0, 'holding without dragging must not activate the filter');
    gesture.onStartShouldSetPanResponderCapture();
    gesture.onMoveShouldSetPanResponderCapture(null, move(20));
    frontCard.props.onToggleFilter();
    assert.equal(filters, 0, 'a drag must not become a filter tap');
    gesture.onStartShouldSetPanResponderCapture();
    frontCard.props.onToggleFilter();
    assert.equal(filters, 1, 'the next deliberate tap must still work');
    assert.equal(frontCard.props.switchControl, undefined, 'the switch is not inside the front card');
    assert.equal(backCard.props.children.props.switchControl, undefined, 'the back card has no switch');
    frontCard.props.onSwitchMatch();
    assert.equal(switches, 3);
    assert.equal(filters, 1, 'the accessible action only switches the match');
    gesture.onPanResponderGrant();
    gesture.onPanResponderMove(null, move(80, 0, 2));
    gesture.onPanResponderRelease(null, move(80));
    assert.equal(switches, 3, 'a second finger cancels the exchange');
    gesture.onPanResponderGrant();
    gesture.onPanResponderMove(null, move(30));
    gesture.onPanResponderTerminate();
    assert.equal(switches, 3, 'an interrupted gesture never switches');
    frontCard.props.onSwitchMatch();
    assert.equal(switches, 4, 'a deliberate accessible action works after an interrupted gesture');
    const loneCard = SwipeStack({ match, alternativeMatch: null, onToggleFilter() {} });
    assert.equal(loneCard.props.children.length, 2);
    assert.equal(loneCard.props.style.paddingRight, undefined);
    loneCard.props.onStartShouldSetPanResponderCapture();
    now += 300;
    assert.equal(loneCard.props.onMoveShouldSetPanResponderCapture(null, move(65)), false);
});

test('match images cannot hijack a card gesture with the browser image drag', () => {
    const source = fs.readFileSync(path.join(__dirname, '../app/src/components/MatchCard.tsx'), 'utf8');
    const parsed = ts.createSourceFile('MatchCard.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let images = 0;
    function visit(node) {
        if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(parsed) === 'Image') {
            images++;
            const draggable = node.attributes.properties.find(prop => ts.isJsxAttribute(prop) && prop.name.text === 'draggable');
            assert.equal(draggable?.initializer?.expression?.kind, ts.SyntaxKind.FalseKeyword);
        }
        ts.forEachChild(node, visit);
    }
    visit(parsed);
    assert.equal(images, 2, 'both team crests and competition logos must yield to the card gesture');
});

test('animated exchanges keep exactly two distinct cards and reset before the next paint', () => {
    let refIndex = 0;
    const refs = [];
    let layoutEffects = [];
    let finish;
    let switched = false;
    const hooks = {
        ...React, useEffect() {}, useState: initial => [typeof initial === 'boolean' ? false : initial, () => {}], useMemo: create => create(),
        useRef(value) { const index = refIndex++; return refs[index] ||= { current: value }; },
        useLayoutEffect(effect) { layoutEffects.push(effect); },
    };
    const animated = {
        View: 'AnimatedView',
        Value: class {
            constructor(value) { this.value = value; }
            setValue(value) { this.value = value; }
            stopAnimation() {}
            interpolate() { return 0; }
        },
        timing: (value, { toValue }) => ({ start: callback => { finish = () => { value.setValue(toValue); callback?.({ finished: true }); }; } }),
    };
    const Stack = loadCard('MatchCardStack', hooks, Date, { Animated: animated });
    const men = { id: 'men', category: 'masculino', homeTeam: 'Barcelona', awayTeam: 'Getafe', date: new Date('2030-10-10') };
    const women = { ...men, id: 'women', category: 'femenino', awayTeam: 'Chelsea' };
    function render() {
        refIndex = 0;
        const tree = Stack({
            match: switched ? women : men, alternativeMatch: switched ? men : women,
            onSwitchMatch: () => { switched = !switched; }, onToggleFilter() {},
        });
        const cards = [tree.props.children[0], tree.props.children[1].props.children].filter(Boolean);
        assert.equal(cards.length, 2, 'no independent preview can duplicate the back card');
        assert.equal(new Set(cards.map(card => card.props.children.props.match.id)).size, 2);
        layoutEffects.forEach(effect => effect());
        layoutEffects = [];
        return tree;
    }
    for (const direction of [-1, 1]) {
        const tree = render();
        const offset = tree.props.children[1].props.children.props.style.transform[0].translateY;
        tree.props.onPanResponderGrant();
        tree.props.onPanResponderMove(null, { dy: direction * 80, numberActiveTouches: 1 });
        assert.equal(offset.value, direction * 80);
        tree.props.onPanResponderRelease(null, { dy: direction * 80, vy: 0 });
        assert.equal(offset.value, direction * 80, 'outgoing card stays in place until the animation finishes');
        finish();
        render();
        assert.equal(offset.value, 0, 'incoming card must be settled in the layout phase, not a later passive effect');
    }
});

test('exchange keeps the old transforms until the parent commits the new pair', () => {
    let refIndex = 0, finish, fallback, switchedAt;
    const refs = [];
    const hooks = { ...React, useEffect() {}, useLayoutEffect() {}, useMemo: create => create(),
        useState: initial => [initial, () => {}],
        useRef(value) { const i = refIndex++; return refs[i] ||= { current: value }; } };
    const animated = { View: 'AnimatedView', Value: class {
        constructor(value) { this.value = value; } setValue(value) { this.value = value; } stopAnimation() {}
    }, timing: (value, { toValue }) => ({ start: callback => {
        value.setValue(toValue);
        if (callback) finish = callback;
    } }) };
    const Stack = loadCard('MatchCardStack', hooks, Date, { Animated: animated }, {
        setTimeout: callback => { fallback = callback; return 1; }, clearTimeout() {},
    });
    const match = { id: 'one' }, alternativeMatch = { id: 'two' };
    const tree = Stack({ match, alternativeMatch, onSwitchMatch: () => { switchedAt = refs[0].current.value; } });
    tree.props.children[1].props.children.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } });
    finish({ finished: true });
    assert.equal(switchedAt, -48);
    assert.equal(refs[0].current.value, -48, 'outgoing card must not reappear before the parent commits');
    fallback();
    assert.equal(refs[0].current.value, 0, 'a no-op parent does not lock the control');
});

test('held drags change layer order at the threshold, reverse before release and settle within the two slots', () => {
    let refIndex = 0, stateIndex = 0, switches = 0, filters = 0;
    const refs = [], states = [], animations = [];
    const hooks = {
        ...React, useEffect() {}, useLayoutEffect() {}, useMemo: create => create(),
        useRef(value) { const i = refIndex++; return refs[i] ||= { current: value }; },
        useState(value) {
            const i = stateIndex++;
            if (!(i in states)) states[i] = value;
            return [states[i], next => { states[i] = next; }];
        },
    };
    const animated = {
        View: 'AnimatedView',
        Value: class {
            constructor(value) { this.value = value; }
            setValue(value) { this.value = value; }
            stopAnimation() {}
        },
        timing: (value, config) => ({
            start: callback => {
                animations.push({ value, ...config });
                value.setValue(config.toValue);
                callback?.({ finished: true });
            },
        }),
    };
    const Stack = loadCard('MatchCardStack', hooks, Date, { Animated: animated });
    const match = { id: 'men' }, alternativeMatch = { id: 'women' };
    const render = () => {
        refIndex = stateIndex = 0;
        return Stack({ match, alternativeMatch, onSwitchMatch: () => switches++, onToggleFilter: () => filters++ });
    };
    const inspect = tree => {
        const [back, frame] = tree.props.children;
        return {
            offset: frame.props.children.props.style.transform[0].translateY.value,
            reveal: back.props.style[1].transform[0].translateY.value,
            frontZ: frame.props.style[1].zIndex, backZ: back.props.style[1].zIndex,
            card: frame.props.children.props.children,
        };
    };
    for (const direction of [-1, 1]) {
        let tree = render();
        tree.props.onPanResponderGrant();
        for (const distance of [10, 47, 48, 90, 300, 49, 47, 0]) {
            tree.props.onPanResponderMove(null, { dy: direction * distance, numberActiveTouches: 1 });
            tree = render();
            const current = inspect(tree);
            assert.equal(current.offset, distance ? direction * distance : 0, 'the held card tracks the finger without a clamp or disappearance animation');
            assert.equal(current.reveal, Math.min(48, distance));
            assert.equal(current.backZ > current.frontZ, distance >= 48, 'order changes during the gesture and reverses when crossing back');
            assert.equal(tree.props.style.overflow, 'visible');
            assert.equal(switches, direction === -1 ? 0 : 1, 'data stays stable until release');
        }
        tree.props.onPanResponderRelease(null, { dy: 0, vy: 5 });
        assert.equal(inspect(render()).offset, 0);
        tree.props.onPanResponderGrant();
        tree.props.onPanResponderMove(null, { dy: direction * 80, numberActiveTouches: 1 });
        tree.props.onPanResponderRelease(null, { dy: direction * 80 });
        assert.equal(animations.at(-1).toValue, -48, 'the old front settles in the rear slot, not outside the deck');
        inspect(render()).card.props.onToggleFilter();
        assert.equal(filters, 0);
    }
    assert.equal(switches, 2);
    const tree = render();
    tree.props.onPanResponderGrant();
    tree.props.onPanResponderMove(null, { dy: -80, numberActiveTouches: 1 });
    tree.props.onPanResponderTerminate();
    assert.equal(inspect(render()).backZ, 1);
    assert.equal(inspect(render()).offset, 0);
    assert.equal(switches, 2);
    tree.props.onPanResponderGrant();
    tree.props.onPanResponderMove(null, { dy: -80, numberActiveTouches: 1 });
    tree.props.onPanResponderStart(null, { numberActiveTouches: 2 });
    tree.props.onPanResponderRelease(null, { dy: -80, numberActiveTouches: 0 });
    assert.equal(switches, 2, 'a second finger cancels even when neither finger moves afterwards');
    tree.props.onStartShouldSetPanResponderCapture();
    assert(tree.props.onMoveShouldSetPanResponderCapture(null, { dx: 0, dy: -12, numberActiveTouches: 1 }));
    tree.props.onPanResponderGrant();
    assert.equal(inspect(render()).offset, -12, 'capturing the gesture must not lose the initial finger displacement');
    tree.props.onPanResponderMove(null, { dy: -36, numberActiveTouches: 1 });
    assert.equal(inspect(render()).offset, -48);
    assert.equal(tree.props.onMoveShouldSetPanResponderCapture(null, { dx: 0, dy: -36, numberActiveTouches: 1 }), false, 'responder renegotiation cannot count the same displacement twice');
    assert.equal(inspect(render()).backZ, 2);
    tree.props.onPanResponderRelease(null, { dy: -36 });
    assert.equal(switches, 3, 'the threshold uses the full displacement, including movement before capture');
    assert(animations.every(animation => animation.duration === 0), 'reduced motion retains finger tracking without settling animations');
});

test('large back header keeps the 48-point gesture threshold but settles into measured slots', () => {
    let refIndex = 0, stateIndex = 0, switches = 0;
    const refs = [], states = [], animations = [];
    const hooks = {
        ...React, useEffect() {}, useLayoutEffect() {}, useMemo: create => create(),
        useRef(value) { const i = refIndex++; return refs[i] ||= { current: value }; },
        useState(value) { const i = stateIndex++; if (!(i in states)) states[i] = value; return [states[i], next => { states[i] = next; }]; },
    };
    const animated = {
        View: 'AnimatedView',
        Value: class { constructor(value) { this.value = value; } setValue(value) { this.value = value; } stopAnimation() {} },
        timing: (value, config) => ({ start: callback => { animations.push(config.toValue); value.setValue(config.toValue); callback?.({ finished: true }); } }),
    };
    const Stack = loadCard('MatchCardStack', hooks, Date, { Animated: animated });
    const render = () => {
        refIndex = stateIndex = 0;
        return Stack({ match: { id: 'm' }, alternativeMatch: { id: 'w' }, onSwitchMatch: () => switches++ });
    };
    let tree = render();
    tree.props.children[0].props.children.props.onHeaderLayout({ nativeEvent: { layout: { height: 84 } } });
    tree = render();
    assert.equal(tree.props.children[1].props.style[1].paddingTop, 84);
    tree.props.onPanResponderGrant();
    tree.props.onPanResponderMove(null, { dy: -47, numberActiveTouches: 1 });
    assert.equal(render().props.children[0].props.style[1].zIndex, 1);
    tree.props.onPanResponderRelease(null, { dy: -47 });
    assert.equal(switches, 0);
    tree = render();
    tree.props.onPanResponderGrant();
    tree.props.onPanResponderMove(null, { dy: -48, numberActiveTouches: 1 });
    assert.equal(render().props.children[0].props.style[1].zIndex, 2);
    tree.props.onPanResponderMove(null, { dy: -70, numberActiveTouches: 1 });
    assert.equal(render().props.children[0].props.style[1].transform[0].translateY.value, 70);
    tree.props.onPanResponderRelease(null, { dy: -70 });
    assert.deepEqual(animations.slice(-2), [84, -84]);
    assert.equal(switches, 1);
});

test('iOS exchanges ignore late completions after data changes or unmount and never mix animation drivers', () => {
    let refIndex = 0, pendingLayout, cleanup, dependencies;
    const refs = [], completions = [], drivers = [];
    const hooks = {
        ...React, useEffect() {}, useMemo: create => create(),
        useState: initial => [typeof initial === 'boolean' ? false : initial, () => {}],
        useRef(value) { const i = refIndex++; return refs[i] ||= { current: value }; },
        useLayoutEffect(effect, next) {
            if (!dependencies || next.some((value, i) => value !== dependencies[i])) {
                dependencies = next;
                pendingLayout = () => { cleanup?.(); cleanup = effect(); };
            }
        },
    };
    const animated = {
        View: 'AnimatedView',
        Value: class {
            constructor(value) { this.value = value; }
            setValue(value) { this.value = value; }
            stopAnimation() {}
            interpolate() { return 0; }
        },
        timing: (_value, config) => {
            drivers.push(config.useNativeDriver);
            return { start: callback => { if (callback) completions.push(callback); } };
        },
    };
    const Stack = loadCard('MatchCardStack', hooks, Date, { Platform: { OS: 'ios' }, Animated: animated });
    const men = { id: 'men', category: 'masculino', date: new Date('2030-10-10') };
    const women = { ...men, id: 'women', category: 'femenino' };
    let switches = 0;
    const render = (match = men, alternativeMatch = women) => {
        refIndex = 0;
        const tree = Stack({ match, alternativeMatch, onSwitchMatch: () => switches++, onToggleFilter() {} });
        pendingLayout?.(); pendingLayout = null;
        return tree;
    };
    const exchange = tree => tree.props.children[1].props.children.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } });
    exchange(render());
    exchange(render());
    assert.equal(completions.length, 1, 'unrelated renders cannot unlock an in-flight exchange');
    render(women, men);
    completions[0]({ finished: true });
    assert.equal(switches, 0, 'old data cannot switch the newly rendered pair');
    let tree = render(women, men);
    const offset = tree.props.children[1].props.children.props.style.transform[0].translateY;
    exchange(tree);
    completions[1]({ finished: true });
    assert.equal(switches, 1);
    assert.equal(offset.value, 0, 'completion settles the offset even if the parent does not change IDs');
    exchange(tree);
    completions[2]({ finished: false });
    exchange(tree);
    assert.equal(completions.length, 4, 'interrupted exchanges must not lock the deck');
    render(women, null);
    completions[3]({ finished: true });
    assert.equal(switches, 1, 'removing the alternative cancels its pending exchange');
    tree = render();
    exchange(tree);
    cleanup();
    completions[4]({ finished: true });
    assert.equal(switches, 1, 'unmount cancels callbacks before they update the map');
    assert(drivers.length >= 5);
    assert(drivers.every(driver => driver === false), 'gestures, animations and resets must use the same JS driver on iOS');
});

test('every catalogued female identity has a validated local crest, with distinct Levante clubs', () => {
    const file = path.join(__dirname, '../app/src/data/womenTeamCrests.ts');
    const module = { exports: {} };
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, {
        module, exports: module.exports,
        require: name => name.endsWith('.json') ? require(path.resolve(path.dirname(file), name)) : name,
    });
    const lookup = module.exports.getWomenTeamCrest;
    const manifest = require('../app/src/data/womenTeamCrests.json');
    const calendarNames = [
        'Alavés', 'Alhama', 'Arsenal', 'Athletic Club', 'Atlético Madrid', 'Avaldsnes IL',
        'Badalona', 'Barcelona', 'Bayern Munchen Frauen', 'Bayern Munich', 'Benfica', 'Brann',
        'Chelsea', 'Deportivo Alavés', 'Deportivo de La Coruña', 'Eintracht Frankfurt Frauen',
        'Espanyol', 'FC Badalona', 'FC Barcelona', 'FC Bayern München Ladies', 'Granada',
        'Granadilla Tenerife', 'Hammarby', 'Køge', 'Levante', 'Levante Las Planas', 'Logroño',
        'Madrid', 'Manchester City', 'OH Leuven', 'Olympique Lyon', 'Paris FC', 'Rayo Vallecano',
        'Real Betis', 'Real Madrid', 'Real Sociedad', 'Roma', 'Rosengård', 'SD Eibar',
        'Servette Chênois', 'Sevilla FC', 'Sporting de Huelva', 'St. Pölten', 'Valencia',
        'VFL Wolfsburg Frauen', 'Villarreal',
    ];
    for (const name of calendarNames) assert(lookup(name), `Missing calendar team ${name}`);
    for (const team of manifest) {
        for (const alias of team.names) assert(lookup(alias), `Missing alias ${alias}`);
        const bytes = fs.readFileSync(path.resolve(path.dirname(file), lookup(team.names[0])));
        assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
        assert(bytes.readUInt32BE(16) >= 16 && bytes.readUInt32BE(20) >= 16);
    }
    assert(lookup('Køge Women'));
    assert(lookup('FC Bayern München Ladies'));
    assert.notEqual(lookup('Levante'), lookup('Levante Las Planas'));
    assert.equal(lookup('Unknown FC'), undefined);
});

test('unknown crests leave empty slots and known crests render directly without initials', () => {
    const Card = loadCard();
    const html = renderToStaticMarkup(React.createElement(Card, { match: { id: 'unknown', homeTeam: 'Queens Park', awayTeam: { name: 'Unknown Club', badge: 'https://example.test/broken.png' }, date: new Date('2030-10-10') } }));
    assert(!html.includes('>QP</span>'));
    assert(!html.includes('>UC</span>'));
    assert(!html.includes('Equip: Queens Park'));
    assert(!html.includes('Equip: Unknown Club'));
    assert(html.includes('alt="Escut de Unknown Club"'));
    assert(!html.includes('alt="Escut de Queens Park"'));
});

test('crests are immediately visible, hide after failure and recover when their source changes', () => {
    const source = fs.readFileSync(path.join(__dirname, '../app/src/components/MatchCard.tsx'), 'utf8');
    const ast = ts.createSourceFile('MatchCard.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const fn = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name.text === 'TeamCrest');
    let failedSource;
    const warnings = [];
    const crest = vm.runInNewContext(ts.transpileModule(`(${fn.getText(ast)})`, {
        compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
    }).outputText, {
        React, View: 'div', Image: 'img', console: { warn: (...args) => warnings.push(args) },
        useState: () => [failedSource, value => { failedSource = value; }],
    });
    const props = { name: 'Barcelona', uri: 'https://example.test/crest.png', size: 38 };
    const image = crest(props).props.children;
    assert.equal(image.type, 'img');
    assert.notEqual(image.props.style.opacity, 0);
    assert.equal(image.props.transition, 0);
    assert.equal(image.props.cachePolicy, 'memory-disk');
    image.props.onError();
    assert.equal(warnings.length, 1);
    assert.equal(crest(props).props.children, false);
    assert.equal(crest({ ...props, uri: 'https://example.test/replacement.png' }).props.children.type, 'img');
    assert.equal(crest({ name: 'Unknown', size: 38 }).props.children, false);
    assert.equal(crest({ ...props, localSource: 42 }).props.children.props.source, 42);
});