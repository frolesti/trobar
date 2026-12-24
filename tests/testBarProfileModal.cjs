const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const brand = require('../app/src/theme/brandColors.json');

const theme = {
    background: brand.background, onBackground: '#FFFFFF', onBackgroundMuted: '#F0CDD9',
    borderOnBackground: 'rgba(255,255,255,0.3)', matchday: '#F4D35E',
    fontRegular: 'Barlow', fontBold: 'BarlowSemiBold', fontSport: 'BarlowCondensed',
    paper: '#F5F7FA', paperAlt: '#EAF0F5', card: '#FFFFFF', granaSoft: '#F0D8E2',
    ink: '#202631', inkMuted: '#606875', hairline: '#DDE0E5',
};
const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];
const text = node => Array.isArray(node) ? node.map(text).join('') : node?.props ? (node.props.message || '') + text(node.props.children) : typeof node === 'string' ? node : '';

function render({ blocked = [], owner = false, editing = false, reviewForm = false, width = 390, height = 844, authenticated = true, reviewError = null, reviewLoading = false, subscribed = false, embedded = false, showGoogleRating = false, fullMatchIds = [] } = {}) {
    let state = 0;
    const values = {
        0: true,
        1: [{ id: 'review', userId: 'other', userName: 'Anna', rating: 4, comment: 'Bon ambient', createdAt: new Date('2026-10-27') }],
        2: { averageRating: 4, totalReviews: 1 },
        4: reviewForm,
        5: 4,
        8: editing,
        9: new Set(['wifi']),
        11: subscribed,
        13: reviewLoading,
        14: reviewError,
        15: { target: `true:premium:false:${authenticated ? owner ? 'owner' : 'visitor' : undefined}`, ids: blocked },
    };
    const calls = [];
    const hooks = {
        ...React, useEffect() {}, useCallback: callback => callback, useRef: value => ({ current: value }),
        useState: initial => [state in values ? values[state++] : (state++, initial), () => {}],
    };
    const native = Object.fromEntries(['View', 'TouchableOpacity', 'Image', 'ScrollView', 'Modal', 'TextInput'].map(name => [name, name]));
    Object.assign(native, {
        Platform: { OS: 'web', select: options => options.web },
        useWindowDimensions: () => ({ height, width }),
        Animated: { View: 'AnimatedView', Value: class {} },
    });
    const amenity = { key: 'wifi', label: 'WiFi', icon: 'wifi', category: 'serveis' };
    const module = { exports: {} };
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(require.resolve('../app/src/components/BarProfileModal.tsx'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
    }).outputText, {
        module, exports: module.exports, console,
        require(name) {
            if (name === 'react') return hooks;
            if (name.endsWith('AppAction')) return { __esModule: true, default: 'TouchableOpacity' };
            if (name.endsWith('AppInput')) return { __esModule: true, default: 'TextInput' };
            if (name === 'react-native') return native;
            if (name === 'react-native-safe-area-context') return { useSafeAreaInsets: () => ({ top: 0, bottom: 34 }) };
            if (name.endsWith('AppText')) return { __esModule: true, default: 'Text' };
            if (name.endsWith('AppIcon')) return { __esModule: true, default: 'AppIcon' };
            if (name.includes('editorialTheme')) return { EDITORIAL: theme };
            if (name.includes('sketchTheme')) return { sketchShadow: () => ({}) };
            if (name.includes('AuthContext')) return { useAuth: () => ({ user: authenticated ? { id: owner ? 'owner' : 'visitor' } : null }) };
            if (name.includes('placesService')) return { isOpenNow: () => true };
            if (name.includes('amenities')) return { AMENITY_OPTIONS: [amenity], AMENITY_MAP: new Map([['wifi', amenity]]), AMENITY_CATEGORIES: [{ key: 'serveis', label: 'Serveis' }] };
            if (name.endsWith('MatchCard')) return { __esModule: true, default: 'MatchCard' };
            if (name.endsWith('GoogleRatingSection')) return { __esModule: true, default: 'GoogleRatingSection' };
            if (name.endsWith('UserNotice')) return { __esModule: true, default: 'UserNotice' };
            if (name.endsWith('VenuePhotoGallery')) return { __esModule: true, default: 'VenuePhotoGallery' };
            if (name.endsWith('BarReservationAction')) return { __esModule: true, default: 'BarReservationAction' };
            if (name.endsWith('BarCommunityVotes')) return { __esModule: true, default: 'BarCommunityVotes' };
            if (name.includes('premiumDemoReviewService') || name.includes('reviewModerationService')) return {};
            if (name.endsWith('ReviewActions') || name.endsWith('DecisionButton')) return { __esModule: true, default: name.slice(2) };
            if (name.includes('premiumDemoProfiles')) return {
                enrichPremiumDemoBar: bar => bar, isPremiumDemoBar: () => false,
                getPremiumDemoReviews: () => null, getPremiumDemoReviewStats: () => null, getPremiumDemoHours: () => null,
                getPremiumDemoBroadcastMatches: () => null, isZuritoDevelopmentPreview: () => false,
            };
            if (name.includes('reviewService') || name.includes('barOwnerService') || name.includes('barService') || name.includes('AlertBanner')) return {};
            throw new Error(`Unexpected dependency: ${name}`);
        },
    });
    const tree = module.exports.default({
        visible: true, embedded, bar: {
            id: 'premium', tier: 'premium', ownerId: 'owner', name: 'Bar del barri', address: 'Carrer Major',
            showGoogleRating,
            amenities: ['wifi'], gallery: ['owner-photo'], description: 'Un bar de barri', promotionalText: 'Promo',
            socialMedia: { instagram: 'bar-del-barri' }, broadcastingMatches: ['match'],
            reservationUrl: 'https://bar.example/reservar', fullMatchIds,
        },
        placeDetails: {
            photoUrls: ['public-photo'], phoneNumber: '123456789', websiteUri: 'https://example.test',
            currentOpeningHours: { openNow: true, weekdayDescriptions: ['Dilluns: 10-22'] },
        },
        allMatches: [{ id: 'match' }],
        matchId: 'selected',
        onClose: () => calls.push('close'), onNavigate: () => calls.push('navigate'),
        onRequestLogin: () => calls.push('login'),
    });
    return { tree, calls };
}

