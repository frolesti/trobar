const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

async function setBarModerator(auth, { uid, email, revoke = false, apply = false }) {
    const account = await auth.getUser(uid);
    if (account.disabled || !account.emailVerified || account.email?.toLowerCase() !== email.toLowerCase()
        || !account.providerData.some(provider => provider.providerId === 'google.com' && provider.email?.toLowerCase() === email.toLowerCase())) {
        throw new Error('The UID must belong to this verified, active Google sign-in account.');
    }
    if (account.customClaims?.role === 'bar_owner') throw new Error('Use a dedicated moderator account, not a bar-owner account.');
    const claims = { ...account.customClaims };
    if (revoke) delete claims.barModerator;
    else claims.barModerator = true;
    if (!apply) return { applied: false, action: revoke ? 'revoke-bar-moderation' : 'grant-bar-moderation' };
    await auth.setCustomUserClaims(uid, claims);
    const updated = await auth.getUser(uid);
    if ((updated.customClaims?.barModerator === true) !== !revoke) throw new Error('The claim update could not be verified.');
    return { applied: true, action: revoke ? 'revoke-bar-moderation' : 'grant-bar-moderation' };
}
module.exports = { setBarModerator };

if (require.main === module) {
    const args = process.argv.slice(2);
    const value = flag => args.find(argument => argument.startsWith(`${flag}=`))?.slice(flag.length + 1);
    const projectId = value('--project'), uid = value('--uid'), email = value('--email');
    if (!projectId || !uid || !email || !email.includes('@')) {
        console.error('Usage: node functions\\scripts\\setBarModerator.cjs --project=PROJECT --uid=UID --email=EMAIL [--apply] [--revoke]');
        process.exitCode = 1;
    } else {
        const app = initializeApp({ credential: applicationDefault(), projectId });
        setBarModerator(getAuth(app), { uid, email, apply: args.includes('--apply'), revoke: args.includes('--revoke') })
            .then(result => console.log(JSON.stringify({ projectId, ...result })))
            .catch(error => { console.error('Moderator provisioning failed:', error.message); process.exitCode = 1; });
    }
}
