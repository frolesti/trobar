import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import TouchableOpacity from './AppAction';
import Text from './AppText';
import AppIcon from './AppIcon';
import UserNotice from './UserNotice';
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
        if (state.vote === choice) return;
        const requestGeneration = generation.current;
        pending.current = true;
        setSaving(choice);
        setSaveError('');
        try {
            await saveBarVote(barId, user.id, choice);
        } catch (error) {
            console.info('[BarVotes] Could not save vote', error);
            if (generation.current === requestGeneration) setSaveError(getUserFriendlyError(error, 'No hem pogut desar el vot. Torna-ho a provar.'));
        } finally {
            if (generation.current === requestGeneration) { pending.current = false; setSaving(null); }
        }
    };
    const votes = loadError ? null : state;
    const disabled = !votes || readOnly || !!saving || isOwner;
    return <View testID="bar-community-votes" style={mapCard ? styles.mapSection : styles.section}>
        <View style={[styles.feedbackRow, mapCard && styles.mapRow]}>
        <Text style={[styles.question, mapCard && styles.mapQuestion]}>S’hi veu el Barça?</Text>
        {!loadError && !state && <ActivityIndicator accessibilityLabel="Carregant vots" color={EDITORIAL.onBackground} />}
        {(user || votes) && (
            <View style={[styles.votes, mapCard && styles.mapVotes]}>
                {(['up', 'down'] as const).map(choice => {
                    const selected = votes?.vote === choice;
                    const count = votes?.summary[choice];
                    const label = choice === 'up' ? 'Aquí sí que es veu el Barça' : 'Aquí no he pogut veure el Barça';
                    const countLabel = count === undefined ? '' : `${count} ${count === 1 ? 'vot' : 'vots'} ${choice === 'up' ? 'a favor' : 'en contra'}`;
                    const icon = mapCard ? `thumb-${choice}${selected ? '' : '-outline'}` : `thumbs-${choice}`;
                    return <View key={choice} style={styles.option}>
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel={mapCard && countLabel ? `${label}, ${countLabel}` : label}
                            aria-pressed={votes ? selected : undefined}
                            accessibilityLiveRegion={mapCard ? 'polite' : undefined}
                            accessibilityState={{ selected: votes ? selected : undefined, disabled, busy: saving === choice || (!loadError && !state) }}
                            disabled={disabled} onPress={() => { void vote(choice); }}
                            style={mapCard ? styles.mapThumb : [styles.thumbButton, selected && styles.selected]}>
                            {mapCard && count !== undefined && <Text style={[styles.count, styles.mapCount]}>{count}</Text>}
                            {saving === choice ? <ActivityIndicator color={EDITORIAL.onBackground} /> : <AppIcon name={icon} size={20} color={selected ? EDITORIAL.matchday : EDITORIAL.onBackgroundMuted} />}
                            {!mapCard && selected && <View pointerEvents="none" style={styles.selectionMark}><AppIcon name="check" size={10} color={EDITORIAL.granaDeep} /></View>}
                        </TouchableOpacity>
                        {!mapCard && count !== undefined && <Text accessibilityLabel={countLabel} accessibilityLiveRegion="polite" style={styles.count}>{count}</Text>}
                    </View>;
                })}
            </View>
        )}
        </View>
        {loadError && <View>
            <UserNotice tone="error" message="No hem pogut carregar els vots." />
            <TouchableOpacity accessibilityRole="button" onPress={() => setAttempt(value => value + 1)} style={styles.linkButton}><Text style={styles.link}>Reintentar</Text></TouchableOpacity>
        </View>}
            {!loadError && state && state.summary.down > 0 && <View testID="bar-vote-warning" style={[styles.warning, mapCard && styles.mapWarning]}>
                <AppIcon name="alert-circle" size={mapCard ? 14 : 16} color={EDITORIAL.matchday} />
                <Text style={styles.warningText}>{state.summary.down === 1 ? 'Una persona indica que aquí no ha pogut veure el Barça.' : `${state.summary.down} persones indiquen que aquí no han pogut veure el Barça.`}</Text>
            </View>}
        {!!saveError && <UserNotice tone="error" message={saveError} />}
        {onReportProblem && <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: readOnly || !!saving }} disabled={readOnly || !!saving} onPress={onReportProblem} style={[styles.linkButton, mapCard && styles.mapReport]}>
            <Text style={styles.link}>Informar d’un problema</Text>
        </TouchableOpacity>}
    </View>;
}

const styles = StyleSheet.create({
    mapSection: { marginBottom: 8 },
    mapRow: { minHeight: 48, flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 0 },
    mapQuestion: { flexBasis: 'auto', flexShrink: 0, maxWidth: '100%' },
    mapVotes: { maxWidth: '100%', flexWrap: 'wrap', rowGap: 0 },
    mapThumb: { flexDirection: 'row', gap: 6, minWidth: 48, paddingHorizontal: 6, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
    mapCount: { fontSize: 14, lineHeight: 20 },
    mapWarning: { gap: 6, paddingBottom: 4 },
    mapReport: { alignSelf: 'flex-start', alignItems: 'flex-start', maxWidth: '100%' },
    section: { marginTop: 16, paddingTop: 12, gap: 8 },
    feedbackRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 8 },
    question: { flex: 1, color: EDITORIAL.onBackground, fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20 },
    votes: { flexDirection: 'row', gap: 8 },
    option: { alignItems: 'center', gap: 4 },
    thumbButton: { width: Platform.OS === 'android' ? 48 : 44, minHeight: 44, borderRadius: 8, borderWidth: 1, borderColor: EDITORIAL.controlOnBackground, alignItems: 'center', justifyContent: 'center' },
    selectionMark: { position: 'absolute', top: 0, right: 0, width: 12, height: 12, borderRadius: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: EDITORIAL.matchday },
    selected: { borderColor: EDITORIAL.matchday, backgroundColor: 'rgba(255,255,255,0.08)' },
    count: { color: EDITORIAL.onBackgroundMuted, fontFamily: EDITORIAL.fontRegular, fontSize: 12, fontVariant: ['tabular-nums'] },
    warning: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    warningText: { flex: 1, color: EDITORIAL.onBackgroundMuted, fontFamily: EDITORIAL.fontRegular, fontSize: 12, lineHeight: 16 },
    linkButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    link: { color: EDITORIAL.onBackgroundMuted, fontFamily: EDITORIAL.fontRegular, fontSize: 13, textDecorationLine: 'underline' },
});
