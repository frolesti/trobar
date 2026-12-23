const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const destination = path.join(root, '.expo', 'notification-functions');
fs.mkdirSync(path.join(destination, 'lib'), { recursive: true });
for (const filename of ['notificationContent.js', 'notificationDelivery.js', 'notificationFunctions.js']) {
    fs.copyFileSync(path.join(root, 'functions', 'lib', filename), path.join(destination, 'lib', filename));
}
const lock = require('../functions/package-lock.json');
const lockedVersion = name => {
    const version = lock.packages[`node_modules/${name}`]?.version;
    if (!version) throw new Error(`Missing locked version for ${name}`);
    return version;
};
fs.writeFileSync(path.join(destination, 'package.json'), JSON.stringify({
    name: 'trobar-notifications', private: true, main: 'lib/notificationFunctions.js', engines: { node: '22' },
    dependencies: Object.fromEntries(['firebase-admin', 'firebase-functions'].map(name => [name, lockedVersion(name)])),
    overrides: { '@firebase/util': lockedVersion('@firebase/util') },
}, null, 2));
fs.writeFileSync(path.join(root, '.expo', 'notifications.firebase.json'), JSON.stringify({
    functions: [{ source: 'notification-functions', codebase: 'notifications' }],
}, null, 2));
console.log('Prepared isolated notifications codebase; nothing deployed.');