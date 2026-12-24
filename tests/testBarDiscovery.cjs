const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function harness({ googlePlacesEnabled = true, googleCoordinatePins = false, googleStatus = 200, osmFailure = false, googlePlaces, osmBars = [], osmBounds, locations = [], locationStatus = 200 } = {}) {
    const calls = [];
    class OSMSearchError extends Error { constructor(code) { super(code); this.code = code; } }
    const module = { exports: {} };
    const amenities = { exports: {} };
    const osmHelpers = { exports: {} };
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../app/src/services/osmService.ts'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText, { exports: osmHelpers.exports, require: () => ({}), setTimeout, console });
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../app/src/utils/googlePlaceAmenities.ts'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText, { exports: amenities.exports });
    const place = { id: 'ChIJfixture', displayName: { text: 'Zurito' }, location: { latitude: 41.56, longitude: 2.01 }, types: ['restaurant'] };
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../app/src/services/barDiscoveryService.ts'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText, {
        exports: module.exports, process: { env: { EXPO_PUBLIC_GOOGLE_MAPS_API_KEY: 'test-key-not-real' } },
        console: { info() {} },
        require(name) {
            if (name.endsWith('/mapProviders')) return { googlePlacesEnabled, googleCoordinatePins };
            if (name.endsWith('/googlePlaceAmenities')) return amenities.exports;
            if (name.endsWith('/osmService')) return {
                ...osmHelpers.exports, OSMSearchError, discoverUnregisteredBars: async () => {
                if (osmFailure) throw new Error('provider unavailable');
                return { bars: osmBars, searchedBounds: osmBounds };
            } };
            if (name.endsWith('/core')) return { fetchWithTimeout: async (url, options) => {
                calls.push({ url, options });
                if (url.includes('nominatim')) return { ok: locationStatus === 200, status: locationStatus, json: async () => locations };
                const body = JSON.parse(options.body);
                const status = typeof googleStatus === 'function' ? googleStatus(body) : googleStatus;
                return { ok: status === 200, status, json: async () => ({
                    places: typeof googlePlaces === 'function' ? googlePlaces(body) : googlePlaces || [place],
                }) };
            } };
            throw new Error(`Unexpected dependency ${name}`);
        },
    });
    return { ...module.exports, calls };
}

test('beta configuration returns named venues and addresses even when OSM has no match', async () => {
    const providers = {};
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../app/src/config/mapProviders.ts'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText, { exports: providers });
    const googlePlaces = [{ id: 'fixture', displayName: { text: 'Cafè del Parc' }, formattedAddress: 'Carrer Major, 12',
        location: { latitude: 41.56, longitude: 2.01 }, types: ['bar'] }];
    const service = harness({ ...providers, googlePlaces });
    const { bars } = await service.discoverMapBars(41.56, 2.01, 0.3);
    assert.equal(bars.length, 1);
    assert.equal(bars[0].name, 'Cafè del Parc');
    assert.equal(bars[0].formattedAddress, 'Carrer Major, 12');
    assert.match(service.calls[0].options.headers['X-Goog-FieldMask'], /places.displayName/);
});

test('EEA scans retain only coordinates and ID; explicit links preserve the OSM name', async () => {
    const service = harness({ googlePlacesEnabled: false, googleCoordinatePins: true,
        osmBars: [{ id: 'osm_1', name: 'Local OSM', lat: 41.56, lon: 2.01, tags: { 'google:place_id': 'ChIJfixture' } }],
        googlePlaces: ['ChIJfixture', 'other'].map(id => ({ id, location: { latitude: 41.56, longitude: 2.01 },
            displayName: { text: 'Restricted' }, formattedAddress: 'Restricted' })) });
    const result = await service.discoverMapBars(41.56, 2.01, 1);
    assert.equal(result.bars.length, 2);
    assert.equal(result.bars[0].name, 'Local OSM');
    assert.equal(result.bars[1].googlePlaceId, 'other');
    assert.doesNotMatch(JSON.stringify(result), /Restricted/);
    assert.equal(service.calls.length, 3);
    for (const call of service.calls) assert.equal(call.options.headers['X-Goog-FieldMask'], 'places.id,places.location');
});

