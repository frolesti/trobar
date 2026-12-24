const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];
const text = node => Array.isArray(node) ? node.map(text).join('') : node?.props ? (node.props.message || '') + text(node.props.children) : ['string', 'number'].includes(typeof node) ? String(node) : '';
function load(file, importer) {
    const module = { exports: {} };
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve(file), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
    }).outputText, { module, exports: module.exports, require: importer, console: { info() {} } });
    return module.exports;
}
function harness({ user = { id: 'alice' }, ownerId, readOnly = false, initial = { summary: { up: 3, down: 0 }, vote: null }, save = async () => {} } = {}) {
    const slots = [], effects = [], calls = [], subscriptions = [];
    let index = 0, dirty = false;
    const props = { barId: 'bar', ownerId, readOnly, onRequestLogin: () => calls.push('login'), onReportProblem: () => calls.push('report') };
    const hooks = { ...React,
        useState(initial) {
            const i = index++;
            if (!(i in slots)) slots[i] = initial;
            return [slots[i], value => {
                const next = typeof value === 'function' ? value(slots[i]) : value;
                if (!Object.is(next, slots[i])) { slots[i] = next; dirty = true; }
            }];
        },
        useRef(initial) { const i = index++; return slots[i] || (slots[i] = { current: initial }); },
        useEffect(effect, deps) {
            const i = index++;
            const old = slots[i];
            if (!old || deps.some((value, j) => value !== old.deps[j])) {
                slots[i] = { deps };
                effects.push(() => { old?.cleanup?.(); slots[i].cleanup = effect(); });
            }
        },
    };
    const Component = load('../app/src/components/BarCommunityVotes.tsx', name => {
        if (name === 'react') return hooks;
        if (name === 'react-native') return { Platform: { OS: 'web', select: value => value.web }, View: 'View', TouchableOpacity: 'Button', ActivityIndicator: 'Spinner', StyleSheet: { create: value => value } };
        if (name.endsWith('AppAction')) return { __esModule: true, default: 'Button' };
        if (name.includes('AuthContext')) return { useAuth: () => ({ user }) };
        if (name.endsWith('AlertBanner')) return { showAlert: value => calls.push(value) };
        if (name.includes('editorialTheme')) return { EDITORIAL: {} };
        if (name.includes('errorHandler')) return { getUserFriendlyError: () => 'No hem pogut desar el vot.' };
        if (name.includes('barVoteService')) return {
            subscribeToBarVotes(barId, uid, next, error) {
                const subscription = { barId, uid, next, error, stopped: false };
                subscriptions.push(subscription);
                if (initial) next(initial);
                return () => { subscription.stopped = true; };
            },
            saveBarVote: async (...args) => { calls.push(args); await save(...args); },
        };
        return { __esModule: true, default: name.endsWith('AppText') ? 'Text' : name.endsWith('UserNotice') ? 'Notice' : 'Icon' };
    }).default;
    function render() {
        let tree, iterations = 0;
        do {
            assert(++iterations < 10, 'render must settle');
            index = 0; dirty = false;
            tree = Component(props);
            effects.splice(0).forEach(effect => effect());
        } while (dirty);
        return tree;
    }
    return {
        calls, props, subscriptions, render,
        button: label => nodes(render()).find(node => node.type === 'Button' && (node.props.accessibilityLabel === label || text(node) === label)),
        emit: value => subscriptions.at(-1).next(value),
        unmount: () => slots.forEach(slot => slot?.cleanup?.()),
    };
}
const up = 'Aquí sí que es veu el Barça', down = 'Aquí no he pogut veure el Barça';
const flush = () => new Promise(resolve => setImmediate(resolve));

test('thumbs are accessible, show counts below and guests without an owner get the sign-in action', () => {
    const guest = harness({ user: null });
    const button = guest.button(up);
    assert.equal(button.props.disabled, false);
    button.props.onPress();
    assert.deepEqual(guest.calls, ['login']);
    const options = nodes(guest.render()).filter(node => node.type === 'View' && nodes(node).some(child => child.props.accessibilityLabel === up));
    const option = options.at(-1);
    assert.equal(option.props.children[0].type, 'Button');
    assert.equal(option.props.children[1].props.children, 3);
    assert(nodes(guest.render()).some(node => node.type === 'Icon' && node.props.name === 'thumbs-up'));
    assert(nodes(guest.render()).some(node => node.type === 'Icon' && node.props.name === 'thumbs-down'));
});

