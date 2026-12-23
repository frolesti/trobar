const { test } = require('node:test');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, deleteDoc, serverTimestamp } = require('firebase/firestore');

test('notification tokens and location are owner-private and delivery state is client-inaccessible', {
    skip: !process.env.FIRESTORE_EMULATOR_HOST,
}, async () => {
    const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
    const env = await initializeTestEnvironment({
        projectId: 'demo-trobar-notifications',
        firestore: {
            host,
            port: Number(port),
            rules: fs.readFileSync(require.resolve('../firebase/firestore/firestore.rules'), 'utf8'),
        },
    });
    try {
        const alice = env.authenticatedContext('alice').firestore();
        const bob = env.authenticatedContext('bob').firestore();
        const guest = env.unauthenticatedContext().firestore();
        const token = { token: 'ExpoPushToken[valid_token-123]', platform: 'ios', updatedAt: serverTimestamp() };
        const aliceToken = doc(alice, 'users/alice/pushDevices/device-hash');

        await assertSucceeds(setDoc(aliceToken, token));
        await assertSucceeds(getDoc(aliceToken));
        await assertSucceeds(deleteDoc(aliceToken));
        await assertFails(getDoc(doc(bob, 'users/alice/pushDevices/device-hash')));
        await assertFails(setDoc(doc(bob, 'users/alice/pushDevices/device-hash'), token));
        await assertFails(setDoc(doc(guest, 'users/alice/pushDevices/device-hash'), token));
        await assertFails(setDoc(doc(alice, 'users/alice/pushDevices/invalid'), {
            ...token, token: 'not-an-expo-token',
        }));
        await assertFails(setDoc(doc(alice, 'users/alice/pushDevices/invalid-platform'), {
            ...token, platform: 'web',
        }));

        const area = doc(alice, 'users/alice/notificationPrivate/area');
        await assertSucceeds(setDoc(area, {
            latitude: 41.38, longitude: 2.17, consent: 'foreground', updatedAt: serverTimestamp(),
        }));
        await assertSucceeds(getDoc(area));
        await assertFails(getDoc(doc(bob, 'users/alice/notificationPrivate/area')));
        await assertFails(setDoc(doc(alice, 'users/alice/notificationPrivate/invalid'), {
            latitude: 91, longitude: 2.17, consent: 'foreground', updatedAt: serverTimestamp(),
        }));
        await assertFails(setDoc(doc(alice, 'users/alice/notificationPrivate/area'), {
            latitude: 41.38, longitude: 2.17, consent: 'background', updatedAt: serverTimestamp(),
        }));

        await assertFails(getDoc(doc(alice, 'users/alice/notificationDeliveries/event-hash')));
        await assertFails(setDoc(doc(alice, 'users/alice/notificationDeliveries/event-hash'), { state: 'sent' }));
        await assertFails(getDoc(doc(alice, 'notificationJobs/event-hash')));
        await assertFails(setDoc(doc(alice, 'notificationJobs/event-hash'), { state: 'queued' }));
    } finally {
        await env.cleanup();
    }
});
