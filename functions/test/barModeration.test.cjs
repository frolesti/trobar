const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateModeration, assertBarModerator, moderateBarRecord, moderateBar } = require('../lib/barModeration');
const input = extra => ({ barId: 'bar-123', hidden: true, expectedHidden: false, reason: 'El local ha tancat.', ...extra });
const code = expected => error => error.code === expected;

test('moderation validates action, bar identity and required reason; no anonymous access', async () => {
    assert.equal(validateModeration(input({ reason: '  Motiu vàlid  ' })).reason, 'Motiu vàlid');
    for (const invalid of [null, {}, input({ barId: '../private' }), input({ reason: 'curt' }),
        input({ reason: 'x'.repeat(501) }), input({ hidden: 'true' }), input({ expectedHidden: undefined })]) {
        assert.throws(() => validateModeration(invalid), code('invalid-argument'));
    }
    await assert.rejects(moderateBar.run({ data: input() }), code('unauthenticated'));
});

test('only an active verified moderator with both current and token permissions can change a bar', async () => {
    const account = extra => ({ disabled: false, emailVerified: true, customClaims: { barModerator: true }, ...extra });
    for (const claims of [{}, { role: 'user' }, { role: 'bar_owner' }, { barModerator: 'true' }]) {
        await assert.rejects(assertBarModerator({ getUser: async () => { throw new Error('should not read auth'); } }, 'uid', claims), code('permission-denied'));
    }
    for (const record of [account({ disabled: true }), account({ emailVerified: false }), account({ customClaims: {} })]) {
        await assert.rejects(assertBarModerator({ getUser: async () => record }, 'uid', { barModerator: true }), code('permission-denied'));
    }
    await assertBarModerator({ getUser: async () => account() }, 'uid', { barModerator: true });
    await assertBarModerator({ getUser: async () => account({ customClaims: { role: 'admin' } }) }, 'uid', { role: 'admin' });
});

function database() {
    const rows = new Map(), writes = [];
    let event = 0;
    const collection = path => ({ doc: id => {
        const record = `${path}/${id || `event-${++event}`}`;
        return { path: record, collection: name => collection(`${record}/${name}`) };
    } });
    return {
        rows, writes, collection,
        async runTransaction(callback) {
            const pending = [];
            const result = await callback({
                get: async ref => ({ exists: rows.has(ref.path), data: () => rows.get(ref.path) }),
                update: (ref, data) => pending.push([ref.path, { ...rows.get(ref.path), ...data }]),
                create: (ref, data) => pending.push([ref.path, data]),
            });
            pending.forEach(([path, value]) => { rows.set(path, value); writes.push(path); });
            return result;
        },
    };
}
test('hide and restore are atomic, audited and preserve ownership, votes, broadcasts and billing', async () => {
    const db = database();
    const original = { name: 'Un local', ownerId: 'owner', tier: 'premium', status: 'active', broadcastingMatches: ['match'], stripeSubscriptionId: 'unchanged' };
    db.rows.set('bars/bar-123', original);
    assert.deepEqual(await moderateBarRecord(db, 'moderator', input()), { hidden: true });
    const hidden = db.rows.get('bars/bar-123');
    for (const key of Object.keys(original)) assert.deepEqual(hidden[key], original[key]);
    const audit = [...db.rows.entries()].find(([path]) => path.startsWith('barModeration/'))[1];
    assert.equal(audit.actorId, 'moderator');
    assert.equal(audit.reason, 'El local ha tancat.');
    assert.equal(audit.previousHidden, false);
    assert(audit.createdAt);
    const written = db.writes.length;
    await assert.rejects(moderateBarRecord(db, 'moderator', input()), code('aborted'));
    assert.equal(db.writes.length, written, 'stale retries never create duplicate audit events');
    await moderateBarRecord(db, 'moderator', input({ hidden: true, expectedHidden: true }));
    assert.equal(db.writes.length, written, 'no transition produces no event');
    await moderateBarRecord(db, 'moderator', input({ hidden: false, expectedHidden: true, reason: 'Local comprovat de nou.' }));
    assert.equal(db.rows.get('bars/bar-123').moderationHidden, false);
    assert.equal(db.writes.length, 4);
    for (const key of Object.keys(original)) assert.deepEqual(db.rows.get('bars/bar-123')[key], original[key]);
    await assert.rejects(moderateBarRecord(db, 'moderator', input({ barId: 'missing' })), code('not-found'));
    assert.equal(db.writes.length, 4);
});