test('blocked reviews disappear without hiding the unblock entry; guests cannot report', () => {
    const blocked = render({ blocked: ['other'] }).tree;
    assert(!text(blocked).includes('Bon ambient'));
    assert(nodes(blocked).some(n => n.props.label === 'Autors bloquejats (1)'));
    assert(!nodes(blocked).some(n => n.type === 'ReviewActions'));
    assert(nodes(render().tree).some(n => n.type === 'ReviewActions'));
    assert(!nodes(render({ authenticated: false }).tree).some(n => n.type === 'ReviewActions'));
});

test('signed-in profiles show voting even without a report callback and preserve owner identity', () => {
    for (const owner of [false, true]) {
        const { tree } = render({ authenticated: true, owner });
        const votes = nodes(tree).filter(node => node.type === 'BarCommunityVotes');
        assert.equal(votes.length, 1);
        assert.equal(votes[0].props.barId, 'premium');
        assert.equal(votes[0].props.ownerId, 'owner');
        assert.equal(votes[0].props.onReportProblem, undefined);
    }
});

test('profile bookings preserve selected-match context and individual broadcast capacity', () => {
    const { tree } = render({ fullMatchIds: ['selected'] });
    const actions = nodes(tree).filter(node => node.type === 'BarReservationAction');
    assert.deepEqual(actions.map(action => action.props.matchId), ['match', 'selected']);
    assert(actions.every(action => action.props.bar.reservationUrl === 'https://bar.example/reservar'));
    assert(actions.every(action => action.props.bar.fullMatchIds.includes('selected')));
});

test('premium close target stays inside the sheet with an inset and clears the gallery', () => {
    for (const embedded of [false, true]) {
        const { tree, calls } = render({ embedded });
        const close = nodes(tree).find(node => node.props.accessibilityLabel === 'Tanca les dades del bar');
        assert(close);
        assert.equal(close.props.style.backgroundColor, undefined);
        const contentTop = embedded ? 28 : 0;
        assert.equal(contentTop + close.props.style.top, 8);
        assert.equal(close.props.style.right, 8);
        assert.equal(close.props.style.width, 44);
        assert.equal(close.props.style.height, 44);
        const galleryFrame = nodes(tree).find(node => nodes(node.props.children).some(child => child.type === 'VenuePhotoGallery') && node.props.style?.marginBottom === 14);
        const galleryTop = contentTop + (embedded ? 0 : 56) + galleryFrame.props.style.marginTop;
        assert(galleryTop >= contentTop + close.props.style.top + close.props.style.height + 4);
        close.props.onPress();
        assert.deepEqual(calls, ['close']);
    }
});