test('map feedback puts the count before each thumb and uses fill, not a check, for selection', () => {
    const ui = harness({ initial: { summary: { up: 0, down: 1 }, vote: 'down' } });
    assert.equal(ui.button(up).props.style[0].borderWidth, 1, 'profile keeps its outlined buttons');
    ui.props.mapCard = true;
    for (const vote of [null, 'up', 'down']) {
        ui.emit({ summary: { up: 12, down: 1 }, vote });
        for (const [choice, label, count] of [['up', `${up}, 12 vots a favor`, 12], ['down', `${down}, 1 vot en contra`, 1]]) {
            const button = ui.button(label);
            assert.equal(button.props.style.borderWidth ?? 0, 0);
            assert.equal(button.props.style.flexDirection, 'row');
            assert.equal(button.props.accessibilityState.selected, vote === choice);
            assert.equal(button.props['aria-pressed'], vote === choice);
            const children = nodes(button).slice(1);
            assert.deepEqual(children.map(child => child.type), ['Text', 'Icon']);
            assert.equal(children[0].props.children, count);
            assert.equal(children[1].props.name, vote === choice ? `thumb-${choice}` : `thumbs-${choice}`);
        }
    }
    const tree = nodes(ui.render());
    const feedbackRow = tree.find(node => node.type === 'View' && node.props.style?.some?.(style => style?.minHeight === 48 && style.flexWrap === 'wrap'));
    assert(feedbackRow, 'map-card question and vote controls reflow in a full-width row');
    assert.equal(ui.button(`${up}, 12 vots a favor`).props.style.minHeight, 48, 'each vote target remains comfortable');
    const warning = tree.find(node => node.props.testID === 'bar-vote-warning');
    const report = tree.find(node => node.type === 'Button' && text(node) === 'Informa d’un problema');
    assert(!warning && report, 'a positive majority does not show a warning');
    assert.equal(report.props.style[0].minHeight, 44);
    assert.equal(report.props.style.at(-1).alignSelf, 'flex-start');
    report.props.onPress();
    assert.deepEqual(ui.calls, ['report']);
});

test('map votes do not invent totals while loading and keep counts when saving', () => {
    const ui = harness({ initial: null });
    ui.props.mapCard = true;
    assert.equal(ui.button(up).props.disabled, true);
    assert.equal(text(ui.button(up)), '');
    ui.emit({ summary: { up: 0, down: 2 }, vote: null });
    const label = `${up}, 0 vots a favor`;
    ui.button(label).props.onPress();
    const pending = ui.button(label);
    assert.equal(text(pending), '0');
    assert(pending.props.accessibilityState.busy && pending.props.disabled);
    assert(nodes(pending).some(node => node.type === 'Spinner'));
    assert(nodes(ui.render()).some(node => node.props.testID === 'bar-vote-warning'));
    assert(ui.button('Informa d’un problema').props.disabled);
});

test('votes block duplicate taps, retain old totals on failure and explicitly offer retry through the same buttons', async () => {
    let reject;
    const ui = harness({ save: () => new Promise((_, no) => { reject = no; }) });
    const button = ui.button(down);
    button.props.onPress();
    button.props.onPress();
    assert.equal(ui.calls.length, 1);
    assert.equal(ui.button(up).props.disabled, true);
    reject(new Error('offline'));
    await flush();
    assert.equal(ui.button(up).props.disabled, false);
    assert(text(ui.render()).includes('No hem pogut desar el vot.'));
    assert(!nodes(ui.render()).some(node => node.props.testID === 'bar-vote-warning'));
    ui.emit({ summary: { up: 2, down: 1 }, vote: 'down' });
    assert.equal(ui.button(down).props.accessibilityState.selected, true);
    assert.equal(ui.button(down).props['aria-pressed'], true);
    ui.button(down).props.onPress();
    assert.deepEqual(ui.calls.at(-1), ['bar', 'alice', null]);
    assert(!nodes(ui.render()).some(node => node.props.testID === 'bar-vote-warning'));
});

test('only a strict negative majority exposes an accessible warning and its explanation on demand', () => {
    for (const mapCard of [false, true]) {
        const ui = harness();
        ui.props.mapCard = mapCard;
        ui.render();
        for (const [upCount, downCount, expected] of [[0, 0, false], [2, 2, false], [3, 2, false], [1, 2, true]]) {
            ui.emit({ summary: { up: upCount, down: downCount }, vote: null });
            const tree = nodes(ui.render());
            const warning = tree.find(node => node.props.testID === 'bar-vote-warning');
            assert.equal(!!warning, expected);
            assert(!text(ui.render()).includes('Sembla que aquí no es pot veure el partit.'));
            if (warning) {
                assert.equal(warning.props.accessibilityRole, 'button');
                assert.equal(warning.props.accessibilityLabel, 'Avís sobre els vots');
                assert.equal(warning.props.style.width, 44);
                warning.props.onPress();
                assert.equal(ui.calls.at(-1).message, 'Sembla que aquí no es pot veure el partit.');
                assert.equal(ui.calls.at(-1).duration, 0);
            }
        }
        ui.emit({ summary: { up: 2, down: 2 }, vote: null });
        assert(!nodes(ui.render()).some(node => node.props.testID === 'bar-vote-warning'));
    }
});

