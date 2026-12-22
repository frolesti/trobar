import React from 'react';
import { Linking, View } from 'react-native';
import TouchableOpacity from './AppAction';
import Text from './AppText';
import { EDITORIAL } from '../theme/editorialTheme';
import type { Bar } from '../models/Bar';
import { isBarFullForMatch, reservationUrl } from '../utils/barReservations';
import { showAlert } from './AlertBanner';

type Props = {
    bar: Pick<Bar, 'tier' | 'reservationUrl' | 'fullMatchIds'>;
    matchId?: string;
    demo?: boolean;
    mapCard?: boolean;
};

export default function BarReservationAction({ bar, matchId, demo = false, mapCard = false }: Props) {
    if (bar.tier !== 'premium') return null;
    const url = reservationUrl(bar.reservationUrl);
    const full = isBarFullForMatch(bar, matchId);
    if (!url && !full) return null;
    const openReservation = () => {
        if (full || !url) return;
        if (demo) {
            showAlert({ tone: 'info', message: 'Aquesta opció encara no està disponible en aquest perfil.' });
            return;
        }
        void Linking.openURL(url).catch(error => {
            console.info('[Reservations] Cannot open reservation link', error);
            showAlert({ tone: 'error', message: 'No hem pogut obrir les reserves. Torna-ho a provar.' });
        });
    };
    return (
        <View testID="bar-reservation" style={{ gap: 8, marginBottom: mapCard ? 8 : 0 }}>
            {full && <Text accessibilityRole="text" style={{
                color: mapCard ? EDITORIAL.granaDeep : EDITORIAL.matchday, fontFamily: EDITORIAL.fontBold, fontSize: 14, lineHeight: 20,
            }}>Complet per a aquest partit</Text>}
            {!!url && <TouchableOpacity
                activeOpacity={mapCard ? 0.8 : undefined}
                testID="bar-reservation-button"
                accessibilityRole="link"
                accessibilityLabel={full ? 'Reserves tancades per a aquest partit' : 'Reservar al web del bar'}
                accessibilityState={{ disabled: full }}
                disabled={full}
                onPress={openReservation}
                style={mapCard ? {
                    minHeight: 48, minWidth: 48, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10,
                    alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center',
                    backgroundColor: full ? 'transparent' : EDITORIAL.granaDeep,
                    borderWidth: 2, borderColor: EDITORIAL.granaDeep,
                } : {
                    minHeight: 48, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10,
                    alignItems: 'center', justifyContent: 'center',
                    backgroundColor: full ? 'rgba(255,255,255,0.08)' : EDITORIAL.matchday,
                    borderWidth: 1, borderColor: full ? EDITORIAL.borderOnBackground : EDITORIAL.matchday,
                }}
            >
                <Text style={{ flexShrink: 1, textAlign: 'center', color: full ? (mapCard ? EDITORIAL.inkMuted : EDITORIAL.onBackgroundMuted) : mapCard ? '#FFFFFF' : EDITORIAL.background, textDecorationLine: 'none', fontFamily: EDITORIAL.fontBold, fontSize: 16, lineHeight: 22 }}>
                    {full ? 'Reserves tancades' : 'Reservar'}
                </Text>
            </TouchableOpacity>}
        </View>
    );
}
