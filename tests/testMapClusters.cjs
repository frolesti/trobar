const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

async function harness() {
    const { default: Supercluster } = await import('supercluster');
    let cursor = 0;
    const memos = [];
    const module = { exports: {} };
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../app/src/hooks/useClusters.ts'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText, {
        exports: module.exports,
        require(name) {
            if (name === 'supercluster') return { __esModule: true, default: Supercluster };
            if (name === 'react') return {
                useMemo(create, deps) {
                    const i = cursor++;
                    if (!memos[i] || deps.some((value, j) => value !== memos[i].deps[j])) memos[i] = { value: create(), deps };
                    return memos[i].value;
                },
            };
            throw new Error(name);
        },
    });
    return props => { cursor = 0; return module.exports.useClusters(props); };
}

test('new and removed pins immediately update without any viewport gesture', async () => {
    const render = await harness();
    const bounds = [1.99, 40.99, 2.01, 41.01];
    const first = { id: 'one', latitude: 41, longitude: 2, data: { name: 'One' } };
    const second = { id: 'two', latitude: 41.001, longitude: 2.001, data: { name: 'Two' } };
    const base = { bounds, zoom: 18 };
    assert.equal(render({ ...base, points: [first] }).length, 1);
    const result = render({ ...base, points: [first, second] });
    assert.equal(result.length, 2);
    assert.deepEqual(Array.from(result, feature => feature.properties.pointId).sort(), ['one', 'two']);
    assert.equal(render({ ...base, points: [] }).length, 0);
});

test('changing cluster configuration recomputes visible pins without waiting for pan or zoom', async () => {
    const render = await harness();
    const points = [0, 1, 2].map(i => ({ id: String(i), latitude: 41 + i * 0.00001, longitude: 2, data: {} }));
    const base = { points, bounds: [1.99, 40.99, 2.01, 41.01], zoom: 14, minPoints: 3 };
    assert.equal(render({ ...base, radius: 60 }).length, 1);
    const ungrouped = render({ ...base, radius: 0 });
    assert.equal(ungrouped.length, 3, 'a rebuilt index must replace the old query result even when points and bounds are unchanged');
    assert(ungrouped.every(feature => !feature.properties.cluster));
});
