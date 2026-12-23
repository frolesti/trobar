import React, { forwardRef, useRef, useState } from 'react';
import { Platform, StyleSheet, TouchableOpacity, TouchableOpacityProps, ViewStyle } from 'react-native';
import { EDITORIAL } from '../theme/editorialTheme';

/** Shared action mechanics; callers retain their hierarchy, paint and layout. */
type Props = TouchableOpacityProps & { focusOutlineWidth?: number; focusOutlineColor?: string };
const AppAction = forwardRef<React.ComponentRef<typeof TouchableOpacity>, Props>(
    ({ style, accessibilityRole, accessibilityState, disabled, onFocus, onBlur, focusOutlineWidth = 2, focusOutlineColor = EDITORIAL.granaDeep, ...props }, ref) => {
        const [focused, setFocused] = useState(false);
        const spacePressed = useRef(false);
        const requested = StyleSheet.flatten(style);
        const minimumTarget = Platform.OS === 'android' ? 48 : 44;
        // Enforce the platform floor without shrinking an explicitly larger
        // control (notably map filter chips and 48-unit actions).
        const target = {
            minHeight: typeof requested?.minHeight === 'number' ? Math.max(minimumTarget, requested.minHeight) : minimumTarget,
            minWidth: typeof requested?.minWidth === 'number' ? Math.max(minimumTarget, requested.minWidth) : minimumTarget,
        };
        // RN Web handles Space for buttons, but not these selectable roles.
        // Capture avoids page scrolling; click on release uses the real press path.
        const webKeyboard = Platform.OS === 'web' && ['switch', 'checkbox', 'radio', 'tab'].includes(accessibilityRole || '') ? {
            onKeyDownCapture: (event: React.KeyboardEvent<HTMLElement>) => {
                if (event.key !== ' ' || event.target !== event.currentTarget) return;
                event.preventDefault();
                event.stopPropagation();
                spacePressed.current = !disabled && !accessibilityState?.disabled;
            },
            onKeyUpCapture: (event: React.KeyboardEvent<HTMLElement>) => {
                if (event.key !== ' ' || event.target !== event.currentTarget) return;
                event.preventDefault();
                event.stopPropagation();
                const activate = spacePressed.current && !disabled && !accessibilityState?.disabled;
                spacePressed.current = false;
                if (activate) event.currentTarget.click();
            },
        } : {};
        return <TouchableOpacity
            {...props}
            {...webKeyboard}
            ref={ref}
            disabled={disabled}
            accessibilityRole={accessibilityRole ?? (props.onPress ? 'button' : undefined)}
            accessibilityState={{ ...accessibilityState, disabled: !!disabled || !!accessibilityState?.disabled }}
            onFocus={event => {
                const target = event.target as unknown as { matches?: (selector: string) => boolean } | undefined;
                setFocused(Platform.OS !== 'web' || !target?.matches || target.matches(':focus-visible'));
                onFocus?.(event);
            }}
            onBlur={event => { spacePressed.current = false; setFocused(false); onBlur?.(event); }}
            style={[style, target, focused && Platform.OS === 'web' && [styles.focus, { outlineWidth: focusOutlineWidth, outlineColor: focusOutlineColor }]]}
        />;
    },
);
AppAction.displayName = 'AppAction';

const styles = StyleSheet.create({
    // Two-tone inset ring remains visible on both white and grana and inside clipped cards.
    focus: {
        outlineStyle: 'solid', outlineWidth: 2, outlineColor: EDITORIAL.granaDeep, outlineOffset: -4,
        boxShadow: 'inset 0 0 0 2px #FFFFFF',
    } as ViewStyle,
});
export default AppAction;
