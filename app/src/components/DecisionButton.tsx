import React from 'react';
import AppAction from './AppAction';
import Text from './AppText';
import { EDITORIAL as theme } from '../theme/editorialTheme';

export default function DecisionButton({ label, onPress, disabled = false, primary = false, context }: {
    label: string; onPress: () => void; disabled?: boolean; primary?: boolean; context?: string;
}) {
    return <AppAction accessibilityRole="button" accessibilityLabel={context ? `${label}: ${context}` : label}
        onPress={onPress} disabled={disabled} accessibilityState={{ disabled }} focusOutlineColor={theme.matchday}
        style={{
            minHeight: 48, paddingHorizontal: 10, paddingVertical: 10, justifyContent: 'center',
            borderWidth: 2, borderColor: theme.brandCream, borderRadius: 12,
            backgroundColor: primary ? theme.brandCream : 'transparent', opacity: disabled ? 0.65 : 1,
        }}>
        <Text style={{ textAlign: 'center', fontFamily: theme.fontBold, color: primary ? theme.background : theme.brandCream }}>{label}</Text>
    </AppAction>;
}
