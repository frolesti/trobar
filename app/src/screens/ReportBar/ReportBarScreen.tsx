import React, { useState, useEffect, useRef } from 'react';
import { ActivityIndicator, View, ScrollView, useWindowDimensions, Linking } from 'react-native';
import TouchableOpacity from '../../components/AppAction';
import { Image } from 'expo-image';
import AppIcon from '../../components/AppIcon';
import Text from '../../components/AppText';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { RouteProp, useIsFocused } from '@react-navigation/native';
import { EDITORIAL } from '../../theme/editorialTheme';
import { useAuth } from '../../context/AuthContext';
import { addUserReportedBar } from '../../services/barService';
import { fetchBarPlaceDetails, PlaceDetails } from '../../services/placesService';
import BarCard from '../../components/BarCard';
import AlertBanner, { showAlert } from '../../components/AlertBanner';

type Props = {
    navigation: NativeStackNavigationProp<RootStackParamList, 'ReportBar'>;
    route: RouteProp<RootStackParamList, 'ReportBar'>;
};

export const ReportBarContent = ({ osmBar, onClose, onRegistered, onBusyChange, attributionInMap = false, onGoogleDetailsChange, tutorialConfirmRef, readOnly = false }: {
    osmBar: RootStackParamList['ReportBar']['osmBar'];
    onClose: () => void;
    onRegistered: () => void;
    onBusyChange?: (busy: boolean) => void;
    attributionInMap?: boolean;
    onGoogleDetailsChange?: (loaded: boolean) => void;
    tutorialConfirmRef?: React.Ref<React.ComponentRef<typeof TouchableOpacity>>;
    readOnly?: boolean;
}) => {
    const { user } = useAuth();
    const { height } = useWindowDimensions();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitSuccess, setSubmitSuccess] = useState(false);
    const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
    const [initialHeight, setInitialHeight] = useState(0);
    const [placeDetails, setPlaceDetails] = useState<PlaceDetails | null>(null);
    const [loadingDetails, setLoadingDetails] = useState(false);
    const busy = useRef(false);
    const alive = useRef(true);
    const closing = useRef(false);
    const returnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        let current = true;
        alive.current = true;
        setPlaceDetails(null);
        onGoogleDetailsChange?.(false);
        const fetchDetails = async () => {
            if (!osmBar.name || !Number.isFinite(osmBar.lat) || !Number.isFinite(osmBar.lon)) return;
            setLoadingDetails(true);
            try {
                const details = await fetchBarPlaceDetails(osmBar.name, osmBar.lat, osmBar.lon, osmBar.googlePlaceId);
                if (current) {
                    setPlaceDetails(details);
                    onGoogleDetailsChange?.(!!details);
                }
            } catch (error) {
                console.info('[ReportBar] Failed to fetch place details', error);
            } finally {
                if (current) setLoadingDetails(false);
            }
        };
        void fetchDetails();

        return () => {
            current = false;
            alive.current = false;
            if (returnTimer.current) clearTimeout(returnTimer.current);
            onBusyChange?.(false);
            onGoogleDetailsChange?.(false);
        };
    }, [osmBar.id, osmBar.googlePlaceId, osmBar.name, osmBar.lat, osmBar.lon]);

    const closeScreen = () => {
        if (closing.current || busy.current) return;
        closing.current = true;
        if (returnTimer.current) clearTimeout(returnTimer.current);
        onClose();
    };

    const getAddress = () => {
        if (placeDetails?.formattedAddress) return placeDetails.formattedAddress;
        if (osmBar.formattedAddress) return osmBar.formattedAddress;
        const t = osmBar.tags || {};
        const street = t['addr:street'] || '';
        const number = t['addr:housenumber'] || '';
        const city = t['addr:city'] || '';
        if (street || city) return [[street, number].filter(Boolean).join(' '), city].filter(Boolean).join(', ');
        return 'Adreça no disponible';
    };

    const handleConfirm = async () => {
        if (readOnly || !awaitingConfirmation || busy.current || submitSuccess || closing.current) return;
        busy.current = true;
        onBusyChange?.(true);
        setIsSubmitting(true);
        try {
            await addUserReportedBar(osmBar, user?.id);
            if (!alive.current) return;
            setSubmitSuccess(true);
            returnTimer.current = setTimeout(() => {
                if (alive.current) onRegistered();
            }, 1800);
        } catch (error) {
            console.info('[ReportBar] No s’ha pogut registrar el bar:', error);
            if (alive.current) showAlert({ tone: 'error', message: "No s'ha pogut guardar. Torna-ho a provar." });
        } finally {
            busy.current = false;
            if (alive.current) {
                onBusyChange?.(false);
                setIsSubmitting(false);
            }
        }
    };

    return (
        <View>
                        {submitSuccess ? (
                            <View testID="bar-registration-success" accessibilityLiveRegion="polite" style={{ alignItems: 'center', paddingVertical: 16, gap: 10 }}>
                                <Image source={require('../../../../assets/app/img/logo/mascot-head-cream.png')} accessibilityLabel="troBar" contentFit="contain" tintColor={EDITORIAL.granaDeep} style={{ width: 72, height: 72 }} />
                                <Text style={{ color: EDITORIAL.ink, fontFamily: EDITORIAL.fontBold, fontSize: 18 }}>Bar registrat.</Text>
                                <Text style={{ color: EDITORIAL.inkMuted, fontFamily: EDITORIAL.fontRegular, fontSize: 14, textAlign: 'center' }}>Gràcies per ajudar la comunitat!</Text>
                            </View>
                        ) : awaitingConfirmation ? (
                            <View testID="bar-registration-confirmation" style={{ gap: 12, minHeight: initialHeight }}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                    <TouchableOpacity activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Torna enrere"
                                        accessibilityState={{ disabled: isSubmitting }} disabled={isSubmitting}
                                        onPress={() => { if (!busy.current) setAwaitingConfirmation(false); }}
                                        style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
                                        <AppIcon name="arrow-back" size={22} strokeWidth={2} color={EDITORIAL.granaDeep} />
                                    </TouchableOpacity>
                                    <Text accessibilityRole="header" style={{ flex: 1, color: EDITORIAL.ink, fontFamily: EDITORIAL.fontBold, fontSize: 18, lineHeight: 24 }}>
                                        Confirmes que aquí s’hi veuen partits?
                                    </Text>
                                </View>
                                <Text style={{ color: EDITORIAL.ink, fontFamily: EDITORIAL.fontBold, fontSize: 15 }}>{osmBar.name}</Text>
                                <Text style={{ color: EDITORIAL.inkMuted, fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20 }}>
                                    El local apareixerà al mapa amb el pin grana, confirmat per la comunitat. Això no verifica el propietari ni confirma l’emissió d’un partit concret.
                                </Text>
                                <TouchableOpacity activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Confirma el local"
                                    accessibilityState={{ disabled: isSubmitting, busy: isSubmitting }} disabled={isSubmitting}
                                    onPress={handleConfirm} style={{ minHeight: 48, borderRadius: 6, backgroundColor: EDITORIAL.granaDeep, alignItems: 'center', justifyContent: 'center', padding: 10 }}>
                                    {isSubmitting ? <ActivityIndicator accessibilityLabel="Desant el local" color={EDITORIAL.brandCream} />
                                        : <Text style={{ color: EDITORIAL.brandCream, fontFamily: EDITORIAL.fontBold, fontSize: 14 }}>Confirma el local</Text>}
                                </TouchableOpacity>
                            </View>
                        ) : (
                        <View onLayout={event => setInitialHeight(event.nativeEvent.layout.height)}>
                        <BarCard
                            name={osmBar.name}
                            address={getAddress()}
                            latitude={osmBar.lat}
                            longitude={osmBar.lon}
                            placeDetails={placeDetails}
                            loadingPlaceDetails={loadingDetails}
                            verified={false}
                            dense={height < 700}
                            onClose={closeScreen}
                            onConfirm={() => {
                                if (!readOnly && !busy.current && !closing.current) setAwaitingConfirmation(true);
                            }}
                            onCancel={closeScreen}
                            isSubmitting={isSubmitting}
                            tutorialConfirmRef={tutorialConfirmRef}
                            confirmationDisabled={readOnly}
                        />
                        </View>
                        )}
                        {!attributionInMap && (osmBar.googlePlaceId || osmBar.source === 'google' || placeDetails) && <View style={{ marginTop: 6 }}>
                            <Text style={{ color: EDITORIAL.inkMuted, fontSize: 14 }}>Google Maps</Text>
                            {osmBar.attributions?.map(item => <TouchableOpacity key={item.uri} accessibilityRole="link" onPress={() => {
                                if (item.uri.startsWith('https://')) void Linking.openURL(item.uri).catch(error => console.info('[ReportBar] Attribution link failed', error));
                            }} style={{ minHeight: 44, justifyContent: 'center' }}>
                                <Text style={{ color: EDITORIAL.granaDeep, fontSize: 14 }}>{item.name}</Text>
                            </TouchableOpacity>)}
                        </View>}
        </View>
    );
};

const ReportBarScreen = ({ navigation, route }: Props) => {
    const focused = useIsFocused();
    const { height } = useWindowDimensions();
    const [busy, setBusy] = useState(false);
    const close = () => { if (!busy) navigation.goBack(); };
    return (
        <View style={{ flex: 1 }}>
            <TouchableOpacity accessibilityLabel="Tanca la fitxa del local" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} activeOpacity={1} onPress={close} />
            <View style={{ position: 'absolute', bottom: Math.round(height * 0.25) + 30, left: 16, right: 16, maxHeight: Math.round(height * 0.55), backgroundColor: EDITORIAL.brandCream, borderRadius: 16, padding: 16 }}>
                <ScrollView nestedScrollEnabled>
                    <ReportBarContent osmBar={route.params.osmBar} onClose={close} onBusyChange={setBusy} onRegistered={() => navigation.navigate('Map', { refresh: Date.now() })} />
                </ScrollView>
            </View>
            <AlertBanner active={focused} priority={1} light />
        </View>
    );
};

export default ReportBarScreen;