test('contact and address matches distinguish nearby branches', () => {
    const { isSameVenue } = harness();
    const osm = { id: 'one', name: 'Bodega Nova', lat: 41, lon: 2, tags: {
        phone: '+34 600 123 456', website: 'https://www.example.org', 'addr:street': 'Carrer de Mallorca', 'addr:housenumber': '10' } };
    const bar = { id: 'two', name: 'Bodega Nova BCN', latitude: 41, longitude: 2, socialMedia: { website: 'https://example.org/menu' } };
    assert(isSameVenue(osm, bar));
    assert(isSameVenue(osm, { ...bar, name: 'Nova', address: 'C. Mallorca, 10', socialMedia: { whatsapp: '600123456' } }));
    assert(!isSameVenue(osm, { ...bar, address: 'Mallorca, 12' }));
    assert(!isSameVenue(osm, { ...bar, address: 'Aragó, 10' }));
});

test('OSM-only search does not leak queries to Google or hide outages', async () => {
    const bar = { id: 'osm_1', name: 'Lola', lat: 41, lon: 2, tags: {} };
    const service = harness({ googlePlacesEnabled: false, osmBars: [bar, bar] });
    const scan = await service.discoverMapBars(41, 2, 1);
    assert.equal(scan.bars.length, 1);
    assert.equal(scan.partial, false);
    assert.equal((await service.searchMapLocations('Lola', 41, 2)).partial, false);
    assert.equal((await service.searchGoogleVenues('Lola', 41, 2)).length, 0);
    assert.equal(service.calls.length, 1);
    assert.match(service.calls[0].url, /nominatim/);
    const down = harness({ googlePlacesEnabled: false, osmFailure: true, locationStatus: 503 });
    await assert.rejects(down.discoverMapBars(41, 2, 1), /unavailable/);
    await assert.rejects(down.searchMapLocations('Lola', 41, 2), /503/);
});

test('named search finds selectable venues when the geographic catalogue is empty', async () => {
    const service = harness();
    const result = await service.searchMapLocations('Zurito Terrassa', 41.56, 2.01);
    assert.equal(result.partial, false);
    assert.equal(result.suggestions.length, 1);
    assert.equal(result.suggestions[0].venue.googlePlaceId, 'ChIJfixture');
    assert.equal(result.suggestions[0].venue.id, 'google_ChIJfixture');
    assert.equal(result.suggestions[0].display_name, 'Zurito');
    assert.equal(result.suggestions[0].venue.amenities[0], 'food_served');
    assert.equal(JSON.parse(service.calls[0].options.body).maxResultCount, 5);
    assert(!service.calls[0].options.headers['X-Goog-FieldMask'].includes('reviews'));
});

test('Tignes remains selectable as a town from either provider, without the Spain-only restriction or a fake venue', async () => {
    const town = { id: 'tignes', displayName: { text: 'Tignes' }, types: ['locality', 'political'],
        location: { latitude: 45.470698, longitude: 6.9081303 }, formattedAddress: '73320 Tignes, France' };
    const osm = { display_name: 'Tignes, Savoie, France', lat: '45.4697293', lon: '6.9075940', category: 'boundary', type: 'administrative' };
    const service = harness({ googlePlaces: [town], locations: [osm] });
    const combined = await service.searchMapLocations('Tignes', 41.56, 2.01);
    assert.equal(combined.suggestions.length, 1, 'deduplicate the same town across providers');
    assert.equal(combined.suggestions[0].source, 'google');
    assert.equal(combined.suggestions[0].venue, undefined);
    const query = new URL(service.calls.find(call => call.url.includes('nominatim')).url);
    assert.equal(query.searchParams.has('countrycodes'), false);
    const fallback = await harness({ googleStatus: 503, locations: [osm] }).searchMapLocations('Tignes', 41.56, 2.01);
    assert.equal(fallback.suggestions[0].source, 'openstreetmap');
    assert.equal(fallback.suggestions[0].venue, undefined);
    assert.equal(fallback.partial, true);
    const googleOnly = await harness({ googlePlaces: [town], locationStatus: 503 }).searchMapLocations('Tignes', 41.56, 2.01);
    assert.equal(googleOnly.suggestions[0].display_name, 'Tignes, 73320 Tignes, France');
    assert.equal(googleOnly.partial, true);
    assert.equal((await service.searchGoogleVenues('Tignes', 41.56, 2.01)).length, 0, 'towns never enter venue discovery');
});

