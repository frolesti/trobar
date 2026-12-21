import { Bar } from '../models/Bar';
import { Match } from '../models/Match';

type BroadcastBar = Pick<Bar, 'id' | 'source' | 'ownerId' | 'verifiedAt' | 'broadcastingMatches' | 'isTestData'> & { status?: string; moderationHidden?: boolean };

export function isRegisteredBar(bar: BroadcastBar): boolean {
    return bar.moderationHidden !== true && bar.status !== 'pending_checkout' && bar.isTestData !== true &&
        typeof bar.ownerId === 'string' && bar.ownerId.trim().length > 0;
}

export function nextBroadcastMatchId(matches: Match[], now = Date.now()): string | null {
    return matches.filter(match => match.date.getTime() > now && match.status !== 'postponed' && match.status !== 'finished')
        .sort((first, second) => first.date.getTime() - second.date.getTime())[0]?.id || null;
}

export function barShowsMatch(bar: BroadcastBar, matchId: string): boolean {
    return isRegisteredBar(bar) && !!bar.broadcastingMatches?.includes(matchId);
}

export function confirmedBroadcastMatchIds(bars: BroadcastBar[]): Set<string> {
    return new Set(bars.filter(isRegisteredBar).flatMap(bar => bar.broadcastingMatches || []));
}