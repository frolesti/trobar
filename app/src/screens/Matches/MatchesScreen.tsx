import React, { useEffect, useLayoutEffect, useState, useCallback, useMemo, useRef } from 'react';
import { View, FlatList, ActivityIndicator, RefreshControl, ScrollView, Platform } from 'react-native';
import TouchableOpacity from '../../components/AppAction';
import Text from '../../components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { fetchAllMatches, fetchPastMatches, fetchCompetitionMatches, subscribeToMatchUpdates, Match } from '../../services/matchService';
import { showAlert } from '../../components/AlertBanner';
import { subscribeToBars } from '../../services/barService';
import AppIcon from '../../components/AppIcon';
import { EDITORIAL } from '../../theme/editorialTheme';
import { useAuth } from '../../context/AuthContext';
import { useScreenLoading } from '../../context/SplashContext';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { getUserPreferences } from '../../services/userService';
import MatchCard from '../../components/MatchCard';
import { webScreenContainer, webScreenScroll } from '../../utils/webScreenStyles';
import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from '@react-navigation/native';
import { confirmedBroadcastMatchIds } from '../../utils/matchBroadcast';
import { previousMatchPage } from '../../utils/matchHistory';
import { Image } from 'expo-image';
import { competitionFamily, COMPETITION_FILTERS, CompetitionFamily } from '../../utils/competition';
import { useTutorialTarget } from '../../context/TutorialContext';

const MATCHES_COLORS = {
    page: EDITORIAL.granaDeep,
    header: EDITORIAL.granaDeep,
    text: '#FFFFFF',
    muted: '#F0CDD9',
    line: 'rgba(255,255,255,0.24)',
};

// Temporada futbolística: agost any N → juliol any N+1
function getSeason(d: Date): string {
    const y = d.getFullYear();
    const m = d.getMonth(); // 0-indexed
    // Agost (7) en endavant → temporada y/(y+1), abans → temporada (y-1)/y
    return m >= 7 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
}

type SeasonHeader = { type: 'season'; season: string; id: string };
type MonthHeader = { type: 'month'; label: string; id: string };
type MatchItem = Match & { type?: 'match' };
type ListItem = SeasonHeader | MonthHeader | MatchItem;

type Props = {
    navigation: NativeStackNavigationProp<RootStackParamList, 'Matches'>;
};

type FilterType = 'ALL' | 'MASCULI' | 'FEMENI';

