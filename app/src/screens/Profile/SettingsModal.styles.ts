import { Platform, StyleSheet, TextStyle } from 'react-native';
import { EDITORIAL } from '../../theme/editorialTheme';

export default StyleSheet.create({
    /* ── Secció genèrica ── */
    section: {
        marginTop: 20,
        paddingTop: 20,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.16)',
    },
    sectionTitle: {
        fontFamily: EDITORIAL.fontBold,
        color: '#FFFFFF',
        letterSpacing: 0,
        fontSize: 20,
        lineHeight: 28,
        marginBottom: 8,
    },

    /* ── Fila de toggle / selector ── */
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 12,
    },
    selectorRow: { flexDirection: 'row', alignItems: 'center', paddingTop: 12, paddingBottom: 4 },
    rowLast: {},
    rowExpanded: { flexDirection: 'column', alignItems: 'flex-start', gap: 8 },
    rowLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginRight: 12,
    },
    rowTextGroup: {
        flex: 1,
        minWidth: 0,
    },
    rowTitle: {
        fontFamily: EDITORIAL.fontBold,
        fontSize: 16,
        lineHeight: 22,
        color: '#FFFFFF',
    },
    rowSubtitle: {
        fontFamily: EDITORIAL.fontRegular,
        fontSize: 16,
        lineHeight: 24,
        color: '#F0CDD9',
        marginTop: 2,
    },

    /* ── Selector de pastilles (pill) ── */
    pillRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 4,
        marginBottom: 8,
        flexWrap: 'wrap',
    },
    pill: {
        flexDirection: 'row',
        gap: 8,
        maxWidth: '100%',
        flexGrow: 1,
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 8,
        minHeight: 48,
        justifyContent: 'center',
        borderRadius: 4,
        // Chromium can quantize 2 authored CSS px below 2 at fractional zoom.
        borderWidth: Platform.OS === 'web' ? 3 : 2,
        borderColor: EDITORIAL.controlOnBackground,
        backgroundColor: 'transparent',
    },
    reminderRow: { gap: 4 },
    reminderOption: { paddingHorizontal: 4, paddingVertical: 6 },
    pillActive: {
        backgroundColor: '#FFFFFF',
        borderColor: '#FFFFFF',
    },
    pillText: {
        flexShrink: 1,
        flexGrow: 1,
        flexBasis: 0,
        minWidth: 0,
        maxWidth: '100%',
        textAlign: 'center',
        fontFamily: EDITORIAL.fontRegular,
        fontSize: 16,
        lineHeight: 24,
        color: '#FFFFFF',
        letterSpacing: 0,
    },
    pillTextActive: {
        color: EDITORIAL.granaDeep,
        fontFamily: EDITORIAL.fontBold,
    },

    /* ── Enllaços legals ── */
    legalRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 14,
        gap: 12,
    },
    legalText: {
        flexShrink: 1,
        fontFamily: EDITORIAL.fontRegular,
        fontSize: 16,
        color: '#FFFFFF',
    },

    accountSection: { paddingTop: 16, paddingBottom: 8, gap: 8 },
    logoutButton: { minHeight: 48, alignSelf: 'stretch', paddingHorizontal: 16, paddingVertical: 8, borderRadius: EDITORIAL.radius.sm, borderWidth: Platform.OS === 'web' ? 3 : 2, borderColor: EDITORIAL.controlOnBackground, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
    logoutText: { color: '#FFFFFF', fontFamily: EDITORIAL.fontBold, fontSize: 16, lineHeight: 24, flexShrink: 1, textAlign: 'center' },
    deleteButton: { minHeight: 48, alignSelf: 'center', maxWidth: '100%', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8 },
    deleteText: {
        color: '#FFD2D9', fontFamily: EDITORIAL.fontRegular, fontSize: 16, lineHeight: 24, textAlign: 'center', textDecorationLine: 'underline',
        ...Platform.select({ web: { textDecorationThickness: 2, textUnderlineOffset: '0.3em', textDecorationSkipInk: 'auto', overflow: 'visible' } as TextStyle }),
    },
    radiusControl: { paddingTop: 4, paddingBottom: 8 },
    radiusValue: { color: '#FFFFFF', fontFamily: EDITORIAL.fontBold, fontSize: 18, lineHeight: 28, textAlign: 'right' },
    radiusSlider: { width: '100%', height: 48 },
    radiusLimits: { flexDirection: 'row', justifyContent: 'space-between' },
    footer: { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.16)' },
    footerLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 12, rowGap: 0 },
    footerLink: { minHeight: 48, maxWidth: '100%', justifyContent: 'center', alignItems: 'center', paddingVertical: 8 },
    footerText: {
        color: '#F0CDD9', fontFamily: EDITORIAL.fontRegular, fontSize: 16, lineHeight: 24, textAlign: 'center', textDecorationLine: 'underline',
        ...Platform.select({ web: { textDecorationThickness: 2, textUnderlineOffset: '0.3em', textDecorationSkipInk: 'auto', overflow: 'visible' } as TextStyle }),
    },
    versionText: {
        fontFamily: EDITORIAL.fontRegular,
        textAlign: 'center',
        fontSize: 16,
        lineHeight: 24,
        color: '#F0CDD9',
        letterSpacing: 0,
        marginTop: 0,
        marginBottom: 0,
    },
    availability: { color: '#F0CDD9', fontFamily: EDITORIAL.fontRegular, fontSize: 16, lineHeight: 24, marginBottom: 8 },
    titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
});
