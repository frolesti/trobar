import React from 'react';
import { Image, ImageProps, Text, TextProps, View } from 'react-native';
import { Image as VectorImage } from 'expo-image';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { ICON_SOURCES } from '../theme/iconSources';
import { EDITORIAL } from '../theme/editorialTheme';
import { mapControlSvg } from '../theme/mapControlIcons';

const aliases: Record<string, string> = {
    'location-outline': 'map-pin', 'map-outline': 'map', 'navigate-outline': 'navigation',
    'settings-outline': 'settings', 'calendar-outline': 'calendar', 'trophy-outline': 'award',
    'television': 'tv', 'checkmark-circle-outline': 'check-circle', 'shield-outline': 'shield',
    'arrow-forward': 'arrow-right', 'arrow-back': 'arrow-left', 'alarm-outline': 'clock',
    'pricetag-outline': 'tag', 'home-outline': 'home', 'parking': 'parking',
    'football-outline': 'soccer', 'shirt-outline': 'tshirt-crew-outline',
    'star-filled': 'star',
};
const imageIcons = new Set(['registered-pin', 'pending-pin', 'google', 'logo-apple', 'instagram', 'facebook', 'twitter', 'whatsapp']);

interface AppIconProps extends Omit<ImageProps, 'source' | keyof TextProps>, Omit<TextProps, 'style' | 'children'> {
    name: string;
    size?: number;
    color?: string;
    style?: ImageProps['style'];
    /** Opt-in for map controls only; never changes text glyph weight or logos. */
    strokeWidth?: number;
    /** First-line box that grows with font scaling, without stretching the icon. */
    inlineLineHeight?: number;
}

export default function AppIcon({ name, size = 24, color = EDITORIAL.ink, style, strokeWidth, inlineLineHeight, ...props }: AppIconProps) {
    const decorative = !props.accessibilityLabel;
    const accessibility = {
        accessible: !decorative,
        accessibilityElementsHidden: decorative,
        importantForAccessibility: decorative ? 'no' as const : 'auto' as const,
        'aria-hidden': decorative,
    };
    const iconName = aliases[name] || name;
    const svg = strokeWidth && !imageIcons.has(name) ? mapControlSvg(name === 'star-filled' ? name : iconName, size, color, strokeWidth) : undefined;
    if (svg) {
        const icon = <VectorImage {...accessibility} accessibilityLabel={props.accessibilityLabel} testID={props.testID} onLayout={props.onLayout} source={{ uri: svg }} contentFit="contain" transition={0}
            style={[{ width: size, height: size, flexShrink: 0 }, !inlineLineHeight && style]} />;
        return inlineLineHeight ? <View {...accessibility} style={[{ width: size, flexShrink: 0, justifyContent: 'center', alignItems: 'center' }, style]}>
            {/* A real line box tracks Dynamic Type/text zoom; no fixed top nudge. */}
            <Text accessible={false} aria-hidden style={{ fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: inlineLineHeight }}>{'\u200B'}</Text>
            <View pointerEvents="none" style={{ position: 'absolute', justifyContent: 'center', alignItems: 'center', top: 0, bottom: 0, left: 0, right: 0 }}>{icon}</View>
        </View> : icon;
    }
    if (!imageIcons.has(name)) {
        const Icon = name !== 'star-filled' && iconName in Feather.glyphMap ? Feather : MaterialCommunityIcons;
        const resolved = iconName in Icon.glyphMap ? iconName : 'help-circle';
        return <Icon {...accessibility} {...props} name={resolved as never} size={size} color={color} style={style as any} />;
    }
    const source = ICON_SOURCES[name];

    return (
        <Image
            {...accessibility}
            {...props}
            source={source}
            resizeMode="contain"
            style={[
                { width: size, height: size },
                style,
            ]}
        />
    );
}