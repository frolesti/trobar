import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import TextInput from '../../components/AppInput';
import TouchableOpacity from '../../components/AppAction';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { StatusBar } from 'expo-status-bar';
import Text from '../../components/AppText';
import AppIcon from '../../components/AppIcon';
import DecisionButton from '../../components/DecisionButton';
import { fetchReviewReports, resolveReviewReport, ReviewReport } from '../../services/reviewModerationService';
import UserNotice from '../../components/UserNotice';
import { useAuth } from '../../context/AuthContext';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { EDITORIAL } from '../../theme/editorialTheme';
import { getUserFriendlyError } from '../../utils/errorHandler';
import { showAlert } from '../../components/AlertBanner';
import { getModerationBar, listModerationBars, listModerationHistory, listModerationReports, ModerationBar, ModerationCursor, ModerationEvent, ModerationReport, setBarHidden } from '../../services/moderationService';

export default function AdminScreen() {
    const { user, isLoading: authLoading } = useAuth();
    const navigation = useNavigation<StackNavigationProp<RootStackParamList, 'Admin'>>();
    const isFocused = useIsFocused();
    const allowed = user?.canModerateBars === true;
    const canReview = user?.canModerateReviews === true;
    const [tab, setTab] = useState<'reports' | 'bars' | 'reviews'>('reports');
    const tabs = canReview ? ['reports', 'bars', 'reviews'] as const : ['reports', 'bars'] as const;
    const [bars, setBars] = useState<ModerationBar[]>([]);
    const [reports, setReports] = useState<ModerationReport[]>([]);
    const [cursor, setCursor] = useState<ModerationCursor | null>(null);
    const [loading, setLoading] = useState(false);
    const [opening, setOpening] = useState(false);
    const [error, setError] = useState('');
    const [selected, setSelected] = useState<ModerationBar | null>(null);
    const [history, setHistory] = useState<ModerationEvent[]>([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyError, setHistoryError] = useState('');
    const [reason, setReason] = useState('');
    const [reasonError, setReasonError] = useState('');
    const [saving, setSaving] = useState(false);
    const pending = useRef(false);
    const request = useRef(0);
    const detailRequest = useRef(0);
    const lifecycle = useRef(0);
    const session = useRef('');
    session.current = allowed && isFocused ? user!.id : '';

    async function load(append = false) {
        const generation = ++request.current;
        const account = session.current;
        if (!account || tab === 'reviews') return;
        setLoading(true); setError('');
        try {
            if (tab === 'bars') {
                const page = await listModerationBars(append ? cursor : null);
                if (request.current !== generation || session.current !== account) return;
                setBars(previous => append ? [...previous, ...page.items] : page.items);
                setCursor(page.cursor);
            } else {
                const page = await listModerationReports(append ? cursor : null);
                if (request.current !== generation || session.current !== account) return;
                setReports(previous => append ? [...previous, ...page.items] : page.items);
                setCursor(page.cursor);
            }
        } catch (failure) {
            console.info('[Moderation] Error carregant la llista', failure);
            if (request.current === generation && session.current === account) setError(getUserFriendlyError(failure, 'No s’ha pogut carregar la llista. Torna-ho a provar.'));
        } finally { if (request.current === generation && session.current === account) setLoading(false); }
    }
    useEffect(() => {
        if (!canReview && tab === 'reviews') setTab('reports');
        setSelected(null); setReason(''); setHistory([]); setHistoryError('');
        setBars([]); setReports([]); setCursor(null);
        void load();
        return () => { request.current++; detailRequest.current++; lifecycle.current++; };
    }, [tab, user?.id, allowed, canReview, isFocused]);

    async function loadHistory(barId: string) {
        const generation = ++detailRequest.current, account = session.current;
        setHistoryLoading(true); setHistoryError('');
        try {
            const events = await listModerationHistory(barId);
            if (detailRequest.current === generation && session.current === account) setHistory(events);
        } catch (failure) {
            console.info('[Moderation] Error carregant l’historial', failure);
            if (detailRequest.current === generation && session.current === account) setHistoryError('No s’ha pogut carregar l’historial.');
        } finally { if (detailRequest.current === generation && session.current === account) setHistoryLoading(false); }
    }
    async function openBar(id: string) {
        if (pending.current) return;
        pending.current = true;
        const account = session.current, generation = lifecycle.current;
        setError(''); setOpening(true);
        try {
            const bar = await getModerationBar(id);
            if (session.current !== account || !account || lifecycle.current !== generation) return;
            setSelected(bar); setReason(''); setReasonError(''); setHistory([]);
            void loadHistory(id);
        } catch (failure) {
            console.info('[Moderation] Error carregant el local', failure);
            if (session.current === account && lifecycle.current === generation) setError(getUserFriendlyError(failure, 'No s’ha pogut carregar el local.'));
        } finally { pending.current = false; setOpening(false); }
    }
    async function save() {
        if (!selected || pending.current || !session.current) return;
        if (reason.trim().length < 5 || reason.trim().length > 500) { setReasonError('Escriu un motiu de 5 a 500 caràcters.'); return; }
        pending.current = true; setSaving(true); setReasonError('');
        const account = session.current, generation = lifecycle.current, bar = selected;
        try {
            const hidden = await setBarHidden(bar, reason.trim());
            if (session.current !== account || lifecycle.current !== generation) return;
            setBars(previous => previous.map(item => item.id === bar.id ? { ...item, hidden } : item));
            setSelected(null);
            showAlert({ tone: 'success', message: hidden ? 'Local ocultat.' : 'Local restaurat.' });
        } catch (failure) {
            console.info('[Moderation] Error desant el canvi', failure);
            if (session.current === account && lifecycle.current === generation) setReasonError(getUserFriendlyError(failure, 'No s’ha pogut confirmar el canvi. Tanca la fitxa i actualitza la llista abans de reintentar-ho.'));
        } finally { pending.current = false; setSaving(false); }
    }
    const close = () => { if (!pending.current) { detailRequest.current++; setSelected(null); } };
    const button = (label: string, onPress: () => void, secondary = false, disabled = false) => (
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={[styles.button, secondary && styles.secondary, disabled && { opacity: 0.5 }]}>
            <Text style={{ color: secondary ? '#FFFFFF' : EDITORIAL.granaDeep, fontFamily: EDITORIAL.fontBold }}>{label}</Text>
        </TouchableOpacity>
    );
    return <SafeAreaView style={styles.page}>
        {isFocused && <StatusBar style="light" />}
        <View style={styles.header}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Torna enrere" style={styles.back} onPress={() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Profile')}><AppIcon name="arrow-back" size={22} color="#FFFFFF" /></TouchableOpacity>
            <Text accessibilityRole="header" style={styles.title}>Administració</Text><View style={{ flexShrink: 2, width: 44 }} />
        </View>
        {authLoading ? <ActivityIndicator color="#FFFFFF" /> : !allowed ? <Text style={styles.content}>No tens permisos per accedir a aquesta pàgina.</Text> : <>
            <View accessibilityRole="tablist" style={styles.tabs}>
                {tabs.map(value => <TouchableOpacity key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value, disabled: saving }} disabled={saving} onPress={() => setTab(value)} style={[styles.tab, tab === value && styles.activeTab]}><Text style={styles.title}>{value === 'reports' ? 'Avisos' : value === 'bars' ? 'Locals' : 'Ressenyes'}</Text></TouchableOpacity>)}
            </View>
            {tab === 'reviews' ? canReview && isFocused && <ReviewQueue key={user.id} /> : <ScrollView contentContainerStyle={styles.content}>
                {button('Actualitza', () => { void load(); }, true, loading)}
                {!!error && <UserNotice tone="error" message={error} />}
                {opening && <ActivityIndicator color="#FFFFFF" accessibilityLabel="Carregant el local" />}
                {tab === 'reports' ? reports.map(report => <View key={report.id} style={styles.card}>
                    <Text accessibilityRole="header" style={styles.title}>{report.subject}</Text>
                    <Text style={styles.muted}>{report.date}</Text><Text selectable style={styles.text}>{report.message}</Text>
                    {!!report.barId && button('Revisa el local', () => { void openBar(report.barId!); }, true)}
                </View>) : bars.map(bar => <TouchableOpacity key={bar.id} accessibilityRole="button" accessibilityLabel={`${bar.name}. ${bar.hidden ? 'Ocult' : 'Visible'}. Revisa el local`} onPress={() => { void openBar(bar.id); }} style={styles.card}>
                    <Text style={styles.title}>{bar.name}</Text>{!!bar.address && <Text style={styles.muted}>{bar.address}</Text>}
                    <Text style={styles.text}>{bar.hidden ? 'Ocult' : 'Visible'}</Text>
                </TouchableOpacity>)}
                {!loading && !error && !(tab === 'reports' ? reports.length : bars.length) && <Text style={styles.text}>{tab === 'reports' ? 'No hi ha avisos.' : 'No hi ha locals.'}</Text>}
                {loading && <ActivityIndicator color="#FFFFFF" accessibilityLabel="Carregant" />}
                {!!cursor && button('Carrega’n més', () => { void load(true); }, true, loading)}
            </ScrollView>}
            <Modal visible={!!selected} transparent animationType="none" onRequestClose={close}>
                <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                    <View accessibilityViewIsModal aria-modal style={styles.dialog}>
                        <View style={styles.dialogHeader}>
                            <Text accessibilityRole="header" style={[styles.title, { flex: 1 }]}>{selected?.name}</Text>
                            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Tanca sense desar" accessibilityState={{ disabled: saving }} disabled={saving} onPress={close} style={[styles.back, saving && { opacity: 0.5 }]}>
                                <AppIcon name="x" size={22} color="#FFFFFF" />
                            </TouchableOpacity>
                        </View>
                        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
                            {!!selected?.address && <Text style={styles.muted}>{selected.address}</Text>}
                            <Text style={styles.text}>{selected?.hidden ? 'Restaurar el local el tornarà a fer visible.' : 'Ocultar el local el retirarà del mapa i dels resultats de partits. Podràs restaurar-lo més endavant.'}</Text>
                            <Text style={styles.label}>Motiu</Text>
                            <TextInput surface="dark" accessibilityLabel="Motiu de la moderació" accessibilityHint={reasonError || 'De 5 a 500 caràcters.'} aria-invalid={!!reasonError} aria-describedby={reasonError ? 'moderation-reason-error' : undefined} value={reason} onChangeText={value => { setReason(value); setReasonError(''); }} maxLength={500} multiline editable={!saving} style={styles.input} placeholder="Explica el motiu del canvi" placeholderTextColor={EDITORIAL.onBackgroundMuted} />
                            {!!reasonError && <Text nativeID="moderation-reason-error" accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{reasonError}</Text>}
                            {saving ? <ActivityIndicator color="#FFFFFF" /> : button(selected?.hidden ? 'Restaura el local' : 'Oculta el local', () => { void save(); })}
                            <Text accessibilityRole="header" style={styles.title}>Historial</Text>
                            {historyLoading ? <ActivityIndicator color="#FFFFFF" /> : historyError ? <><UserNotice tone="error" message={historyError} />{button('Torna-ho a provar', () => { if (selected) void loadHistory(selected.id); }, true)}</> : history.length ? history.map(event => <View key={event.id} style={styles.event}><Text style={styles.label}>{event.hidden ? 'Ocultat' : 'Restaurat'} · {event.date}</Text><Text style={styles.text}>{event.reason}</Text></View>) : <Text style={styles.muted}>No hi ha canvis de moderació.</Text>}
                            {history.length === 20 && <Text style={styles.muted}>Es mostren els últims 20 canvis.</Text>}
                        </ScrollView>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </>}
    </SafeAreaView>;
}
const decisions = {
    dismiss: ['Desestima', 'La ressenya es conservarà.'],
    remove: ['Retira la ressenya', 'Es retirarà aquesta ressenya.'],
    suspend: ['Retira i suspèn', 'Es retirarà la ressenya i l’autor no podrà escriure ni editar ressenyes. La resta del compte no canviarà.'],
};

