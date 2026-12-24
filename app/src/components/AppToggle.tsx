import React from 'react';
import { Platform, StyleSheet, Switch, SwitchProps, View } from 'react-native';
import AppAction from './AppAction';
import { EDITORIAL } from '../theme/editorialTheme';

type Props = Pick<SwitchProps, 'value' | 'disabled' | 'onValueChange' | 'accessibilityLabel' | 'trackColor' | 'thumbColor' | 'ios_backgroundColor'> & {
    surface?: 'light' | 'dark';
    /** Strong control outlines for settings, without changing existing callers. */
    outlined?: boolean;
};

/** One labelled focus/press target; the small track is not the whole hit area. */
export default function AppToggle({ value = false, disabled, onValueChange, accessibilityLabel, surface = 'light', outlined = false, ...paint }: Props) {
    const border = surface === 'dark' ? EDITORIAL.controlOnBackground : EDITORIAL.inkMuted;
    return <AppAction accessibilityRole="switch" accessibilityLabel={accessibilityLabel}
        focusOutlineWidth={outlined ? 3 : 2}
        aria-checked={value} accessibilityState={{ checked: value, disabled }} disabled={disabled}
        onPress={() => { if (!disabled) onValueChange?.(!value); }} style={[styles.target, disabled && { opacity: 0.5 }]}>
        {Platform.OS === 'web' || outlined ? <View aria-hidden accessible={false} pointerEvents="none" style={[styles.track, {
            borderColor: border, borderWidth: outlined ? Platform.OS === 'web' ? 3 : 2 : 1,
            ...(outlined && Platform.OS === 'web' ? { width: 44, height: 28, borderRadius: 14 } : {}),
            backgroundColor: value ? paint.trackColor?.true || EDITORIAL.grana : paint.trackColor?.false || EDITORIAL.paperAlt,
            alignItems: value ? 'flex-end' : 'flex-start',
        }]}><View style={[styles.thumb, { backgroundColor: paint.thumbColor || '#FFFFFF', borderColor: border, borderWidth: outlined ? Platform.OS === 'web' ? 3 : 2 : 1, ...(outlined ? { width: 16, height: 16 } : {}) }]} /></View> :
            <Switch {...paint} value={value} disabled={disabled} pointerEvents="none" accessible={false}
                accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />}
    </AppAction>;
}
const styles = StyleSheet.create({
    target: { minWidth: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 8, flexShrink: 0 },
    track: { width: 40, height: 24, borderRadius: 12, borderWidth: 1, padding: 2, justifyContent: 'center' },
    thumb: { width: 18, height: 18, borderRadius: 9, borderWidth: 1 },
});
