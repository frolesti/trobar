type Team = { name?: string };
type MatchContent = { homeTeam?: Team; awayTeam?: Team; homeScore?: number; awayScore?: number };

function teams(match: MatchContent): string {
    return `${match.homeTeam?.name || 'Local'} - ${match.awayTeam?.name || 'Visitant'}`;
}

export function reminderContent(match: MatchContent, lead: number): { title: string; body: string } {
    const time = lead === 60 ? 'una hora' : lead === 120 ? 'dues hores' : `${lead} minuts`;
    return {
        title: 'El partit s’acosta',
        body: `${teams(match)} comença d’aquí a ${time}. Troba on veure’l.`,
    };
}

export function resultContent(match: MatchContent, finished: boolean): { title: string; body: string } {
    const score = `${match.homeTeam?.name || 'Local'} ${match.homeScore} - ${match.awayScore} ${match.awayTeam?.name || 'Visitant'}`;
    return finished
        ? { title: 'Final del partit', body: `${score}. El partit ha acabat.` }
        : { title: 'Canvi al marcador', body: `${score}. Consulta el resultat actualitzat.` };
}

export function newBarContent(name: unknown): { title: string; body: string } {
    const bar = typeof name === 'string' ? name.trim().slice(0, 120) : '';
    return {
        title: 'Nou bar verificat a prop',
        body: bar ? `${bar} ja és un bar verificat a prop teu. Descobreix-lo al mapa.`
            : 'Hi ha un nou bar verificat a prop teu. Descobreix-lo al mapa.',
    };
}
