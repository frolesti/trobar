const { execSync } = require('node:child_process');
const path = require('node:path');
const { fixtureIdentity, parseCalendar } = require('../functions/lib/matchSync');

function identity(match) {
    const date = match.utcDate || match.timestamp;
    const home = typeof match.homeTeam === 'string' ? match.homeTeam : match.homeTeam?.name;
    const away = typeof match.awayTeam === 'string' ? match.awayTeam : match.awayTeam?.name;
    if (!date || !Number.isFinite(Date.parse(date)) || !home || !away || !match.competition?.name
        || !['masculino', 'femenino'].includes(match.category)) return undefined;
    return fixtureIdentity(date, home, away, match.competition.name, match.category);
}

function planRecovery(matches, fixtures) {
    const byIdentity = new Map();
    for (const fixture of fixtures) {
        const key = identity(fixture);
        if (!key || !Number.isInteger(fixture.matchday) || fixture.matchday < 1) continue;
        const previous = byIdentity.get(key);
        byIdentity.set(key, previous && (previous.id !== fixture.id || previous.matchday !== fixture.matchday)
            ? { ambiguous: true } : previous?.ambiguous ? previous : fixture);
    }
    return matches.flatMap(match => {
        if (match.duplicateOf) return [];
        const fixture = byIdentity.get(identity(match));
        if (!fixture || fixture.ambiguous || match.matchday === fixture.matchday) return [];
        return [{ id: match.id, name: match.name, updateTime: match.updateTime,
            previous: match.matchday ?? null, matchday: fixture.matchday }];
    });
}

function decode(value) {
    if (value.mapValue) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([key, field]) => [key, decode(field)]));
    if (value.integerValue !== undefined) return Number(value.integerValue);
    return value.stringValue ?? value.timestampValue ?? value.booleanValue ?? value.nullValue;
}

async function main() {
    const apply = process.argv.includes('--apply');
    const gcloud = path.join(process.env.LOCALAPPDATA, 'Google/Cloud SDK/google-cloud-sdk/bin/gcloud.cmd');
    const token = execSync(`"${gcloud}" auth print-access-token`, { encoding: 'utf8', windowsHide: true }).trim();
    const headers = { Authorization: `Bearer ${token}` };
    async function read(url, requestHeaders = headers) {
        const response = await fetch(url, { headers: requestHeaders, signal: AbortSignal.timeout(20000) });
        if (!response.ok) throw new Error(`Metadata read HTTP ${response.status} (${new URL(url).hostname})`);
        return response;
    }
    const secret = await (await read('https://secretmanager.googleapis.com/v1/projects/trobar-1123f/secrets/MATCH_SYNC_CONFIG/versions/latest:access')).json();
    const config = JSON.parse(Buffer.from(secret.payload.data, 'base64').toString('utf8'));
    const provider = await (await read('https://api.football-data.org/v4/teams/81/matches?limit=200', {
        'X-Auth-Token': config.footballDataApiKey,
    })).json();
    if (!Array.isArray(provider.matches) || !provider.matches.length) throw new Error('Empty fixture provider response');
    const fixtures = provider.matches.map(fixture => ({ ...fixture, category: 'masculino' }));
    for (const [category, url] of [['femenino', config.womenCalendarUrl], ['masculino', config.menCalendarUrl]]) {
        const calendar = await read(url, {});
        fixtures.push(...parseCalendar(await calendar.text(), category));
    }
    const root = 'https://firestore.googleapis.com/v1/projects/trobar-1123f/databases/(default)/documents';
    const matches = [];
    let next = '';
    do {
        const page = await (await read(`${root}/matches?pageSize=1000&pageToken=${encodeURIComponent(next)}`)).json();
        matches.push(...(page.documents || []).map(document => ({
            ...Object.fromEntries(Object.entries(document.fields).map(([key, field]) => [key, decode(field)])),
            id: document.name.split('/').pop(), name: document.name, updateTime: document.updateTime,
        })));
        next = page.nextPageToken || '';
    } while (next);
    const planned = planRecovery(matches, fixtures);
    console.log(JSON.stringify({ mode: apply ? 'apply' : 'preview', providerFixtures: fixtures.length,
        explicitMatchdays: fixtures.filter(fixture => Number.isInteger(fixture.matchday) && fixture.matchday > 0).length,
        planned: planned.length, changes: planned.map(({ id, previous, matchday }) => ({ id, previous, matchday })) }, null, 2));
    let updated = 0;
    if (apply) for (const match of planned) {
        if (!match.updateTime) throw new Error(`Missing update precondition for ${match.id}`);
        const query = new URLSearchParams({ 'currentDocument.updateTime': match.updateTime, 'updateMask.fieldPaths': 'matchday' });
        const response = await fetch(`https://firestore.googleapis.com/v1/${match.name}?${query}`, {
            method: 'PATCH', headers: { ...headers, 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(20000),
            body: JSON.stringify({ fields: { matchday: { integerValue: String(match.matchday) } } }),
        });
        if (!response.ok) throw new Error(`Matchday update HTTP ${response.status} (${match.id})`);
        const saved = await response.json();
        if (Number(saved.fields?.matchday?.integerValue) !== match.matchday) throw new Error(`Matchday verification failed (${match.id})`);
        updated++;
    }
    console.log(JSON.stringify({ updated }));
}

module.exports = { planRecovery };
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
