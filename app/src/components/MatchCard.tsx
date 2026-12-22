import React, { useState } from 'react';
import { View, StyleSheet, StyleProp, ViewStyle, useWindowDimensions, Platform, LayoutChangeEvent } from 'react-native';
import type { AccessibilityActionEvent } from 'react-native';
import TouchableOpacity from './AppAction';
import { Image, ImageSource } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import AppIcon from './AppIcon';
import Text from './AppText';
import { Match } from '../models/Match';
import { EDITORIAL } from '../theme/editorialTheme';
import { formatTeamNameForDisplay } from '../utils/teamName';
import { getWomenTeamCrest } from '../data/womenTeamCrests';
import { isWomenMatch } from '../utils/mapMatches';
import { isBarcelonaMatch } from '../utils/barcelona';

type MatchCardProps = {
    match: Match;
    onPress?: () => void;
    compact?: boolean;
    mapSurface?: boolean;
    grana?: boolean;
    hasBroadcast?: boolean;
    isFilter?: boolean;
    isNextMatch?: boolean;
    showDismiss?: boolean;
    onDismissFilter?: () => void;
    onToggleFilter?: () => void;
    onLongPress?: () => void;
    showCategory?: boolean;
    onSwitchMatch?: () => void;
    onHeaderLayout?: (event: LayoutChangeEvent) => void;
    style?: StyleProp<ViewStyle>;
    testID?: string;
};

const LOGOS = {
    liga: require('../../../assets/app/img/competicions/liga.png'),
    champions: require('../../../assets/app/img/competicions/champions.png'),
    championsWomen: require('../../../assets/app/img/competicions/champions-w.png'),
    copa: require('../../../assets/app/img/competicions/copa-del-rey.png'),
    copaWomen: require('../../../assets/app/img/competicions/copa-reina.png'),
    ligaWomen: require('../../../assets/app/img/competicions/ligaf.png'),
};

function competitionLogo(name: string): ImageSource | number | undefined {
    const normalized = name.toLowerCase();
    if (/supercopa|supercup|super cup/.test(normalized)) return undefined;
    if (/uwcl|women.*champion/.test(normalized)) return LOGOS.championsWomen;
    if (normalized.includes('champion')) return LOGOS.champions;
    if (/copa.*reina|queen/.test(normalized)) return LOGOS.copaWomen;
    if (/copa|king/.test(normalized)) return LOGOS.copa;
    if (/liga f|femen/.test(normalized)) return LOGOS.ligaWomen;
    if (/primera|liga/.test(normalized)) return LOGOS.liga;
    return undefined;
}

function teamData(team: Match['homeTeam']) {
    return typeof team === 'string'
        ? { name: team, badge: undefined }
        : { name: team?.name || team?.shortName || 'Equip per confirmar', badge: team?.badge || team?.crest };
}

function phaseLabel(match: Match): string | undefined {
    const labels: Record<string, string> = {
        GROUP_STAGE: 'Fase de grups', LEAGUE_STAGE: 'Fase de lliga', LEAGUE_PHASE: 'Fase de lliga',
        FIRST_ROUND: '1a ronda', SECOND_ROUND: '2a ronda', THIRD_ROUND: '3a ronda', FOURTH_ROUND: '4a ronda',
        LAST_64: 'Trenta-dosens de final', ROUND_OF_64: 'Trenta-dosens de final', PRELIMINARY_ROUND: 'Ronda preliminar',
        LAST_32: 'Setzens de final', ROUND_OF_32: 'Setzens de final',
        LAST_16: 'Vuitens de final', ROUND_OF_16: 'Vuitens de final',
        QUARTER_FINALS: 'Quarts de final', SEMI_FINALS: 'Semifinals', FINAL: 'Final',
        PLAYOFFS: 'Play-off', PLAY_OFF_ROUND: 'Play-off', QUALIFICATION: 'Fase prèvia',
    };
    const stage = (match.stage || '').toUpperCase().replace(/[ -]/g, '_');
    const round = (match.round || '').toUpperCase().replace(/[ -]/g, '_');
    const knockout = [stage, round].find(value =>
        labels[value] && !['GROUP_STAGE', 'LEAGUE_STAGE', 'LEAGUE_PHASE'].includes(value));
    if (knockout) return labels[knockout];
    const roundNumber = match.round?.match(/^(?:(?:jornada|matchday|round|regular season)\s*[-:]?\s*)?(\d{1,2})$/i)?.[1];
    const matchday = match.matchday ?? (roundNumber ? Number(roundNumber) : undefined);
    if (typeof matchday === 'number' && Number.isInteger(matchday) && matchday > 0) return `Jornada ${matchday}`;
    return labels[stage] || labels[round];
}