test('pressing the selected vote requests removal, retains selection on failure and permits retry', async () => {
    let reject;
    const ui = harness({ initial: { summary: { up: 1, down: 0 }, vote: 'up' }, save: () => new Promise((_, no) => { reject = no; }) });
    ui.button(up).props.onPress();
    assert.deepEqual(ui.calls, [['bar', 'alice', null]]);
    assert.equal(ui.button(up).props.accessibilityState.busy, true);
    reject(new Error('offline'));
    await flush();
    assert.equal(ui.button(up).props.accessibilityState.selected, true);
    assert(text(ui.render()).includes('No hem pogut desar el vot.'));
    ui.button(up).props.onPress();
    assert.deepEqual(ui.calls, [['bar', 'alice', null], ['bar', 'alice', null]]);
});

test('signed-in thumbs stay visible while waiting and route each choice only once ready', () => {
    for (const [label, choice] of [[up, 'up'], [down, 'down']]) {
        const ui = harness({ initial: null });
        ui.props.onReportProblem = undefined;
        assert.equal(ui.button(label).props.disabled, true);
        ui.button(label).props.onPress();
        assert.deepEqual(ui.calls, []);
        assert(!text(ui.render()).includes('Informar'));
        ui.emit({ summary: { up: 3, down: 1 }, vote: null });
        assert.equal(ui.button(label).props.disabled, false);
        ui.button(label).props.onPress();
        assert.deepEqual(ui.calls, [['bar', 'alice', choice]]);
    }
});

test('owners and read-only tutorials cannot vote; a failed load is not presented as zero votes', () => {
    for (const options of [{ ownerId: 'alice' }, { readOnly: true }]) {
        const ui = harness(options);
        assert.equal(ui.button(up).props.disabled, true);
        ui.button(up).props.onPress();
        assert.equal(ui.calls.length, 0);
    }
    const ui = harness({ initial: null });
    assert.equal(ui.button(up).props.disabled, true);
    ui.subscriptions[0].error(new Error('permission denied'));
    assert(text(ui.render()).includes('No hem pogut carregar els vots.'));
    assert.equal(ui.button(down).props.disabled, true);
    assert(!text(ui.render()).includes('0'));
    ui.button('Torna-ho a provar').props.onPress();
    ui.render();
    assert.equal(ui.subscriptions[0].stopped, true);
    assert.equal(ui.subscriptions.length, 2);
});

test('a late vote failure from another venue cannot change the active card', async () => {
    let reject;
    const ui = harness({ save: () => new Promise((_, no) => { reject = no; }) });
    ui.button(up).props.onPress();
    ui.props.barId = 'another-bar';
    ui.render();
    reject(new Error('late failure'));
    await flush();
    assert(!text(ui.render()).includes('No hem pogut desar el vot.'));
    assert.equal(ui.button(up).props.disabled, false);
    assert.equal(ui.subscriptions[0].stopped, true);
    ui.unmount();
    assert.equal(ui.subscriptions[1].stopped, true);
});

test('live data waits for the private vote and never clears a stream error with an unrelated aggregate update', () => {
    const listeners = [], received = [], errors = [];
    const service = load('../app/src/services/barVoteService.ts', name => {
        if (name.includes('config/firebase')) return { db: {} };
        if (name === 'firebase/firestore') return {
            doc: (_, ...parts) => parts.join('/'),
            onSnapshot(ref, next, error) {
                const listener = { ref, next, error, stopped: false };
                listeners.push(listener);
                return () => { listener.stopped = true; };
            },
        };
        throw new Error(`Unexpected dependency ${name}`);
    });
    const stop = service.subscribeToBarVotes('bar', 'alice', state => received.push(state), error => errors.push(error));
    const snapshot = data => ({ exists: () => data !== null, data: () => data });
    listeners[0].next(snapshot({ up: 4, down: 1 }));
    assert.equal(received.length, 0);
    listeners[1].next(snapshot({ choice: 'up' }));
    assert.equal(received[0].vote, 'up');
    listeners[1].error(new Error('private vote unavailable'));
    listeners[0].next(snapshot({ up: 5, down: 1 }));
    assert.equal(received.length, 1);
    assert.equal(errors.length, 1);
    stop();
    assert(listeners.every(listener => listener.stopped));
    service.subscribeToBarVotes('other-bar', undefined, state => received.push(state), error => errors.push(error));
    listeners[2].next(snapshot(null));
    assert.equal(received[1].summary.up, 0);
    listeners[2].next(snapshot({ up: -1, down: 0 }));
    assert.equal(errors.length, 2);
});
