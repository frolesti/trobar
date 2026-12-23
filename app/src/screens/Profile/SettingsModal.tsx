import React, { useEffect, useRef, useState } from 'react';
import { View, Alert, Platform, Linking, ActivityIndicator, useWindowDimensions } from 'react-native';
import Switch from '../../components/AppToggle';
import TouchableOpacity from '../../components/AppAction';
import Slider from '@react-native-community/slider';
import Constants from 'expo-constants';
import { registerPushNotifications, requestNotificationPermission, saveNotificationArea, clearNotificationArea } from '../../services/notificationService';
import Text from '../../components/AppText';
import { EDITORIAL } from '../../theme/editorialTheme';
import { showAlert } from '../../components/AlertBanner';
import { useAuth } from '../../context/AuthContext';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { RootStackParamList } from '../../navigation/AppNavigator';
import {
    UserPreferences, NotificationPreferences, DisplayPreferences,
    DEFAULT_PREFERENCES,
} from '../../models/UserProfile';
import {
    getUserPreferences, updateUserPreferences,
} from '../../services/userService';
import styles from './SettingsModal.styles';
import { useTutorialTarget } from '../../context/TutorialContext';

// ── Tipus ──────────────────────────────────────────────

interface SettingsModalProps {
    visible: boolean;
    onClose?: () => void;
    onLogout?: () => void;
    accountBusy?: boolean;
    onTutorialSection?: (y: number) => void;
    tutorialBusy?: boolean;
}

// ── Opcions UI ─────────────────────────────────────────

const REMINDER_OPTIONS: { label: string; value: NotificationPreferences['matchReminder'] }[] = [
    { label: 'Desactivat', value: 0 },
    { label: '30 min', value: 30 },
    { label: '1 hora', value: 60 },
    { label: '2 hores', value: 120 },
];

const CATEGORY_OPTIONS: { label: string; value: DisplayPreferences['defaultCategory'] }[] = [
    { label: 'Tots', value: 'all' },
    { label: 'Masculí', value: 'masculino' },
    { label: 'Femení', value: 'femenino' },
];

const RADIUS_OPTIONS: { label: string; value: DisplayPreferences['searchRadius'] }[] = [
    { label: '500 m', value: 500 },
    { label: '1 km', value: 1000 },
    { label: '2 km', value: 2000 },
    { label: '5 km', value: 5000 },
    { label: '10 km', value: 10000 },
];

// Stable component identity preserves the focused option during saves and reflow.
function PillSelector<T extends string | number>({ label, options, value, onChange, disabled, stacked, reminderLayout }: {
    label: string;
    options: { label: string; value: T }[];
    value: T;
    onChange: (v: T) => void;
    disabled: boolean;
    stacked: boolean;
    reminderLayout?: 'pairs' | 'row';
}) {
    return (
        <View style={[styles.pillRow, reminderLayout && styles.reminderRow]} accessibilityRole="radiogroup" accessibilityLabel={label}>
            {options.map(opt => {
                const active = opt.value === value;
                // Reserve more room for “Desactivat” without reducing its text size.
                const basis = reminderLayout === 'row' ? (opt.value === 0 ? '28%' : '21%')
                    : reminderLayout === 'pairs' ? '46%' : '28%';
                const categoryColor = opt.value === 'masculino' ? EDITORIAL.masculine : opt.value === 'femenino' ? EDITORIAL.feminine : undefined;
                return (
                    <TouchableOpacity
                        focusOutlineWidth={3}
                        focusOutlineColor={reminderLayout && !active ? '#FFFFFF' : undefined}
                        key={String(opt.value)}
                        style={[styles.pill, { minWidth: reminderLayout ? 64 : 88, flexBasis: stacked ? '100%' : basis },
                            reminderLayout && styles.reminderOption, categoryColor && { backgroundColor: categoryColor }, active && styles.pillActive]}
                        disabled={disabled}
                        accessibilityRole="radio"
                        aria-checked={active}
                        accessibilityState={{ checked: active, disabled }}
                        onPress={() => onChange(opt.value)}
                        activeOpacity={0.7}
                    >
                        <Text style={[styles.pillText, active && styles.pillTextActive]}>{opt.label}</Text>
                    </TouchableOpacity>
                );
            })}
        </View>
    );
}

