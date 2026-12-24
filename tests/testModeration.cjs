const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { setBarModerator } = require('../functions/scripts/setBarModerator.cjs');

test('moderator provisioning previews by default, preserves unrelated claims, verifies Google identity and supports revocation', async () => {
    let account = { email: 'moderator@example.test', emailVerified: true, disabled: false,
        providerData: [{ providerId: 'google.com', email: 'moderator@example.test' }], customClaims: { existing: 'kept' } };
    const writes = [];
    const auth = {
        getUser: async uid => { assert.equal(uid, 'exact-uid'); return account; },
        setCustomUserClaims: async (uid, claims) => { writes.push([uid, claims]); account = { ...account, customClaims: claims }; },
    };
    const options = { uid: 'exact-uid', email: 'moderator@example.test' };
    assert.equal((await setBarModerator(auth, options)).applied, false);
    assert.equal(writes.length, 0);
    await setBarModerator(auth, { ...options, apply: true });
    assert.deepEqual(account.customClaims, { existing: 'kept', barModerator: true });
    await setBarModerator(auth, { ...options, apply: true, revoke: true });
    assert.deepEqual(account.customClaims, { existing: 'kept' });
    for (const extra of [{ emailVerified: false }, { disabled: true }, { email: 'different@example.test' },
        { providerData: [{ providerId: 'password' }] }, { customClaims: { role: 'bar_owner' } }]) {
        const valid = account;
        account = { ...account, ...extra };
        await assert.rejects(setBarModerator(auth, { ...options, apply: true }));
        account = valid;
    }
    assert.equal(writes.length, 2);
});

function service() {
    let docs = [], response = { data: { hidden: true } };
    const calls = [];
    class Timestamp { toDate() { return new Date('2026-01-01T10:00:00Z'); } }
    const exports = {};
    const code = ts.transpileModule(fs.readFileSync(require.resolve('../app/src/services/moderationService.ts'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText;
    new Function('require', 'exports', code)(name => {
        if (name === '../config/firebase') return { db: 'mock-db', functions: 'mock-functions' };
        if (name === 'firebase/functions') return { httpsCallable: (_functions, method) => async input => { calls.push({ method, input }); return response; } };
        if (name === 'firebase/firestore') return {
            Timestamp, collection: (_db, ...path) => path.join('/'), documentId: () => '__name__',
            query: (...constraints) => { calls.push(constraints); return constraints; },
            orderBy: (...args) => ['orderBy', ...args], startAfter: cursor => ['startAfter', cursor],
            limit: count => ['limit', count], getDocs: async () => ({ docs, size: docs.length }),
        };
        throw new Error(`Unexpected dependency ${name}`);
    }, exports);
    return { api: exports, calls, Timestamp,
        documents: value => { docs = value; }, response: value => { response = value; },
    };
}
test('moderation inbox reads structured bar ids and legacy links with bounded pagination', async () => {
    const { api, calls, Timestamp, documents } = service();
    assert.equal(api.reportBarId('Local: Un local\nIdentificador: bar-123\nMotiu: El local ha tancat\n\n'), 'bar-123');
    assert.equal(api.reportBarId('Identificador: ../private'), undefined);
    assert.equal(api.reportBarId('Local: Un local\nIdentificador: ../private\nMotiu: Prova'), undefined);
    documents([{ id: 'report', data: () => ({ subject: 'Un avís', message: 'Local: Un local\nIdentificador: bar-123\nMotiu: Tancat', createdAt: new Timestamp(), email: 'private@example.test' }) }]);
    const page = await api.listModerationReports();
    assert.equal(page.items[0].barId, 'bar-123');
    assert.equal(page.cursor, null);
    assert.equal('email' in page.items[0], false);
    assert.deepEqual(calls[0].at(-1), ['limit', 30]);
    documents([{ id: 'structured-report', data: () => ({ subject: 'No es pot veure el Barça', message: '', barId: 'bar-123', createdAt: new Timestamp() }) }]);
    const structured = await api.listModerationReports();
    assert.equal(structured.items[0].barId, 'bar-123');
    assert.equal(structured.items[0].message, '');
    documents(Array.from({ length: 30 }, (_, index) => ({ id: String(index), data: () => ({ name: `Bar ${index}`, moderationHidden: index === 1 }) })));
    const bars = await api.listModerationBars();
    assert.equal(bars.items[1].hidden, true);
    assert.equal(bars.cursor.id, '29');
    await api.listModerationBars(bars.cursor);
    assert.deepEqual(calls.at(-1)[2], ['startAfter', bars.cursor]);
    documents([{ id: 'broken', data: () => ({}) }]);
    await assert.rejects(api.listModerationReports(), /incompletes/);
});
test('moderation submits the expected visibility and accepts only an exact server confirmation', async () => {
    const { api, calls, response } = service();
    const bar = { id: 'bar-123', name: 'Un local', hidden: false };
    assert.equal(await api.setBarHidden(bar, 'Local tancat'), true);
    assert.deepEqual(calls[0], { method: 'moderateBar', input: { barId: 'bar-123', hidden: true, expectedHidden: false, reason: 'Local tancat' } });
    for (const invalid of [{}, { data: {} }, { data: { hidden: 'true' } }, { data: { hidden: false } }]) {
        response(invalid);
        await assert.rejects(api.setBarHidden(bar, 'Local tancat'), /confirmar/);
    }
});
test('review inbox requires the token admin claim, not a profile role or bar moderator', () => {
    const read = path => require('node:fs').readFileSync(require.resolve(path), 'utf8');
    const auth = read('../app/src/context/AuthContext.tsx');
    const admin = read('../app/src/screens/Admin/AdminScreen.tsx');
    const claim = auth.match(/canModerateReviews:\s*([^,\n]+)/)[1];
    const gate = admin.match(/const canReview = ([^;]+)/)[1];
    for (const roleClaim of ['user', 'bar_owner', undefined, 'admin']) {
        const canModerateReviews = require('node:vm').runInNewContext(claim, { roleClaim });
        const user = { role: 'admin', canModerateBars: true, canModerateReviews };
        assert.equal(require('node:vm').runInNewContext(gate, { user }), roleClaim === 'admin');
    }
    assert.match(admin, /canReview && isFocused && <ReviewQueue/);
});