test('named OSM bars retain selectable venue identity instead of becoming anonymous map coordinates', async () => {
    const service = harness({ googlePlaces: [], locations: [{
        display_name: "Ranga's Bar, Tignes, France", name: "Ranga's Bar", lat: '45.4567543', lon: '6.9011446',
        category: 'amenity', type: 'bar', osm_type: 'node', osm_id: 123,
    }] });
    const result = await service.searchMapLocations('Tignes Rangas', 41.56, 2.01);
    assert.equal(result.suggestions[0].venue.id, 'osm_node_123');
    assert.equal(result.suggestions[0].venue.name, "Ranga's Bar");
    assert.equal(result.suggestions[0].venue.lat, 45.4567543);
    assert.equal(result.suggestions[0].source, 'openstreetmap');
});

test('selecting a named venue preserves its existing pin identity across Google and OSM; towns only move the map', async () => {
    const service = harness();
    const screen = fs.readFileSync(require.resolve('../app/src/screens/Map/MapScreen.tsx'), 'utf8');
    const ast = ts.createSourceFile('MapScreen.tsx', screen, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let callback;
    const visit = node => {
        if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'selectGeoSuggestion') callback = node.initializer.getText(ast);
        ts.forEachChild(node, visit);
    };
    visit(ast);
    const existing = { id: 'google_rangas', googlePlaceId: 'rangas', name: "Ranga's Bar", lat: 45.4567543, lon: 6.9011446, type: 'bar', tags: {}, amenities: [], source: 'google' };
    const incoming = { ...existing, id: 'osm_node_123', googlePlaceId: undefined, source: 'openstreetmap' };
    const selected = [], movements = [];
    let scanned = [existing];
    const state = {
        useCallback: fn => fn, bars: [], scannedBars: scanned, handleMapGesture() {},
        hiddenBarsRef: { current: [] }, showAlert: () => selected.push('unavailable'),
        setSearchFocused() {}, searchInputRef: { current: null }, Keyboard: { dismiss() {} },
        locationSearchState: 'ready',
        setLocationSearchState: value => { state.locationSearchState = value; },
        searchRequestRef: { current: 0 }, searchTimerRef: { current: null },
        setCenterLocation() {}, setSearchQuery() {}, setGeoSuggestions() {},
        isSameVenue: service.isSameVenue, mergeDiscoveredBars: service.mergeDiscoveredBars,
        setScannedBars: update => { scanned = update(scanned); },
        navigateToReportBar: bar => selected.push(bar), handleSelectBar() {},
        mapRefNative: { current: {} }, moveMapToRegion: region => movements.push(region),
    };
    vm.createContext(state);
    vm.runInContext(ts.transpileModule(`globalThis.select = ${callback};`, {
        compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText, state);
    state.select({ display_name: "Ranga's Bar, Tignes", lat: String(incoming.lat), lon: String(incoming.lon), venue: incoming });
    assert.equal(scanned.length, 1, 'named selection must not duplicate an existing candidate');
    assert.equal(selected[0].id, existing.id, 'selected card and rendered marker must use the same canonical ID');
    assert.equal(selected[0].googlePlaceId, 'rangas');
    assert.equal(state.locationSearchState, 'idle', 'selecting a venue closes the active search state');
    assert.equal(movements.length, 0, 'venue selection opens the card rather than a generic geographic destination');
    state.locationSearchState = 'ready';
    state.select({ display_name: 'Tignes, France', lat: '45.47', lon: '6.90' });
    assert.equal(state.locationSearchState, 'idle', 'selecting a geographic result also ends the search');
    assert.equal(selected.length, 1, 'a town never opens a bar card');
    assert.equal(movements[0].latitude, 45.47);
    state.hiddenBarsRef.current = [{ ...existing, latitude: existing.lat, longitude: existing.lon }];
    state.select({ display_name: "Ranga's Bar, Tignes", lat: String(incoming.lat), lon: String(incoming.lon), venue: incoming });
    assert.equal(selected.at(-1), 'unavailable', 'a hidden venue cannot be rediscovered under another provider ID');
    assert.equal(scanned.length, 1);
});

test('manual discovery caps results and geographic reach; retains honest partial results on outages', async () => {
    const service = harness({ osmFailure: true });
    const result = await service.discoverMapBars(41.56, 2.01, 50);
    assert.equal(result.partial, true);
    assert.equal(result.bars.length, 1);
    const request = JSON.parse(service.calls[0].options.body);
    assert.equal(request.maxResultCount, 20);
    assert.equal(request.locationRestriction.circle.radius, 5000);
    const broken = harness({ googleStatus: 403, osmFailure: true });
    await assert.rejects(broken.discoverMapBars(41.56, 2.01, 2), /PLACES_HTTP_403/);
    await assert.rejects(service.discoverMapBars(41, 2, 2, { south: 40, north: 42, west: 1, east: 3 }), /OSM_AREA_TOO_LARGE/);
    assert.equal(service.calls.length, 3);
});

test('the map and providers apply the same 10 km limit to both axes before discovery', async () => {
    const service = harness();
    const small = { south: 0, north: 0.0899, west: 0, east: 0.0899 };
    assert(service.canSearchMapBounds(small));
    for (const bounds of [{ ...small, north: 0.09 }, { ...small, east: 0.09 }, { ...small, west: -180, east: 180 }]) {
        assert(!service.canSearchMapBounds(bounds));
        await assert.rejects(service.discoverMapBars(0, 0, 2, bounds), /OSM_AREA_TOO_LARGE/);
    }
    assert.equal(service.calls.length, 0);
});

test('fallback coverage never marks an unsearched viewport as searched', async () => {
    const requested = { south: 41.55, north: 41.57, west: 2, east: 2.02 };
    const fallback = { south: 41.555, north: 41.565, west: 2.005, east: 2.015 };
    const offline = await harness({ googleStatus: 403, osmBounds: fallback })
        .discoverMapBars(41.56, 2.01, 1, requested);
    assert.deepEqual(offline.searchedBounds, fallback);
    assert.equal(offline.partial, true);

    const available = await harness({ osmBounds: fallback, googlePlaces: [] })
        .discoverMapBars(41.56, 2.01, 1, requested);
    assert.deepEqual(available.searchedBounds, requested);

    const partial = await harness({
        osmBounds: fallback,
        googlePlaces: [],
        googleStatus: body => body.includedPrimaryTypes?.includes('bar') ? 200 : 403,
    }).discoverMapBars(41.56, 2.01, 1, requested);
    assert.deepEqual(partial.searchedBounds, requested);
    assert.equal(partial.partial, true);
});

test('bars and cafes have independent result caps, broad categories and deduplicated provider identities', async () => {
    const service = harness({ googlePlaces: [
        { id: 'bar', displayName: { text: 'Bar' }, types: ['sports_bar'], location: { latitude: 41.56, longitude: 2.01 } },
        { id: 'cafe', displayName: { text: 'Cafeteria' }, types: ['cafeteria'], location: { latitude: 41.561, longitude: 2.01 } },
        { id: 'wine', displayName: { text: 'Vins' }, types: ['wine_bar'], location: { latitude: 41.562, longitude: 2.01 } },
        { id: 'grill', displayName: { text: 'Brasa' }, types: ['bar_and_grill'], location: { latitude: 41.563, longitude: 2.01 } },
    ] });
    const result = await service.discoverMapBars(41.56, 2.01, 1);
    assert.equal(result.bars.length, 4, 'each venue appears only once even if multiple category searches return it');
    const groups = service.calls.map(call => JSON.parse(call.options.body));
    assert.equal(groups.length, 3);
    assert(groups.every(group => group.maxResultCount === 20));
    const bars = groups.find(group => group.includedPrimaryTypes?.includes('bar'));
    assert(bars.includedPrimaryTypes.includes('pub'));
    assert(bars.includedPrimaryTypes.includes('sports_bar'));
    assert(!bars.includedPrimaryTypes.includes('restaurant'), 'secondary bar categories cannot exhaust the primary bar quota');
    assert(groups.some(group => group.includedPrimaryTypes?.includes('cafeteria')));
    assert(groups.some(group => group.includedTypes?.includes('restaurant')), 'keep restaurant subtype coverage');
});

test('twenty restaurants cannot hide bars and cafes; saturation and individual group failures stay explicit', async () => {
    const make = (id, type) => ({
        id, displayName: { text: id }, types: [type], location: { latitude: 41.56, longitude: 2.01 },
    });
    const places = body => body.includedTypes?.includes('restaurant')
        ? Array.from({ length: 20 }, (_, i) => make(`Restaurant ${i}`, 'restaurant'))
        : body.includedPrimaryTypes?.includes('bar') ? [make('Pub del barri', 'pub')] : [make('Cafeteria del barri', 'cafeteria')];
    const result = await harness({ googlePlaces: places }).discoverMapBars(41.56, 2.01, 1);
    assert.equal(result.bars.length, 22);
    assert(result.bars.some(bar => bar.name === 'Pub del barri'));
    assert(result.bars.some(bar => bar.name === 'Cafeteria del barri'));
    assert.equal(result.partial, true);
    const partial = await harness({
        googlePlaces: places,
        googleStatus: body => body.includedPrimaryTypes?.includes('bar') ? 503 : 200,
    }).discoverMapBars(41.56, 2.01, 1);
    assert.equal(partial.bars.length, 21);
    assert.equal(partial.partial, true);
});
test("primary bar quota retains Ranga's in dense areas and raw saturation remains partial after filtering", async () => {
    const rangas = { id: 'rangas', displayName: { text: "Ranga's Bar" }, primaryType: 'bar',
        types: ['bar'], location: { latitude: 45.4567543, longitude: 6.9011446 } };
    const shops = Array.from({ length: 20 }, (_, i) => ({
        ...rangas, id: `shop-${i}`, primaryType: 'bakery', types: ['bakery', 'cafe'],
    }));
    const service = harness({ googlePlaces: body => body.includedPrimaryTypes?.includes('bar') ? [rangas] : shops });
    const result = await service.discoverMapBars(45.4697293, 6.9075940, 2.5);
    assert.equal(result.bars.length, 1);
    assert.equal(result.bars[0].googlePlaceId, 'rangas');
    assert.equal(result.partial, true, 'filtered responses of 20 still signal a capped provider response');
});
test('reuses concurrent and recent requests; bounds the session Google request budget', async () => {
    const service = harness();
    await Promise.all([service.searchGoogleVenues('Local 1', 41, 2), service.searchGoogleVenues('Local 1', 41, 2)]);
    await service.searchGoogleVenues('Local 1', 41, 2);
    assert.equal(service.calls.length, 1);
    for (let i = 2; i <= 60; i++) await service.searchGoogleVenues(`Local ${i}`, 41, 2);
    await assert.rejects(service.searchGoogleVenues('Local 61', 41, 2), /PLACES_SESSION_LIMIT/);
    assert.equal(service.calls.length, 60);
});

test('keeps distinct neighboring bars, merges names only nearby and respects provider identity', () => {
    const { isSameVenue, mergeDiscoveredBars } = harness();
    const venue = { id: 'osm_node_1', name: 'Bar Veí', lat: 41, lon: 2 };
    const registered = { id: 'registered', name: 'Un altre bar', latitude: 41, longitude: 2 };
    assert.equal(isSameVenue(venue, registered), false);
    assert.equal(isSameVenue(venue, { ...registered, name: 'Bar Vei' }), true);
    assert.equal(isSameVenue(venue, { ...registered, name: 'Bar Vei', latitude: 42 }), false);
    assert.equal(mergeDiscoveredBars([venue], [{ ...venue, id: 'osm_way_1', name: 'Una altra cafeteria' }]).length, 2);
    assert.equal(mergeDiscoveredBars([venue], [{ ...venue, id: 'google_fixture', googlePlaceId: 'fixture' }]).length, 1);
});

test('Avril’s and Avril’s Café become one pin with Google details and both source credits', async () => {
    const osm = { id: 'osm_node_avril', name: "Avril's", lat: 41.388, lon: 2.154,
        source: 'openstreetmap', tags: { 'addr:housenumber': '137', 'addr:street': 'Rocafort' }, amenities: ['wifi'] };
    const google = { id: 'avril-place', displayName: { text: 'Avril’s Café' },
        location: { latitude: 41.38803, longitude: 2.15402 }, formattedAddress: 'Carrer de Rocafort, 137, Barcelona',
        types: ['cafe'], attributions: [{ provider: 'Provider', providerUri: 'https://example.test/credit' }] };
    const result = await harness({ osmBars: [osm], googlePlaces: [google] }).discoverMapBars(41.388, 2.154, 1);
    assert.equal(result.bars.length, 1);
    const venue = result.bars[0];
    assert.equal(venue.id, osm.id, 'keep the first marker identity stable while enriching it');
    assert.equal(venue.name, 'Avril’s Café');
    assert.equal(venue.googlePlaceId, google.id);
    assert.equal(venue.formattedAddress, google.formattedAddress);
    assert.equal(venue.tags['addr:street'], 'Rocafort');
    assert(venue.amenities.includes('wifi'));
    assert.deepEqual([...venue.sources].sort(), ['google', 'openstreetmap']);
    assert.equal(venue.attributions.length, 1);
    assert.equal(osm.googlePlaceId, undefined, 'never mutate provider input');
});

test('repeated or reversed scans retain Google metadata, OSM tags and every attribution', () => {
    const { mergeDiscoveredBars } = harness();
    const osm = { id: 'osm_avril', name: "Avril's", lat: 41, lon: 2, source: 'openstreetmap',
        tags: { wheelchair: 'yes' }, amenities: ['wheelchair_accessible'],
        attributions: [{ name: 'OSM provider', uri: 'https://example.test/osm' }] };
    const google = { id: 'google_avril', googlePlaceId: 'avril', name: "Avril's Café", lat: 41, lon: 2,
        source: 'google', formattedAddress: 'Rocafort, 137', tags: {}, amenities: ['food_served'],
        attributions: [{ name: 'Google provider', uri: 'https://example.test/google' }] };
    for (const [first, second] of [[osm, google], [google, osm]]) {
        const merged = mergeDiscoveredBars([first], [second]);
        const repeated = mergeDiscoveredBars(merged, [first, second]);
        assert.equal(repeated.length, 1);
        assert.equal(repeated[0].id, first.id);
        assert.equal(repeated[0].name, google.name);
        assert.equal(repeated[0].source, 'google');
        assert.equal(repeated[0].googlePlaceId, 'avril');
        assert.equal(repeated[0].tags.wheelchair, 'yes');
        assert.equal(repeated[0].amenities.length, 2);
        assert.equal(repeated[0].attributions.length, 2);
        assert.deepEqual([...repeated[0].sources].sort(), ['google', 'openstreetmap']);
    }
    assert.equal(mergeDiscoveredBars([osm, google], []).length, 1, 'clean up duplicates already present in session state');
});

test('descriptor matching is bounded and does not collapse nearby distinct identities or addresses', () => {
    const { isSameVenue, venueDistanceMeters } = harness();
    const venue = { id: 'osm_avril', name: "Avril's", lat: 41, lon: 2, tags: {} };
    const existing = { id: 'registered', name: "Avril's Cafè", latitude: 41, longitude: 2 };
    assert(isSameVenue(venue, existing));
    assert(isSameVenue({ ...venue, name: "Bar Avril's" }, existing));
    assert(!isSameVenue({ ...venue, name: 'Un altre cafè' }, existing));
    assert(!isSameVenue({ ...venue, name: 'Bar' }, { ...existing, name: 'Café' }));
    assert(!isSameVenue({ ...venue, tags: { 'addr:housenumber': '139' } }, { ...existing, address: 'Rocafort, 137' }));
    assert(!isSameVenue({ ...venue, googlePlaceId: 'first' }, { ...existing, googlePlaceId: 'second' }));
    assert(isSameVenue({ ...venue, googlePlaceId: 'same' }, { ...existing, googlePlaceId: 'same', latitude: 42 }));
    for (const [distance, expected] of [[34, true], [36, false]]) {
        const latitude = 41 + distance / 111194.9266;
        assert(Math.abs(venueDistanceMeters(41, 2, latitude, 2) - distance) < 0.01);
        assert.equal(isSameVenue(venue, { ...existing, latitude }), expected);
    }
    assert(!isSameVenue(venue, { ...existing, name: venue.name, latitude: 41.001 }));
    assert(isSameVenue(venue, { ...existing, name: venue.name, latitude: 41.001 }, 250), 'retain the existing detail-lookup range for exact names');
    assert(!isSameVenue(venue, { ...existing, latitude: 41.001 }, 250), 'a wider exact-name lookup must not widen descriptor-only matching');
});

test('does not turn a locality or an invalid location into a bar', async () => {
    const service = harness({ googlePlaces: [
        { id: 'city', displayName: { text: 'Terrassa' }, types: ['locality'], location: { latitude: 41, longitude: 2 } },
        { id: 'invalid', displayName: { text: 'Invalid' }, types: ['bar'], location: { latitude: 91, longitude: 2 } },
    ] });
    assert.equal((await service.searchGoogleVenues('Terrassa', 41, 2)).length, 0);
});

test('a verified city suffix merges repeated scans but not branches, unknown suffixes or conflicting numbers', () => {
    const { mergeDiscoveredBars } = harness();
    const osm = { id: 'osm_1', name: 'Manteca', lat: 41.38, lon: 2.14, tags: {} };
    const google = { id: 'google_1', googlePlaceId: '1', name: 'Manteca Barcelona', lat: 41.3801, lon: 2.14,
        formattedAddress: 'Carrer del Consell de Cent, 90, Eixample, 08015 Barcelona, Espanya' };
    for (const [first, second] of [[osm, google], [google, osm]]) {
        const merged = mergeDiscoveredBars([first], [second]);
        assert.equal(merged.length, 1);
        assert.equal(merged[0].id, first.id);
        assert.equal(merged[0].formattedAddress, google.formattedAddress);
        assert.equal(mergeDiscoveredBars(merged, [osm, google]).length, 1);
    }
    for (const variant of [{ name: 'Manteca Centre' }, { lat: 41.381 }, { tags: { 'addr:housenumber': '92' } },
        { formattedAddress: 'Carrer del Consell de Cent, 90', name: 'Manteca Nord' }]) {
        assert.equal(mergeDiscoveredBars([{ ...osm, ...variant }], [google]).length, 2);
    }
    assert.equal(mergeDiscoveredBars([osm], [{ ...google, formattedAddress: undefined }]).length, 2);
});

test('location qualifiers unify nearby cross-provider pins without merging branches or conflicting addresses', () => {
    const { mergeDiscoveredBars } = harness();
    const osm = { id: 'osm_faktoria', name: "Faktoria d’Arts", lat: 41.56, lon: 2.01, tags: {}, source: 'openstreetmap' };
    const google = { id: 'google_faktoria', googlePlaceId: 'faktoria', name: "Faktoria d’Arts (la Rasa)",
        lat: 41.5601, lon: 2.01, formattedAddress: 'La Rasa, 64', source: 'google' };
    const merged = mergeDiscoveredBars([osm], [google]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].id, osm.id);
    assert.equal(merged[0].googlePlaceId, google.googlePlaceId);
    assert.equal(merged[0].formattedAddress, google.formattedAddress);
    assert.equal(mergeDiscoveredBars(merged, [osm, google]).length, 1);
    for (const other of [
        { ...osm, lat: 41.561 },
        { ...osm, tags: { 'addr:housenumber': '66' } },
        { ...osm, name: "Faktoria d’Arts (Centre)" },
        { ...osm, googlePlaceId: 'different-branch' },
        { ...osm, name: "Faktoria d’Arts Teatre" },
    ]) assert.equal(mergeDiscoveredBars([other], [google]).length, 2);
});

test('primary business category excludes bakeries and shops even with secondary cafe types, retaining real venue types', async () => {
    const make = (id, primaryType, types) => ({
        id, primaryType, types, displayName: { text: id }, location: { latitude: 41.56, longitude: 2.01 },
    });
    const service = harness({ googlePlaces: [
        make('Turris Terrassa', 'bakery', ['bakery', 'cafe', 'restaurant']),
        make('Shop with cafe', 'book_store', ['book_store', 'cafe']),
        make('Legacy bakery', undefined, ['bakery', 'cafe']),
        make('Legacy shop', undefined, ['cafe', 'grocery_store']),
        make('Cafe', 'cafe', ['cafe']),
        make('Pizzeria', 'pizza_restaurant', ['restaurant']),
        make('Legacy pub', undefined, ['pub']),
    ] });
    const result = await service.discoverMapBars(41.56, 2.01, 1);
    assert.deepEqual(Array.from(result.bars, bar => [bar.name, bar.type]), [
        ['Cafe', 'cafe'], ['Pizzeria', 'pizza_restaurant'], ['Legacy pub', 'pub'],
    ]);
    assert(service.calls.every(call => call.options.headers['X-Goog-FieldMask'].includes('places.primaryType')));
    const named = await service.searchGoogleVenues('Turris Terrassa', 41.56, 2.01);
    assert(!named.some(bar => bar.name.includes('Turris')));
});
