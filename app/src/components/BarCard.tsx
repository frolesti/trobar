import React from 'react';
import { View, ActivityIndicator, useWindowDimensions } from 'react-native';
import Text from './AppText';
import TouchableOpacity from './AppAction';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { EDITORIAL } from '../theme/editorialTheme';
import { PlaceDetails } from '../services/placesService';
import PremiumProfileSlider from './PremiumProfileSlider';
import VenuePhotoGallery from './VenuePhotoGallery';
import BarReservationAction from './BarReservationAction';
import { reservationUrl as safeReservationUrl, isBarFullForMatch } from '../utils/barReservations';

export interface BarCardProps {
    name: string;
    address?: string;
    latitude: number;
    longitude: number;
    placeDetails: PlaceDetails | null;
    loadingPlaceDetails: boolean;
    gallery?: string[];
    verified: boolean;
    fallbackRating?: number;
    fallbackIsOpen?: boolean;
    distanceText?: string;
    onNavigate?: () => void;
    onClose?: () => void;
    onConfirm?: () => void;
    onCancel?: () => void;
    isSubmitting?: boolean;
    promotionalText?: string;
    tier?: 'free' | 'premium';
    onProfileOpen?: () => void;
    profileHandleHidden?: boolean;
    dense?: boolean;
    reviewAvgRating?: number;
    reviewCount?: number;
    demo?: boolean;
    reservationUrl?: string;
    fullMatchIds?: string[];
    matchId?: string;
    tutorialNameRef?: React.Ref<React.ComponentRef<typeof View>>;
    tutorialDirectionsRef?: React.Ref<React.ComponentRef<typeof TouchableOpacity>>;
    tutorialConfirmRef?: React.Ref<React.ComponentRef<typeof TouchableOpacity>>;
    confirmationDisabled?: boolean;
    communityFeedback?: React.ReactNode;
}

