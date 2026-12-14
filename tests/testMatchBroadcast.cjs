const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const moduleStub = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname, '../app/src/utils/matchBroadcast.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: moduleStub, exports: moduleStub.exports, Date });
const { barShowsMatch, nextBroadcastMatchId, confirmedBroadcastMatchIds, isRegisteredBar } = moduleStub.exports;

test('every fixture requires its own explicit broadcast, including the next match', () => {
    const bar = { id: 'registered', ownerId: 'owner', usuallyShowsBarca: true, broadcastingMatches: ['confirmed'] };
    assert.equal(barShowsMatch(bar, 'next'), false);
    assert.equal(barShowsMatch(bar, 'confirmed'), true);
    assert.equal(barShowsMatch(bar, 'other'), false);
    assert.equal(nextBroadcastMatchId([
        { id: 'women', date: new Date('2030-01-02'), category: 'femenino' },
        { id: 'men', date: new Date('2030-01-03'), category: 'masculino' },
        { id: 'cancelled', date: new Date('2030-01-01'), status: 'postponed' },
    ], new Date('2029-12-31').getTime()), 'women');
});

test('only real owner profiles enable filters and broadcasts, independently of subscription tier', () => {
    for (const bar of [
        { id: 'legacy' }, { id: 'osm_123', source: 'user_reported' },
        { id: 'seed', source: 'verified', verifiedAt: new Date() },
        { id: 'test', ownerId: 'review', isTestData: true },
        { id: 'pending', ownerId: 'owner', status: 'pending_checkout' }, { id: 'blank', ownerId: ' ' },
    ]) {
        assert.equal(isRegisteredBar(bar), false);
        assert.equal(barShowsMatch({ ...bar, broadcastingMatches: ['confirmed'] }, 'confirmed'), false);
    }
    assert.equal(isRegisteredBar({ id: 'free', ownerId: 'owner', tier: 'free' }), true);
    assert.equal(barShowsMatch({ id: 'free', ownerId: 'owner', tier: 'free', broadcastingMatches: ['confirmed'] }, 'confirmed'), true);
    const real = { id: 'real', ownerId: 'owner', broadcastingMatches: ['confirmed'] };
    assert.deepEqual([...confirmedBroadcastMatchIds([])], []);
    assert.deepEqual([...confirmedBroadcastMatchIds([{ ...real, broadcastingMatches: [] }])], []);
    assert.deepEqual([...confirmedBroadcastMatchIds([real])], ['confirmed']);
    assert.deepEqual([...confirmedBroadcastMatchIds([{ ...real, broadcastingMatches: [] }])], [], 'withdrawal disables the action again');
});

test('Firestore service and map eligibility agree on explicit real-owner broadcasts', async () => {
    const serviceModule = { exports: {} };
    const bars = [
        { id: 'free', ownerId: 'owner', tier: 'free', latitude: 41.4, longitude: 2.1, usuallyShowsBarca: true, broadcastingMatches: ['confirmed'] },
        { id: 'osm_123', source: 'user_reported', latitude: 41.4, longitude: 2.1, broadcastingMatches: ['unconfirmed'] },
    ];
    const source = fs.readFileSync(require('node:path').join(__dirname, '../app/src/services/barService.ts'), 'utf8');
    vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
        module: serviceModule, exports: serviceModule.exports, console,
        require: name => {
            if (name === 'firebase/firestore') return { collection: () => 'bars', getDocs: async () => ({ forEach: callback => bars.forEach(bar => callback({ id: bar.id, data: () => bar })) }) };
            if (name.includes('api/core')) return { executeRequest: async operation => ({ success: true, data: await operation() }) };
            if (name.includes('matchBroadcast')) return moduleStub.exports;
            if (name.includes('barNavigation')) return { getBarCoordinates: data => ({ latitude: data.latitude, longitude: data.longitude }) };
            return {};
        },
    });
    const ids = await serviceModule.exports.fetchBroadcastMatchIds(['next', 'confirmed', 'unconfirmed', 'other']);
    assert.deepEqual([...ids].sort(), ['confirmed']);
    assert.deepEqual(Array.from(await serviceModule.exports.fetchBarsForMatch('next'), bar => bar.id), []);
    assert.deepEqual(Array.from(await serviceModule.exports.fetchBarsForMatch('confirmed'), bar => bar.id), ['free']);
    assert.equal((await serviceModule.exports.fetchBarsForMatch('other')).length, 0);
});