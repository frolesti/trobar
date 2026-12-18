import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, PanResponder, StyleSheet, View } from 'react-native';
import AppAction from './AppAction';
import Text from './AppText';
import MatchCard from './MatchCard';
import { Match } from '../models/Match';
import { EDITORIAL } from '../theme/editorialTheme';

type Props = {
    match: Match;
    alternativeMatch: Match | null;
    isFilter: boolean;
    showDismiss: boolean;
    onSwitchMatch: () => void;
    onToggleFilter?: () => void;
    onDismissFilter: () => void;
};

export default function MatchCardStack({ match, alternativeMatch, onSwitchMatch, ...props }: Props) {
    const offset = useRef(new Animated.Value(0)).current;
    const reveal = useRef(new Animated.Value(0)).current;
    const [exchanged, setExchanged] = useState(false);
    const transitioning = useRef(false);
    const animationVersion = useRef(0);
    const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const suppressTap = useRef(false);
    const dragCancelled = useRef(false);
    const dragging = useRef(false);
    const captureDistance = useRef(0);
    const [reduceMotion, setReduceMotion] = useState(true);
    const latest = useRef({ alternativeMatch, onSwitchMatch, reduceMotion });
    latest.current = { alternativeMatch, onSwitchMatch, reduceMotion };

    useEffect(() => {
        let active = true;
        AccessibilityInfo.isReduceMotionEnabled().then(enabled => {
            if (active) setReduceMotion(enabled);
        }).catch(error => console.info('[MatchCardStack] No es pot consultar el moviment reduït', error));
        const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
        return () => { active = false; subscription.remove(); };
    }, []);

    useLayoutEffect(() => {
        animationVersion.current += 1;
        if (resetTimer.current) clearTimeout(resetTimer.current);
        resetTimer.current = null;
        offset.stopAnimation();
        reveal.stopAnimation();
        offset.setValue(0);
        reveal.setValue(0);
        setExchanged(false);
        transitioning.current = false;
        dragCancelled.current = true;
        return () => {
            animationVersion.current += 1;
            if (resetTimer.current) clearTimeout(resetTimer.current);
            resetTimer.current = null;
            offset.stopAnimation();
            reveal.stopAnimation();
        };
    }, [match.id, alternativeMatch?.id, reduceMotion, offset, reveal]);

    const switchMatch = useRef(() => {
        if (!latest.current.alternativeMatch || transitioning.current) return;
        transitioning.current = true;
        setExchanged(true);
        const version = ++animationVersion.current;
        Animated.timing(reveal, { toValue: 48, duration: latest.current.reduceMotion ? 0 : 160, useNativeDriver: false }).start();
        Animated.timing(offset, { toValue: -48, duration: latest.current.reduceMotion ? 0 : 160, useNativeDriver: false }).start(({ finished }) => {
            if (version !== animationVersion.current) return;
            if (finished) {
                // Keep the exchanged layers in place until the new IDs commit.
                // Resetting first briefly brings the outgoing card back on top.
                latest.current.onSwitchMatch();
                resetTimer.current = setTimeout(() => {
                    if (version !== animationVersion.current) return;
                    offset.setValue(0);
                    reveal.stopAnimation();
                    reveal.setValue(0);
                    setExchanged(false);
                    transitioning.current = false;
                    resetTimer.current = null;
                }, 500);
            } else {
                offset.setValue(0);
                reveal.stopAnimation();
                reveal.setValue(0);
                setExchanged(false);
                transitioning.current = false;
            }
        });
    }).current;
    const swipe = useMemo(() => {
        const track = (distance: number) => {
            offset.setValue(distance);
            reveal.setValue(Math.min(48, Math.abs(distance)));
            setExchanged(Math.abs(distance) >= 48);
        };
        const reset = () => {
            animationVersion.current += 1;
            if (resetTimer.current) clearTimeout(resetTimer.current);
            resetTimer.current = null;
            offset.stopAnimation();
            reveal.stopAnimation();
            transitioning.current = false;
            setExchanged(false);
            for (const value of [offset, reveal]) Animated.timing(value, {
                toValue: 0,
                duration: latest.current.reduceMotion ? 0 : 160,
                useNativeDriver: false,
            }).start();
        };
        return PanResponder.create({
            onStartShouldSetPanResponderCapture: () => {
                if (!dragging.current) {
                    suppressTap.current = false;
                    captureDistance.current = 0;
                }
                return false;
            },
            onMoveShouldSetPanResponderCapture: (_, gesture) => {
                if (Math.abs(gesture.dx) > 8 || Math.abs(gesture.dy) > 8) suppressTap.current = true;
                if (dragging.current) return false;
                const capture = !!latest.current.alternativeMatch && !transitioning.current &&
                    gesture.numberActiveTouches === 1 &&
                    Math.abs(gesture.dy) > 8 && Math.abs(gesture.dy) > Math.abs(gesture.dx) * 1.2;
                // PanResponder resets dy on grant; retain the movement that claimed the gesture.
                if (capture) captureDistance.current = gesture.dy;
                return capture;
            },
            onPanResponderGrant: () => {
                suppressTap.current = true;
                dragging.current = true;
                dragCancelled.current = false;
                offset.stopAnimation();
                reveal.stopAnimation();
                track(captureDistance.current);
            },
            onPanResponderStart: (_, gesture) => {
                if (gesture.numberActiveTouches > 1) {
                    dragCancelled.current = true;
                    reset();
                }
            },
            onPanResponderMove: (_, gesture) => {
                if (gesture.numberActiveTouches !== 1) {
                    dragCancelled.current = true;
                    reset();
                    return;
                }
                if (dragCancelled.current) return;
                track(captureDistance.current + gesture.dy);
            },
            onPanResponderRelease: (_, gesture) => {
                const distance = captureDistance.current + gesture.dy;
                captureDistance.current = 0;
                dragging.current = false;
                if (dragCancelled.current || gesture.numberActiveTouches > 1) { reset(); return; }
                if (Math.abs(distance) >= 48) {
                    switchMatch();
                } else reset();
            },
            onPanResponderTerminationRequest: () => false,
            onPanResponderTerminate: () => { dragging.current = false; dragCancelled.current = true; captureDistance.current = 0; reset(); },
        });
    }, [offset, reveal, switchMatch]);

    return (
        <View testID="match-card-deck" collapsable={false} {...swipe.panHandlers} style={styles.deck}>
            {alternativeMatch && (
                <Animated.View testID="match-card-back" collapsable={false} style={[styles.backCard, {
                    zIndex: exchanged ? 2 : 1,
                    transform: [{ translateY: reveal }],
                }]} pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    <MatchCard match={alternativeMatch} compact isFilter={false} />
                </Animated.View>
            )}
            <View collapsable={false} style={[styles.frontFrame, { paddingTop: alternativeMatch ? 48 : 0, zIndex: exchanged ? 1 : 2 }]}>
            <Animated.View
                testID="match-card-front"
                collapsable={false}
                style={{ transform: [{ translateY: offset }] }}
                accessibilityHint={alternativeMatch ? 'Arrossega amunt o avall per canviar de partit' : undefined}
                accessibilityActions={alternativeMatch ? [{ name: 'increment', label: 'Partit següent' }, { name: 'decrement', label: 'Partit anterior' }] : undefined}
                onAccessibilityAction={event => {
                    if (event.nativeEvent.actionName === 'increment' || event.nativeEvent.actionName === 'decrement') switchMatch();
                }}
            >
                <MatchCard
                    {...props}
                    onLongPress={() => { suppressTap.current = true; }}
                    onToggleFilter={props.onToggleFilter ? () => { if (!suppressTap.current && !transitioning.current) props.onToggleFilter?.(); } : undefined}
                    match={match}
                    compact
                    isNextMatch
                />
            </Animated.View>
            </View>
            {alternativeMatch && <AppAction
                accessibilityRole="button"
                accessibilityLabel="Canviar de partit"
                accessibilityHint="Mostra l’altre partit disponible sense activar el filtre"
                onPressIn={() => { suppressTap.current = false; }}
                onPress={() => { if (!suppressTap.current) switchMatch(); }}
                style={styles.switchAction}
            >
                <Text style={styles.switchText}>Canviar de partit</Text>
            </AppAction>}
        </View>
    );
}

const styles = StyleSheet.create({
    deck: { overflow: 'visible', flexShrink: 0, position: 'relative', isolation: 'isolate' },
    frontFrame: { position: 'relative', zIndex: 2 },
    backCard: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
    switchAction: { alignSelf: 'flex-end', marginTop: 4, marginRight: 4, paddingHorizontal: 12, borderRadius: 6, backgroundColor: EDITORIAL.granaDeep, alignItems: 'center', justifyContent: 'center' },
    switchText: { fontFamily: EDITORIAL.fontBold, fontSize: 14, lineHeight: 20, color: '#FFFFFF', textAlign: 'center' },
});