function ReviewQueue() {
    const [reports, setReports] = useState<ReviewReport[]>([]);
    const [choice, setChoice] = useState<{ id: string; action: keyof typeof decisions } | null>(null);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const lock = useRef(false);

    async function run(report?: ReviewReport) {
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            if (report && choice && choice.id === report.id) {
                await resolveReviewReport(report, choice.action);
                setReports(previous => previous.filter(item => item.id !== report.id));
                setNotice('Denúncia resolta.');
            } else {
                setReports(await fetchReviewReports());
            }
            setChoice(null);
        } catch {
            setError(report ? 'No s’ha pogut resoldre. Actualitza la llista i revisa la denúncia.' : 'No s’han pogut carregar les denúncies. Torna-ho a provar.');
        } finally {
            setBusy(false);
            lock.current = false;
        }
    }
    useEffect(() => { void run(); }, []);
    return <ScrollView contentContainerStyle={styles.content}>
        <DecisionButton label="Actualitza" disabled={busy} onPress={() => run()} />
        {busy && <ActivityIndicator color={EDITORIAL.brandCream} accessibilityLabel="Processant denúncies" />}
        {!!error && <Text accessibilityRole="alert" style={styles.text}>{error}</Text>}
        {!!notice && <Text accessibilityLiveRegion="polite" style={styles.text}>{notice}</Text>}
        {!busy && !error && !reports.length && <Text style={styles.text}>No hi ha denúncies pendents.</Text>}
        {reports.map(report => <View key={report.id} style={styles.card}>
            <Text style={styles.title}>Motiu: {report.reason}</Text>
            <Text selectable style={styles.text}>{report.comment || 'Ressenya sense comentari'}</Text>
            <Text selectable style={styles.muted}>Local: {report.barId}{'\n'}Autor: {report.authorId}</Text>
            {choice?.id === report.id ? <>
                <Text style={styles.text}>{decisions[choice.action][1]}</Text>
                <DecisionButton label="Cancel·la" disabled={busy} onPress={() => setChoice(null)} />
                <DecisionButton primary label="Confirma" disabled={busy} onPress={() => run(report)} />
            </> : (Object.keys(decisions) as (keyof typeof decisions)[]).map(action =>
                <DecisionButton key={action} label={decisions[action][0]} context={report.authorId}
                    disabled={busy} onPress={() => setChoice({ id: report.id, action })} />)}
        </View>)}
    </ScrollView>;
}

