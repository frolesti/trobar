import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, View, ScrollView, ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import TextInput from '../../components/AppInput';
import TouchableOpacity from '../../components/AppAction';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import { randomUUID } from 'expo-crypto';
import Text from '../../components/AppText';
import AppIcon from '../../components/AppIcon';
import UserNotice from '../../components/UserNotice';
import { EDITORIAL } from '../../theme/editorialTheme';
import { useAuth } from '../../context/AuthContext';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { ContactKind, submitContact } from '../../services/contactService';
import { getUserFriendlyError } from '../../utils/errorHandler';

const KINDS: { value: ContactKind; label: string }[] = [
    { value: 'issue', label: 'Incidència' }, { value: 'improvement', label: 'Millora' }, { value: 'other', label: 'Altres' },
];
const BAR_ISSUES = ['El local ha tancat', 'L’adreça no és correcta', 'No es pot veure el Barça', 'Altres incidències'];
type FieldErrors = { subject?: string; message?: string; consent?: string };

export default function ContactScreen() {
    const navigation = useNavigation<StackNavigationProp<RootStackParamList, 'Contact'>>();
    const route = useRoute<RouteProp<RootStackParamList, 'Contact'>>();
    const bar = route.params?.bar;
    const { user } = useAuth();
    const [kind, setKind] = useState<ContactKind>('issue');
    const [subject, setSubject] = useState('');
    const [barIssue, setBarIssue] = useState(BAR_ISSUES[3]);
    const [message, setMessage] = useState('');
    const [consent, setConsent] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
    const [receipt, setReceipt] = useState('');
    const requestId = useRef<string | null>(null);
    const pending = useRef(false);
    const subjectRef = useRef<React.ComponentRef<typeof TextInput>>(null);
    const messageRef = useRef<React.ComponentRef<typeof TextInput>>(null);
    const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
    const consentTop = useRef(0);
    const shake = useRef(new Animated.Value(0)).current;
    const reduceMotion = useRef(true);
    useEffect(() => {
        let current = true;
        AccessibilityInfo.isReduceMotionEnabled().then(value => {
            if (current) reduceMotion.current = value;
        }).catch(failure => console.info('[Contact] No es pot consultar el moviment reduït', failure));
        const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
            reduceMotion.current = value;
            if (value) { shake.stopAnimation(); shake.setValue(0); }
        });
        return () => { current = false; subscription.remove(); shake.stopAnimation(); };
    }, [shake]);
    const messageLimit = 5000;
    const changed = () => { requestId.current = null; setError(''); };
    const send = async () => {
        if (pending.current) return;
        if (!user) { setError('Inicia sessió per enviar una consulta.'); return; }
        const invalid: FieldErrors = {};
        if (!bar && (subject.trim().length < 3 || subject.trim().length > 120)) invalid.subject = 'Escriu un assumpte de 3 a 120 caràcters.';
        if ((!bar && message.trim().length < 20) || message.trim().length > messageLimit) {
            invalid.message = bar ? 'Redueix els detalls al límit indicat.' : 'Escriu un missatge de 20 a 5.000 caràcters.';
        }
        if (!consent) invalid.consent = 'Cal acceptar el tractament de la consulta.';
        setFieldErrors(invalid);
        const firstError = invalid.subject || invalid.message || invalid.consent;
        if (firstError) {
            if (invalid.subject) subjectRef.current?.focus();
            else if (invalid.message) messageRef.current?.focus();
            else {
                scrollRef.current?.scrollTo({ y: consentTop.current, animated: !reduceMotion.current });
                shake.stopAnimation();
                shake.setValue(0);
                if (!reduceMotion.current) Animated.sequence([4, -4, 3, -3, 0].map(toValue =>
                    Animated.timing(shake, { toValue, duration: 50, useNativeDriver: true }),
                )).start();
            }
            AccessibilityInfo.announceForAccessibility(firstError);
            return;
        }
        pending.current = true;
        setBusy(true);
        setError('');
        try {
            requestId.current ??= randomUUID();
            const id = await submitContact({
                requestId: requestId.current, kind: bar ? 'issue' : kind, subject: bar ? barIssue : subject.trim(), message: message.trim(),
                ...(bar ? { barId: bar.id } : {}),
                consent,
                platform: Platform.OS, appVersion: Constants.expoConfig?.version || 'unknown',
            });
            setReceipt(id);
        } catch (failure) {
            console.info('[Contact] Error enviant la consulta', failure);
            setError(getUserFriendlyError(failure, "No s'ha pogut enviar la consulta. El text es conserva perquè puguis tornar-ho a provar."));
        } finally { pending.current = false; setBusy(false); }
    };
    return (
        <SafeAreaView style={styles.page}>
            <StatusBar style="light" />
            <View style={styles.header}>
                <TouchableOpacity focusOutlineColor="#FFFFFF" accessibilityRole="button" accessibilityLabel="Tornar enrere" disabled={busy} onPress={() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Map')} style={styles.back}>
                    <AppIcon name="arrow-back" size={22} strokeWidth={2} color="#FFFFFF" />
                </TouchableOpacity>
                <Text accessibilityRole="header" style={styles.title}>{bar ? 'Informar d’un problema' : 'Contacte'}</Text>
                <View style={[styles.back, bar && { flexShrink: 1 }]} />
            </View>
            <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
                    <View style={styles.body}>
                        <Text style={styles.heading}>{bar ? bar.name : 'Ens ajudes a millorar troBar?'}</Text>
                        {!bar && <Text style={styles.description}>Explica'ns una incidència o proposa una millora de la beta.</Text>}
                        {receipt ? (
                            <View accessibilityLiveRegion="polite" style={styles.confirmation}>
                                <Text style={styles.title}>{bar ? 'Avís enviat' : 'Consulta enviada'}</Text>
                                <Text style={styles.description}>Hem rebut el teu missatge. Guarda aquesta referència: {receipt}</Text>
                                <Text style={styles.description}>Farem servir el correu del teu compte per respondre't.</Text>
                            </View>
                        ) : !user ? (
                            <TouchableOpacity style={styles.submit} accessibilityRole="button" onPress={() => navigation.navigate('Login')}>
                                <Text style={styles.submitText}>Inicia sessió per contactar</Text>
                            </TouchableOpacity>
                        ) : (
                            <>
                                {bar ? <>
                                    <Text style={styles.label}>Quin problema has trobat?</Text>
                                    <View accessibilityRole="radiogroup" accessibilityLabel="Motiu de l’avís" style={styles.options}>
                                        {BAR_ISSUES.map(reason => <TouchableOpacity key={reason} focusOutlineColor={barIssue === reason ? EDITORIAL.granaDeep : '#FFFFFF'} accessibilityRole="radio" aria-checked={barIssue === reason} accessibilityState={{ checked: barIssue === reason, disabled: busy }} disabled={busy} onPress={() => { changed(); setBarIssue(reason); }} style={[styles.option, barIssue === reason && styles.selected]}>
                                            <Text style={{ color: barIssue === reason ? EDITORIAL.granaDeep : '#FFFFFF' }}>{reason}</Text>
                                        </TouchableOpacity>)}
                                    </View>
                                </> : <>
                                <Text style={styles.label}>Tipus de consulta</Text>
                                <View accessibilityRole="radiogroup" accessibilityLabel="Tipus de consulta" style={styles.options}>
                                    {KINDS.map(option => <TouchableOpacity key={option.value} accessibilityRole="radio" accessibilityState={{ checked: kind === option.value, disabled: busy }} disabled={busy} onPress={() => { changed(); setKind(option.value); }} style={[styles.option, kind === option.value && styles.selected]}>
                                        <Text style={{ color: kind === option.value ? EDITORIAL.granaDeep : '#FFFFFF' }}>{option.label}</Text>
                                    </TouchableOpacity>)}
                                </View>
                                <Text style={styles.label}>Assumpte</Text>
                                <TextInput surface="dark" ref={subjectRef} accessibilityLabel="Assumpte" accessibilityHint={fieldErrors.subject} aria-invalid={!!fieldErrors.subject} aria-describedby={fieldErrors.subject ? 'contact-subject-error' : undefined}
                                    value={subject} editable={!busy} maxLength={120} onChangeText={value => { changed(); setSubject(value); setFieldErrors(previous => ({ ...previous, subject: undefined })); }}
                                    style={[styles.input, !!fieldErrors.subject && styles.invalid]} placeholder="Què ens vols explicar?" placeholderTextColor={EDITORIAL.onBackgroundMuted} selectionColor={EDITORIAL.matchday} />
                                {!!fieldErrors.subject && <Text nativeID="contact-subject-error" style={styles.fieldError}>{fieldErrors.subject}</Text>}
                                </>}
                                <Text style={styles.label}>{bar ? 'Detalls (opcional)' : 'Missatge'}</Text>
                                <View style={[styles.messageFrame, !!fieldErrors.message && styles.invalid]}>
                                    <TextInput surface="dark" ref={messageRef} accessibilityLabel="Missatge" accessibilityHint={fieldErrors.message || `Màxim ${messageLimit} caràcters${bar ? '' : ', mínim 20'}.`}
                                        aria-invalid={!!fieldErrors.message} aria-describedby={fieldErrors.message ? 'contact-message-error' : 'contact-message-count'}
                                        value={message} editable={!busy} multiline maxLength={messageLimit} onChangeText={value => { changed(); setMessage(value); setFieldErrors(previous => ({ ...previous, message: undefined })); }}
                                        style={[styles.input, styles.message]} placeholder={bar ? 'Què ha passat?' : "Explica què ha passat, com ho podem reproduir o què milloraries. No hi incloguis contrasenyes ni dades sensibles."} placeholderTextColor={EDITORIAL.onBackgroundMuted} selectionColor={EDITORIAL.matchday} textAlignVertical="top" />
                                    <Text nativeID="contact-message-count" style={styles.counter}>{message.length} / {bar ? messageLimit : '5.000'}{!bar && ' · mínim 20'}</Text>
                                </View>
                                {!!fieldErrors.message && <Text nativeID="contact-message-error" style={styles.fieldError}>{fieldErrors.message}</Text>}
                                <Animated.View onLayout={event => { consentTop.current = event.nativeEvent.layout.y; }} style={{ transform: [{ translateX: shake }] }}>
                                <TouchableOpacity accessibilityRole="checkbox" aria-checked={consent} aria-invalid={!!fieldErrors.consent} accessibilityHint={fieldErrors.consent}
                                    accessibilityState={{ checked: consent, disabled: busy }} disabled={busy} onPress={() => { changed(); setConsent(value => !value); setFieldErrors(previous => ({ ...previous, consent: undefined })); }} style={styles.consent}>
                                    <View style={[styles.checkbox, consent && styles.selected, !!fieldErrors.consent && styles.invalid]}>{consent && <AppIcon name="check" size={18} color={EDITORIAL.granaDeep} />}{!!fieldErrors.consent && <AppIcon name="alert-circle" size={16} color="#FFD2D9" />}</View>
                                    <Text style={[styles.description, { flex: 1 }, !!fieldErrors.consent && styles.consentError]}>Accepto que l'equip tracti les dades d'aquesta consulta per gestionar-la.</Text>
                                </TouchableOpacity>
                                </Animated.View>
                                {!!error && <UserNotice tone="error" message={error} />}
                                <TouchableOpacity accessibilityRole="button" accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={send} style={[styles.submit, busy && { opacity: 0.6 }]}>
                                    {busy ? <ActivityIndicator color={EDITORIAL.granaDeep} /> : <Text style={styles.submitText}>{bar ? 'Envia avís' : 'Envia consulta'}</Text>}
                                </TouchableOpacity>
                                <TouchableOpacity accessibilityRole="link" disabled={busy} onPress={() => navigation.navigate('PrivacyPolicy')} style={{ minHeight: 44, justifyContent: 'center', marginTop: 8 }}>
                                    <Text style={styles.link}>Política de privacitat</Text>
                                </TouchableOpacity>
                            </>
                        )}
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    page: { flex: 1, backgroundColor: EDITORIAL.granaDeep },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 6 },
    back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    title: { flexShrink: 1, textAlign: 'center', color: '#FFFFFF', fontFamily: EDITORIAL.fontBold, fontSize: 18 },
    heading: { color: '#FFFFFF', fontFamily: EDITORIAL.fontBold, fontSize: 24, lineHeight: 30, marginBottom: 8 },
    content: { padding: 24, paddingBottom: 32 },
    body: { width: '100%', maxWidth: 520, alignSelf: 'center' },
    description: { color: EDITORIAL.onBackgroundMuted, fontSize: 14, lineHeight: 20 },
    label: { color: '#FFFFFF', fontFamily: EDITORIAL.fontBold, marginTop: 20, marginBottom: 8 },
    options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    option: { maxWidth: '100%', minHeight: 48, paddingVertical: 8, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 2, borderColor: EDITORIAL.controlOnBackground },
    selected: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
    input: { minHeight: 48, padding: 12, borderWidth: 2, borderColor: EDITORIAL.controlOnBackground, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.06)', color: '#FFFFFF', fontFamily: EDITORIAL.fontRegular, fontSize: 16 },
    messageFrame: { borderWidth: 2, borderColor: EDITORIAL.controlOnBackground, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.06)', overflow: 'hidden' },
    message: { minHeight: 120, borderWidth: 0, backgroundColor: 'transparent', borderRadius: 0 },
    counter: { paddingHorizontal: 12, paddingBottom: 8, textAlign: 'right', color: EDITORIAL.onBackgroundMuted, fontSize: 14, lineHeight: 20 },
    consent: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, marginTop: 16 },
    checkbox: { width: 24, height: 24, borderWidth: 2, borderRadius: 4, borderColor: EDITORIAL.controlOnBackground, alignItems: 'center', justifyContent: 'center' },
    link: { color: '#FFFFFF', textDecorationLine: 'underline' },
    invalid: { borderColor: '#FFD2D9', borderWidth: 2 },
    fieldError: { color: '#FFD2D9', marginTop: 4, fontSize: 14, lineHeight: 20 },
    consentError: { color: '#FFD2D9', textDecorationLine: 'underline' },
    submit: { minHeight: 48, padding: 12, borderRadius: 8, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginTop: 16 },
    submitText: { color: EDITORIAL.granaDeep, fontFamily: EDITORIAL.fontBold, fontSize: 16 },
    confirmation: { marginTop: 24, padding: 16, borderRadius: 8, borderWidth: 1, borderColor: EDITORIAL.borderOnBackground, gap: 12 },
});
