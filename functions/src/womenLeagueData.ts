import { stageTeamKey } from './stageData';

export type WomenLeagueRecord = {
    eventId: string;
    date: string;
    home: string;
    away: string;
    matchday: number;
    timeConfirmed: boolean;
    sourceUrl: string;
};

function object(value: unknown): Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function teamKey(name: string): string {
    const key = stageTeamKey(name);
    const aliases: Record<string, string> = {
        vcf: 'valencia', fcbadalona: 'badalona', rcdespanyoldebarcelona: 'espanyol',
        deportivoabanca: 'deportivolacoruna', costaadejetenerife: 'tenerife', costaadejetenerifeegatesa: 'tenerife',
        logronounited: 'duxlogrono',
    };
    return aliases[key] || key;
}

export function parseWomenLeaguePage(html: string): WomenLeagueRecord[] {
    const raw = html.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
    if (!raw) throw new Error('Missing official women league page data');
    const page = object(object(object(JSON.parse(raw)).props).pageProps);
    if (!Array.isArray(page.matches)) throw new Error('Invalid official women league schedule');
    return page.matches.map((value: unknown) => {
        const match = object(value);
        const home = object(match.home_team);
        const away = object(match.away_team);
        const competition = object(match.competition);
        const matchday = object(match.gameweek).week;
        if (competition.id !== 15 || (home.id !== 251 && away.id !== 251)
            || typeof match.id !== 'number' || typeof match.date !== 'string' || !Number.isFinite(Date.parse(match.date))
            || typeof home.nickname !== 'string' || typeof away.nickname !== 'string'
            || typeof matchday !== 'number' || !Number.isInteger(matchday) || matchday < 1 || matchday > 30
            || typeof match.slug !== 'string' || !/^[a-z0-9-]+$/.test(match.slug)) {
            throw new Error('Unexpected official women league fixture');
        }
        // The schedule's `date` contains a placeholder when the explicit `time` is absent.
        if (match.time !== undefined && match.time !== null
            && (typeof match.time !== 'string' || !Number.isFinite(Date.parse(match.time)))) {
            throw new Error('Invalid official women league kickoff time');
        }
        const timeConfirmed = typeof match.time === 'string' && Number.isFinite(Date.parse(match.time));
        if (timeConfirmed && String(match.time).slice(0, 10) !== match.date.slice(0, 10)) {
            throw new Error('Conflicting official women league kickoff dates');
        }
        return {
            eventId: String(match.id), date: timeConfirmed ? String(match.time) : match.date,
            home: home.nickname, away: away.nickname, matchday, timeConfirmed,
            sourceUrl: `https://www.laliga.com/partido/${match.slug}`,
        };
    });
}

export function matchingWomenLeagueRecord(date: string, home: string, away: string, records: WomenLeagueRecord[]): WomenLeagueRecord | undefined {
    const matches = records.filter(record => record.date.slice(0, 10) === date.slice(0, 10)
        && teamKey(record.home) === teamKey(home) && teamKey(record.away) === teamKey(away));
    return matches.length === 1 ? matches[0] : undefined;
}

export async function fetchWomenLeagueRecords(): Promise<WomenLeagueRecord[]> {
    const pages = await Promise.all(['proximos-partidos', 'resultados'].map(async page => {
        const response = await fetch(`https://www.laliga.com/clubes/fc-barcelona-femenino/${page}`, {
            signal: AbortSignal.timeout(20_000),
        });
        if (!response.ok) throw new Error(`Official women league provider HTTP ${response.status}`);
        return parseWomenLeaguePage(await response.text());
    }));
    const records = pages.flat();
    if (!records.length) throw new Error('Empty official women league schedule');
    return records;
}
