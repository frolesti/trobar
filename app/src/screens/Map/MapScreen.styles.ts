import { StyleSheet, Platform } from 'react-native';
import { SKETCH_THEME } from '../../theme/sketchTheme';
import { EDITORIAL } from '../../theme/editorialTheme';

// Nota: MapScreen usava una definició local de SKETCHY_COLORS que coincideix amb SKETCH_THEME.colors
// Canviem a l'estàndard SKETCH_THEME.colors

export default StyleSheet.create({
    container: { flex: 1, backgroundColor: SKETCH_THEME.colors.bg, ...Platform.select({ web: { overflow: 'hidden' as const, height: '100vh', maxHeight: '100vh' } as any }) },
    mapContainer: { flex: 1, width: '100%', zIndex: 0, ...Platform.select({ web: { overflow: 'hidden' as const } }) },
    map: StyleSheet.absoluteFill,
    filterChipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
    filterChip: {
        flexDirection: 'row', alignItems: 'center', flexGrow: 1, flexBasis: '45%', minWidth: 130,
        minHeight: 48, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8, gap: 8,
        backgroundColor: EDITORIAL.brandCream, borderWidth: 2, borderColor: EDITORIAL.granaDeep,
    },
    filterChipActive: { backgroundColor: EDITORIAL.granaDeep, borderColor: EDITORIAL.granaDeep },
    filterHint: { fontSize: 14, lineHeight: 20, color: EDITORIAL.inkMuted, paddingTop: 16, fontFamily: EDITORIAL.fontRegular },
    filterResults: {
        minHeight: 48, marginHorizontal: 16, marginTop: 16, marginBottom: 16, paddingHorizontal: 16, borderRadius: 8,
        backgroundColor: EDITORIAL.granaDeep, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: SKETCH_THEME.colors.primary },
    
    // Barra superior i capçalera
    topBarContainer: {
        position: 'absolute', top: 16, left: 16, right: 16,
        marginHorizontal: 'auto', zIndex: 10, maxWidth: 600,
    },
    desktopSidebar: {
        width: 400, backgroundColor: EDITORIAL.paper, height: '100%', zIndex: 20,
        // @ts-ignore
        boxShadow: '4px 0px 0px rgba(15,27,45,0.05)', borderRightWidth: 1, borderRightColor: EDITORIAL.hairline,
        display: 'flex', flexDirection: 'column'
    },
    desktopSidebarContent: { padding: 16, backgroundColor: EDITORIAL.paper, zIndex: 2 },
    
    scanButton: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
    searchBar: {
        flexDirection: 'row',
        backgroundColor: EDITORIAL.brandCream,
        borderRadius: 8,
        minHeight: 56,
        paddingVertical: 4,
        paddingHorizontal: 12,
        alignItems: 'center',
        borderWidth: 2,
        borderColor: EDITORIAL.granaDeep,
        ...Platform.select({ web: { boxShadow: '0 2px 10px rgba(15,27,45,0.06)' } })
    },
    searchIconPlaceholder: { width: 12, height: 12, backgroundColor: EDITORIAL.ink, marginRight: 10, borderRadius: 6 },
    searchInput: { flex: 1, minWidth: 0, minHeight: 48, fontSize: 16, color: EDITORIAL.ink, fontFamily: EDITORIAL.fontRegular },
    avatarButton: {
        width: 48, height: 48, borderRadius: 24, marginLeft: 16,
        backgroundColor: EDITORIAL.brandCream,
        justifyContent: 'center', alignItems: 'center',
        borderWidth: 2, borderColor: EDITORIAL.granaDeep,
        ...Platform.select({ web: { boxShadow: '0 2px 10px rgba(15,27,45,0.06)', cursor: 'pointer' } })
    },
    headerIconButton: {
        width: 48, height: 48, borderRadius: 24, marginLeft: 16,
        backgroundColor: EDITORIAL.brandCream,
        justifyContent: 'center', alignItems: 'center',
        borderWidth: 2, borderColor: EDITORIAL.granaDeep,
        ...Platform.select({ web: { boxShadow: '0 2px 10px rgba(15,27,45,0.06)', cursor: 'pointer' } })
    },

    // Marcadors 3D amb PNG transparent (3dicons.co, CC0)
    markerContainer: { alignItems: 'center', overflow: 'visible' as const, ...Platform.select({ web: { cursor: 'pointer' } }) },
    markerPin3d: { width: 52, height: 52 },
    markerPinSelected3d: { width: 64, height: 64, transform: [{ scale: 1.06 }] },
    markerPinScanned: { width: 44, height: 44 },
    // Legat (no utilitzat)
    markerBubble: {
        backgroundColor: SKETCH_THEME.colors.bg, padding: 5, borderRadius: 8, borderWidth: 2, borderColor: SKETCH_THEME.colors.primary,
        ...Platform.select({ web: { boxShadow: '2px 2px 0px rgba(0,0,0,0.2)' } })
    },
    markerBubbleSelected: { backgroundColor: SKETCH_THEME.colors.primary, borderColor: SKETCH_THEME.colors.text, transform: [{ scale: 1.1 }], zIndex: 999 },
    markerText: { fontSize: 16, color: SKETCH_THEME.colors.text, fontFamily: EDITORIAL.fontRegular },
    markerArrow: {
        width: 0, height: 0, backgroundColor: 'transparent', borderStyle: 'solid',
        borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 8,
        borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: SKETCH_THEME.colors.primary, marginTop: -2
    },

    // Bottom sheet (paper)
    bottomSheet: {
        position: 'absolute', bottom: 0, left: 0, right: 0,
        backgroundColor: EDITORIAL.paper,
        borderTopLeftRadius: 16, borderTopRightRadius: 16,
        padding: 20, paddingBottom: 30,
        borderTopWidth: 1, borderLeftWidth: 1, borderRightWidth: 1,
        borderColor: 'rgba(15,27,45,0.12)',
        ...Platform.select({ web: { boxShadow: '0 -6px 18px rgba(15,27,45,0.06)' } }),
        zIndex: 20, minHeight: 120, maxWidth: 600, marginHorizontal: 'auto', alignSelf: 'center', width: '100%'
    },
    bottomSheetGrabArea: {
        width: '100%',
        paddingVertical: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: -8,
        ...Platform.select({ web: { cursor: 'grab' } as any })
    },
    bottomSheetHandle: {
        width: 48, height: 4, backgroundColor: 'rgba(15,27,45,0.22)', borderRadius: 2, alignSelf: 'center',
    },
    bottomSheetTitle: { fontSize: 17, color: '#0F1B2D', fontFamily: EDITORIAL.fontBold },

    // Botó flotant (Fab)
    fabGps: {
        position: 'absolute', right: 16, width: 48, height: 48, borderRadius: 24,
        backgroundColor: EDITORIAL.brandCream,
        borderWidth: 2, borderColor: EDITORIAL.granaDeep,
        justifyContent: 'center', alignItems: 'center', zIndex: 15,
        shadowColor: '#0F1B2D', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 4, elevation: 3,
        ...Platform.select({ web: { boxShadow: '0 2px 6px rgba(15,27,45,0.12)', cursor: 'pointer' } })
    },
    fabSettings: {
        position: 'absolute', right: 16, bottom: 190, width: 48, height: 48, borderRadius: 24,
        backgroundColor: EDITORIAL.brandCream, borderWidth: 2, borderColor: EDITORIAL.granaDeep,
        justifyContent: 'center', alignItems: 'center', zIndex: 15,
        ...Platform.select({ web: { boxShadow: '3px 3px 0px rgba(0,0,0,0.1)', cursor: 'pointer' } })
    },

    // Estils web
    radiusContainer: {
        backgroundColor: 'transparent', padding: 0, marginTop: 4
    },
    radiusLabel: { fontSize: 14, fontWeight: 'bold', color: SKETCH_THEME.colors.text, marginBottom: 0, fontFamily: EDITORIAL.fontBold },
    
    webProfileFilter: {
        backgroundColor: 'transparent', padding: 8, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        borderWidth: 2, borderColor: SKETCH_THEME.colors.text, borderStyle: 'dashed', marginTop: 8,
        ...Platform.select({ web: { cursor: 'pointer' } })
    },
    webProfileFilterLabel: { fontSize: 14, color: SKETCH_THEME.colors.text, fontWeight: 'bold', fontFamily: EDITORIAL.fontBold },
    webProfileFilterValue: { fontSize: 14, color: SKETCH_THEME.colors.primary, fontWeight:'bold', fontFamily: EDITORIAL.fontBold },
    webGuestFilterButton: {
        backgroundColor: EDITORIAL.grana, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start',
        borderWidth: 2, borderColor: EDITORIAL.grana,
        ...Platform.select({ web: { boxShadow: '2px 2px 0px rgba(0,0,0,0.1)', cursor: 'pointer' } })
    },
    webGuestFilterPanel: {
        backgroundColor: EDITORIAL.paper, padding: 16, borderRadius: 12, borderWidth: 1, borderColor: EDITORIAL.hairlineStrong,
        ...Platform.select({ web: { boxShadow: '4px 4px 0px rgba(0,0,0,0.05)' } })
    },
    webSelectContainer: { 
        backgroundColor: EDITORIAL.paper,
        borderRadius: 10, 
        borderWidth: 2,
        borderColor: EDITORIAL.hairlineStrong,
        height: 48, 
        justifyContent: 'center', 
        paddingHorizontal: 12, 
        marginBottom: 8,
        ...Platform.select({ web: { boxShadow: '3px 3px 0px rgba(0,0,0,0.1)' } })
    },

    // Superposició de cerca i configuració
    settingsOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(32,38,49,0.32)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
        zIndex: 999,
    },
    settingsCard: {
        width: '100%',
        maxWidth: 520,
        backgroundColor: EDITORIAL.paper,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: EDITORIAL.hairlineStrong,
        padding: 16,
        ...Platform.select({ web: { boxShadow: '6px 6px 0px rgba(0,0,0,0.08)' } }),
    },
    settingsHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    settingsTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: SKETCH_THEME.colors.text,
        fontFamily: EDITORIAL.fontBold,
    },
    settingsHint: {
        fontSize: 14,
        lineHeight: 20,
        color: EDITORIAL.inkMuted,
        marginBottom: 12,
        fontFamily: EDITORIAL.fontRegular,
    },
    settingsLabel: {
        fontSize: 14,
        fontWeight: 'bold',
        color: SKETCH_THEME.colors.text,
        marginTop: 12,
        marginBottom: 8,
        fontFamily: EDITORIAL.fontBold,
    },
    settingsActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        marginTop: 20,
        gap: 10,
        flexWrap: 'wrap',
    },
    settingsActionSecondary: {
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: EDITORIAL.hairlineStrong,
        backgroundColor: 'transparent',
        ...Platform.select({ web: { cursor: 'pointer' } })
    },
    settingsActionSecondaryText: {
        fontFamily: EDITORIAL.fontBold,
        fontWeight: 'bold',
        color: SKETCH_THEME.colors.text,
    },
    settingsActionPrimary: {
        paddingVertical: 10,
        paddingHorizontal: 20,
        borderRadius: 12,
        backgroundColor: EDITORIAL.grana,
        borderWidth: 2,
        borderColor: EDITORIAL.grana,
        ...Platform.select({ web: { boxShadow: '3px 3px 0px rgba(0,0,0,0.1)', cursor: 'pointer' } }),
    },
    settingsActionPrimaryText: {
        fontFamily: EDITORIAL.fontBold,
        fontWeight: 'bold',
        color: '#fff',
    },


    // Detall
    detailContainer: { flex: 1 },
    detailHeader: { flexDirection: 'row', marginBottom: 16 },
    barImage: { width: 80, height: 80, borderRadius: 8, marginRight: 12, backgroundColor: '#eee', borderWidth: 2, borderColor: SKETCH_THEME.colors.text },
    headerInfo: { flex: 1, justifyContent: 'space-around' },
    barName: { fontSize: 20, fontWeight: 'bold', color: SKETCH_THEME.colors.text, fontFamily: EDITORIAL.fontBold },
    ratingContainer: { flexDirection: 'row', alignItems: 'center' },
    ratingText: { fontWeight: 'bold', marginRight: 8, color: SKETCH_THEME.colors.text, fontFamily: EDITORIAL.fontBold },
    statusTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, fontSize: 14, overflow: 'hidden', fontFamily: EDITORIAL.fontRegular, borderWidth: 1, borderColor: EDITORIAL.hairlineStrong },
    open: { backgroundColor: '#E8F5E9', color: '#2E7D32' },
    closed: { backgroundColor: '#FFEBEE', color: '#C62828' },
    matchCard: { 
        backgroundColor: SKETCH_THEME.colors.uiBg, 
        padding: 16, 
        borderRadius: 12, 
        marginBottom: 16, 
        marginTop: 5,
        borderWidth: 2, 
        borderColor: SKETCH_THEME.colors.text,
        ...Platform.select({
            web: { boxShadow: '3px 3px 0px rgba(0,0,0,0.1)' },
            ios: { shadowColor: '#000', shadowOffset: { width: 2, height: 2 }, shadowOpacity: 0.1, shadowRadius: 3 },
            android: { elevation: 2 }
        })
    },
    matchTitle: { fontSize: 14, color: SKETCH_THEME.colors.text, marginBottom: 8, fontFamily: EDITORIAL.fontBold, fontWeight: 'bold' },
    matchTeams: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginBottom: 4 },
    teamText: { fontSize: 18, fontWeight: 'bold', width: '40%', textAlign: 'center', fontFamily: EDITORIAL.fontBold, color: SKETCH_THEME.colors.text },
    vsText: { color: SKETCH_THEME.colors.primary, marginHorizontal: 10, fontFamily: EDITORIAL.fontBold, fontWeight: 'bold' },

    // Bàner del pròxim partit (editorial card)
    nextMatchContainer: {
        backgroundColor: EDITORIAL.paper,
        borderRadius: 4,
        padding: 14,
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(15,27,45,0.14)',
        marginVertical: 10,
        ...Platform.select({ web: { boxShadow: '0 2px 10px rgba(15,27,45,0.05)' } })
    },
    nextMatchTitle: {
        fontSize: 14,
        color: EDITORIAL.granaDeep,
        textTransform: 'uppercase',
        fontFamily: EDITORIAL.fontBold,
        letterSpacing: 2,
        marginBottom: 2
    },
    nextMatchTeams: {
        fontSize: 14,
        fontWeight: 'bold',
        color: SKETCH_THEME.colors.text,
        fontFamily: EDITORIAL.fontBold,
    },
    nextMatchInfo: {
        fontSize: 14,
        color: SKETCH_THEME.colors.text,
        fontStyle: 'italic',
        marginTop: 1
    },
});
