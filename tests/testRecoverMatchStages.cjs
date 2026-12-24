const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sourceStages, planRecovery, auditRecovery } = require('../scripts/recoverMatchStages.cjs');
const event = (slug = 'final') => ({ id: 'source-1', date: '2025-04-26T20:00Z', season: { slug }, competitions: [{ competitors: [{ homeAway: 'home', team: { displayName: 'Barcelona' } }, { homeAway: 'away', team: { displayName: 'Real Madrid' } }] }] });
const match = overrides => ({ id: '1', name: 'projects/example/matches/1', updateTime: 'version', timestamp: '2025-04-26T20:00:00Z', homeTeam: { name: 'FC Barcelona' }, awayTeam: { name: 'Real Madrid CF' }, competition: { name: 'Copa del Rey' }, ...overrides });

test('Sporting aliases and men’s Supercopa recover explicit phases without crossing categories', () => {
    const tie = event('round-of-16');
    tie.competitions[0].competitors[0].team.displayName = 'Sporting Gijón';
    tie.competitions[0].competitors[1].team.displayName = 'Barcelona';
    const stored = match({ homeTeam: { name: 'Real Sporting de Gijon' }, awayTeam: { name: 'FC Barcelona' } });
    assert.equal(planRecovery([stored], sourceStages('esp.copa_del_rey', [tie]))[0].fields.stage, 'LAST_16');
    const cup = match({ competition: { name: 'Supercopa de España' }, category: 'masculino' });
    const stages = sourceStages('esp.super_cup', [event()]);
    assert.equal(planRecovery([cup], stages)[0].fields.stage, 'FINAL');
    assert.deepEqual(planRecovery([{ ...cup, category: 'femenino' }], stages), []);
});

test('recovery plans explicit leg and series winner independently from an already known phase', () => {
    const semifinal = event('semifinals');
    semifinal.competitions[0] = {
        notes: [{ text: '2nd Leg - Real Madrid advance' }],
        competitors: [
            { homeAway: 'home', team: { id: '83', displayName: 'Barcelona' } },
            { homeAway: 'away', team: { id: '86', displayName: 'Real Madrid' } },
        ],
        series: { completed: true, competitors: [{ id: '83', winner: false }, { id: '86', winner: true }] },
    };
    const stages = sourceStages('esp.copa_del_rey', [semifinal]);
    const [planned] = planRecovery([match({ stage: 'SEMI_FINALS' })], stages);
    assert.deepEqual(planned.fields, { knockoutLeg: 2, knockoutOutcome: 'eliminated' });
    assert.equal(planned.updateTime, 'version');
    assert.equal(planRecovery([match({ stage: 'SEMI_FINALS', knockoutLeg: '2', knockoutOutcome: 'eliminated' })], stages).length, 0);
    const conflicting = structuredClone(semifinal);
    conflicting.competitions[0].notes[0].text = '1st Leg';
    assert.equal(planRecovery([match({ stage: 'SEMI_FINALS' })], sourceStages('esp.copa_del_rey', [semifinal, conflicting])).length, 0);
});

test('recovery uses explicit source round and matches both teams, day and competition', () => {
    const stages = sourceStages('esp.copa_del_rey', [event()]);
    const plan = planRecovery([match()], stages);
    assert.equal(plan.length, 1);
    assert.equal(plan[0].stage, 'FINAL');
    for (const changes of [{ timestamp: '2025-04-25T20:00Z' }, { awayTeam: { name: 'Atlético Madrid' } }, { competition: { name: 'Copa de la Reina' } }, { homeTeam: { name: 'Real Madrid' }, awayTeam: { name: 'Barcelona' } }]) {
        assert.equal(planRecovery([match(changes)], stages).length, 0);
    }
});
test('canonical verified phases and duplicates are untouched; unknown and ambiguous source phases never supply a stage', () => {
    const stages = sourceStages('esp.copa_del_rey', [event()]);
    for (const changes of [{ stage: 'FINAL' }, { duplicateOf: '2' }, { timestamp: '2099-04-26T20:00Z' }]) assert.equal(planRecovery([match(changes)], stages).length, 0);
    assert.equal(planRecovery([match()], sourceStages('esp.copa_del_rey', [event('unknown')])).length, 0);
    assert.equal(planRecovery([match()], sourceStages('esp.copa_del_rey', [event(), event('semifinals')])).length, 0);
});

test('verified source corrects wrong stages and normalizes round-only metadata with previous values in preview', () => {
    const stages = sourceStages('esp.copa_del_rey', [event()]);
    assert.equal(planRecovery([match({ stage: 'SEMI_FINALS' })], stages)[0].previousStage, 'SEMI_FINALS');
    assert.equal(planRecovery([match({ round: 'Final' })], stages)[0].stage, 'FINAL');
    const planned = planRecovery([match({ round: 'Final' })], stages);
    assert.equal(planRecovery([match({ stage: planned[0].stage })], stages).length, 0);
});

test('future confirmed fixtures are included and every unresolved active fixture has an explicit reason', () => {
    const future = event('league-phase');
    future.date = '2099-04-26T20:00Z';
    const stages = sourceStages('uefa.wchampions', [future]);
    const fixture = match({ competition: { name: "UEFA Women's Champions League" }, timestamp: future.date });
    assert.equal(planRecovery([fixture], stages)[0].stage, 'LEAGUE_STAGE');
    const report = auditRecovery([fixture, match(), match({ id: '3', duplicateOf: '1' })], stages);
    assert.equal(report.totalScoped, 2);
    assert.equal(report.missingStages, 2);
    assert.equal(report.verified, 1);
    assert.equal(report.unresolved[0].id, '1');
    assert.equal(report.unresolved[0].reason, 'no-matching-provider-event');
    const other = { ...future, id: 'other' };
    assert.equal(planRecovery([fixture], sourceStages('uefa.wchampions', [future, other])).length, 0);
});