import React from 'react';
import { View, StyleSheet } from 'react-native';
import TouchableOpacity from './AppAction';
import { Feather } from '@expo/vector-icons';
import Text from './AppText';
import { EDITORIAL } from '../theme/editorialTheme';
import { sanitizeUserMessage } from '../utils/errorHandler';

export type NoticeTone = 'info' | 'success' | 'error';
export type NoticeAction = { label: string; onPress: () => void };
type Props = {
    message: string;
    tone?: NoticeTone;
    title?: string;
    onDismiss?: () => void;
    action?: NoticeAction;
    compact?: boolean;
    fullWidth?: boolean;
    light?: boolean;
};

export default function UserNotice({ message, tone = 'info', title, onDismiss, action, compact = false, fullWidth = false, light = false }: Props) {
    return (
        <View
            testID="user-notice"
            accessibilityRole={tone === 'error' ? 'alert' : undefined}
            accessibilityLiveRegion={tone === 'error' ? 'assertive' : 'polite'}
            style={[styles.card, compact && styles.compactCard, compact && onDismiss && styles.compactDismissible, fullWidth && styles.wideCard, light && styles.lightCard]}
        >
            <View style={[styles.content, compact && !fullWidth && styles.compactContent]}>
                {(title || tone === 'error') && <Text style={[styles.title, compact && styles.centered, light && styles.lightText]}>{sanitizeUserMessage(title || 'No ho hem pogut completar')}</Text>}
                <Text style={[styles.message, compact && styles.centered, light && styles.lightText]}>{sanitizeUserMessage(message)}</Text>
                {action && <TouchableOpacity onPress={action.onPress} accessibilityRole="button" style={[styles.action, compact && styles.fullAction, light && styles.lightAction]}>
                    <Text style={[styles.actionText, styles.centered, light && styles.lightText]}>{sanitizeUserMessage(action.label, 'Continua')}</Text>
                </TouchableOpacity>}
            </View>
            {onDismiss && (
                <TouchableOpacity onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Tanca l’avís" style={[styles.close, compact && styles.compactClose]}>
                    <Feather name="x" size={18} color={light ? EDITORIAL.granaDeep : '#F4E6CC'} />
                </TouchableOpacity>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    card: { width: '100%', flexDirection: 'row', alignItems: 'center', backgroundColor: EDITORIAL.granaDeep, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(244,230,204,0.28)', paddingVertical: 6, paddingLeft: 16, paddingRight: 6, gap: 8, shadowColor: '#260010', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.18, shadowRadius: 14, elevation: 8 },
    lightCard: { backgroundColor: EDITORIAL.brandCream, borderColor: EDITORIAL.granaDeep },
    lightText: { color: EDITORIAL.ink },
    lightAction: { borderColor: EDITORIAL.granaDeep },
    content: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
    compactCard: { width: 'auto', maxWidth: '100%', alignSelf: 'center', paddingLeft: 16, paddingRight: 16 },
    compactContent: { flexGrow: 0, flexBasis: 'auto' },
    compactDismissible: { paddingLeft: 48, paddingRight: 48, minHeight: 56 },
    compactClose: { position: 'absolute', top: 0, right: 0 },
    wideCard: { width: '100%', minHeight: 48, borderRadius: 12, paddingVertical: 0, paddingLeft: 16, paddingRight: 48 },
    centered: { textAlign: 'center' },
    fullAction: { alignSelf: 'stretch' },
    title: { color: '#F4E6CC', fontFamily: EDITORIAL.fontBold, fontSize: 14, lineHeight: 20, marginTop: 6 },
    message: { color: '#F4E6CC', fontFamily: EDITORIAL.fontRegular, fontSize: 14, lineHeight: 20, paddingVertical: 6 },
    close: { width: 48, height: 48, alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center' },
    action: { minHeight: 48, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: 14, marginVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(244,230,204,0.5)' },
    actionText: { color: '#F4E6CC', fontFamily: EDITORIAL.fontBold, fontSize: 14 },
});
