import React, { forwardRef, useId, useState } from 'react';
import { Platform, StyleSheet, TextInput, TextInputProps, TextStyle, View } from 'react-native';
import Text from './AppText';
import { EDITORIAL } from '../theme/editorialTheme';

export type AppInputProps = TextInputProps & {
    surface?: 'light' | 'dark';
    label?: string;
    'aria-invalid'?: boolean;
    'aria-describedby'?: string;
};

/** Keeps the real RN input/ref/events. No font cap, automatic shrinking or draft state. */
const AppInput = forwardRef<React.ComponentRef<typeof TextInput>, AppInputProps>(
    ({ style, surface = 'light', label, nativeID, accessibilityLabel, onFocus, onBlur, ...props }, ref) => {
        const id = useId();
        const inputId = nativeID || `field-${id}`;
        const [focused, setFocused] = useState(false);
        const flat = StyleSheet.flatten(style);
        const darkInput = surface === 'dark' && flat?.backgroundColor !== '#FFFFFF';
        const input = <TextInput
            {...props}
            placeholder={props.placeholder === label ? undefined : props.placeholder}
            ref={ref}
            nativeID={inputId}
            accessibilityLabel={accessibilityLabel || label}
            onFocus={event => { setFocused(true); onFocus?.(event); }}
            onBlur={event => { setFocused(false); onBlur?.(event); }}
            style={[
                style,
                styles.base,
                // A borderless input may belong to a compound field (message + counter).
                flat?.borderWidth !== 0 && { borderColor: darkInput ? EDITORIAL.controlOnBackground : EDITORIAL.inkMuted },
                props['aria-invalid'] && { borderColor: darkInput ? '#FFD2D9' : EDITORIAL.danger, borderWidth: 2 },
                focused && Platform.OS === 'web' && {
                    outlineStyle: 'solid', outlineWidth: 2, outlineOffset: -3,
                    outlineColor: darkInput ? '#FFFFFF' : EDITORIAL.granaDeep,
                } as TextStyle,
            ]}
        />;
        const fieldLabel = <Text nativeID={`${inputId}-label`} style={[styles.label, { color: surface === 'dark' ? EDITORIAL.onBackground : EDITORIAL.ink }]}>{label}</Text>;
        return label ? <View style={styles.field}>
            {Platform.OS === 'web' ? <label htmlFor={inputId}>{fieldLabel}</label> : fieldLabel}
            {input}
        </View> : input;
    },
);
AppInput.displayName = 'AppInput';
const styles = StyleSheet.create({
    base: { minHeight: 48, minWidth: 0 },
    field: { width: '100%', minWidth: 0 },
    label: { fontFamily: EDITORIAL.fontBold, fontSize: 14, lineHeight: 20, marginBottom: 8 },
});
export default AppInput;
