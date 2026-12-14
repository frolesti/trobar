const { execSync } = require('node:child_process');
const path = require('node:path');
const { fetchWomenLeagueRecords, matchingWomenLeagueRecord } = require('../functions/lib/womenLeagueData');

function planRecovery(matches, records) {
    return matches.flatMap(match => {
        if (match.duplicateOf || match.category !== 'femenino' || !/^liga f(?:\b|$)/i.test(match.competition?.name || '')
            || typeof match.timestamp !== 'string' || !match.homeTeam?.name || !match.awayTeam?.name) return [];
        const record = matchingWomenLeagueRecord(match.timestamp, match.homeTeam.name, match.awayTeam.name, records);
        if (!record) return [];
        const desired = {
            matchday: record.matchday, matchdaySource: 'laliga', matchdaySourceEventId: record.eventId,
            timeConfirmed: record.timeConfirmed, timeSource: 'laliga', sourceUrl: record.sourceUrl,
            ...(record.timeConfirmed ? { timestamp: new Date(record.date).toISOString() } : {}),
        };
        const patch = Object.fromEntries(Object.entries(desired).filter(([key, value]) =>
            key === 'timestamp' ? Date.parse(match.timestamp) !== Date.parse(value) : match[key] !== value));
        return Object.keys(patch).length ? [{ id: match.id, name: match.name, updateTime: match.updateTime, patch }] : [];
    });
}

function decode(value) {
    if (value.mapValue) return Object.fromEntries(Object.entries(value.mapValue.fields || {}).map(([key, field]) => [key, decode(field)]));
    if (value.integerValue !== undefined) return Number(value.integerValue);
    return value.stringValue ?? value.timestampValue ?? value.booleanValue ?? value.nullValue;
}

async function main() {
    const apply = process.argv.includes('--apply');
    const gcloud = path.join(process.env.LOCALAPPDATA, 'Google', 'Cloud SDK', 'google-cloud-sdk', 'bin', 'gcloud.cmd');
    const token = execSync(`"${gcloud}" auth print-access-token`, { encoding: 'utf8', windowsHide: true }).trim();
    const headers = { Authorization: `Bearer ${token}` };
    const records = await fetchWomenLeagueRecords();
    const root = 'https://firestore.googleapis.com/v1/projects/trobar-1123f/databases/(default)/documents';
    const matches = [];
    let next = '';
    do {
        const response = await fetch(`${root}/matches?pageSize=1000&pageToken=${encodeURIComponent(next)}`, { headers, signal: AbortSignal.timeout(20000) });
        if (!response.ok) throw new Error(`Metadata read HTTP ${response.status}`);
        const page = await response.json();
        matches.push(...(page.documents || []).map(document => ({
            ...Object.fromEntries(Object.entries(document.fields).map(([key, field]) => [key, decode(field)])),
            id: document.name.split('/').pop(), name: document.name, updateTime: document.updateTime,
        })));
        next = page.nextPageToken || '';
    } while (next);
    const planned = planRecovery(matches, records);
    console.log(JSON.stringify({ mode: apply ? 'apply' : 'preview', officialFixtures: records.length,
        planned: planned.length, changes: planned.map(({ id, patch }) => ({ id, patch })) }, null, 2));
    let updated = 0;
    if (apply) for (const match of planned) {
        if (!match.updateTime) throw new Error(`Missing update precondition for ${match.id}`);
        const query = new URLSearchParams({ 'currentDocument.updateTime': match.updateTime });
        const fields = Object.fromEntries(Object.entries(match.patch).map(([key, value]) => {
            query.append('updateMask.fieldPaths', key);
            return [key, typeof value === 'boolean' ? { booleanValue: value } : typeof value === 'number'
                ? { integerValue: String(value) } : key === 'timestamp' ? { timestampValue: value } : { stringValue: value }];
        }));
        const response = await fetch(`https://firestore.googleapis.com/v1/${match.name}?${query}`, {
            method: 'PATCH', headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify({ fields }), signal: AbortSignal.timeout(20000),
        });
        if (!response.ok) throw new Error(`Metadata write HTTP ${response.status} (${match.id})`);
        const saved = await response.json();
        for (const [key, value] of Object.entries(match.patch)) {
            const actual = decode(saved.fields[key]);
            if (key === 'timestamp' ? Date.parse(actual) !== Date.parse(value) : actual !== value) {
                throw new Error(`Metadata verification failed (${match.id}.${key})`);
            }
        }
        updated++;
    }
    console.log(JSON.stringify({ updated }));
}

module.exports = { planRecovery };
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