test('expanded premium profile uses grana surfaces, readable content and gold trim', () => {
    for (const options of [{}, { owner: true, editing: true }, { reviewForm: true }]) {
        const { tree } = render(options);
        const all = nodes(tree);
        const panel = all.find(node => node.props.testID === 'premium-bar-panel');
        assert.equal(panel.props.style.backgroundColor, brand.background);
        assert.equal(panel.props.style.borderTopColor, theme.matchday);
        const backgrounds = new Set([
            brand.background, '#FFFFFF', theme.matchday, theme.borderOnBackground,
            'rgba(255,255,255,0.06)', 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0.16)', 'rgba(0,0,0,0.5)',
        ]);
        for (const node of all) {
            for (const style of [node.props.style].flat(Infinity).filter(Boolean)) {
                if (style.backgroundColor) assert(backgrounds.has(style.backgroundColor), `unexpected light surface: ${style.backgroundColor}`);
                if (style.color) assert([brand.background, '#FFFFFF', theme.onBackgroundMuted, theme.matchday].includes(style.color), `low-contrast text: ${style.color}`);
                if (style.backgroundColor === '#FFFFFF') {
                    assert.equal(node.type, 'TouchableOpacity', 'only primary buttons may use solid white surfaces');
                    for (const label of nodes(node).filter(child => child.type === 'Text')) {
                        assert.equal(label.props.style.color, brand.background, 'white buttons need dark text');
                    }
                }
            }
        }
        const name = all.find(node => node.type === 'Text' && text(node) === 'Bar del barri');
        assert.equal(name.props.style.color, '#FFFFFF');
        for (const detail of ['Carrer Major', 'Un bar de barri', 'Promo', 'Com arribar-hi']) assert(text(tree).includes(detail));
        assert(all.some(node => node.type === 'MatchCard'));
        const input = all.find(node => node.type === 'TextInput');
        if (input) {
            assert.equal(input.props.style.backgroundColor, brand.background);
            assert.equal(input.props.style.color, '#FFFFFF');
            assert.equal(input.props.placeholderTextColor, theme.onBackgroundMuted);
        }
    }
});

test('text actions have no decorative icons and essential controls still work', () => {
    const { tree, calls } = render({ reviewForm: true });
    const all = nodes(tree);
    const actions = all.filter(node => node.type === 'TouchableOpacity');
    const navigate = actions.find(node => node.props.accessibilityLabel === 'Com arribar a Bar del barri');
    assert(!nodes(navigate.props.children).some(node => node.type === 'AppIcon'));
    assert.equal(nodes(navigate).find(node => node.type === 'Text').props.style.color, brand.background);
    navigate.props.onPress();
    const close = actions.find(node => node.props.accessibilityLabel === 'Tanca les dades del bar');
    assert(nodes(close).some(node => node.type === 'AppIcon' && node.props.name === 'x'));
    close.props.onPress();
    assert.deepEqual(calls, ['navigate', 'close']);
    for (const action of actions.filter(node => ['Segueix', 'Deixa de seguir', 'Publica', 'Cancel·la', 'Escriu', 'Desa'].includes(text(node)))) {
        assert(!nodes(action.props.children).some(node => node.type === 'AppIcon'), text(action));
    }
    assert.equal(actions.filter(node => node.props.accessibilityRole === 'radio').length, 5);
    const social = actions.find(node => node.props.accessibilityLabel === 'Obre instagram');
    assert(nodes(social).some(node => node.type === 'AppIcon' && node.props.name === 'instagram'));
    const owner = nodes(render({ owner: true, editing: true }).tree);
    const amenity = owner.find(node => node.props.accessibilityRole === 'checkbox');
    assert.equal(amenity.props.accessibilityState.checked, true);
    assert(!nodes(amenity).some(node => node.type === 'AppIcon'));
});

