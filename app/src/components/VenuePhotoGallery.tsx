import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import AppIcon from './AppIcon';
import { EDITORIAL } from '../theme/editorialTheme';

type Props = {
    name: string;
    photos: string[];
    height: number;
    photoWidth: number;
    loading?: boolean;
    testID?: string;
    light?: boolean;
};

function Photo({ uri, label, light }: { uri: string; label: string; light: boolean }) {
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
    useEffect(() => {
        if (status !== 'loading') return;
        const timer = setTimeout(() => {
            console.info('[VenuePhotoGallery] Photo loading timed out');
            setStatus('error');
        }, 20000);
        return () => clearTimeout(timer);
    }, [status]);
    return status === 'error' ? (
        <View accessibilityLabel="Foto no disponible" style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            {light ? <AppIcon name="image" size={22} strokeWidth={2} color={EDITORIAL.inkMuted} /> : <Feather name="image" size={22} color={EDITORIAL.onBackgroundMuted} />}
        </View>
    ) : (
        <View style={{ flex: 1 }}>
            <Image source={{ uri }} accessibilityLabel={label} resizeMode="cover" style={{ width: '100%', height: '100%' }}
                onLoad={() => setStatus('ready')} onError={event => {
                    console.info('[VenuePhotoGallery] Photo could not be loaded', event.nativeEvent.error);
                    setStatus('error');
                }} />
            {status === 'loading' && <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
                <ActivityIndicator accessibilityLabel={`Carregant ${label.toLowerCase()}`} size="small" color={light ? EDITORIAL.granaDeep : EDITORIAL.onBackground} />
            </View>}
        </View>
    );
}

export default function VenuePhotoGallery({ name, photos, height, photoWidth, loading = false, testID, light = false }: Props) {
    return (
        <View testID={testID ? `${testID}-frame` : undefined} style={{ height, borderRadius: 8, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.08)' }}>
            {photos.length ? (
                <ScrollView testID={testID} horizontal directionalLockEnabled scrollEnabled={photos.length > 1} showsHorizontalScrollIndicator={false} accessibilityLabel={`Fotos de ${name}`} contentContainerStyle={{ gap: 6, flexGrow: 1 }}>
                    {photos.map((uri, index) => (
                        <View key={uri} style={{ width: photos.length === 1 ? '100%' : photoWidth, height, borderRadius: 8, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.06)' }}>
                            <Photo uri={uri} light={light} label={`Foto ${index + 1} de ${photos.length} de ${name}`} />
                        </View>
                    ))}
                </ScrollView>
            ) : (
                <View accessibilityLabel={loading ? 'Carregant fotos' : 'Sense fotos disponibles'} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                    {loading ? <ActivityIndicator accessibilityLabel="Carregant fotos" size="small" color={light ? EDITORIAL.granaDeep : EDITORIAL.onBackground} />
                        : light ? <AppIcon name="image" size={22} strokeWidth={2} color={EDITORIAL.inkMuted} /> : <Feather name="image" size={22} color={EDITORIAL.onBackgroundMuted} />}
                    {!loading && <Text style={{ color: light ? EDITORIAL.inkMuted : EDITORIAL.onBackgroundMuted, fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20 }}>Sense fotos</Text>}
                </View>
            )}
            {photos.length > 1 && (
                <View pointerEvents="none" style={{ position: 'absolute', top: 6, right: 6, backgroundColor: EDITORIAL.background, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 }}>
                    <Text style={{ color: EDITORIAL.onBackground, fontFamily: EDITORIAL.fontBold, fontSize: 14, lineHeight: 20 }}>{photos.length} fotos</Text>
                </View>
            )}
        </View>
    );
}