const MatchesScreen = ({ navigation }: Props) => {
    const isFocused = useIsFocused();
    const { user } = useAuth();

    // Bar owners no tenen accés a la pantalla de partits
    useEffect(() => {
        if (user?.role === 'bar_owner') {
            navigation.reset({ index: 0, routes: [{ name: 'BarDashboard' }] });
        }
    }, [user]);

    const [allMatches, setAllMatches] = useState<Match[]>([]);
    const [pastMatches, setPastMatches] = useState<Match[]>([]);
    const subscribedMatchIds = [...allMatches, ...pastMatches].map(match => match.id).sort().join(',');

    useEffect(() => subscribeToMatchUpdates(subscribedMatchIds ? subscribedMatchIds.split(',') : [], updates => {
        const byId = new Map(updates.map(match => [match.id, match]));
        setAllMatches(previous => previous.map(match => byId.get(match.id) || match));
        setPastMatches(previous => previous.map(match => byId.get(match.id) || match));
    }), [subscribedMatchIds]);
    const [visibleCount, setVisibleCount] = useState(20);
    const [filter, setFilter] = useState<FilterType>('ALL');
    const [selectedComp, setSelectedComp] = useState<CompetitionFamily | null>(null);
    const categorySelection = useRef(0);

    // Carregar categoria per defecte des de les preferències d'usuari
    useEffect(() => {
        if (!isFocused) return;
        let active = true;
        const selection = categorySelection.current;
        if (!user) {
            setFilter('ALL');
            setSelectedComp(null);
            return;
        }
        getUserPreferences(user.id).then(prefs => {
            if (!active || selection !== categorySelection.current) return;
            setFilter(prefs.display.defaultCategory === 'masculino' ? 'MASCULI' : prefs.display.defaultCategory === 'femenino' ? 'FEMENI' : 'ALL');
            setSelectedComp(null);
        }).catch(error => console.info('[Matches] Preferences unavailable', error));
        return () => { active = false; };
    }, [user?.id, isFocused]);
    
    const [loading, setLoading] = useState(true);
    const [isLoadingMore, setIsLoadingMore] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);

    // Keep the stack transition visible while match data loads inside the screen.
    useScreenLoading('MatchesScreen', false);
    const isRefreshingRef = React.useRef(false);
    const [competitionMap, setCompetitionMap] = useState<Record<string, { logo: string, name: string }>>({});
    const [broadcastMatchIds, setBroadcastMatchIds] = useState<Set<string>>(new Set());
    useEffect(() => {
        if (!isFocused) return;
        return subscribeToBars(bars => setBroadcastMatchIds(confirmedBroadcastMatchIds(bars)), error => {
            console.info('[Matches] Broadcast subscription failed', error);
            setBroadcastMatchIds(new Set());
            showAlert({ tone: 'error', message: 'No hem pogut actualitzar les emissions. Torna-ho a provar.' });
        });
    }, [isFocused]);
    const PAGE_SIZE = 20;
    const [competitionLoading, setCompetitionLoading] = useState(false);
    const [competitionMatches, setCompetitionMatches] = useState<Match[]>([]);
    const [hasMoreHistory, setHasMoreHistory] = useState(true);
    const scopeKey = `${filter}|${selectedComp || ''}`;
    const scopeRef = useRef(scopeKey);
    const scopeVersionRef = useRef(0);
    if (scopeRef.current !== scopeKey) {
        scopeRef.current = scopeKey;
        scopeVersionRef.current += 1;
    }

    useEffect(() => {
        setPastMatches([]);
        setVisibleCount(PAGE_SIZE);
        setHasMoreHistory(true);
        setIsRefreshing(false);
        isRefreshingRef.current = false;
        scrollAdjustRef.current = null;
        if (historyAdjustTimer.current) clearTimeout(historyAdjustTimer.current);
        historyAdjustTimer.current = null;
        setHoldingHistoryWindow(false);
        previousScrollOffsetRef.current = 0;
        flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
    }, [scopeKey]);

    useEffect(() => {
        if (!selectedComp) {
            setCompetitionLoading(false);
            return;
        }
        let active = true;
        setCompetitionMatches([]);
        setCompetitionLoading(true);
        const ids = Object.entries(competitionMap).filter(([, competition]) => competitionFamily(competition.name) === selectedComp).map(([id]) => id);
        fetchCompetitionMatches(ids).then(matches => {
            if (!active) return;
            setCompetitionMatches(matches);
            setVisibleCount(PAGE_SIZE);
        }).catch(() => {
            if (active) showAlert({ tone: 'error', message: 'No hem pogut carregar els partits de la competició. Torna-ho a provar.' });
        }).finally(() => { if (active) setCompetitionLoading(false); });
        return () => { active = false; };
    }, [selectedComp, competitionMap]);

    // --- MANTENIMENT DE SCROLL PER A CÀRREGA DE PARTITS PASSATS ---
    const flatListRef = useRef<FlatList>(null);
    const categoriesTarget = useTutorialTarget('matches-categories', isFocused && !loading && !competitionLoading,
        () => flatListRef.current?.scrollToOffset({ offset: 0, animated: false }), true, 0);
    const previousContentHeightRef = useRef<number>(0);
    const previousScrollOffsetRef = useRef<number>(0);
    const scrollAdjustRef = useRef<{ height: number; keepMounted: number } | null>(null);
    const historyAdjustTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [holdingHistoryWindow, setHoldingHistoryWindow] = useState(false);
    useEffect(() => () => { if (historyAdjustTimer.current) clearTimeout(historyAdjustTimer.current); }, []);

    useLayoutEffect(() => {
        if (Platform.OS !== 'web' || !scrollAdjustRef.current) return;
        const node = flatListRef.current?.getScrollableNode() as unknown as HTMLElement | null;
        if (!node) return;
        const delta = node.scrollHeight - scrollAdjustRef.current.height;
        if (delta) {
            node.scrollTop += delta;
            previousScrollOffsetRef.current = node.scrollTop;
        }
        scrollAdjustRef.current.height = node.scrollHeight;
    }, [pastMatches]);

    // PanResponder per a lliscar a la dreta -> navegació al Mapa
    // DESACTIVAT: Pot generar conflictes amb el scroll vertical de FlatList en alguns dispositius.
    // Reactivar només si s'ha provat estrictament o es demana.
    /*
    const panResponder = useRef(
        PanResponder.create({
            onMoveShouldSetPanResponder: (_, gestureState) => {
                return gestureState.dx > 20 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 3;
            },
            onPanResponderRelease: (_, gestureState) => {
                if (gestureState.dx > 60) navigation.navigate('Map');
            }
        })
    ).current;
    */

    useEffect(() => {
        const loadInitialData = async () => {
            try {
                // 1. Carregar mapa de competicions
                const compsSnap = await getDocs(collection(db, 'competitions'));
                const cMap: Record<string, { logo: string, name: string }> = {};

                compsSnap.forEach(doc => {
                    const data = doc.data();
                    if (data.id) cMap[data.id] = { logo: data.logo, name: data.name };
                    // alternativa usant doc.id si data.id difereix o per consistència
                    cMap[doc.id] = { logo: data.logo, name: data.name };
                });
                setCompetitionMap(cMap);

                // 2. Obtenir partits futurs
                const { matches: fetchedMatches } = await fetchAllMatches();
                
                // Ordenar per data ascendent (futurs)
                const sortedFuture = fetchedMatches
                    .slice()
                    .sort((a, b) => {
                        const dA = a.date instanceof Date ? a.date : new Date(a.date);
                        const dB = b.date instanceof Date ? b.date : new Date(b.date);
                        return dA.getTime() - dB.getTime();
                    });

                setAllMatches(sortedFuture);

            } catch (e) {
                console.info('Error loading data:', e);
            } finally {
                setLoading(false);
            }
        };

        loadInitialData();
    }, [user, navigation]);

    /* ELIMINATS loadMatches/loadCompetitionLogos SEPARATS PER REDUIR CRIDES DE XARXA */

    // --- Lògica auxiliar ---
    const isFemenino = useCallback((match: Match | any) => {
        // Accés segur al nom de l'equip 
        const getTeamName = (t: any) => (typeof t === 'string' ? t : (t?.name || t?.shortName || ''));
        const homeName = getTeamName(match.homeTeam).toLowerCase();
        const awayName = getTeamName(match.awayTeam).toLowerCase();
        const leagueName = (match.league || '').toLowerCase();

        return match.category === 'femenino' || 
               homeName.includes('women') || 
               awayName.includes('women') ||
               homeName.includes('femeni') || 
               awayName.includes('femeni') ||
               leagueName.includes('liga f') ||
               leagueName.includes('femen');
    }, []);

    // --- Dades derivades ---
    const filteredFutureMatches = useMemo(() => {
        return (selectedComp ? competitionMatches : allMatches).filter(m => {
            if (m.date.getTime() < Date.now() - 2 * 3600_000) return false;
            if (filter === 'ALL') {
                // passar o comprovar competició
            } else {
                const isFem = isFemenino(m);
                const matchCat = isFem ? 'FEMENI' : 'MASCULI';
                if (matchCat !== filter) return false;
            }
            
            if (selectedComp) {
                const cName = m.competition?.name || (m.league && competitionMap[m.league]?.name) || m.league;
                // Coincidència flexible
                if (competitionFamily(cName || '') !== selectedComp) return false;
            }
            return true;
        });
    }, [allMatches, competitionMatches, filter, isFemenino, selectedComp, competitionMap]);

    const competitionLabel = COMPETITION_FILTERS.find(competition => competition.id === selectedComp)?.label;
    const scheduleMessage = 'No hi ha més partits programats.';
    const scheduleDetail = selectedComp && selectedComp !== 'league'
        ? 'Els nous encreuaments apareixeran quan estiguin confirmats.'
        : undefined;

    const displayedMatches = useMemo(() => {
        const filteredPast = pastMatches.filter(m => {
            if (filter !== 'ALL') {
                const isFem = isFemenino(m);
                const matchCat = isFem ? 'FEMENI' : 'MASCULI';
                if (matchCat !== filter) return false;
            }

            if (selectedComp) {
                const cName = m.competition?.name || (m.league && competitionMap[m.league]?.name) || m.league;
                if (competitionFamily(cName || '') !== selectedComp) return false;
            }
            return true;
        });

        const futureSlice = filteredFutureMatches.slice(0, visibleCount);

        return [...filteredPast, ...futureSlice];
    }, [pastMatches, filteredFutureMatches, visibleCount, filter, isFemenino, selectedComp, competitionMap]);

    // Llista amb separadors de temporada intercalats
    const listItems: ListItem[] = useMemo(() => {
        const items: ListItem[] = [];
        let currentSeason = '';
        let currentMonth = '';
        for (const m of displayedMatches) {
            const d = m.date instanceof Date ? m.date : new Date(m.date);
            const s = getSeason(d);
            if (s !== currentSeason) {
                // Inserir capçalera de temporada només si ja hi havia una temporada anterior
                if (currentSeason !== '') {
                    items.push({ type: 'season', season: s, id: `season-${s}` });
                }
                currentSeason = s;
            }
            const month = `${d.getFullYear()}-${d.getMonth() + 1}`;
            if (month !== currentMonth) {
                items.push({ type: 'month', label: d.toLocaleDateString('ca-ES', { month: 'long', year: 'numeric' }), id: `month-${month}` });
                currentMonth = month;
            }
            items.push(m as MatchItem);
        }
        return items;
    }, [displayedMatches]);

    const handleRefresh = useCallback(async () => {
        if (isRefreshingRef.current || competitionLoading || !hasMoreHistory) return;
        isRefreshingRef.current = true;
        const requestedScope = scopeKey;
        const requestedVersion = scopeVersionRef.current;
        const isCurrentRequest = () => scopeRef.current === requestedScope && scopeVersionRef.current === requestedVersion;

        setIsRefreshing(true);

        try {
            // Determinar la categoria per a la consulta filtrada
            const categoryForQuery = filter === 'MASCULI' ? 'masculino' as const
                                    : filter === 'FEMENI' ? 'femenino' as const 
                                   : undefined;

            const oldestDate = pastMatches.length > 0 ? pastMatches[0].date : new Date(Date.now() - 2 * 3600_000);
            const history = selectedComp
                ? previousMatchPage(competitionMatches.filter(match => !categoryForQuery || isFemenino(match) === (categoryForQuery === 'femenino')), oldestDate, 10)
                : await fetchPastMatches(oldestDate, 10, categoryForQuery);
            if (!isCurrentRequest()) return;
            const existingIds = new Set(pastMatches.map(match => match.id));
            const sortedHistory = history.filter(match => {
                if (existingIds.has(match.id)) return false;
                existingIds.add(match.id);
                return true;
            }).sort((a, b) => a.date.getTime() - b.date.getTime());
            setHasMoreHistory(history.length === 10);
            
            if (sortedHistory.length > 0) {
                // RN Web lays virtualized rows out in batches. Preserve every
                // incremental height change, not just the first rendered row.
                if (Platform.OS === 'web') {
                    const node = flatListRef.current?.getScrollableNode() as unknown as HTMLElement | null;
                    const viewport = node?.getBoundingClientRect();
                    const visible = node && viewport ? Array.from(node.querySelectorAll('[data-testid^="history-match-"]')).filter(element => {
                        const rect = element.getBoundingClientRect();
                        return rect.bottom > viewport.top && rect.top < viewport.bottom;
                    }) : [];
                    const lastId = visible.at(-1)?.getAttribute('data-testid')?.slice('history-match-'.length);
                    const lastIndex = lastId ? listItems.findIndex(item => item.id === lastId) : -1;
                    // Retain only the old visible region plus the new rows and
                    // their possible month/season headers during the commit.
                    const keepMounted = lastIndex < 0 ? listItems.length + sortedHistory.length * 3 + 3 : lastIndex + 1 + sortedHistory.length * 3 + 3;
                    // The last content-size callback can describe a virtualized
                    // intermediate layout while the user is scrolling. Anchor
                    // against the actual scroll extent at the moment of insertion.
                    scrollAdjustRef.current = { height: node?.scrollHeight ?? previousContentHeightRef.current, keepMounted };
                    setHoldingHistoryWindow(true);
                }
                setPastMatches(prev => {
                    // Deduplicar per id
                    const existingIds = new Set(prev.map(m => m.id));
                    const newMatches = sortedHistory.filter(m => !existingIds.has(m.id));
                    return [...newMatches, ...prev];
                });
                // Cancel·lar ajust després d'1.5s (vàlvula de seguretat)
                if (historyAdjustTimer.current) clearTimeout(historyAdjustTimer.current);
                historyAdjustTimer.current = setTimeout(() => { if (isCurrentRequest()) { scrollAdjustRef.current = null; setHoldingHistoryWindow(false); } historyAdjustTimer.current = null; }, 1500);
            }
        } catch {
            if (isCurrentRequest()) showAlert({ tone: 'error', message: "No hem pogut carregar els partits anteriors. Torna-ho a provar." });
        } finally {
            if (isCurrentRequest()) {
                setIsRefreshing(false);
                isRefreshingRef.current = false;
            }
        }
    }, [pastMatches, filter, selectedComp, competitionMatches, competitionLoading, hasMoreHistory, scopeKey, isFemenino, listItems]);

    const loadMoreMatches = useCallback(() => {
        if (isLoadingMore || visibleCount >= filteredFutureMatches.length) return;
        setIsLoadingMore(true);
        // Mostrar spinner breument, després revelar nous partits sense salt
        setTimeout(() => {
            setVisibleCount(prev => prev + PAGE_SIZE);
            // Petit retard addicional per evitar flash del spinner
            requestAnimationFrame(() => setIsLoadingMore(false));
        }, 300);
    }, [isLoadingMore, visibleCount, filteredFutureMatches.length, PAGE_SIZE]);

    // Funcions auxiliars de format

    return (
        <SafeAreaView style={[{ 
                flex: 1, 
                backgroundColor: MATCHES_COLORS.page
        }, webScreenContainer]}>
            {isFocused && <StatusBar style="light" />}
            {/* Capçalera */}
            <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 24,
                paddingVertical: 16,
                backgroundColor: MATCHES_COLORS.header,
            }}>
                <View style={{ width: 32 }} />

                <Text style={{
                    fontFamily: EDITORIAL.fontBold,
                    fontSize: 18,
                    letterSpacing: 0,
                    color: MATCHES_COLORS.text,
                }}>
                    Partits
                </Text>

                <TouchableOpacity
                    onPress={() => {
                        if (navigation.canGoBack()) navigation.goBack();
                        else navigation.navigate('Map');
                    }}
                    style={{ padding: 6 }}
                    hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
                >
                    <AppIcon name="arrow-forward" size={22} color={MATCHES_COLORS.text} />
                </TouchableOpacity>
            </View>
            <View ref={categoriesTarget} collapsable={false} style={{ backgroundColor: MATCHES_COLORS.header }}>
                <View testID="match-category-filters" style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, paddingVertical: 3, gap: 8 }}>
                    {/* Pestanyes de categoria */}
                    {(['MASCULI', 'FEMENI'] as const).map((tab) => (
                         <TouchableOpacity 
                            key={tab}
                            accessibilityRole="button"
                            accessibilityState={{ selected: filter === tab }}
                            aria-pressed={filter === tab}
                            onPress={() => {
                                categorySelection.current += 1;
                                setFilter(current => current === tab ? 'ALL' : tab);
                                setVisibleCount(PAGE_SIZE);
                                // Scroll al començament per mostrar "proper partit"
                                flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
                            }} 
                            style={{
                                minHeight: 48,
                                paddingVertical: 8,
                                paddingHorizontal: 14,
                                borderRadius: 8,
                                backgroundColor: tab === 'MASCULI' ? EDITORIAL.masculine : EDITORIAL.feminine,
                                borderWidth: 2,
                                borderColor: filter === tab ? MATCHES_COLORS.text : EDITORIAL.controlOnBackground,
                                flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
                            }}
                            hitSlop={{ top: 2, bottom: 2 }}
                        >
                            {filter === tab && <AppIcon name="check" size={16} strokeWidth={2} color={MATCHES_COLORS.text} />}
                            <Text style={{
                                color: MATCHES_COLORS.text,
                                fontFamily: filter === tab ? EDITORIAL.fontBold : EDITORIAL.fontRegular,
                                fontSize: 14,
                                letterSpacing: 0,
                            }}>
                                {tab === 'MASCULI' ? 'Masculí' : 'Femení'}
                            </Text>
                        </TouchableOpacity>
                    ))}

                </View>
                <ScrollView
                    testID="match-competition-filters"
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ paddingHorizontal: 16, alignItems: 'center', gap: 8 }}
                >
                    {/* Pestanyes de competició */}
                    {COMPETITION_FILTERS.map(c => {
                        return (
                            <TouchableOpacity
                                key={c.id}
                                accessibilityRole="button"
                                accessibilityLabel={c.label}
                                accessibilityState={{ selected: selectedComp === c.id }}
                                aria-pressed={selectedComp === c.id}
                                onPress={() => setSelectedComp(selectedComp === c.id ? null : c.id)}
                                style={{
                                    minHeight: 48, width: 48, alignItems: 'center', justifyContent: 'center',
                                    borderRadius: 8,
                                    backgroundColor: selectedComp === c.id ? MATCHES_COLORS.text : 'transparent',
                                }}
                                hitSlop={{ top: 2, bottom: 2 }}
                            >
                                {c.id === 'supercup'
                                    ? <AppIcon name="trophy" size={30} strokeWidth={2} color={selectedComp === c.id ? EDITORIAL.granaDeep : MATCHES_COLORS.text} />
                                    : <Image source={filter === 'FEMENI' ? c.womenLogo : c.logo} style={{ width: 34, height: 34 }} contentFit="contain" tintColor={selectedComp === c.id ? EDITORIAL.granaDeep : MATCHES_COLORS.text} />}
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            <FlatList
                key={scopeKey}
                ref={flatListRef}
                data={loading ? [] : listItems}
                initialNumToRender={Platform.OS === 'web' && holdingHistoryWindow ? Math.min(listItems.length, scrollAdjustRef.current?.keepMounted ?? 10) : 10}
                // Web anchoring is handled below; browser anchoring as well would double-adjust.
                style={[{ flex: 1 }, webScreenScroll, Platform.OS === 'web' && ({ overflowAnchor: 'none' } as any)]}
                keyExtractor={(item) => (item as any).type === 'season' ? (item as SeasonHeader).id : (item as MatchItem).id}
                contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 20, flexGrow: 1 }}
                showsVerticalScrollIndicator={false}
                bounces={true}
                alwaysBounceVertical={true}
                overScrollMode="always"
                onScroll={(e) => {
                    previousScrollOffsetRef.current = e.nativeEvent.contentOffset.y;
                }}
                scrollEventThrottle={16}
                maintainVisibleContentPosition={Platform.OS === 'web' ? undefined : { minIndexForVisible: 0 }}
                onContentSizeChange={(_w, h) => {
                    if (scrollAdjustRef.current) {
                        const delta = h - scrollAdjustRef.current.height;
                        scrollAdjustRef.current.height = h;
                        if (delta !== 0) {
                            const newOffset = Math.max(0, previousScrollOffsetRef.current + delta);
                            flatListRef.current?.scrollToOffset({ offset: newOffset, animated: false });
                            previousScrollOffsetRef.current = newOffset;
                        }
                    }
                    previousContentHeightRef.current = h;
                }}
                refreshControl={
                    <RefreshControl
                        refreshing={isRefreshing}
                        onRefresh={handleRefresh}
                        tintColor={MATCHES_COLORS.text}
                        titleColor={MATCHES_COLORS.muted}
                        title="Carregant historial..."
                    />
                }
                onEndReached={loadMoreMatches}
                onEndReachedThreshold={0.3}
                ListEmptyComponent={
                    loading || competitionLoading ? <ActivityIndicator accessibilityLabel="Carregant partits" color={MATCHES_COLORS.text} style={{ marginTop: 32 }} /> : <EmptyState message={scheduleMessage} detail={scheduleDetail} context={competitionLabel} />
                }
                ListHeaderComponentStyle={{ minHeight: 54, flexShrink: 0 }}
                ListHeaderComponent={
                    !loading && hasMoreHistory ? (
                        <TouchableOpacity
                            onPress={handleRefresh}
                            disabled={isRefreshing || competitionLoading}
                            accessibilityLabel="Carrega 10 partits anteriors"
                            style={{
                                alignSelf: 'center',
                                width: 44,
                                height: 44,
                                flexShrink: 0,
                                marginTop: 4,
                                marginBottom: 10,
                                alignItems: 'center',
                                justifyContent: 'center',
                                opacity: isRefreshing ? 0.5 : 1,
                            }}
                        >
                            {isRefreshing ? (
                                <ActivityIndicator size="small" color={MATCHES_COLORS.text} />
                            ) : (
                                <AppIcon name="chevrons-up" size={24} color={MATCHES_COLORS.text} />
                            )}
                        </TouchableOpacity>
                    ) : undefined
                }
                ListFooterComponent={
                    !loading && visibleCount < filteredFutureMatches.length ? (
                        <View style={{ alignItems: 'center', paddingVertical: 16 }}>
                            <ActivityIndicator size="small" color={MATCHES_COLORS.text} />
                            <Text style={{
                                color: MATCHES_COLORS.muted,
                                marginTop: 8,
                                fontSize: 14,
                                fontFamily: EDITORIAL.fontRegular
                            }}>
                                Carregant més partits...
                            </Text>
                        </View>
                    ) : !loading && !competitionLoading && displayedMatches.length > 0 ? (
                        <EmptyState message={scheduleMessage} detail={scheduleDetail} context={competitionLabel} />
                    ) : undefined
                }
                renderItem={({ item }) => {
                    if (item.type === 'month') {
                        return (
                            <View style={{ paddingTop: 12, paddingBottom: 12 }}>
                                <Text accessibilityRole="header" style={{ fontSize: 15, fontFamily: EDITORIAL.fontBold, color: MATCHES_COLORS.text }}>{item.label.charAt(0).toLocaleUpperCase('ca-ES') + item.label.slice(1)}</Text>
                            </View>
                        );
                    }
                    if ((item as any).type === 'season') {
                        const sh = item as SeasonHeader;
                        return (
                            <View style={{
                                flexDirection: 'row', alignItems: 'center',
                                marginVertical: 18, paddingHorizontal: 4,
                            }}>
                                <View style={{
                                    paddingVertical: 4,
                                }}>
                                    <Text style={{
                                        fontSize: 14, fontFamily: EDITORIAL.fontBold,
                                        color: MATCHES_COLORS.text, letterSpacing: 0,
                                    }}>
                                        Temporada {sh.season}
                                    </Text>
                                </View>
                            </View>
                        );
                    }
                    const m = item as MatchItem;
                    return (
                        <MatchCard
                            testID={`history-match-${m.id}`}
                            match={m}
                            grana
                            showCategory={false}
                            hasBroadcast={broadcastMatchIds.has(m.id)}
                            onPress={() => navigation.popTo('Map', { matchId: m.id })}
                        />
                    );
                }}
            />
        </SafeAreaView>    );
};


const EmptyState = ({ message, detail, context }: { message: string; detail?: string; context?: string }) => (
    <View style={{ alignItems: 'center', paddingTop: 32, paddingHorizontal: 16 }}>
        <Text accessibilityLabel={context ? `${message} Competició: ${context}.` : message} style={{
            color: MATCHES_COLORS.text,
            fontSize: 16,
            fontFamily: EDITORIAL.fontBold,
            textAlign: 'center',
        }}>
            {message}
        </Text>
        {!!detail && <Text style={{
            color: MATCHES_COLORS.muted,
            fontSize: 14,
            lineHeight: 20,
            fontFamily: EDITORIAL.fontRegular,
            textAlign: 'center',
            marginTop: 8,
        }}>{detail}</Text>}
    </View>
);


// MatchCard es va moure a components/MatchCard.tsx per a reutilització

export default MatchesScreen;