test('panel and gallery fit the current viewport instead of module-load dimensions', () => {
    for (const [width, height] of [[320, 600], [390, 844], [844, 390]]) {
        const all = nodes(render({ width, height }).tree);
        const panel = all.find(node => node.props.testID === 'premium-bar-panel');
        assert.equal(panel.props.style.height, height * 0.92);
        const gallery = all.find(node => node.type === 'VenuePhotoGallery');
        assert.deepEqual(Array.from(gallery.props.photos), ['owner-photo', 'public-photo']);
        assert.equal(gallery.props.height, 164);
        assert.equal(gallery.props.photoWidth, Math.min(280, width * 0.74));
    }
});

test('following stays secondary, readable and distinguishes the subscribed state', () => {
    for (const subscribed of [false, true]) {
        const follow = nodes(render({ subscribed }).tree).find(node => /^Segueix |^Deixa de seguir /.test(node.props.accessibilityLabel || ''));
        assert.equal(follow.props.accessibilityRole, 'button');
        assert(follow.props.style.minHeight >= 44);
        assert.equal(follow.props.style.backgroundColor, subscribed ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.08)');
        assert.equal(follow.props.accessibilityState.selected, subscribed);
        assert.equal(follow.props.style.borderWidth, 1);
        const label = nodes(follow).find(node => node.type === 'Text');
        assert.equal(label.props.style.fontFamily, theme.fontBold);
        assert.equal(label.props.style.color, '#FFFFFF');
    }
});

test('broadcast cards stretch to the same carousel row height without clipping variable match metadata', () => {
    for (const width of [320, 390, 430]) {
        const all = nodes(render({ width }).tree);
        const broadcasts = all.find(node => node.props.testID === 'premium-broadcasts');
        const carousel = nodes(broadcasts).find(node => node.type === 'ScrollView');
        assert.equal(carousel.props.contentContainerStyle.alignItems, 'stretch');
        const cards = nodes(carousel).filter(node => node.type === 'MatchCard');
        assert(cards.length > 0);
        for (const card of cards) {
            assert.equal(card.props.style.flex, 1, 'the colored card itself must fill its stretched wrapper');
            assert.equal(card.props.style.height, undefined, 'allow the tallest date, phase or team name to determine the row height');
        }
    }
});

test('profile summary, rating selector and individual reviews all use solid stars with rated and unrated colors', () => {
    const all = nodes(render({ reviewForm: true }).tree);
    const stars = all.filter(node => node.type === 'AppIcon' && /^star/.test(node.props.name));
    assert.equal(stars.length, 15);
    assert(stars.every(star => star.props.name === 'star-filled'));
    for (const size of [12, 16, 28]) {
        const group = stars.filter(star => star.props.size === size);
        assert.equal(group.length, 5);
        assert(group.some(star => star.props.color === theme.matchday));
        assert(group.some(star => star.props.color === theme.borderOnBackground));
    }
});

test('Google and troBar sources stay separate and authentication/review errors are explicit', () => {
    const guest = render({ authenticated: false });
    const signIn = nodes(guest.tree).find(node => node.type === 'TouchableOpacity' && text(node) === 'Inicia sessió per escriure una ressenya');
    signIn.props.onPress();
    assert.deepEqual(guest.calls, ['login']);
    assert(nodes(guest.tree).some(node => node.type === 'GoogleRatingSection' && node.props.enabled === false));
    assert(nodes(render({ showGoogleRating: true }).tree).some(node => node.type === 'GoogleRatingSection' && node.props.enabled === true));
    assert(text(guest.tree).includes('Ressenyes de troBar'));
    const signedIn = nodes(render().tree);
    assert(signedIn.some(node => node.props.accessibilityLabel === 'Escriu una ressenya a troBar'));
    const owner = render({ owner: true });
    assert(text(owner.tree).includes('No pots ressenyar el teu propi bar'));
    assert(!nodes(owner.tree).some(node => node.props.accessibilityLabel === 'Escriu una ressenya a troBar'));
    const failed = render({ reviewError: 'Permission denied' });
    assert(text(failed.tree).includes('Permission denied'));
    assert(text(failed.tree).includes('Torna a carregar les ressenyes de troBar'));
    assert(!text(failed.tree).includes('Encara no hi ha ressenyes'));
    assert(!nodes(render({ embedded: true }).tree).some(node => node.type === 'Modal'), 'the draggable sheet embeds the profile rather than opening another modal');
});
