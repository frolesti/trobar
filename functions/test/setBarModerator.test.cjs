const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setBarModerator } = require('../scripts/setBarModerator.cjs');

function authFor(account) {
    let current = structuredClone(account);
    return {
        getUser: async uid => {
            assert.equal(uid, 'moderator');
            return structuredClone(current);
        },
        setCustomUserClaims: async (uid, claims) => {
            assert.equal(uid, 'moderator');
            current.customClaims = structuredClone(claims);
        },
        current: () => current,
    };
}

const account = {
    disabled: false,
    emailVerified: true,
    email: 'moderator@example.test',
    providerData: [{ providerId: 'google.com', email: 'moderator@example.test' }],
    customClaims: { role: 'user', existing: 'preserved' },
};

test('moderator provisioning previews, grants and revokes only the scoped claim', async () => {
    const auth = authFor(account);
    const input = { uid: 'moderator', email: 'MODERATOR@example.test' };
    assert.deepEqual(await setBarModerator(auth, input), { applied: false, action: 'grant-bar-moderation' });
    assert.deepEqual(auth.current().customClaims, account.customClaims);

    assert.deepEqual(await setBarModerator(auth, { ...input, apply: true }), { applied: true, action: 'grant-bar-moderation' });
    assert.deepEqual(auth.current().customClaims, { role: 'user', existing: 'preserved', barModerator: true });

    assert.deepEqual(await setBarModerator(auth, { ...input, apply: true, revoke: true }), { applied: true, action: 'revoke-bar-moderation' });
    assert.deepEqual(auth.current().customClaims, account.customClaims);
});

test('moderator provisioning rejects inactive, unverified, mismatched and non-Google accounts', async () => {
    for (const invalid of [
        { disabled: true },
        { emailVerified: false },
        { email: 'other@example.test' },
        { providerData: [{ providerId: 'password', email: account.email }] },
        { customClaims: { role: 'bar_owner' } },
    ]) {
        await assert.rejects(setBarModerator(authFor({ ...account, ...invalid }), {
            uid: 'moderator', email: account.email, apply: true,
        }));
    }
});
