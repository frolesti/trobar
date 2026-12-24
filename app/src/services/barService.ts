import { collection, getDocs, doc, getDoc, setDoc, updateDoc, runTransaction, serverTimestamp, query, where, limit as firestoreLimit, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { Bar, BarAmenity, OpeningPeriod } from '../models/Bar';
import { OSMBar } from './osmService';
import { executeRequest } from '../api/core';
import { mapOSMTagsToAmenities } from './osmService';
import { PlaceDetails, mapGooglePlaceTypesToAmenities, mergeAmenities } from './placesService';
import { getBarCoordinates } from '../utils/barNavigation';
import { barShowsMatch, isRegisteredBar } from '../utils/matchBroadcast';
import { enrichPremiumDemoBar } from '../data/premiumDemoProfiles';

// Mapegem les dades de Firestore a la nostra interfície 'Bar'
const mapDocToBar = (doc: any, includeHidden = false): Bar | null => {
    const data = doc.data();
    if (data.status === 'pending_checkout' || (!includeHidden && data.moderationHidden === true)) return null;
    const coordinates = getBarCoordinates(data);
    if (!coordinates) {
        console.info('Bar omitted: missing valid coordinates', doc.id);
        return null;
    }

    const legacyGoogle = data.source === 'user_reported' && doc.id.startsWith('google_');
    const bar: Bar = {
        id: doc.id,
        name: legacyGoogle ? 'Local pendent de confirmar' : data.name || doc.id,
        address: legacyGoogle ? '' : data.address || '',
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
        rating: data.rating ?? 4.0,
        isOpen: data.isOpen ?? true,
        image: (data.image && data.image.startsWith('http')) ? data.image : undefined,
        tags: legacyGoogle ? [] : data.amenities || [],
        source: data.source || undefined,
        broadcastingMatches: data.broadcastingMatches || [],
        usuallyShowsBarca: data.usuallyShowsBarca ?? false,
        googlePlaceId: data.googlePlaceId || undefined,
        showGoogleRating: false,
        tier: data.tier || 'free',
        isTestData: data.isTestData === true,
        // Camps premium
        socialMedia: data.socialMedia || undefined,
        description: data.description || undefined,
        promotionalText: data.promotionalText || undefined,
        reservationUrl: data.reservationUrl || undefined,
        fullMatchIds: Array.isArray(data.fullMatchIds) ? data.fullMatchIds : [],
        gallery: Array.isArray(data.gallery) ? data.gallery : undefined,
        amenities: !legacyGoogle && Array.isArray(data.amenities) ? data.amenities : undefined,
        openingPeriods: !data.googlePlaceId && Array.isArray(data.openingPeriods) ? data.openingPeriods : undefined,
        ownerId: data.ownerId || undefined,
        verifiedAt: data.verifiedAt?.toDate?.() || undefined,
        // Camps opcionals que potser no estan a totes les entrades
        nextMatch: data.nextMatch || undefined
    };
    return bar.isTestData === true && bar.tier === 'premium' ? enrichPremiumDemoBar(bar) : bar;
};

export function subscribeToBarDetails(barId: string, onUpdate: (bar: Bar | null) => void, onError: (error: Error) => void): () => void {
    return onSnapshot(doc(db, 'bars', barId), snapshot => {
        onUpdate(snapshot.exists() ? mapDocToBar(snapshot) : null);
    }, onError);
}

export function subscribeToBars(onUpdate: (bars: Bar[]) => void, onError: (error: Error) => void, onHidden?: (bars: Bar[]) => void): () => void {
    return onSnapshot(collection(db, 'bars'), snapshot => {
        const bars: Bar[] = [];
        const hidden: Bar[] = [];
        snapshot.forEach(document => {
            if (document.data().moderationHidden === true) {
                const bar = mapDocToBar(document, true);
                if (bar) hidden.push(bar);
                return;
            }
            const bar = mapDocToBar(document);
            if (bar) bars.push(bar);
        });
        onHidden?.(hidden);
        onUpdate(bars);
    }, onError);
}

export const fetchBars = async (): Promise<Bar[]> => {
    // Utilitzem el nou wrapper 'executeRequest' per estandaritzar la crida
    const result = await executeRequest(async () => {
        const q = collection(db, 'bars');
        const querySnapshot = await getDocs(q);
        
        const bars: Bar[] = [];
        
        querySnapshot.forEach((doc) => {
            const bar = mapDocToBar(doc);
            if (!bar) return;
            bars.push(bar);
        });
        return bars;
    }, 'fetchBars');

    if (!result.success) throw new Error(result.error || 'No hem pogut carregar els bars.');
    return result.data || [];
};

/**
 * Carrega bars limitats a un bounding box (escalable).
 *
 * Firestore no permet rangs `<=`/`>=` sobre dos camps diferents a la mateixa
 * consulta, així que filtrem només per `latitude` al servidor i acabem el
 * filtre per `longitude` al client. Combinat amb `limit` ens dona un cost
 * acotat per consulta, ideal per consultes per zona visible del mapa.
 *
 * Cau de la responsabilitat del crida: l'orquestrador hauria de cachejar
 * resultats per bbox i fer debounce dels canvis de zona.
 */
export const fetchBarsInBounds = async (
    minLat: number,
    maxLat: number,
    minLng: number,
    maxLng: number,
    max: number = 300,
): Promise<Bar[]> => {
    const result = await executeRequest(async () => {
        // Query principal: bars amb camps `latitude`/`longitude` solts
        const q1 = query(
            collection(db, 'bars'),
            where('latitude', '>=', minLat),
            where('latitude', '<=', maxLat),
            firestoreLimit(max),
        );
        const q2 = query(collection(db, 'bars'), where('location.latitude', '>=', minLat),
            where('location.latitude', '<=', maxLat), firestoreLimit(max));
        const snapshots = await Promise.all([getDocs(q1), getDocs(q2)]);
        const out: Bar[] = [];
        const seen = new Set<string>();
        snapshots.forEach(snapshot => snapshot.forEach((d) => {
            const bar = mapDocToBar(d);
            if (!bar) return;
            if (bar.longitude < minLng || bar.longitude > maxLng) return;
            if (seen.has(bar.id)) return;
            seen.add(bar.id);
            out.push(bar);
        }));
        return out;
    }, 'fetchBarsInBounds');

    if (!result.success) throw new Error(result.error || 'No hem pogut carregar aquesta zona.');
    return result.data || [];
};


/**
 * Retorna el set d'IDs de partits que almenys un bar emet.
 * Només compten emissions explícites de perfils reals registrats.
 */
export const fetchBroadcastMatchIds = async (allMatchIds: string[]): Promise<Set<string>> => {
    const result = await executeRequest(async () => {
        const querySnapshot = await getDocs(collection(db, 'bars'));
        const broadcastIds = new Set<string>();
        querySnapshot.forEach((doc) => {
            const data = doc.data();
            if (!isRegisteredBar({ ...data, id: doc.id })) return;
            if (Array.isArray(data.broadcastingMatches)) {
                data.broadcastingMatches.forEach((id: string) => {
                    if (allMatchIds.includes(id)) broadcastIds.add(id);
                });
            }
        });

        return broadcastIds;
    }, 'fetchBroadcastMatchIds');

    return result.success && result.data ? result.data : new Set();
};

/**
 * Retorna els bars que emeten un partit concret.
 * Aplica la mateixa elegibilitat que el botó i el filtre del mapa.
 */
export const fetchBarsForMatch = async (matchId: string): Promise<Bar[]> => {
    const result = await executeRequest(async () => {
        const querySnapshot = await getDocs(collection(db, 'bars'));
        const matchBars: Bar[] = [];
        const seenNames = new Set<string>();

        querySnapshot.forEach((doc) => {
            const data = doc.data();
            if (barShowsMatch({ ...data, id: doc.id }, matchId)) {
                const bar = mapDocToBar(doc);
                if (!bar) return;
                if (!seenNames.has(bar.name)) {
                    seenNames.add(bar.name);
                    matchBars.push(bar);
                }
            }
        });
        return matchBars;
    }, `fetchBarsForMatch:${matchId}`);

    return result.success && result.data ? result.data : [];
};

export const fetchBarById = async (id: string): Promise<Bar | null> => {
    const result = await executeRequest(async () => {
        const docRef = doc(db, 'bars', id);
        const docSnap = await getDoc(docRef);
        return docSnap.exists() ? mapDocToBar(docSnap) : null;
    }, `fetchBarById:${id}`);

    return result.data;
};

export const addUserReportedBar = async (osmBar: OSMBar, userId?: string): Promise<void> => {
    await executeRequest(async () => {
        const barRef = doc(db, 'bars', osmBar.id);
        const amenities = osmBar.amenities && osmBar.amenities.length > 0
            ? osmBar.amenities
            : mapOSMTagsToAmenities(osmBar.tags || {});

        await runTransaction(db, async (transaction) => {
            const existingBar = await transaction.get(barRef);
            if (existingBar.exists()) {
                if (existingBar.data().moderationHidden === true) throw new Error('Aquest local no està disponible.');
                transaction.update(barRef, { usuallyShowsBarca: true });
                return;
            }

            transaction.set(barRef, {
                name: osmBar.name,
                location: { latitude: osmBar.lat, longitude: osmBar.lon },
                address: '',
                amenities,
                source: 'user_reported',
                ...(osmBar.googlePlaceId ? { googlePlaceId: osmBar.googlePlaceId } : {}),
                ...(userId ? { reportedBy: userId } : {}),
                createdAt: serverTimestamp(),
                isActive: false,
                isOpen: true,
                rating: 0,
                usuallyShowsBarca: true,
                broadcastingMatches: [],
            });
        });
    }, 'addUserReportedBar').then((result) => {
        if (!result.success) throw new Error(result.error || 'No s’ha pogut desar el report del bar.');
    });
};

/**
 * Cacheja les dades de Google Places a Firestore després de visualitzar un bar.
 * Reutilitza la resposta de getPlaceDetails, sense crides addicionals a Google.
 * Només escriu quan canvien dades; no refresca el timestamp en visites idèntiques.
 * 
 * Guarda:
 * - googlePlaceId (si falta o s'ha substituït)
 * - openingPeriods (per calcular obert/tancat localment en el futur)
 * - amenities (fusionades amb les de Google types)
 * - placesEnrichedAt (timestamp per saber que ja s'ha enriquit)
 */
export const cacheBarPlaceData = async (bar: Bar, details: PlaceDetails): Promise<void> => {
    try {
        const barRef = doc(db, 'bars', bar.id);

        // Mapejar types de Google Places a les nostres amenitats
        const googleAmenities = mapGooglePlaceTypesToAmenities(details.types, details);
        const existingAmenities: BarAmenity[] = bar.amenities || [];
        const merged = mergeAmenities(existingAmenities, googleAmenities);

        const updateData: Partial<Pick<Bar, 'googlePlaceId' | 'amenities' | 'openingPeriods'>> = {};
        if (JSON.stringify([...existingAmenities].sort()) !== JSON.stringify([...merged].sort())) updateData.amenities = merged;

        // Guardar googlePlaceId si no el tenia (per estalviar searchText la pròxima vegada)
        if (bar.googlePlaceId !== details.placeId && details.placeId) {
            updateData.googlePlaceId = details.placeId;
        }

        // Guardar períodes d'obertura per calcular obert/tancat localment
        const periodKeys = (periods: OpeningPeriod[]) => periods.map(period =>
            [period.openDay, period.openHour, period.openMinute, period.closeDay, period.closeHour, period.closeMinute].join(':')).sort();
        if (details.openingPeriods?.length &&
            JSON.stringify(periodKeys(bar.openingPeriods || [])) !== JSON.stringify(periodKeys(details.openingPeriods))) {
            updateData.openingPeriods = details.openingPeriods;
        }

        if (!Object.keys(updateData).length) return;
        await updateDoc(barRef, { ...updateData, placesEnrichedAt: serverTimestamp() });
        console.log(`[Cache] Bar "${bar.name}" → placeId=${details.placeId}, periods=${details.openingPeriods?.length || 0}, amenities=${merged.join(',')}`);
    } catch (error) {
        // Error de cache no és crític — no bloquejar l'UX
        console.info(`[Cache] Error guardant dades de ${bar.id}:`, error);
    }
};

/**
 * Actualitza les amenitats d'un bar (editable pel propietari).
 * Només escriu el camp 'amenities' a Firestore.
 */
export const updateBarAmenities = async (barId: string, amenities: BarAmenity[]): Promise<void> => {
    const barRef = doc(db, 'bars', barId);
    await updateDoc(barRef, { amenities });
};