const BarCard: React.FC<BarCardProps> = ({
    name, address, placeDetails: pd, loadingPlaceDetails, gallery = [], verified,
    fallbackIsOpen, distanceText, onNavigate, onClose, onConfirm, onCancel, isSubmitting,
    promotionalText, tier, onProfileOpen, profileHandleHidden, dense = false,
    reviewAvgRating, reviewCount, demo = false, reservationUrl, fullMatchIds, matchId,
    tutorialNameRef, tutorialDirectionsRef, tutorialConfirmRef, confirmationDisabled = false, communityFeedback,
}) => {
    const { fontScale } = useWindowDimensions();
    const stackCommunityColumns = fontScale >= 1.5;
    const displayName = name.replace(/\s+\d+$/, '');
    const displayAddress = pd?.formattedAddress || address || 'Adreça no disponible';
    const photos = [...new Set([...gallery, ...(pd?.photoUrls || [])])];
    const openStatus = pd?.currentOpeningHours?.openNow ?? fallbackIsOpen;
    const isPremium = verified && tier === 'premium';
    const close = onClose || onCancel;
    const hasReservation = isPremium && (!!safeReservationUrl(reservationUrl) || isBarFullForMatch({ tier, fullMatchIds }, matchId));
    const showCommunityColumns = verified && !!communityFeedback;

    return (
        <View testID={isPremium ? 'premium-bar-summary' : 'venue-bar-summary'} style={{ backgroundColor: EDITORIAL.background }}>
            {isPremium && onProfileOpen && !profileHandleHidden && (
                <PremiumProfileSlider name={displayName} onOpen={onProfileOpen} />
            )}
            <View ref={tutorialNameRef} collapsable={false} testID="venue-card-header" style={{ minHeight: 48, justifyContent: 'center', marginBottom: dense ? 8 : 12, paddingRight: 56 }}>
                <Text accessibilityRole="header" style={{ color: EDITORIAL.onBackground, fontFamily: EDITORIAL.fontBold, fontSize: dense ? 17 : 20, lineHeight: dense ? 20 : 24 }}>
                    {displayName}
                </Text>
                {close && (
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`Tancar la fitxa de ${displayName}`}
                        disabled={isSubmitting}
                        onPress={close}
                        style={{ position: 'absolute', top: 0, right: 0, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
                    >
                        <Feather name="x" size={20} color={EDITORIAL.onBackground} />
                    </TouchableOpacity>
                )}
            </View>
                <View testID="venue-card-status" style={{ minHeight: 24, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: dense ? 6 : 8 }}>
                    {isPremium && (
                        <Text style={{ color: EDITORIAL.background, backgroundColor: EDITORIAL.matchday, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 4, fontFamily: EDITORIAL.fontBold, fontSize: 14, lineHeight: 20 }}>PREMIUM</Text>
                    )}
                    {demo && <Text style={{ color: EDITORIAL.matchday, fontFamily: EDITORIAL.fontBold, fontSize: 14, lineHeight: 20 }}>DEMO</Text>}
                    {openStatus != null && !loadingPlaceDetails && (
                        <Text style={verified
                            ? { color: EDITORIAL.onBackground, fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20 }
                            : { color: EDITORIAL.onBackground, borderWidth: 1, borderColor: EDITORIAL.borderOnBackground, borderRadius: 4, paddingHorizontal: 8, paddingVertical: 4, fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20 }}>
                            {openStatus ? 'Obert' : 'Tancat'}
                        </Text>
                    )}
                    {verified && reviewAvgRating != null && reviewAvgRating > 0 && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <MaterialCommunityIcons name="star" size={14} color={EDITORIAL.matchday} />
                            <Text style={{ color: EDITORIAL.onBackground, fontFamily: EDITORIAL.fontBold, fontSize: 14, lineHeight: 20 }}>
                                {reviewAvgRating.toFixed(1)}
                            </Text>
                            {!!reviewCount && <Text style={{ color: EDITORIAL.onBackgroundMuted, fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20 }}>({reviewCount})</Text>}
                        </View>
                    )}
                    {loadingPlaceDetails && <ActivityIndicator accessibilityLabel="Carregant detalls del bar" size="small" color={EDITORIAL.onBackground} style={{ marginLeft: 'auto' }} />}
                </View>
            <View style={{ marginBottom: dense ? 6 : 8 }}>
                <VenuePhotoGallery testID="venue-card-gallery" name={displayName} photos={photos} height={dense ? 72 : 96} photoWidth={dense ? 112 : 152} loading={loadingPlaceDetails} />
            </View>
            {showCommunityColumns ? (
                <View testID="venue-card-community-grid" style={{
                    flexDirection: stackCommunityColumns ? 'column' : 'row',
                    flexWrap: stackCommunityColumns ? 'nowrap' : 'wrap',
                    alignItems: stackCommunityColumns ? 'stretch' : 'flex-start',
                    columnGap: 8,
                    rowGap: stackCommunityColumns ? 8 : 4,
                    marginBottom: dense ? 6 : 8,
                }}>
                    <View testID="venue-card-details" style={{
                        flexGrow: stackCommunityColumns ? 0 : 1,
                        flexBasis: stackCommunityColumns ? 'auto' : 128,
                        minWidth: 0,
                        gap: 4,
                    }}>
                        <View style={{ minHeight: 32, flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                            <Feather name="map-pin" size={14} color={EDITORIAL.onBackground} style={{ marginTop: 1 }} />
                            <Text accessibilityLabel={displayAddress} style={{ flex: 1, minWidth: 0, color: EDITORIAL.onBackgroundMuted, fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20 }}>{displayAddress}</Text>
                        </View>
                        {distanceText && (
                            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                                <Feather name="clock" size={14} color={EDITORIAL.onBackground} style={{ marginTop: 1 }} />
                                <Text style={{ flex: 1, minWidth: 0, color: EDITORIAL.onBackgroundMuted, fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20 }}>{distanceText}</Text>
                            </View>
                        )}
                    </View>
                    <View testID="venue-card-votes-column" style={{
                        flexGrow: stackCommunityColumns ? 0 : 1,
                        flexBasis: stackCommunityColumns ? 'auto' : 128,
                        minWidth: 0,
                    }}>
                        {communityFeedback}
                    </View>
                </View>
            ) : (
                <View testID="venue-card-details" style={{ marginBottom: dense ? 6 : 10 }}>
                    <View style={{ minWidth: 0, gap: 4 }}>
                        <View style={{ minHeight: 32, flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                            <Feather name="map-pin" size={14} color={EDITORIAL.onBackground} style={{ marginTop: 1 }} />
                            <Text accessibilityLabel={displayAddress} style={{ flex: 1, minWidth: 0, color: EDITORIAL.onBackgroundMuted, fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20 }}>{displayAddress}</Text>
                        </View>
                        {distanceText && (
                            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                                <Feather name="clock" size={14} color={EDITORIAL.onBackground} style={{ marginTop: 1 }} />
                                <Text style={{ flex: 1, minWidth: 0, color: EDITORIAL.onBackgroundMuted, fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20 }}>{distanceText}</Text>
                            </View>
                        )}
                    </View>
                </View>
            )}
            {isPremium && promotionalText && (
                <View style={{ borderLeftWidth: 3, borderLeftColor: EDITORIAL.matchday, paddingLeft: 8, marginBottom: dense ? 6 : 8 }}>
                    <Text accessibilityLabel={promotionalText} style={{ color: EDITORIAL.matchday, fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20 }}>{promotionalText}</Text>
                </View>
            )}
            {hasReservation && <BarReservationAction mapCard bar={{ tier, reservationUrl, fullMatchIds }} matchId={matchId} demo={demo} />}
            {verified && !showCommunityColumns && communityFeedback}
            {verified ? (
                <TouchableOpacity
                    ref={tutorialDirectionsRef}
                    accessibilityRole="button"
                    accessibilityLabel={`Com arribar a ${displayName}`}
                    onPress={onNavigate}
                    style={{ minHeight: 48, backgroundColor: EDITORIAL.grana, borderRadius: 8, alignItems: 'center', justifyContent: 'center', padding: 12 }}
                >
                    <Text style={{ flexShrink: 1, textAlign: 'center', color: '#FFFFFF', fontFamily: EDITORIAL.fontBold, fontSize: 16, lineHeight: 22 }}>Com arribar-hi</Text>
                </TouchableOpacity>
            ) : (
                <View testID="venue-card-report">
                    <Text style={{ color: EDITORIAL.onBackground, fontFamily: EDITORIAL.fontBold, fontSize: 14, lineHeight: 18, marginBottom: dense ? 6 : 8 }}>Es poden veure partits aquí?</Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TouchableOpacity
                            ref={tutorialConfirmRef}
                            accessibilityRole="button"
                            accessibilityLabel="Sí, avisa tothom!"
                            onPress={onConfirm}
                            disabled={isSubmitting || confirmationDisabled}
                            style={{ flex: 1, minHeight: 48, borderRadius: 8, backgroundColor: EDITORIAL.grana, alignItems: 'center', justifyContent: 'center', padding: 12 }}
                        >
                            {isSubmitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontFamily: EDITORIAL.fontBold, fontSize: 16, lineHeight: 22, textAlign: 'center' }}>Sí, avisa tothom!</Text>}
                        </TouchableOpacity>
                    </View>
                </View>
            )}
        </View>
    );
};

export default BarCard;