const styles = StyleSheet.create({
    page: { flex: 1, backgroundColor: EDITORIAL.granaDeep },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12 },
    back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    title: { minWidth: 0, flexShrink: 1, color: '#FFFFFF', fontFamily: EDITORIAL.fontBold, fontSize: 18 },
    text: { color: '#FFFFFF', fontSize: 16, lineHeight: 23 },
    muted: { color: EDITORIAL.onBackgroundMuted, fontSize: 14, lineHeight: 20 },
    content: { padding: 20, gap: 16, width: '100%', maxWidth: 720, alignSelf: 'center', color: '#FFFFFF' },
    tabs: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, columnGap: 4 },
    tab: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, borderBottomWidth: 2, borderColor: 'transparent' },
    activeTab: { borderColor: '#FFFFFF' },
    card: { padding: 16, gap: 8, borderWidth: 1, borderColor: EDITORIAL.borderOnBackground, borderRadius: 8 },
    button: { minHeight: 48, padding: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#FFFFFF', borderRadius: 8 },
    secondary: { backgroundColor: 'transparent', borderColor: EDITORIAL.controlOnBackground },
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center', padding: 20 },
    dialog: { width: '100%', maxWidth: 520, maxHeight: '90%', padding: 20, backgroundColor: EDITORIAL.granaDeep, borderRadius: 8 },
    dialogHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
    label: { color: '#FFFFFF', fontFamily: EDITORIAL.fontBold, fontSize: 15 },
    input: { color: '#FFFFFF', fontFamily: EDITORIAL.fontRegular, fontSize: 16, minHeight: 100, padding: 12, borderWidth: 1, borderColor: EDITORIAL.borderOnBackground, borderRadius: 8, textAlignVertical: 'top' },
    error: { color: '#FFD2D9', fontSize: 14 },
    event: { gap: 4, paddingVertical: 8 },
});
