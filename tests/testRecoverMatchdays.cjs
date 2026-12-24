const { test } = require('node:test');
const assert = require('node:assert/strict');
const { planRecovery, archiveFixtures, planArchive } = require('../scripts/recoverMatchdays.cjs');
const { planRecovery: planWomenRecovery } = require('../scripts/recoverWomenFixtureMetadata.cjs');

const fixture = { id: 564857, utcDate: '2026-12-02T20:30:00Z', category: 'masculino',
    competition: { name: 'Primera Division' }, homeTeam: { name: 'FC Barcelona' },
    awayTeam: { name: 'Club Atletico de Madrid' }, matchday: 23 };
const match = { id: 'existing', name: 'projects/example/matches/existing', updateTime: 'version',
    timestamp: fixture.utcDate, category: fixture.category, competition: fixture.competition,
    homeTeam: fixture.homeTeam, awayTeam: fixture.awayTeam };

test('recovers explicit matchdays with exact fixture identity and preserves the write precondition', () => {
    const [planned] = planRecovery([match], [fixture]);
    assert.equal(planned.matchday, 23);
    assert.equal(planned.id, 'existing');
    assert.equal(planned.updateTime, 'version');
    assert.equal(planned.previous, null);
    assert.deepEqual(planRecovery([{ ...match, matchday: 23 }], [fixture]), []);
    assert.equal(planRecovery([{ ...match, matchday: 10 }], [fixture])[0].previous, 10);
});

test('archives only fill unambiguous finished league fixtures with an explicit matchday', () => {
    const row = `<li class="fixture-result-list__fixture"><div data-fixture-date="${Date.parse(match.timestamp)}"></div>
        <img class="fixture-result-list__comp-logo" alt="Primera División Femenina">
        <div class="fixture-result-list__stage">Matchday 9</div>
        <div class="fixture-info__name--home">FC Barcelona</div><div class="fixture-info__name--away">Madrid CFF</div></li>`;
    const records = archiveFixtures({ matches: [{ team1: 'FC Barcelona', team2: 'Club Atletico de Madrid',
        date: match.timestamp.slice(0, 10), round: 'Matchday 23' }] }, row + row.replace('Primera División Femenina', 'Copa de la Reina'));
    const men = { ...match, status: 'finished' };
    const women = { ...men, id: 'women', category: 'femenino', competition: { name: 'Liga F' }, awayTeam: 'Madrid' };
    assert.equal(records.length, 2);
    assert.deepEqual(planArchive([men, women], records).map(item => item.matchday), [23, 9]);
    assert.deepEqual(planArchive([men, { ...men, id: 'second' }], records), []);
    for (const changes of [{ matchday: 8 }, { round: 'J9' }, { status: 'scheduled' }, { awayTeam: 'Real Madrid' }]) {
        assert.deepEqual(planArchive([{ ...women, ...changes }], records), []);
    }
});

test('women metadata repair preserves IDs and timestamps for unconfirmed times and rejects unrelated records', () => {
    const women = { ...match, category: 'femenino', competition: { name: 'Liga F' }, timestamp: '2027-01-17T00:00:00Z',
        awayTeam: { name: 'Sevilla FC' }, timeConfirmed: true };
    const record = { eventId: 'official', date: '2027-01-17T11:00:00Z', home: 'FC Barcelona', away: 'Sevilla FC',
        matchday: 16, timeConfirmed: false, sourceUrl: 'https://www.laliga.com/partido/example' };
    const [planned] = planWomenRecovery([women], [record]);
    assert.equal(planned.patch.matchday, 16);
    assert.equal(planned.patch.timeConfirmed, false);
    assert.equal(planned.patch.timestamp, undefined);
    assert.equal(planned.id, women.id);
    assert.equal(planned.updateTime, women.updateTime);
    assert.deepEqual(planWomenRecovery([{ ...women, ...planned.patch }], [record]), []);
    for (const changes of [{ category: 'masculino' }, { competition: { name: "UEFA Women's Champions League" } },
        { duplicateOf: 'other' }, { timestamp: '2027-01-18' }, { awayTeam: women.homeTeam }]) {
        assert.deepEqual(planWomenRecovery([{ ...women, ...changes }], [record]), []);
    }
    assert.deepEqual(planWomenRecovery([women], [record, record]), []);
});

test('never guesses missing rounds or updates another day, team, category, competition or duplicate', () => {
    for (const changes of [{ timestamp: '2026-12-03' }, { awayTeam: { name: 'Real Madrid' } },
        { category: 'femenino' }, { competition: { name: 'Champions League' } },
        { homeTeam: fixture.awayTeam, awayTeam: fixture.homeTeam }, { duplicateOf: 'other' }]) {
        assert.deepEqual(planRecovery([{ ...match, ...changes }], [fixture]), []);
    }
    for (const matchday of [undefined, null, 0, -1, 2.5, '23']) {
        assert.deepEqual(planRecovery([match], [{ ...fixture, matchday }]), []);
    }
    assert.deepEqual(planRecovery([match], [fixture, { ...fixture, id: 'different' }]), []);
    assert.deepEqual(planRecovery([match], [fixture, { ...fixture, matchday: 24 }]), []);
});
