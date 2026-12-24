import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, TextStyle, View } from 'react-native';
import TouchableOpacity from './AppAction';
import Text from './AppText';
import AppIcon from './AppIcon';
import UserNotice from './UserNotice';
import { showAlert } from './AlertBanner';
import { EDITORIAL } from '../theme/editorialTheme';
import { useAuth } from '../context/AuthContext';
import { BarVote, BarVoteState, saveBarVote, subscribeToBarVotes } from '../services/barVoteService';
import { getUserFriendlyError } from '../utils/errorHandler';

type Props = {
    barId: string;
    ownerId?: string;
    readOnly?: boolean;
    mapCard?: boolean;
    onRequestLogin: () => void;
    onReportProblem?: () => void;
};

export default function BarCommunityVotes({ barId, ownerId, readOnly = false, mapCard = false, onRequestLogin, onReportProblem }: Props) {
    const { user } = useAuth();
    const isOwner = !!user && user.id === ownerId;
    const [state, setState] = useState<BarVoteState | null>(null);
    const [loadError, setLoadError] = useState(false);
    const [saveError, setSaveError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [saving, setSaving] = useState<BarVote | null>(null);
    const pending = useRef(false);
    const generation = useRef(0);
    useEffect(() => {
        let current = true;
        generation.current++;
        setState(null);
        setLoadError(false);
        setSaveError('');
        setSaving(null);
        pending.current = false;
        const stop = subscribeToBarVotes(barId, user?.id, value => {
            if (current) { setState(value); setLoadError(false); }
        }, error => {
            console.info('[BarVotes] Could not load votes', error);
            if (current) setLoadError(true);
        });
        return () => { current = false; generation.current++; stop(); };
    }, [barId, user?.id, attempt]);
    const vote = async (choice: BarVote) => {
        if (readOnly || pending.current || isOwner || loadError || !state) return;
        if (!user) { onRequestLogin(); return; }
        const requestGeneration = generation.current;
        pending.current = true;
        setSaving(choice);
        setSaveError('');
        try {
            await saveBarVote(barId, user.id, state.vote === choice ? null : choice);
        } catch (error) {
            console.info('[BarVotes] Could not save vote', error);
            if (generation.current === requestGeneration) setSaveError(getUserFriendlyError(error, 'No hem pogut desar el vot. Torna-ho a provar.'));
        } finally {
            if (generation.current === requestGeneration) { pending.current = false; setSaving(null); }
        }
    };
    const votes = loadError ? null : state;
    const disabled = !votes || readOnly || !!saving || isOwner;
    const showWarning = !!votes && votes.summary.down > votes.summary.up;
    return <View testID="bar-community-votes" style={mapCard ? styles.mapSection : styles.section}>
        <View style={[styles.feedbackRow, mapCard && styles.mapRow]}>
        <Text style={[styles.question, mapCard && styles.mapQuestion]}>S’hi veu el Barça?</Text>
        {!loadError && !state && <ActivityIndicator accessibilityLabel="Carregant vots" color={mapCard ? EDITORIAL.granaDeep : EDITORIAL.onBackground} />}
        {(user || votes) && (
            <View style={[styles.votes, mapCard && styles.mapVotes]}>
                {(['up', 'down'] as const).map(choice => {
                    const selected = votes?.vote === choice;
                    const count = votes?.summary[choice];
                    const label = choice === 'up' ? 'Aquí sí que es veu el Barça' : 'Aquí no he pogut veure el Barça';
                    const countLabel = count === undefined ? '' : `${count} ${count === 1 ? 'vot' : 'vots'} ${choice === 'up' ? 'a favor' : 'en contra'}`;
                    const icon = mapCard && selected ? `thumb-${choice}` : `thumbs-${choice}`;
                    return <View key={choice} style={styles.option}>
                        <TouchableOpacity activeOpacity={mapCard ? 0.8 : undefined} accessibilityRole="button" accessibilityLabel={mapCard && countLabel ? `${label}, ${countLabel}` : label}
                            aria-pressed={votes ? selected : undefined}
                            accessibilityState={{ selected: votes ? selected : undefined, disabled, busy: saving === choice || (!loadError && !state) }}
                            disabled={disabled} onPress={() => { void vote(choice); }}
                            style={mapCard ? styles.mapThumb : [styles.thumbButton, selected && styles.selected]}>
                            {mapCard && count !== undefined && <Text style={[styles.count, styles.mapCount]}>{count}</Text>}
                            {saving === choice ? <ActivityIndicator color={mapCard ? EDITORIAL.granaDeep : EDITORIAL.onBackground} /> : <AppIcon name={icon} size={20} strokeWidth={mapCard ? 2 : undefined} inlineLineHeight={mapCard ? 20 : undefined} color={mapCard ? EDITORIAL.granaDeep : selected ? EDITORIAL.matchday : EDITORIAL.onBackgroundMuted} />}
                            {!mapCard && selected && <View pointerEvents="none" style={styles.selectionMark}><AppIcon name="check" size={10} color={EDITORIAL.granaDeep} /></View>}
                        </TouchableOpacity>
                        {!mapCard && count !== undefined && <Text accessibilityLabel={countLabel} accessibilityLiveRegion="polite" style={styles.count}>{count}</Text>}
                    </View>;
                })}
                {(!mapCard || showWarning) && <View style={styles.warningSlot}>
                    {showWarning && <TouchableOpacity activeOpacity={mapCard ? 0.8 : undefined} testID="bar-vote-warning" accessibilityRole="button"
                        accessibilityLabel="Avís sobre els vots" onPress={() => showAlert({
                            tone: 'info', duration: 0, message: 'Sembla que aquí no es pot veure el partit.',
                        })} style={styles.warningButton}>
                        <AppIcon name="alert-circle" size={18} strokeWidth={mapCard ? 2 : undefined} color={mapCard ? EDITORIAL.granaDeep : EDITORIAL.matchday} />
                    </TouchableOpacity>}
                </View>}
            </View>
        )}
        </View>
        {loadError && <View>
            <UserNotice tone="error" message="No hem pogut carregar els vots." />
            <TouchableOpacity activeOpacity={mapCard ? 0.8 : undefined} accessibilityRole="button" onPress={() => setAttempt(value => value + 1)} style={styles.linkButton}><Text style={[styles.link, mapCard && styles.mapLink]}>Torna-ho a provar</Text></TouchableOpacity>
        </View>}
        {!!saveError && <UserNotice tone="error" message={saveError} />}
        {onReportProblem && <TouchableOpacity activeOpacity={mapCard ? 0.8 : undefined} accessibilityRole="button" accessibilityState={{ disabled: readOnly || !!saving }} disabled={readOnly || !!saving} onPress={onReportProblem} style={[styles.linkButton, mapCard && styles.mapReport]}>
            <Text style={[styles.link, mapCard && styles.mapLink, styles.reportUnderline, !mapCard && { borderBottomColor: EDITORIAL.onBackgroundMuted }]}>Informa d’un problema</Text>
        </TouchableOpacity>}
    </View>;
}

const styles = StyleSheet.create({
    mapSection: { minWidth: 0, marginBottom: 8 },
    mapRow: { minHeight: 48, flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 0 },
    mapQuestion: { flex: 0, flexBasis: 'auto', maxWidth: '100%', color: EDITORIAL.ink },
    mapVotes: { maxWidth: '100%', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
    mapThumb: { flexDirection: 'row', gap: 6, minWidth: 48, minHeight: 48, paddingHorizontal: 4, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
    mapCount: { fontSize: 14, lineHeight: 20, color: EDITORIAL.ink },
    mapReport: { alignSelf: 'flex-start', alignItems: 'flex-start', maxWidth: '100%', paddingHorizontal: 0 },
    mapLink: {
        flexShrink: 1, maxWidth: '100%', lineHeight: 20, color: EDITORIAL.granaDeep,
        ...Platform.select({ web: {
            textDecorationThickness: 2, textUnderlineOffset: '0.3em',
            textDecorationSkipInk: 'auto', overflow: 'visible',
        } as TextStyle }),
    },
    reportUnderline: Platform.select({
        web: { textUnderlineOffset: '0.4em', textDecorationThickness: 2, overflow: 'visible' } as TextStyle,
        // Native text decorations don't support an offset. Draw below the complete label.
        default: { textDecorationLine: 'none', paddingBottom: 4, borderBottomWidth: 2, borderBottomColor: EDITORIAL.granaDeep } as TextStyle,
    }),
    section: { marginTop: 16, paddingTop: 12, gap: 8 },
    feedbackRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 8 },
    warningSlot: { width: Platform.OS === 'android' ? 48 : 44, height: Platform.OS === 'android' ? 48 : 44, alignItems: 'center', justifyContent: 'center' },
    warningButton: { width: Platform.OS === 'android' ? 48 : 44, height: Platform.OS === 'android' ? 48 : 44, alignItems: 'center', justifyContent: 'center' },
    question: { flex: 1, color: EDITORIAL.onBackground, fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20 },
    votes: { flexDirection: 'row', gap: 8 },
    option: { alignItems: 'center', gap: 4 },
    thumbButton: { width: Platform.OS === 'android' ? 48 : 44, minHeight: 44, borderRadius: 8, borderWidth: 1, borderColor: EDITORIAL.controlOnBackground, alignItems: 'center', justifyContent: 'center' },
    selectionMark: { position: 'absolute', top: 0, right: 0, width: 12, height: 12, borderRadius: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: EDITORIAL.matchday },
    selected: { borderColor: EDITORIAL.matchday, backgroundColor: 'rgba(255,255,255,0.08)' },
    count: { color: EDITORIAL.onBackgroundMuted, fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20, fontVariant: ['tabular-nums'] },
    linkButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    link: { color: EDITORIAL.onBackgroundMuted, fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20, textDecorationLine: 'underline' },
});
