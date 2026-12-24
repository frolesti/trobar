import { fetchWithTimeout } from '../api/core';
import { googlePlacesEnabled, googleCoordinatePins } from '../config/mapProviders';
import { Bar } from '../models/Bar';
import { OSMBar } from '../models/OSMBar';
import { discoverUnregisteredBars, eligibleVenueTags, mapOSMTagsToAmenities, OSMSearchError } from './osmService';
import { mapGooglePlaceTypesToAmenities } from '../utils/googlePlaceAmenities';

type Bounds = { south: number; west: number; north: number; east: number };
export type MapSuggestion = { display_name: string; lat: string; lon: string; venue?: OSMBar; source?: 'google' | 'openstreetmap' };
type GooglePlace = {
    id: string;
    displayName?: { text: string };
    location?: { latitude: number; longitude: number };
    formattedAddress?: string;
    types?: string[];
    primaryType?: string;
    attributions?: { provider: string; providerUri: string }[];
};

const API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY || '';
const NEARBY_TYPE_GROUPS = [
    ['bar', 'pub', 'sports_bar', 'wine_bar', 'cocktail_bar', 'brewpub', 'beer_garden', 'irish_pub', 'gastropub', 'lounge_bar'],
    ['cafe', 'coffee_shop', 'cafeteria', 'tea_house'],
    ['restaurant', 'bar_and_grill', 'bistro', 'fast_food_restaurant', 'food_court', 'night_club'],
];
const VENUE_TYPES = new Set(NEARBY_TYPE_GROUPS.flat());
const fields = 'places.id,places.displayName,places.location,places.formattedAddress,places.types,places.primaryType,places.attributions';
const isVenueType = (type: string) => VENUE_TYPES.has(type) || type.endsWith('_restaurant');
const isShopType = (type: string) => type === 'bakery' || type === 'supermarket' ||
    type === 'shopping_mall' || type === 'store' || type.endsWith('_store');
const eligiblePlace = (place: GooglePlace) => place.primaryType
    ? isVenueType(place.primaryType)
    : !!place.types?.some(isVenueType) && !place.types.some(isShopType);
const geographicTypes = new Set([
    'locality', 'postal_town', 'country', 'postal_code', 'street_address', 'route',
    'intersection', 'neighborhood', 'sublocality', 'administrative_area_level_1',
    'administrative_area_level_2', 'administrative_area_level_3', 'administrative_area_level_4',
    'sublocality_level_1', 'sublocality_level_2',
]);
const cache = new Map<string, { expires: number; places: GooglePlace[] }>();
const pending = new Map<string, Promise<GooglePlace[]>>();
let windowStart = 0;
let requestCount = 0;

export const venueDistanceMeters = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const rad = Math.PI / 180;
    const a = Math.sin((lat2 - lat1) * rad / 2) ** 2 +
        Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};
