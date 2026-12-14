const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseWomenLeaguePage, matchingWomenLeagueRecord, fetchWomenLeagueRecords } = require('../lib/womenLeagueData');
const { supplementWomenLeague, parseCalendar } = require('../lib/matchSync');

const match = (changes = {}) => ({
    id: 103218, date: '2027-01-17T11:00:00+00:00',
    competition: { id: 15 }, home_team: { id: 251, nickname: 'FC Barcelona' },
    away_team: { id: 328, nickname: 'Sevilla FC' }, gameweek: { week: 16 },
    slug: 'temporada-2026-2027-liga-femenina-fc-barcelona-sevilla-fc-16', ...changes,
});
const page = matches => `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { matches } } })}</script>`;

test('official rounds are explicit, while placeholder dates do not confirm a kickoff', () => {
    const [record] = parseWomenLeaguePage(page([match()]));
    assert.equal(record.matchday, 16);
    assert.equal(record.timeConfirmed, false);
    assert.equal(record.eventId, '103218');
    const [confirmed] = parseWomenLeaguePage(page([match({ time: '2027-01-17T17:30:00+00:00' })]));
    assert.equal(confirmed.timeConfirmed, true);
    assert.equal(confirmed.date, '2027-01-17T17:30:00+00:00');
    assert.throws(() => parseWomenLeaguePage('<html>Unavailable</html>'), /Missing/);
    assert.throws(() => parseWomenLeaguePage(page([match({ gameweek: { week: 0 } })])), /Unexpected/);
    assert.throws(() => parseWomenLeaguePage(page([match({ competition: { id: 1 } })])), /Unexpected/);
    assert.throws(() => parseWomenLeaguePage(page([match({ time: '2027-01-18T17:30:00Z' })])), /Conflicting/);
});

test('metadata requires the exact day and home/away pairing; duplicates never imply a round', () => {
    const records = parseWomenLeaguePage(page([match()]));
    assert.equal(matchingWomenLeagueRecord('2027-01-17T00:00:00Z', 'Barcelona Women', 'Sevilla FC', records).matchday, 16);
    assert.equal(matchingWomenLeagueRecord('2027-01-18', 'Barcelona', 'Sevilla', records), undefined);
    assert.equal(matchingWomenLeagueRecord('2027-01-17', 'Sevilla', 'Barcelona', records), undefined);
    assert.equal(matchingWomenLeagueRecord('2027-01-17', 'Barcelona', 'Sevilla', [...records, ...records]), undefined);
    const badalona = parseWomenLeaguePage(page([match({ away_team: { id: 123, nickname: 'FC Badalona Women' } })]));
    assert.equal(matchingWomenLeagueRecord('2027-01-17', 'FC Barcelona', 'Badalona', badalona).matchday, 16);
});

test('scheduled ingestion enriches Liga F without changing an unconfirmed timestamp or other competitions', async () => {
    const original = global.fetch;
    const fixture = () => ({ utcDate: '2027-01-17T00:00:00Z', category: 'femenino', competition: { name: 'Liga F' },
        homeTeam: { name: 'FC Barcelona' }, awayTeam: { name: 'Sevilla FC' }, timeConfirmed: true });
    try {
        global.fetch = async url => new Response(page(url.endsWith('resultados') ? [] : [match()]));
        const fixtures = [fixture(), { ...fixture(), category: 'masculino' }, { ...fixture(), competition: { name: "UEFA Women's Champions League" } }];
        await supplementWomenLeague(fixtures);
        assert.equal(fixtures[0].matchday, 16);
        assert.equal(fixtures[0].timeConfirmed, false);
        assert.equal(fixtures[0].utcDate, '2027-01-17T00:00:00Z');
        assert.equal(fixtures[0].matchdaySource, 'laliga');
        assert.equal(fixtures[1].matchday, undefined);
        assert.equal(fixtures[2].matchday, undefined);
        global.fetch = async url => new Response(page(url.endsWith('resultados') ? [] : [match({ time: '2027-01-17T17:30:00Z' })]));
        await supplementWomenLeague(fixtures);
        assert.equal(fixtures[0].utcDate, '2027-01-17T17:30:00Z');
        assert.equal(fixtures[0].timeConfirmed, true);
        global.fetch = async () => new Response('Unavailable', { status: 503 });
        await assert.rejects(fetchWomenLeagueRecords(), /HTTP 503/);
    } finally { global.fetch = original; }
});

test('calendar midnight and Liga F scaffolding are not treated as confirmed football kickoffs', () => {
    for (const time of ['000000', '200000']) {
        const [fixture] = parseCalendar(`BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:women@example.com\r\nDTSTART:20270117T${time}Z\r\nSUMMARY:FC Barcelona Women - Sevilla FC Women\r\nSTATUS:CONFIRMED\r\nEND:VEVENT\r\nEND:VCALENDAR`, 'femenino');
        assert.equal(fixture.timeConfirmed, false);
    }
});