// ── Component ──────────────────────────────────────────

const ProfileSettings: React.FC<SettingsModalProps> = ({ visible, onClose, onLogout, accountBusy = false, onTutorialSection, tutorialBusy = false }) => {
    const { fontScale, width } = useWindowDimensions();
    const [enlargedText, setEnlargedText] = useState(false);
    const stackControls = enlargedText || fontScale >= 1.5;
    const { user, deleteAccount } = useAuth();
    const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();

    const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_PREFERENCES);
    const [loaded, setLoaded] = useState(false);
    const [loadError, setLoadError] = useState(false);
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [isDeleting, setIsDeleting] = useState(false);
    const [busy, setBusy] = useState(false);
    const pending = useRef(false);
    const [radiusIndex, setRadiusIndex] = useState(2);
    const notificationTop = useRef(0);
    const displayTop = useRef(0);
    const notificationTarget = useTutorialTarget('profile-notifications', visible && (loaded || loadError) && !accountBusy && !tutorialBusy,
        () => onTutorialSection?.(notificationTop.current));
    const displayTarget = useTutorialTarget('profile-display', visible && (loaded || loadError) && !accountBusy && !tutorialBusy,
        () => onTutorialSection?.(displayTop.current));

    // ── Carregar preferències ──
    useEffect(() => {
        if (!visible || !user) return;
        let active = true;
        setLoaded(false);
        setLoadError(false);
        getUserPreferences(user.id).then(p => {
            if (active) {
                setPrefs(p);
                setRadiusIndex(Math.max(0, RADIUS_OPTIONS.findIndex(option => option.value === p.display.searchRadius)));
                setLoaded(true);
            }
        }).catch(() => { if (active) setLoadError(true); });
        return () => { active = false; };
    }, [visible, user?.id, loadAttempt]);

    // ── Helpers per actualitzar i desar ──

    const updateNotif = async <K extends keyof NotificationPreferences>(
        key: K, value: NotificationPreferences[K],
    ) => {
        if (!user || !loaded || pending.current || prefs.notifications[key] === value) return;
        pending.current = true;
        setBusy(true);
        try {
            if (value) {
                const permission = await requestNotificationPermission();
                if (permission !== 'granted') {
                    showAlert({
                        tone: 'info',
                        message: permission === 'unsupported'
                            ? 'Aquest entorn no admet avisos remots. La preferència no s’ha canviat.'
                            : 'No s’ha canviat la preferència. Revisa el permís de notificacions a la configuració del dispositiu.',
                        action: permission === 'unsupported' || Platform.OS === 'web' ? undefined : {
                            label: 'Obre la configuració',
                            onPress: () => { void Linking.openSettings().catch(error => {
                                console.info('[Settings] Cannot open device settings', error);
                                showAlert({ tone: 'error', message: 'No hem pogut obrir la configuració del dispositiu.' });
                            }); },
                        },
                    });
                    return;
                }
                if ((key === 'newBarNearby' || key === 'barPromotions') && !await saveNotificationArea(user.id)) {
                    showAlert({ tone: 'info', message: 'Cal autoritzar la ubicació per rebre alertes dels bars de la teva zona.' });
                    return;
                }
            }
            const notifications = { ...prefs.notifications, [key]: value };
            await updateUserPreferences(user.id, { notifications });
            setPrefs(prev => ({ ...prev, notifications }));
            if (!notifications.newBarNearby && !notifications.barPromotions) await clearNotificationArea(user.id);
            if (value) {
                const registration = await registerPushNotifications(user.id, false);
                if (registration === 'error') showAlert({ tone: 'info', message: 'La preferència s’ha desat, però no hem pogut registrar aquest dispositiu per rebre avisos. Torna-ho a provar.' });
                else if (registration === 'unsupported') showAlert({ tone: 'info', message: 'La preferència s’ha desat. Aquest entorn no admet avisos remots; cal l’app mòbil en un dispositiu compatible.' });
                else if (registration === 'denied' || registration === 'blocked') showAlert({ tone: 'info', message: 'La preferència s’ha desat, però el dispositiu no permet notificacions. Revisa’n els permisos a la configuració.' });
            }
        } catch (error) {
            console.info('[Settings] Notification preference unavailable', error);
            showAlert({ tone: 'error', message: 'No s’ha pogut desar la preferència. Torna-ho a provar.' });
        } finally { pending.current = false; setBusy(false); }
    };

    const updateDisplay = async <K extends keyof DisplayPreferences>(
        key: K, value: DisplayPreferences[K],
    ) => {
        if (!user || !loaded || pending.current) return;
        if (prefs.display[key] === value) return;
        pending.current = true;
        setBusy(true);
        try {
            const display = { ...prefs.display, [key]: value };
            await updateUserPreferences(user.id, { display });
            setPrefs(prev => ({ ...prev, display }));
        } catch {
            if (key === 'searchRadius') setRadiusIndex(Math.max(0, RADIUS_OPTIONS.findIndex(option => option.value === prefs.display.searchRadius)));
            showAlert({ tone: 'error', message: "No s'ha pogut desar la preferència. Torna-ho a provar." });
        } finally { pending.current = false; setBusy(false); }
    };

    // ── Navegació a pàgines legals ──
    const commitRadius = (value: number) => {
        const index = Math.round(value);
        setRadiusIndex(index);
        void updateDisplay('searchRadius', RADIUS_OPTIONS[index].value);
    };

    const goTerms = () => { onClose?.(); navigation.navigate('TermsOfService'); };
    const goPrivacy = () => { onClose?.(); navigation.navigate('PrivacyPolicy'); };
    const contactSupport = () => { onClose?.(); navigation.navigate('Contact'); };

    // ── Eliminar compte ──
    const handleDeleteAccount = () => {
        const confirmDelete = async () => {
            try {
                setIsDeleting(true);
                await deleteAccount();
            } catch (error) {
                console.info(error);
                showAlert({ tone: 'error', message: "No s'ha pogut eliminar el compte. Torna-ho a provar." });
                setIsDeleting(false);
            }
        };

        Alert.alert(
            "Eliminar Compte",
            "Estàs segur que vols eliminar el teu compte? Aquesta acció és irreversible.",
            [
                { text: "Cancel·la", style: "cancel" },
                { text: "Elimina", style: "destructive", onPress: confirmDelete }
            ]
        );
    };

    if (!visible && !loaded) return null;

    // ── Render ──

    return (
        <View accessibilityState={{ busy }}>
                    {!loaded && <View style={styles.section}>
                        {loadError ? <TouchableOpacity focusOutlineWidth={3} accessibilityRole="button" style={styles.legalRow} onPress={() => setLoadAttempt(value => value + 1)}><Text style={styles.legalText}>Torna a carregar les preferències</Text></TouchableOpacity> : <ActivityIndicator accessibilityLabel="Carregant preferències" color="#FFFFFF" />}
                    </View>}
                    {/* ═══════════ NOTIFICACIONS ═══════════ */}
                    <View style={styles.section} onLayout={event => { notificationTop.current = event.nativeEvent.layout.y; }}>
                        <View ref={notificationTarget} collapsable={false} style={styles.titleRow}>
                            <Text accessibilityRole="header" style={[styles.sectionTitle, { flexShrink: 1 }]}>Notificacions</Text>
                            {busy && <ActivityIndicator accessibilityLabel="Desant la preferència" color="#FFFFFF" />}
                        </View>
                        <Text style={styles.availability}>Pots desar les preferències, però els avisos remots encara no estan disponibles.</Text>

                        {/* Recordatori de partit */}
                        <View style={styles.selectorRow}>
                            <View style={styles.rowLeft}>
                                <View style={styles.rowTextGroup}>
                                    <Text onLayout={event => setEnlargedText(event.nativeEvent.layout.height > 32)} style={styles.rowTitle}>Recordatori de partit</Text>
                                    <Text style={styles.rowSubtitle}>Temps d’antelació de l’avís</Text>
                                </View>
                            </View>
                        </View>
                        <PillSelector
                            label="Recordatori de partit"
                            disabled={!loaded || busy}
                            stacked={stackControls}
                            reminderLayout={width >= 390 && fontScale <= 1 ? 'row' : 'pairs'}
                            options={REMINDER_OPTIONS}
                            value={prefs.notifications.matchReminder}
                            onChange={v => updateNotif('matchReminder', v)}
                        />

                        {/* Resultats en directe */}
                        <View style={[styles.row, stackControls && styles.rowExpanded]}>
                            <View style={styles.rowLeft}>
                                <View style={styles.rowTextGroup}>
                                    <Text style={styles.rowTitle}>Resultats en directe</Text>
                                    <Text style={styles.rowSubtitle}>Actualitzacions del marcador i resultat final, no immediates</Text>
                                </View>
                            </View>
                            <Switch
                                surface="dark"
                                outlined
                                accessibilityLabel="Resultats en directe"
                                disabled={!loaded || busy}
                                value={prefs.notifications.liveResults}
                                onValueChange={v => updateNotif('liveResults', v)}
                                trackColor={{ false: EDITORIAL.granaDeep, true: EDITORIAL.onBackground }}
                                thumbColor={prefs.notifications.liveResults ? EDITORIAL.granaDeep : EDITORIAL.onBackground}
                                ios_backgroundColor={EDITORIAL.granaDeep}
                            />
                        </View>

                        {/* Nous bars a prop */}
                        <View style={[styles.row, stackControls && styles.rowExpanded]}>
                            <View style={styles.rowLeft}>
                                <View style={styles.rowTextGroup}>
                                    <Text style={styles.rowTitle}>Nous bars a prop</Text>
                                    <Text style={styles.rowSubtitle}>Alertes de bars verificats nous</Text>
                                </View>
                            </View>
                            <Switch
                                surface="dark"
                                outlined
                                accessibilityLabel="Nous bars a prop"
                                disabled={!loaded || busy}
                                value={prefs.notifications.newBarNearby}
                                onValueChange={v => updateNotif('newBarNearby', v)}
                                trackColor={{ false: EDITORIAL.granaDeep, true: EDITORIAL.onBackground }}
                                thumbColor={prefs.notifications.newBarNearby ? EDITORIAL.granaDeep : EDITORIAL.onBackground}
                                ios_backgroundColor={EDITORIAL.granaDeep}
                            />
                        </View>

                        {/* Promocions */}
                        <View style={[styles.row, styles.rowLast, stackControls && styles.rowExpanded]}>
                            <View style={styles.rowLeft}>
                                <View style={styles.rowTextGroup}>
                                    <Text style={styles.rowTitle}>Promocions de bars</Text>
                                    <Text style={styles.rowSubtitle}>Ofertes de bars premium. Encara no disponibles</Text>
                                </View>
                            </View>
                            <Switch
                                surface="dark"
                                outlined
                                accessibilityLabel="Promocions de bars"
                                disabled={!loaded || busy}
                                value={prefs.notifications.barPromotions}
                                onValueChange={v => updateNotif('barPromotions', v)}
                                trackColor={{ false: EDITORIAL.granaDeep, true: EDITORIAL.onBackground }}
                                thumbColor={prefs.notifications.barPromotions ? EDITORIAL.granaDeep : EDITORIAL.onBackground}
                                ios_backgroundColor={EDITORIAL.granaDeep}
                            />
                        </View>
                    </View>

                    {/* ═══════════ VISUALITZACIÓ ═══════════ */}
                    <View style={styles.section} onLayout={event => { displayTop.current = event.nativeEvent.layout.y; }}>
                        <View ref={displayTarget} collapsable={false}><Text accessibilityRole="header" style={styles.sectionTitle}>Visualització</Text></View>

                        {/* Categoria per defecte */}
                        <View style={styles.selectorRow}>
                            <View style={styles.rowLeft}>
                                <View style={styles.rowTextGroup}>
                                    <Text style={styles.rowTitle}>Categoria per defecte</Text>
                                    <Text style={styles.rowSubtitle}>Categoria inicial al mapa i als partits</Text>
                                </View>
                            </View>
                        </View>
                        <PillSelector
                            label="Categoria per defecte"
                            disabled={!loaded || busy}
                            stacked={stackControls || width < 360}
                            options={CATEGORY_OPTIONS}
                            value={prefs.display.defaultCategory}
                            onChange={v => updateDisplay('defaultCategory', v)}
                        />

                        {/* Radi de cerca */}
                        <View style={styles.selectorRow}>
                            <View style={styles.rowLeft}>
                                <View style={styles.rowTextGroup}>
                                    <Text style={styles.rowTitle}>Radi de cerca</Text>
                                    <Text style={styles.rowSubtitle}>Distància per buscar bars al mapa</Text>
                                </View>
                            </View>
                        </View>
                        <View style={styles.radiusControl}>
                            <Text style={styles.radiusValue} accessibilityLiveRegion="polite">{RADIUS_OPTIONS[radiusIndex].label}</Text>
                            {Platform.OS === 'web' ? React.createElement('input', {
                                type: 'range',
                                'aria-label': 'Radi de cerca',
                                'aria-valuetext': RADIUS_OPTIONS[radiusIndex].label,
                                min: 0,
                                max: RADIUS_OPTIONS.length - 1,
                                step: 1,
                                value: radiusIndex,
                                disabled: !loaded || busy,
                                onChange: (event: React.ChangeEvent<HTMLInputElement>) => setRadiusIndex(Number(event.currentTarget.value)),
                                onPointerUp: (event: React.PointerEvent<HTMLInputElement>) => commitRadius(Number(event.currentTarget.value)),
                                onKeyUp: (event: React.KeyboardEvent<HTMLInputElement>) => commitRadius(Number(event.currentTarget.value)),
                                onBlur: (event: React.FocusEvent<HTMLInputElement>) => commitRadius(Number(event.currentTarget.value)),
                                style: { width: '100%', height: 48, margin: 0, accentColor: '#DE7EA4', cursor: 'pointer' },
                            }) : <Slider
                                accessibilityLabel="Radi de cerca"
                                accessibilityValue={{ min: 0, max: RADIUS_OPTIONS.length - 1, now: radiusIndex, text: RADIUS_OPTIONS[radiusIndex].label }}
                                minimumValue={0}
                                maximumValue={RADIUS_OPTIONS.length - 1}
                                step={1}
                                value={radiusIndex}
                                disabled={!loaded || busy}
                                onValueChange={value => setRadiusIndex(Math.round(value))}
                                onSlidingComplete={commitRadius}
                                minimumTrackTintColor="#DE7EA4"
                                maximumTrackTintColor="rgba(255,255,255,0.3)"
                                thumbTintColor="#FFFFFF"
                                style={styles.radiusSlider}
                            />}
                            <View style={styles.radiusLimits}><Text style={styles.rowSubtitle}>500 m</Text><Text style={styles.rowSubtitle}>10 km</Text></View>
                        </View>
                    </View>

                    <View style={[styles.section, styles.accountSection]}>
                        {onLogout && <TouchableOpacity focusOutlineWidth={3} accessibilityRole="button" disabled={accountBusy || isDeleting} onPress={onLogout} style={styles.logoutButton}>
                            <Text style={styles.logoutText}>Tanca la sessió</Text>
                        </TouchableOpacity>}
                        <TouchableOpacity focusOutlineWidth={3} accessibilityRole="button" onPress={handleDeleteAccount} disabled={isDeleting || accountBusy} style={styles.deleteButton}>
                            <Text style={styles.deleteText}>{isDeleting ? 'Eliminant el compte...' : 'Elimina el compte'}</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.footer} testID="profile-footer">
                        <View style={styles.footerLinks}>
                            <TouchableOpacity focusOutlineWidth={3} accessibilityRole="link" style={styles.footerLink} onPress={goTerms}><Text style={styles.footerText}>Termes del servei</Text></TouchableOpacity>
                            <TouchableOpacity focusOutlineWidth={3} accessibilityRole="link" style={styles.footerLink} onPress={goPrivacy}><Text style={styles.footerText}>Privacitat</Text></TouchableOpacity>
                            <TouchableOpacity focusOutlineWidth={3} accessibilityRole="link" style={styles.footerLink} onPress={contactSupport}><Text style={styles.footerText}>Contacte i suport</Text></TouchableOpacity>
                        </View>
                        <Text style={styles.versionText}>troBar {Constants.expoConfig?.version}</Text>
                    </View>
        </View>
    );
};

export default ProfileSettings;