function TeamCrest({ name, uri, localSource, size }: { name: string; uri?: string; localSource?: number; size: number }) {
    const sourceKey = localSource ?? uri;
    const [failedSource, setFailedSource] = useState<string | number | undefined>();
    const hasImage = sourceKey !== undefined && failedSource !== sourceKey;
    return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
            {hasImage && <Image draggable={false} source={localSource ?? { uri }} style={{ width: size, height: size }} contentFit="contain" cachePolicy="memory-disk" transition={0} accessibilityLabel={`Escut de ${name}`} onError={() => {
                console.warn('[MatchCard] No s’ha pogut carregar l’escut', name);
                setFailedSource(sourceKey);
            }} />}
        </View>
    );
}

function MatchCard({ match, onPress, compact = false, mapSurface = false, grana = false, hasBroadcast = false, isFilter = false, isNextMatch = false, showDismiss = false, onDismissFilter, onToggleFilter, onLongPress, onSwitchMatch, onHeaderLayout, style, testID }: MatchCardProps) {
    const { fontScale } = useWindowDimensions();
    const [enlargedText, setEnlargedText] = useState(false);
    const home = teamData(match.homeTeam);
    const away = teamData(match.awayTeam);
    const date = match.date instanceof Date ? match.date : new Date(match.date);
    const compName = match.competition?.name || String(match.league || 'Partit');
    const compLabel = /primera.*divisi/i.test(compName) ? 'La Liga' : /women.*champion/i.test(compName) ? 'UWCL' : compName;
    const [failedCompetition, setFailedCompetition] = useState<string>();
    const competitionKey = `${compName}|${match.competition?.logo || ''}`;
    const knownCompetitionLogo = competitionLogo(compName);
    const remoteCompetitionLogo = match.competition?.logo ? { uri: match.competition.logo } : undefined;
    const hasCompetitionLogo = !!(knownCompetitionLogo || remoteCompetitionLogo);
    const compSource = failedCompetition === competitionKey ? undefined : knownCompetitionLogo || remoteCompetitionLogo;
    const women = isWomenMatch(match);
    const categoryColor = women ? EDITORIAL.feminine : EDITORIAL.masculine;
    const textColor = mapSurface ? EDITORIAL.ink : '#FFFFFF';
    const mutedColor = mapSurface ? EDITORIAL.inkMuted : '#F3D8E3';
    const headerTextColor = mapSurface ? EDITORIAL.onBackground : '#FFFFFF';
    const headerMutedColor = mapSurface ? EDITORIAL.onBackgroundMuted : '#F3D8E3';
    const hasScore = Number.isInteger(match.homeScore) && Number.isInteger(match.awayScore);
    const homeIsBarcelona = isBarcelonaMatch({ homeTeam: match.homeTeam });
    const awayIsBarcelona = isBarcelonaMatch({ awayTeam: match.awayTeam });
    const resultLabel = match.status === 'finished' && hasScore && match.homeScore! >= 0 && match.awayScore! >= 0 && homeIsBarcelona !== awayIsBarcelona
        ? match.homeScore === match.awayScore ? 'Empat' : (match.homeScore! > match.awayScore!) === homeIsBarcelona ? 'Victòria' : 'Derrota'
        : undefined;
    // The provider may supply verified tie metadata; never infer it from one score.
    const legLabel = match.knockoutLeg === 1 ? 'Anada' : match.knockoutLeg === 2 ? 'Tornada' : undefined;
    const knockoutLabel = match.knockoutOutcome === 'advanced' ? 'Classificat' : match.knockoutOutcome === 'eliminated' ? 'Eliminat' : undefined;
    const filterLabel = `${isFilter ? 'Treure' : 'Aplicar'} filtre: ${home.name} - ${away.name}, ${women ? 'femení' : 'masculí'}${legLabel ? `, ${legLabel}` : ''}${resultLabel ? `, ${resultLabel} del Barça` : ''}${knockoutLabel ? `, ${knockoutLabel}: Barça` : ''}`;
    const switchAccessibility = onSwitchMatch ? {
        accessibilityHint: Platform.OS === 'web' ? 'Prem les fletxes amunt o avall per canviar de partit' : 'Arrossega amunt o avall per canviar de partit',
        accessibilityActions: [{ name: 'increment', label: 'Partit següent' }, { name: 'decrement', label: 'Partit anterior' }],
        onAccessibilityAction: (event: AccessibilityActionEvent) => {
            if (event.nativeEvent.actionName === 'increment' || event.nativeEvent.actionName === 'decrement') onSwitchMatch();
        },
        ...(Platform.OS === 'web' ? {
            onKeyDownCapture: (event: React.KeyboardEvent<HTMLElement>) => {
                if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); onSwitchMatch(); }
            },
        } : {}),
    } : {};
    const pending = !hasScore && date.getTime() < Date.now() - 3 * 3600_000 && match.status !== 'postponed';
    const live = match.status === 'live';
    const timeUnknown = match.timeConfirmed === false || (match.timeConfirmed !== true && date.getUTCHours() === 0 && date.getUTCMinutes() === 0);
    const time = date.toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit' });
    const phase = phaseLabel(match);
    const dateMeta = [
        isNextMatch ? 'Proper partit' : undefined,
        !hasCompetitionLogo ? compLabel : undefined,
        phase,
        legLabel,
    ].filter((label): label is string => !!label);
    const status = match.status === 'postponed' ? 'Ajornat' : pending ? 'Resultat pendent' : live ? 'En directe' : match.status === 'finished' ? '' : timeUnknown ? 'Horari per confirmar' : '';
    const canFind = hasBroadcast && match.status !== 'finished' && match.status !== 'postponed' && !pending && !!onPress;
    const teams = (
        <View style={[styles.teams, compact && styles.teamsCompact, mapSurface && compact && styles.mapTeamsCompact, (fontScale >= 1.5 || enlargedText) && styles.scaledTeams]}>
            <View style={[styles.team, (fontScale >= 1.5 || enlargedText) && styles.scaledTeam]}>
                <TeamCrest name={home.name} uri={home.badge} localSource={women ? getWomenTeamCrest(home.name) : undefined} size={compact ? 30 : 38} />
                <Text style={[styles.teamName, compact && styles.teamNameCompact, { color: textColor }]}>{formatTeamNameForDisplay(home.name)}</Text>
            </View>
            <View style={[styles.result, hasScore && { width: 96 }, (fontScale >= 1.5 || enlargedText) && { width: '100%' }]}>
                <View style={styles.scoreRow}>
                    {hasScore && <Text style={[styles.score, compact && styles.scoreCompact, { color: textColor }]}>{match.homeScore}</Text>}
                    {compSource
                        ? <View style={styles.logoBase}><Image draggable={false} source={compSource} style={styles.compLogo} tintColor={mapSurface ? EDITORIAL.granaDeep : '#FFFFFF'} contentFit="contain" accessibilityLabel={compLabel} onError={() => setFailedCompetition(competitionKey)} /></View>
                        : <Text style={[styles.versus, { color: mutedColor }]}>{hasScore ? '–' : 'vs'}</Text>}
                    {hasScore && <Text style={[styles.score, compact && styles.scoreCompact, { color: textColor }]}>{match.awayScore}</Text>}
                </View>
                {!hasScore && !pending && !timeUnknown && match.status !== 'postponed' && <Text style={[styles.kickoff, { color: textColor }]}>{time}</Text>}
                {!!status && <Text style={[styles.status, { color: mutedColor }, live && !mapSurface && { color: '#A9F0C0' }]}>{status}</Text>}
            </View>
            <View style={[styles.team, (fontScale >= 1.5 || enlargedText) && styles.scaledTeam]}>
                <TeamCrest name={away.name} uri={away.badge} localSource={women ? getWomenTeamCrest(away.name) : undefined} size={compact ? 30 : 38} />
                <Text style={[styles.teamName, compact && styles.teamNameCompact, { color: textColor }]}>{formatTeamNameForDisplay(away.name)}</Text>
            </View>
        </View>
    );
    const content = (
        <>
            <TouchableOpacity {...switchAccessibility} onLayout={onHeaderLayout} disabled={!compact || !onToggleFilter} onLongPress={onLongPress} delayLongPress={450} onPress={onToggleFilter} activeOpacity={0.8} accessibilityRole={compact && onToggleFilter ? 'button' : 'text'} accessibilityState={compact && onToggleFilter ? { selected: isFilter } : undefined} aria-pressed={compact && onToggleFilter ? isFilter : undefined} accessibilityLabel={compact && onToggleFilter ? filterLabel : `${home.name} - ${away.name}, ${women ? 'femení' : 'masculí'}${legLabel ? `, ${legLabel}` : ''}${resultLabel ? `, ${resultLabel} del Barça` : ''}${knockoutLabel ? `, ${knockoutLabel}: Barça` : ''}`} style={[styles.dateBand, mapSurface && styles.mapDateBand, mapSurface && fontScale >= 1.5 && styles.mapDateBandScaled, { backgroundColor: categoryColor }]}>
                {mapSurface ? (
                    <>
                        <Text onLayout={event => setEnlargedText(event.nativeEvent.layout.height > 24)} style={[styles.date, styles.mapDate, { color: headerTextColor }]}>{date.toLocaleDateString('ca-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</Text>
                        {!!dateMeta.length && <View style={[styles.mapDateMetaContainer, fontScale >= 1.5 && styles.mapDateMetaContainerScaled]}>
                            {dateMeta.map((label, index) => <Text key={`${label}-${index}`} style={[styles.context, styles.mapDateMeta, { color: headerMutedColor }]}>{label}</Text>)}
                        </View>}
                    </>
                ) : (
                    <>
                        {isNextMatch && <Text style={[styles.context, { color: mutedColor }]}>Proper partit</Text>}
                        <Text onLayout={event => setEnlargedText(event.nativeEvent.layout.height > 24)} style={[styles.date, { color: textColor }]}>{date.toLocaleDateString('ca-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</Text>
                        {!hasCompetitionLogo && <Text style={{ fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20, color: mutedColor, textAlign: 'center' }}>{compLabel}</Text>}
                        {phase && <Text style={[styles.context, { color: mutedColor }]}>{phase}</Text>}
                        {legLabel && <Text style={[styles.context, { color: mutedColor }]}>{legLabel}</Text>}
                    </>
                )}
            </TouchableOpacity>
            {compact && showDismiss && onDismissFilter && <View style={styles.meta}>
                <View style={styles.competition} />
                {compact && showDismiss && onDismissFilter && (
                    <TouchableOpacity activeOpacity={mapSurface ? 0.8 : undefined} accessibilityRole="button" accessibilityLabel="Treure filtre de partit" style={styles.iconButton} onPress={event => { event.stopPropagation(); onDismissFilter(); }}>
                        {mapSurface ? <AppIcon name="x" size={18} strokeWidth={2} color={textColor} /> : <Feather name="x" size={18} color={textColor} />}
                    </TouchableOpacity>
                )}
            </View>}
            {compact && onToggleFilter ? (
                <TouchableOpacity {...switchAccessibility} activeOpacity={0.8} onPress={onToggleFilter} onLongPress={onLongPress} delayLongPress={450} accessibilityRole="button" accessibilityState={{ selected: isFilter }} aria-pressed={isFilter} accessibilityLabel={filterLabel}>
                    {teams}
                </TouchableOpacity>
            ) : teams}
            {!compact && canFind && (
                <TouchableOpacity onPress={onPress} accessibilityRole="button" style={styles.action} activeOpacity={0.75}>
                    <Text style={[styles.actionText, { color: '#FFFFFF' }]}>Trobar bars</Text>
                </TouchableOpacity>
            )}
        </>
    );
    return compact ? (
        <View testID={testID} style={[styles.card, styles.compact, { backgroundColor: mapSurface ? EDITORIAL.brandCream : categoryColor, borderColor: mapSurface ? EDITORIAL.granaDeep : 'rgba(255,255,255,0.24)' }, mapSurface && styles.mapCompact, isFilter && (mapSurface ? styles.mapSelected : styles.selected), style]}>
            {content}
        </View>
    ) : <View testID={testID} style={[styles.card, { backgroundColor: categoryColor, borderColor: 'rgba(255,255,255,0.24)' }, style]}>{content}</View>;
}

const styles = StyleSheet.create({
    card: { backgroundColor: EDITORIAL.card, borderRadius: 8, borderWidth: 1, borderColor: EDITORIAL.hairline, marginBottom: 12, overflow: 'hidden' },
    dateBand: { minHeight: 30, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: EDITORIAL.granaSoft, alignItems: 'center', justifyContent: 'center' },
    mapDateBand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 8 },
    mapDateBandScaled: { flexDirection: 'column', alignItems: 'stretch' },
    mapDate: { flex: 1, minWidth: 0, textAlign: 'left' },
    mapDateMetaContainer: { maxWidth: '44%', minWidth: 0, alignItems: 'flex-end' },
    mapDateMetaContainerScaled: { maxWidth: '100%' },
    mapDateMeta: { minWidth: 0, textAlign: 'right' },
    compact: { marginHorizontal: 4, marginTop: 8, marginBottom: 0 },
    mapCompact: { marginHorizontal: 0, marginTop: 0, borderWidth: 2 },
    selected: { borderColor: '#FFFFFF', borderWidth: 2 },
    mapSelected: { borderColor: EDITORIAL.granaDeep, borderWidth: 2 },
    meta: { minHeight: 32, paddingHorizontal: 12, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 8 },
    compLogo: { width: 28, height: 32 },
    logoBase: { width: 36, height: 38, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
    scoreRow: { flexDirection: 'row', flexWrap: 'wrap', maxWidth: '100%', alignItems: 'center', justifyContent: 'center', gap: 4 },
    kickoff: { fontFamily: EDITORIAL.fontBold, fontSize: 16, lineHeight: 20, color: EDITORIAL.ink, fontVariant: ['tabular-nums'] },
    versus: { fontFamily: EDITORIAL.fontBold, fontSize: 14, lineHeight: 20, textAlign: 'center' },
    competition: { flex: 1, minWidth: 0 },
    category: { fontFamily: EDITORIAL.fontRegular, fontSize: 14, color: EDITORIAL.inkMuted, marginTop: 2 },
    date: { fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20, color: EDITORIAL.granaDeep, textAlign: 'center' },
    context: { fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20, textAlign: 'center' },
    teams: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingTop: 2, paddingBottom: 10, gap: 6, minHeight: 96 },
    teamsCompact: { paddingTop: 0, paddingBottom: 8, minHeight: 84 },
    mapTeamsCompact: { paddingTop: 0, paddingBottom: 4, minHeight: 76 },
    scaledTeams: { flexDirection: 'column', alignItems: 'stretch', gap: 12 },
    scaledTeam: { flex: 0, flexBasis: 'auto', flexShrink: 0 },
    team: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
    teamName: { maxWidth: '100%', fontFamily: EDITORIAL.fontBold, fontSize: 16, lineHeight: 21, color: EDITORIAL.ink, textAlign: 'center', minHeight: 42 },
    teamNameCompact: { fontSize: 14, lineHeight: 18, minHeight: 36 },
    result: { width: 72, alignItems: 'center', justifyContent: 'center' },
    score: { fontFamily: EDITORIAL.fontBold, fontSize: 28, lineHeight: 36, color: EDITORIAL.ink, fontVariant: ['tabular-nums'] },
    scoreCompact: { fontSize: 26, lineHeight: 32 },
    status: { maxWidth: '100%', fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 18, color: EDITORIAL.inkMuted, textAlign: 'center', marginTop: 3 },
    action: { minHeight: 48, padding: 8, marginHorizontal: 12, marginBottom: 12, marginTop: 2, borderRadius: 6, borderWidth: 1, borderColor: EDITORIAL.controlOnBackground, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
    actionText: { fontFamily: EDITORIAL.fontBold, fontSize: 14, color: EDITORIAL.grana },
    iconButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});

export default React.memo(MatchCard);