const normalize = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const venueDescriptors = new Set(['bar', 'cafe', 'cafeteria', 'coffee', 'shop', 'restaurant', 'restaurante', 'pub', 'tapas']);
const nameCore = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(token => token && !venueDescriptors.has(token)).join('');
type VenueIdentity = Pick<Bar, 'id' | 'name' | 'latitude' | 'longitude' | 'googlePlaceId'> & {
    tags?: OSMBar['tags'] | Bar['tags'];
    formattedAddress?: string;
    address?: string;
    socialMedia?: Bar['socialMedia'];
};
function identitySignals(venue: Pick<VenueIdentity, 'tags' | 'socialMedia' | 'address' | 'formattedAddress'>) {
    const tags = Array.isArray(venue.tags) ? {} : venue.tags ?? {};
    const phone = (tags['contact:phone'] || tags.phone || venue.socialMedia?.whatsapp || '').replace(/\D/g, '').replace(/^(?:0034|34)(?=\d{9}$)/, '');
    const host = (tags['contact:website'] || tags.website || venue.socialMedia?.website || '')
        .toLowerCase().match(/^(?:https?:\/\/)?(?:www\.)?([a-z0-9.-]+\.[a-z]{2,})(?:[/?#]|$)/)?.[1];
    const street = tags['addr:street'] || (venue.formattedAddress || venue.address || '').split(',')[0].replace(/\s+\d+[a-z]?$/i, '');
    return {
        phone: phone.length >= 9 ? phone : undefined,
        host: host && !/^(?:facebook|instagram|linktr|google|wa)\./.test(host) ? host : undefined,
        street: normalize(street.replace(/^(?:carrer|calle|c[/.]|avinguda|avenida|av\.)\s*(?:de[l]?\s+)?/i, '')),
    };
}
const houseNumber = (venue: { tags?: OSMBar['tags'] | Bar['tags']; formattedAddress?: string; address?: string }) =>
    normalize((!Array.isArray(venue.tags) && venue.tags?.['addr:housenumber']) ||
        (venue.formattedAddress || venue.address || '').match(/\b\d{1,4}[a-z]?\b/i)?.[0] || '');

function localityBase(venue: Pick<VenueIdentity, 'name' | 'tags' | 'formattedAddress' | 'address'>) {
    const city = !Array.isArray(venue.tags) && venue.tags?.['addr:city'];
    const parts = (venue.formattedAddress || venue.address || '').split(',').slice(1);
    const localities = parts.flatMap(part => part.trim().match(/^\d{4,6}\s+(.+)$/)?.[1] || []);
    if (city) localities.push(city);
    const words = venue.name.trim().split(/\s+/);
    for (let index = 1; index < words.length; index++) {
        const suffix = normalize(words.slice(index).join(' '));
        if (suffix.length >= 3 && localities.some(value => normalize(value) === suffix)) {
            return nameCore(words.slice(0, index).join(' '));
        }
    }
    return nameCore(venue.name);
}

export const isSameVenue = (candidate: OSMBar, existing: VenueIdentity, exactNameRadius = 50): boolean => {
    if (candidate.id && candidate.id === existing.id) return true;
    const candidateId = candidate.googlePlaceId || candidate.tags?.['google:place_id'];
    const existingId = existing.googlePlaceId || (!Array.isArray(existing.tags) && existing.tags?.['google:place_id']);
    if (candidateId && existingId) return candidateId === existingId;
    if (candidate.name === 'Local pendent de confirmar' || existing.name === 'Local pendent de confirmar') return false;
    const distance = venueDistanceMeters(candidate.lat, candidate.lon, existing.latitude, existing.longitude);
    if (!Number.isFinite(distance) || distance > exactNameRadius) return false;
    const candidateNumber = houseNumber(candidate), existingNumber = houseNumber(existing);
    if (candidateNumber && existingNumber && candidateNumber !== existingNumber) return false;
    const a = identitySignals(candidate), b = identitySignals(existing);
    if (a.street && b.street && a.street !== b.street && candidateNumber && existingNumber) return false;
    const name = normalize(candidate.name);
    if (name && name === normalize(existing.name)) return true;
    const core = nameCore(candidate.name);
    if (distance >= 35 || core.length < 4) return false;
    if (core === nameCore(existing.name)) return true;
    const sameAddress = !!candidateNumber && candidateNumber === existingNumber && !!a.street && a.street === b.street;
    const samePhone = !!a.phone && a.phone === b.phone;
    const sameDomain = !!a.host && a.host === b.host;
    const otherCore = nameCore(existing.name);
    const similar = Math.min(core.length, otherCore.length) >= 5 && (core.startsWith(otherCore) || otherCore.startsWith(core));
    if ((samePhone && sameAddress) || (similar && (samePhone || sameAddress || sameDomain))) return true;
    const base = localityBase(candidate);
    if (base.length >= 5 && base === localityBase(existing) && (base === core || base === nameCore(existing.name))) return true;
    const withoutQualifier = (value: string) => value.replace(/\s*\([^()]+\)\s*$/, '').trim();
    const candidateBase = withoutQualifier(candidate.name), existingBase = withoutQualifier(existing.name);
    // A provider may append a location; never collapse two explicitly different branches.
    if ((candidateBase === candidate.name) === (existingBase === existing.name)) return false;
    return nameCore(candidateBase).length >= 4 && nameCore(candidateBase) === nameCore(existingBase);
};

export const mergeDiscoveredBars = (existing: OSMBar[], incoming: OSMBar[]) => {
    const result: OSMBar[] = [];
    for (const venue of [...existing, ...incoming]) {
        const index = result.findIndex(item => isSameVenue(venue, {
            ...item, latitude: item.lat, longitude: item.lon,
        }));
        const source = venue.source || (venue.googlePlaceId ? 'google' : 'openstreetmap');
        if (index < 0) result.push({ ...venue, sources: [...new Set([...(venue.sources || []), source])] });
        else {
            const previous = result[index];
            const preferPrevious = googleCoordinatePins
                ? venue.source === 'google'
                : !!previous.googlePlaceId && !venue.googlePlaceId;
            const preferred = preferPrevious ? previous : venue;
            const other = preferPrevious ? venue : previous;
            result[index] = {
                ...other, ...preferred, id: previous.id,
                googlePlaceId: preferred.googlePlaceId || other.googlePlaceId,
                formattedAddress: preferred.formattedAddress || other.formattedAddress,
                tags: { ...other.tags, ...preferred.tags },
                amenities: [...new Set([...(previous.amenities || []), ...(venue.amenities || [])])],
                sources: [...new Set([...(previous.sources || []), ...(venue.sources || []), source])],
                attributions: [...new Map([...(previous.attributions || []), ...(venue.attributions || [])]
                    .map(item => [`${item.name}:${item.uri}`, item])).values()],
            };
        }
    }
    return result;
};

const validPoint = (lat: number, lon: number) =>
    Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

const googleVenue = (place: GooglePlace): OSMBar => ({
    id: `google_${place.id}`, googlePlaceId: place.id, source: 'google',
    name: place.displayName!.text, lat: place.location!.latitude, lon: place.location!.longitude,
    formattedAddress: place.formattedAddress, type: place.primaryType || place.types!.find(isVenueType)!, tags: {},
    amenities: mapGooglePlaceTypesToAmenities(place.types || []),
    attributions: place.attributions?.map(item => ({ name: item.provider, uri: item.providerUri })),
});

async function requestGoogle(kind: 'searchNearby' | 'searchText', body: object): Promise<GooglePlace[]> {
    if (!API_KEY) throw new Error('PLACES_NOT_CONFIGURED');
    const key = `${kind}:${JSON.stringify(body)}`;
    const cached = cache.get(key);
    if (cached && cached.expires > Date.now()) return cached.places;
    const active = pending.get(key);
    if (active) return active;
    // Session-only request reuse; nothing is written to device storage.
    if (Date.now() - windowStart >= 3600000) { windowStart = Date.now(); requestCount = 0; }
    if (requestCount >= 60) throw new Error('PLACES_SESSION_LIMIT');
    requestCount++;
    const request = (async () => {
        const response = await fetchWithTimeout(`https://places.googleapis.com/v1/places:${kind}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': API_KEY, 'X-Goog-FieldMask': googleCoordinatePins ? 'places.id,places.location' : fields },
            body: JSON.stringify(body),
        }, `places.${kind}`);
        if (!response.ok) throw new Error(`PLACES_HTTP_${response.status}`);
        const data: { places?: GooglePlace[] } = await response.json();
        if (data.places !== undefined && !Array.isArray(data.places)) throw new Error('PLACES_INVALID_RESPONSE');
        const places = googleCoordinatePins ? (data.places || []).flatMap(({ id, location }) =>
            id && location && validPoint(location.latitude, location.longitude)
                ? [{ id, location: { latitude: location.latitude, longitude: location.longitude } }] : [])
            : (data.places || []).filter(place =>
            place.id && place.displayName?.text && place.location &&
            validPoint(place.location.latitude, place.location.longitude));
        if (cache.size >= 60) cache.delete(cache.keys().next().value!);
        cache.set(key, { expires: Date.now() + 300000, places });
        return places;
    })().finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
}

async function searchGooglePlaces(query: string, lat: number, lon: number): Promise<GooglePlace[]> {
    if (!validPoint(lat, lon)) throw new OSMSearchError('OSM_INVALID_COORDINATES');
    const textQuery = query.trim().slice(0, 160);
    if (textQuery.length < 3) return [];
    return requestGoogle('searchText', {
        textQuery, maxResultCount: 5, languageCode: 'ca',
        locationBias: { circle: { center: { latitude: lat, longitude: lon }, radius: 5000 } },
    });
}

export async function searchGoogleVenues(query: string, lat: number, lon: number): Promise<OSMBar[]> {
    if (!googlePlacesEnabled) return [];
    return (await searchGooglePlaces(query, lat, lon)).filter(eligiblePlace).map(googleVenue);
}

export function canSearchMapBounds({ south, west, north, east }: Bounds): boolean {
    if (!validPoint(south, west) || !validPoint(north, east) ||
        south >= north || west >= east || east - west > 180) return false;
    const widestLatitude = Math.max(south, Math.min(0, north));
    return venueDistanceMeters(south, west, north, west) <= 10_000 &&
        venueDistanceMeters(widestLatitude, west, widestLatitude, east) <= 10_000;
}

export async function discoverMapBars(lat: number, lon: number, radiusKm: number, bounds?: Bounds) {
    if (!validPoint(lat, lon) || !Number.isFinite(radiusKm) || radiusKm <= 0 ||
        (bounds && (!validPoint(bounds.south, bounds.west) || !validPoint(bounds.north, bounds.east) ||
            bounds.south >= bounds.north || bounds.west >= bounds.east))) {
        throw new OSMSearchError('OSM_INVALID_COORDINATES');
    }
    if (bounds && !canSearchMapBounds(bounds)) {
        throw new OSMSearchError('OSM_AREA_TOO_LARGE');
    }
    if (!googlePlacesEnabled && !googleCoordinatePins) {
        const osm = await discoverUnregisteredBars(lat, lon, radiusKm, bounds);
        return {
            bars: mergeDiscoveredBars([], osm.bars),
            searchedBounds: osm.searchedBounds ?? bounds,
            partial: !!osm.limitedArea,
        };
    }
    const latitude = bounds ? (bounds.south + bounds.north) / 2 : lat;
    const longitude = bounds ? (bounds.west + bounds.east) / 2 : lon;
    const radius = Math.min(5000, bounds
        ? venueDistanceMeters(latitude, longitude, bounds.north, bounds.east)
        : radiusKm * 1000);
    // Separate caps prevent nearby restaurants from consuming every slot meant for bars.
    const [osm, ...google] = await Promise.allSettled([
        discoverUnregisteredBars(lat, lon, radiusKm, bounds),
        ...NEARBY_TYPE_GROUPS.map((types, index) => requestGoogle('searchNearby', {
            ...(index < 2 ? { includedPrimaryTypes: types } : { includedTypes: types }),
            maxResultCount: 20, rankPreference: 'DISTANCE', languageCode: 'ca',
            locationRestriction: { circle: { center: { latitude, longitude }, radius } },
        })),
    ] as const);
    if (osm.status === 'rejected') console.info('[Discovery] OSM unavailable', osm.reason);
    google.forEach((result, index) => {
        if (result.status === 'rejected') console.info('[Discovery] Google category unavailable', NEARBY_TYPE_GROUPS[index], result.reason);
    });
    if (osm.status === 'rejected' && google.every(result => result.status === 'rejected')) {
        throw google[0].status === 'rejected' ? google[0].reason : osm.reason;
    }
    const places = google.flatMap(result => result.status === 'fulfilled' ? result.value : []);
    const pins: OSMBar[] = googleCoordinatePins ? places.map(place => ({
        id: `google_${place.id}`, googlePlaceId: place.id, source: 'google',
        name: 'Local pendent de confirmar', lat: place.location!.latitude, lon: place.location!.longitude,
        type: 'venue', tags: {},
    })) : places.filter(eligiblePlace).map(googleVenue);
    const googleBars = pins.filter(bar => !bounds ||
        (bar.lat >= bounds.south && bar.lat <= bounds.north && bar.lon >= bounds.west && bar.lon <= bounds.east));
    return {
        bars: mergeDiscoveredBars(osm.status === 'fulfilled' ? osm.value.bars : [], googleBars),
        searchedBounds: google.every(result => result.status === 'rejected') && osm.status === 'fulfilled' && osm.value.searchedBounds
            ? osm.value.searchedBounds : bounds,
        partial: osm.status === 'rejected' || google.some(result => result.status === 'rejected' || result.value.length >= 20) ||
            (osm.status === 'fulfilled' && !!osm.value.limitedArea),
    };
}

export async function searchMapLocations(query: string, lat: number, lon: number): Promise<{ suggestions: MapSuggestion[]; partial: boolean }> {
    const text = query.trim().slice(0, 160);
    if (text.length < 3) return { suggestions: [], partial: false };
    const [google, osm] = await Promise.allSettled([
        googlePlacesEnabled ? searchGooglePlaces(text, lat, lon) : Promise.resolve([]),
        (async (): Promise<MapSuggestion[]> => {
            const response = await fetchWithTimeout(
                `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(text)}&format=jsonv2&addressdetails=1&extratags=1&limit=5&accept-language=ca`,
                undefined, 'nominatim.search', 10000,
            );
            if (!response.ok) throw new Error(`NOMINATIM_HTTP_${response.status}`);
            const data: (MapSuggestion & {
                name?: string; category?: string; type?: string; osm_type?: string; osm_id?: number;
                extratags?: Record<string, string>;
            })[] = await response.json();
            if (!Array.isArray(data)) throw new Error('NOMINATIM_INVALID_RESPONSE');
            return data.filter(item => item && typeof item.display_name === 'string' &&
                typeof item.lat === 'string' && item.lat.trim() !== '' &&
                typeof item.lon === 'string' && item.lon.trim() !== '' &&
                validPoint(Number(item.lat), Number(item.lon))).map(item => {
                    const tags = { ...item.extratags, amenity: item.category === 'amenity' ? item.type || '' : '' };
                    const venue: OSMBar | undefined = item.osm_type && item.osm_id && eligibleVenueTags(tags) ? {
                        id: `osm_${item.osm_type}_${item.osm_id}`, name: item.name || item.display_name.split(',')[0],
                        lat: Number(item.lat), lon: Number(item.lon), type: tags.amenity,
                        tags, amenities: mapOSMTagsToAmenities(tags), source: 'openstreetmap',
                        formattedAddress: item.display_name,
                    } : undefined;
                    return { display_name: item.display_name, lat: item.lat, lon: item.lon,
                        source: 'openstreetmap' as const, ...(venue ? { venue } : {}) };
                });
        })(),
    ]);
    if (google.status === 'rejected') console.info('[Discovery] Venue search unavailable', google.reason);
    if (osm.status === 'rejected') console.info('[Discovery] Location search unavailable', osm.reason);
    if (osm.status === 'rejected' && !googlePlacesEnabled) throw osm.reason;
    if (google.status === 'rejected' && osm.status === 'rejected') throw google.reason;
    const suggestions: MapSuggestion[] = [
            ...(google.status === 'fulfilled' ? google.value.filter(place =>
                eligiblePlace(place) || place.types?.some(type => geographicTypes.has(type))).map(place => ({
                display_name: [place.displayName!.text, place.formattedAddress].filter(Boolean).join(', '),
                lat: String(place.location!.latitude), lon: String(place.location!.longitude), source: 'google' as const,
                ...(eligiblePlace(place) ? { venue: googleVenue(place) } : {}),
            })) : []),
            ...(osm.status === 'fulfilled' ? osm.value : []),
        ];
    return {
        suggestions: suggestions.filter((item, index) => !suggestions.slice(0, index).some(previous => {
            if (item.venue && previous.venue) return isSameVenue(item.venue, {
                ...previous.venue, latitude: previous.venue.lat, longitude: previous.venue.lon,
            });
            return !item.venue && !previous.venue &&
                normalize(item.display_name.split(',')[0]) === normalize(previous.display_name.split(',')[0]) &&
                venueDistanceMeters(Number(item.lat), Number(item.lon), Number(previous.lat), Number(previous.lon)) < 500;
        })).slice(0, 8),
        partial: google.status === 'rejected' || osm.status === 'rejected',
    };
}
