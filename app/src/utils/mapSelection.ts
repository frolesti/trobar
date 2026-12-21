import type { Camera } from 'react-native-maps';

export type MapRegion = {
    latitude: number;
    longitude: number;
    latitudeDelta: number;
    longitudeDelta: number;
};

export function isValidMapRegion(region: MapRegion): boolean {
    return [region.latitude, region.longitude, region.latitudeDelta, region.longitudeDelta].every(Number.isFinite)
        && Math.abs(region.latitude) <= 90 && Math.abs(region.longitude) <= 180
        && region.latitudeDelta > 0 && region.longitudeDelta > 0;
}

export function shouldRepeatMapSearch(
    searchedRegions: readonly MapRegion[],
    current: MapRegion | null,
    _knownLocations: readonly { latitude: number; longitude: number }[] = [],
): boolean {
    if (!current || !isValidMapRegion(current)) return false;
    const searched = searchedRegions.filter(isValidMapRegion);
    if (!searched.length) return false;
    const rectangle = (region: MapRegion, margin = 0.5) => ({
        south: region.latitude - region.latitudeDelta * margin, north: region.latitude + region.latitudeDelta * margin,
        west: region.longitude - region.longitudeDelta * margin, east: region.longitude + region.longitudeDelta * margin,
    });
    let remaining = [rectangle(current)];
    for (const previous of searched) {
        const covered = rectangle(previous, 0.51);
        remaining = remaining.flatMap(area => {
            const south = Math.max(area.south, covered.south), north = Math.min(area.north, covered.north);
            const west = Math.max(area.west, covered.west), east = Math.min(area.east, covered.east);
            if (south >= north || west >= east) return [area];
            return [
                { ...area, north: south }, { ...area, south: north },
                { south, north, west: area.west, east: west }, { south, north, west: east, east: area.east },
            ].filter(part => part.north > part.south && part.east > part.west);
        });
        if (!remaining.length) return false;
    }
    return remaining.length > 0;
}

export function cameraForRegion(camera: Camera, previous: MapRegion, next: MapRegion): Camera {
    if (!isValidMapRegion(previous) || !isValidMapRegion(next)) throw new Error('Invalid map region');
    const scale = next.longitudeDelta / previous.longitudeDelta;
    return {
        ...camera,
        center: { latitude: next.latitude, longitude: next.longitude },
        ...(typeof camera.zoom === 'number' && Number.isFinite(camera.zoom) ? { zoom: camera.zoom - Math.log2(scale) } : {}),
        ...(typeof camera.altitude === 'number' && Number.isFinite(camera.altitude) ? { altitude: camera.altitude * scale } : {}),
    };
}

export function selectionRegion(region: MapRegion, coordinate: { latitude: number; longitude: number }, pinY: number, height: number): MapRegion {
    return {
        ...region,
        latitude: coordinate.latitude + ((pinY - height / 2) / height) * region.latitudeDelta,
        longitude: coordinate.longitude,
    };
}

export function mapMarkerSize(zoom: number, selected: boolean) {
    return Math.round((selected ? 64 : 52) * Math.min(1, Math.max(0.32, 2 ** ((zoom - 15) / 4))));
}

export function mapBubbleLayout(pin: { x: number; y: number }, height: number, width: number, topInset: number, bottomInset: number, cardHeight: number, markerHeight = 64) {
    const bottom = height - bottomInset;
    const pointerClearance = 16 + 9;
    const aboveEnd = Math.max(topInset, Math.min(bottom, pin.y - markerHeight - pointerClearance));
    const belowStart = Math.min(bottom, Math.max(topInset, pin.y + pointerClearance));
    const above = Math.max(0, aboveEnd - topInset);
    const below = Math.max(0, bottom - belowStart);
    const placement = above >= Math.min(cardHeight, 120) || above >= below ? 'above' : 'below';
    const maxHeight = Math.max(0, placement === 'above' ? above : below);
    const visibleHeight = Math.min(cardHeight, maxHeight);
    const top = placement === 'above' ? aboveEnd - visibleHeight : belowStart;
    return {
        top: Math.max(topInset, top),
        maxHeight: Math.min(maxHeight, Math.max(0, bottom - top)),
        placement,
        triangleLeft: Math.min(Math.max(pin.x - 9, 26), width - 44),
        triangleTop: placement === 'above' ? top + visibleHeight : top - 9,
    };
}
