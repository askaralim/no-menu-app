import FontAwesome from '@expo/vector-icons/FontAwesome'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, type Href, useRouter } from 'expo-router'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, BackHandler, Keyboard, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'

import { BackButton } from '@/components/taplist/BackButton'
import { CachedImage } from '@/components/taplist/CachedImage'
import { CityPickerTrigger } from '@/components/taplist/CityPickerTrigger'
import { CityPickerModal } from '@/components/taplist/CityPickerModal'
import { palette, spacing, typography } from '@/constants/design'
import { asSearchBrewery, fetchSearchDiscovery, fetchSearchResults, type SearchBar, type SearchBrewery, type SearchIntent, type SearchResponse, type SearchStyleGroup } from '@/lib/api/search'
import { tr, useLanguage } from '@/lib/i18n'
import { recordSearchCompleted, recordSearchFailure, recordSearchResultOpened } from '@/lib/intelligenceAnalytics'
import { localizeBeerStyle } from '@/lib/styleLocalization'
import { useTaplistCity } from '@/lib/taplistCity'
import type { MiniProductSearchResult } from '@/lib/types'

const SEARCH_DEBOUNCE_MS = 300
const DISCOVERY_STALE_MS = 5 * 60_000
const PULL_BACK_THRESHOLD = 72
const SCROLL_TO_TOP_THRESHOLD = 240

export default function SearchScreen() {
  const { language, localized } = useLanguage()
  const insets = useSafeAreaInsets()
  const { selectedCity, cities, canSelectCity, selectCity } = useTaplistCity()
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null)
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null)
  const trackedSearchRef = useRef<{ key: string; requestId: string } | null>(null)
  const trackedFailureRef = useRef<string | null>(null)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [selectedStyleGroup, setSelectedStyleGroup] = useState<SearchStyleGroup | null>(null)
  const [showAllStyles, setShowAllStyles] = useState(false)
  const [cityPickerVisible, setCityPickerVisible] = useState(false)
  const [showScrollToTop, setShowScrollToTop] = useState(false)
  const trimmedQuery = query.trim()
  const isSearching = trimmedQuery.length > 0
  const effectiveQuery = selectedStyleGroup ? trimmedQuery : debouncedQuery
  const isDebouncing = isSearching && !selectedStyleGroup && debouncedQuery !== trimmedQuery

  const discoveryQuery = useQuery({
    queryKey: ['search-v1', 'discovery', selectedCity.city],
    queryFn: ({ signal }) => fetchSearchDiscovery(selectedCity.city, signal),
    staleTime: DISCOVERY_STALE_MS,
    retry: false,
  })
  const resultsQuery = useInfiniteQuery({
    queryKey: ['search-v1', 'query', selectedCity.city, effectiveQuery, selectedStyleGroup?.group_key],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => fetchSearchResults(selectedCity.city, selectedStyleGroup ? { style_group_id: selectedStyleGroup.group_key } : { query: effectiveQuery }, pageParam, signal),
    getNextPageParam: page => page.page.next_offset ?? undefined,
    enabled: effectiveQuery.length > 0,
    retry: false,
  })
  const firstPage = resultsQuery.data?.pages[0]
  const searchKey = JSON.stringify([selectedCity.city, selectedStyleGroup?.group_key ?? effectiveQuery, Boolean(selectedStyleGroup)])
  const searchId = trackedSearchRef.current?.key === searchKey ? trackedSearchRef.current.requestId : firstPage?.requestId
  const intent = firstPage?.intent
  const results = dedupeResults(resultsQuery.data?.pages.filter(page => page.intent === intent).flatMap(page => page.results) ?? [], intent)

  useEffect(() => {
    setShowScrollToTop(false)
    scrollRef.current?.scrollTo({ y: 0, animated: false })
  }, [selectedCity.city, selectedStyleGroup?.group_key, trimmedQuery])

  useEffect(() => {
    if (!trimmedQuery) { setDebouncedQuery(''); setSelectedStyleGroup(null); return }
    if (selectedStyleGroup) return
    const timer = setTimeout(() => setDebouncedQuery(trimmedQuery), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [selectedStyleGroup, trimmedQuery])

  useEffect(() => {
    if (!isSearching) return
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { clearSearch(); return true })
    return () => subscription.remove()
  }, [isSearching])

  useEffect(() => {
    if (!isSearching || isDebouncing || !resultsQuery.isSuccess || !firstPage || !effectiveQuery) return
    if (trackedSearchRef.current?.key === searchKey) return
    trackedSearchRef.current = { key: searchKey, requestId: firstPage.requestId }
    const count = dedupeResults(firstPage.results, firstPage.intent).length
    recordSearchCompleted({ city: selectedCity.city, city_code: firstPage.city_code, requestId: firstPage.requestId },
      selectedStyleGroup ? 'style' : 'text', count, firstPage.intent)
  }, [effectiveQuery, firstPage, isDebouncing, isSearching, resultsQuery.isSuccess, searchKey, selectedCity.city, selectedStyleGroup])

  const failedQuery = isSearching ? resultsQuery : discoveryQuery
  const failureStage = !isSearching ? 'discovery' : resultsQuery.isFetchNextPageError ? 'pagination' : 'query'
  useEffect(() => {
    if (isDebouncing || !failedQuery.isError) return
    const key = `${selectedCity.city}:${failureStage}:${failedQuery.errorUpdatedAt}`
    if (trackedFailureRef.current === key) return
    trackedFailureRef.current = key
    recordSearchFailure(selectedCity.city, failureStage)
  }, [failedQuery.error, failedQuery.errorUpdatedAt, failedQuery.isError, failureStage, isDebouncing, selectedCity.city])

  function clearSearch() {
    setQuery(''); setDebouncedQuery(''); setSelectedStyleGroup(null); trackedSearchRef.current = null
    inputRef.current?.blur(); Keyboard.dismiss()
  }
  function selectStyle(style: SearchStyleGroup) {
    const label = language === 'en' ? style.name_en : style.name_zh
    setQuery(label); setDebouncedQuery(''); setSelectedStyleGroup(style)
  }
  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (!isSearching) return
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent
    setShowScrollToTop(contentOffset.y >= SCROLL_TO_TOP_THRESHOLD)
    if (contentOffset.y < 0) return
    if (contentSize.height - layoutMeasurement.height - contentOffset.y < 240 && resultsQuery.hasNextPage && !resultsQuery.isFetchingNextPage) void resultsQuery.fetchNextPage()
  }
  function handleScrollEndDrag(event: NativeSyntheticEvent<NativeScrollEvent>) {
    if (Platform.OS !== 'ios' || !isSearching) return
    if (event.nativeEvent.contentOffset.y <= -PULL_BACK_THRESHOLD) clearSearch()
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <CityPickerModal firstPartyOnly visible={cityPickerVisible} cities={cities} selectedCity={selectedCity} onClose={() => setCityPickerVisible(false)} onSelect={city => { setCityPickerVisible(false); void selectCity(city) }} />
      <ScrollView ref={scrollRef} style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: spacing.sm, paddingBottom: insets.bottom + 96 }]} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} scrollEventThrottle={16} onScroll={handleScroll} onScrollEndDrag={handleScrollEndDrag} alwaysBounceVertical={isSearching}
        refreshControl={isSearching && Platform.OS === 'android' ? <RefreshControl refreshing={false} onRefresh={clearSearch} colors={[palette.amber]} progressBackgroundColor={palette.panelElevated} /> : undefined}>
        <View style={[styles.header, !isSearching && styles.browseHeader]}>
          {isSearching ? (
            <BackButton inline accessibilityLabel={tr(language, '清空搜索并返回发现页', 'Clear search and return to discovery')} onPress={clearSearch} />
          ) : null}
          <View style={styles.headerCity}><CityPickerTrigger label={localized(selectedCity.label, selectedCity.label_en)} onPress={canSelectCity ? () => setCityPickerVisible(true) : undefined} /></View>
          <View style={styles.inputFrame}>
            <FontAwesome name="search" size={17} color={palette.faint} />
            <TextInput ref={inputRef} accessibilityLabel={tr(language, '搜索本城酒吧和在售酒款', 'Search local bars and beers on tap')} placeholder={tr(language, '搜索酒吧 / 酒厂 / 风格 / 酒款', 'Search bar / brewery / style / beer')} placeholderTextColor={palette.faint} value={query} onChangeText={value => { setSelectedStyleGroup(null); setQuery(value) }} onSubmitEditing={() => setDebouncedQuery(trimmedQuery)} autoCorrect={false} autoCapitalize="none" returnKeyType="search" selectionColor={palette.amber} style={styles.input} />
            {query.length ? <Pressable accessibilityRole="button" accessibilityLabel={tr(language, '清空搜索', 'Clear search')} onPress={clearSearch} hitSlop={10}><FontAwesome name="times-circle" size={18} color={palette.faint} /></Pressable> : null}
          </View>
        </View>

        {!isSearching ? (
          <Text style={styles.searchExample}>{tr(language, '试试搜索 酒厂 + 风格', 'Try searching brewery + style')}</Text>
        ) : Platform.OS !== 'web' ? (
          <Text style={[styles.pullGuide, styles.pullGuideSpacing]}>{tr(language, '下拉可返回浏览', 'Pull down to return to browse')}</Text>
        ) : null}
        {!isSearching ? (
          <Discovery loading={discoveryQuery.isLoading} error={discoveryQuery.isError} styles={discoveryQuery.data?.style_groups ?? []} hasActiveItems={discoveryQuery.data?.has_active_items ?? true} directoryCounts={discoveryQuery.data?.directories ?? null} showAllStyles={showAllStyles} onToggleStyles={() => setShowAllStyles(value => !value)} onSelectStyle={selectStyle} onRetry={() => void discoveryQuery.refetch()} />
        ) : isDebouncing || resultsQuery.isLoading ? <Loading label={tr(language, '正在搜索...', 'Searching...')} />
          : resultsQuery.isError ? <EmptyState title={tr(language, '搜索暂时不可用', 'Search is temporarily unavailable')} body={tr(language, '没有把服务异常显示成空结果，请稍后重试。', 'The service error was not shown as an empty result. Please try again.')}><RetryButton label={tr(language, '重新搜索', 'Search again')} onPress={() => void resultsQuery.refetch()} /></EmptyState>
            : firstPage && results.length === 0 ? <EmptyState title={emptyTitle(firstPage.intent, language)} body={tr(language, `“${query.trim()}”在${selectedCity.label}暂无符合条件的结果。`, `No matching result for “${query.trim()}” in ${localized(selectedCity.label, selectedCity.label_en)}.`)} />
              : firstPage ? <SearchResults response={firstPage} results={results} city={selectedCity.city} searchId={searchId} loadingMore={resultsQuery.isFetchingNextPage} hasMore={!!resultsQuery.hasNextPage} /> : null}
      </ScrollView>
      {isSearching && !isDebouncing && !resultsQuery.isError && results.length > 0 && showScrollToTop ? (
        <View pointerEvents="box-none" style={[styles.content, styles.scrollToTopRail]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr(language, '返回顶部', 'Back to top')}
            onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
            style={({ pressed }) => [styles.scrollToTopButton, pressed && styles.pressed]}>
            <FontAwesome name="angle-up" size={24} color={palette.tungsten} />
          </Pressable>
        </View>
      ) : null}
    </SafeAreaView>
  )
}

function Discovery({ loading, error, styles: styleRows, hasActiveItems, directoryCounts, showAllStyles, onToggleStyles, onSelectStyle, onRetry }: {
  loading: boolean; error: boolean; styles: SearchStyleGroup[]; hasActiveItems: boolean; directoryCounts: { bars_count: number; breweries_count: number } | null; showAllStyles: boolean; onToggleStyles: () => void; onSelectStyle: (style: SearchStyleGroup) => void; onRetry: () => void
}) {
  const { language } = useLanguage()
  const router = useRouter()
  const breweryCount = directoryCounts?.breweries_count
  const breweryCountLabel = breweryCount === undefined ? null : breweryCount === 0
    ? tr(language, '暂无酒厂在当前城市供应酒款', 'No breweries have beers on tap in this city')
    : tr(language, `当前城市有 ${breweryCount} 家酒厂的酒在售`, `Beers from ${breweryCount} ${breweryCount === 1 ? 'brewery' : 'breweries'} on tap in this city`)
  if (loading) return <Loading label={tr(language, '正在读取本城搜索目录...', 'Loading local search directory...')} />
  if (error) return <EmptyState title={tr(language, '发现页暂时不可用', 'Discovery is temporarily unavailable')} body={tr(language, '搜索数据没有成功同步，请稍后重试。', 'Search data has not synchronized successfully. Please try again.')}><RetryButton label={tr(language, '重新加载', 'Reload')} onPress={onRetry} /></EmptyState>
  const stylesShown = showAllStyles ? styleRows : styleRows.slice(0, 6)
  return (
    <View style={styles.discovery}>
      {!hasActiveItems ? <View style={styles.notice}><Text style={styles.noticeTitle}>{tr(language, '本城暂时没有在售酒款', 'No beers are currently on tap in this city')}</Text><Text style={styles.noticeBody}>{tr(language, '仍可在「今晚」查看公开酒吧。', 'You can still find public bars in Tonight.')}</Text></View> : null}
      {styleRows.length ? <View style={styles.section}>
        <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>{tr(language, '风格', 'Styles')}</Text>{styleRows.length > 6 ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: showAllStyles }} onPress={onToggleStyles} hitSlop={6} style={({ pressed }) => [styles.sectionActionButton, pressed && styles.pressed]}><Text style={styles.sectionAction}>{showAllStyles ? tr(language, '收起', 'Less') : tr(language, '全部风格', 'All styles')}</Text><FontAwesome name={showAllStyles ? 'angle-up' : 'angle-down'} size={14} color={palette.tungsten} /></Pressable> : null}</View>
        <View style={styles.styleGrid}>{stylesShown.map(style => <Pressable key={style.group_key} accessibilityRole="button" onPress={() => onSelectStyle(style)} style={({ pressed }) => [styles.styleTile, pressed && styles.styleTilePressed]}><View style={styles.styleTileTop}><Text style={styles.styleName} numberOfLines={1}>{language === 'en' ? style.name_en : style.name_zh}</Text><FontAwesome name="angle-right" size={14} color={palette.faint} /></View><Text style={styles.styleCount}>{tr(language, `${style.product_count} 款在售`, `${style.product_count} on tap`)}</Text></Pressable>)}</View>
      </View> : null}
      <View style={styles.directorySection}>
        <Pressable accessibilityRole="link" onPress={() => router.push('/breweries' as Href)} style={({ pressed }) => [styles.directoryCard, pressed && styles.directoryCardPressed]}><View style={styles.directoryIcon}><FontAwesome name="industry" size={15} color={palette.amber} /></View><View style={styles.directoryCopy}><Text style={styles.directoryTitle}>{tr(language, '酒厂', 'Breweries')}</Text>{breweryCountLabel ? <Text style={styles.directoryCount}>{breweryCountLabel}</Text> : null}</View><FontAwesome name="angle-right" size={18} color={palette.faint} /></Pressable>
      </View>
    </View>
  )
}

function SearchResults({ response, results, city, searchId, loadingMore, hasMore }: { response: SearchResponse; results: Array<SearchBar | SearchBrewery | MiniProductSearchResult>; city: string; searchId?: string; loadingMore: boolean; hasMore: boolean }) {
  const { language } = useLanguage()
  const router = useRouter()
  const condition = response.intent === 'brewery_style' ? `${response.criteria?.brewery_name} · ${response.criteria?.style_label}` : null
  const context = { city, city_code: response.city_code, requestId: searchId }
  return <View style={styles.results}>
    <View style={styles.resultHeader}><Text style={styles.resultTitle}>{resultTitle(response.intent, language)}</Text>{condition ? <Text style={styles.condition}>{condition}</Text> : null}</View>
    {response.alternate?.intent === 'bar' && response.alternate.slug ? <Pressable onPress={() => { recordSearchResultOpened('bar', undefined, context, {}, 'search_alternate'); router.push(`/bar/${response.alternate?.slug}?source=search_alternate` as Href) }} style={({ pressed }) => [styles.alternate, pressed && styles.pressed]}><Text style={styles.alternateText}>{tr(language, `也可打开同名酒吧“${response.alternate.label}”`, `Open the bar with the same name: “${response.alternate.label}”`)}</Text><FontAwesome name="angle-right" size={15} color={palette.amber} /></Pressable>
      : response.alternate?.intent === 'brewery' && response.alternate.route_key ? <Pressable onPress={() => { recordSearchResultOpened('brewery', undefined, context, { company_id: response.alternate?.route_key }, 'search_alternate'); router.push(`/brewery/${encodeURIComponent(response.alternate?.route_key ?? '')}` as Href) }} style={({ pressed }) => [styles.alternate, pressed && styles.pressed]}><Text style={styles.alternateText}>{tr(language, `也可查看同名酒厂“${response.alternate.label}”`, `View the brewery with the same name: “${response.alternate.label}”`)}</Text><FontAwesome name="angle-right" size={15} color={palette.amber} /></Pressable> : null}
    {response.intent === 'bar' ? (results as SearchBar[]).map((bar, index) => <BarResult key={bar.id} bar={bar} onPress={() => {
      const position = index + 1
      recordSearchResultOpened('bar', position, context, { tenant_id: bar.id })
    }} />) : response.intent === 'brewery' ? (results as SearchBrewery[]).map((brewery, index) => <BreweryResult key={brewery.brewery_key} brewery={brewery} onPress={() => recordSearchResultOpened('brewery', index + 1, context, { company_id: brewery.company_id })} />)
      : (results as MiniProductSearchResult[]).map((drink, index) => <DrinkResult key={drink.key} drink={drink} onPress={() => {
        const position = index + 1
        recordSearchResultOpened('beer', position, context, { product_id: drink.product_id, source_drink_id: drink.drink_id })
      }} />)}
    {loadingMore ? <Loading label={tr(language, '正在加载更多...', 'Loading more...')} compact /> : !hasMore ? <Text style={styles.listEnd}>{tr(language, '已显示全部结果', 'All results shown')}</Text> : null}
  </View>
}

function BarResult({ bar, onPress }: { bar: SearchBar; onPress: () => void }) {
  const { language, localized } = useLanguage()
  const location = localized(bar.district, bar.district_en) || localized(bar.address, bar.address_en)
  return <View style={styles.entityItem}><Link href={`/bar/${bar.slug}` as Href} asChild><Pressable onPress={onPress} style={({ pressed }) => pressed && styles.pressed}><View style={styles.entityRow}><View style={styles.entityImageFrame}>{bar.cover_image_url ? <CachedImage source={bar.cover_image_url} ossStyle="nm-thumb" style={styles.entityImage} /> : <FontAwesome name="map-marker" size={20} color={palette.faint} />}</View><View style={styles.entityCopy}><Text style={styles.entityTitle} numberOfLines={2}>{localized(bar.display_name, bar.display_name_en)}</Text>{location ? <Text style={styles.entityMeta} numberOfLines={1}>{location}</Text> : null}<Text style={styles.entityCount}>{tr(language, `在售 ${bar.active_item_count} 款`, `${bar.active_item_count} on tap`)}</Text></View><FontAwesome name="angle-right" size={17} color={palette.faint} /></View></Pressable></Link></View>
}

function BreweryResult({ brewery, onPress }: { brewery: SearchBrewery; onPress: () => void }) {
  const { language, localized } = useLanguage()
  const row = asSearchBrewery(brewery)
  return <View style={styles.entityItem}><Link href={`/brewery/${encodeURIComponent(brewery.route_key)}` as Href} asChild><Pressable onPress={onPress} style={({ pressed }) => pressed && styles.pressed}><View style={styles.entityRow}><View style={styles.entityImageFrame}>{row.logo_url ? <CachedImage source={row.logo_url} ossStyle="nm-thumb" contentFit="contain" style={styles.entityImage} /> : <FontAwesome name="industry" size={18} color={palette.faint} />}</View><View style={styles.entityCopy}><Text style={styles.entityTitle} numberOfLines={2}>{localized(row.display_name, row.name_en)}</Text><Text style={styles.entityCount}>{tr(language, `当前城市在售 ${row.product_count} 款`, `${row.product_count} available in this city`)}</Text></View><FontAwesome name="angle-right" size={17} color={palette.faint} /></View></Pressable></Link></View>
}

function DrinkResult({ drink, onPress }: { drink: MiniProductSearchResult; onPress: () => void }) {
  const { language, localized } = useLanguage()
  const styleLine = [localized(drink.brewery, drink.brewery_en), cleanConsumerStyleLabel(localizeBeerStyle(drink.beer_style, language, drink.beer_style_en)), typeof drink.abv === 'number' ? `ABV ${drink.abv}%` : null]
    .filter(Boolean)
    .join(' · ')
  const hasSupply = drink.venue_count > 0

  return (
    <View style={styles.resultItem}>
      <Link href={`/product/${encodeURIComponent(drink.key)}` as Href} asChild>
        <Pressable
          onPress={onPress}
          style={({ pressed }) => [styles.drinkPressable, pressed && styles.pressed]}>
          <View style={styles.drinkRowInner}>
            <View style={styles.searchArtwork}>
              {drink.image_url ? (
                <CachedImage
                  accessibilityLabel={tr(language, `${drink.name}酒标`, `${localized(drink.name, drink.name_en)} label`)}
                  source={drink.image_url}
                  ossStyle="nm-thumb"
                  style={styles.searchArtworkImage}
                />
              ) : null}
            </View>
            <View style={styles.drinkCopy}>
              <Text style={styles.resultName} numberOfLines={2}>{localized(drink.name, drink.name_en)}</Text>
              {styleLine ? <Text style={styles.drinkStyle}>{styleLine}</Text> : null}
              <Text style={[styles.supplyLine, hasSupply && styles.supplyLineAvailable]}>
                {hasSupply ? tr(language, `本城 ${drink.venue_count} 家有售`, `Available at ${drink.venue_count} bar${drink.venue_count === 1 ? '' : 's'}`) : tr(language, '当前城市暂无供应', 'Not available in this city')}
              </Text>
              {drink.venues.length > 0 ? (
                <View style={styles.venuePills}>
                  {drink.venues.slice(0, 2).map(venue => <View key={venue.id} style={styles.venuePill}><Text style={styles.venuePillText} numberOfLines={1}>{localized(venue.name, venue.display_name_en)}</Text></View>)}
                  {drink.venue_count > 2 ? <Text style={styles.moreVenues}>+{drink.venue_count - 2}</Text> : null}
                </View>
              ) : null}
            </View>
          </View>
        </Pressable>
      </Link>
    </View>
  )
}

function dedupeResults(results: SearchResponse['results'], intent?: SearchIntent) {
  const seen = new Set<string>()
  return results.filter(result => { const key = intent === 'bar' ? (result as SearchBar).id : intent === 'brewery' ? (result as SearchBrewery).brewery_key : (result as MiniProductSearchResult).key; if (!key || seen.has(key)) return false; seen.add(key); return true })
}
function resultTitle(intent: SearchIntent, language: 'zh' | 'en') { return intent === 'bar' ? tr(language, '酒吧', 'Bars') : intent === 'brewery' ? tr(language, '酒厂', 'Breweries') : tr(language, '当前城市在售', 'On tap in this city') }
function emptyTitle(intent: SearchIntent, language: 'zh' | 'en') { return intent === 'bar' ? tr(language, '没有匹配的酒吧', 'No matching bars') : intent === 'brewery' ? tr(language, '没有匹配的酒厂', 'No matching breweries') : tr(language, '没有匹配的在售酒款', 'No matching beers on tap') }
function cleanConsumerStyleLabel(value: string | null | undefined) { return value?.replace(/\s*[（(]\s*(?:未细分|集合)\s*[）)]\s*/g, '').replace(/^未细分$/, '').trim() ?? '' }
function Loading({ label, compact = false }: { label: string; compact?: boolean }) { return <View style={[styles.loading, compact && styles.loadingCompact]}><ActivityIndicator size={compact ? 'small' : 'large'} color={palette.amber} /><Text style={styles.muted}>{label}</Text></View> }
function RetryButton({ label, onPress }: { label: string; onPress: () => void }) { return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.retry, pressed && styles.pressed]}><Text style={styles.retryText}>{label}</Text></Pressable> }
function EmptyState({ title, body, children }: { title: string; body: string; children?: ReactNode }) { return <View style={styles.empty}><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyBody}>{body}</Text>{children}</View> }

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.background }, content: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: spacing.lg },
  scrollToTopRail: { position: 'absolute', bottom: spacing.md, alignItems: 'flex-end' },
  scrollToTopButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(211,154,69,0.28)', backgroundColor: palette.panelElevated, alignItems: 'center', justifyContent: 'center' },
  header: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xl },
  browseHeader: { marginBottom: spacing.xs },
  headerCity: { maxWidth: '30%', flexShrink: 1 },
  pullGuide: { ...typography.micro, color: palette.muted },
  pullGuideSpacing: { marginTop: -spacing.md, marginBottom: spacing.md },
  searchExample: { ...typography.caption, color: '#9B9284', marginBottom: spacing.lg },
  inputFrame: { flex: 1, minWidth: 0, height: 48, borderRadius: 12, borderWidth: 1, borderColor: palette.hairline, backgroundColor: palette.panel, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm }, input: { ...typography.body, flex: 1, height: '100%', color: palette.text, paddingHorizontal: 0 },
  discovery: { gap: 40 }, section: { gap: 14 }, sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, sectionTitle: { ...typography.title, color: palette.text, fontSize: 17, lineHeight: 24 }, sectionActionButton: { minHeight: 36, paddingHorizontal: spacing.sm, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(211,154,69,0.28)', backgroundColor: palette.panelElevated, flexDirection: 'row', alignItems: 'center', gap: spacing.xs }, sectionAction: { ...typography.caption, color: palette.tungsten, fontWeight: '600' }, styleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, styleTile: { width: '48%', minHeight: 68, flexGrow: 1, borderRadius: 12, borderWidth: 1, borderColor: palette.hairline, backgroundColor: palette.panelElevated, paddingHorizontal: 14, paddingVertical: spacing.sm, justifyContent: 'center', gap: spacing.xxs }, styleTileTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs }, styleTilePressed: { opacity: 0.78, backgroundColor: palette.bgSoft }, styleName: { ...typography.caption, color: palette.text, fontWeight: '600', flex: 1 }, styleCount: { ...typography.micro, color: palette.muted },
  directorySection: { borderTopWidth: 1, borderTopColor: 'rgba(245,241,232,0.24)', paddingTop: spacing.lg }, directoryCard: { minHeight: 76, width: '100%', flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: 12, borderWidth: 1, borderColor: palette.hairline, backgroundColor: palette.panelElevated, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }, directoryCardPressed: { opacity: 0.78, backgroundColor: palette.bgSoft }, directoryIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(211,154,69,0.10)' }, directoryCopy: { flex: 1, minWidth: 0 }, directoryTitle: { ...typography.body, color: palette.text, fontWeight: '600' }, directoryCount: { ...typography.caption, color: palette.muted, marginTop: 2 }, notice: { borderLeftWidth: 2, borderLeftColor: palette.amber, paddingLeft: spacing.md, gap: spacing.xs }, noticeTitle: { ...typography.caption, color: palette.text, fontWeight: '600' }, noticeBody: { ...typography.caption, color: palette.muted },
  results: { gap: 0 }, resultHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.sm }, resultTitle: { ...typography.title, color: palette.text, fontSize: 17 }, condition: { ...typography.micro, color: palette.tungsten, flexShrink: 1, textAlign: 'right' }, alternate: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, borderRadius: 8, backgroundColor: 'rgba(184,138,61,0.09)', paddingHorizontal: spacing.md, marginBottom: spacing.sm }, alternateText: { ...typography.caption, color: palette.amber, flex: 1 },
  entityItem: { width: '100%' }, entityRow: { width: '100%', minHeight: 90, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line, paddingVertical: spacing.md }, entityImageFrame: { width: 58, height: 58, borderRadius: 8, overflow: 'hidden', backgroundColor: palette.panelElevated, alignItems: 'center', justifyContent: 'center' }, entityImage: { width: '100%', height: '100%' }, entityCopy: { flex: 1, minWidth: 0 }, entityTitle: { ...typography.title, color: palette.text, fontSize: 17, lineHeight: 22 }, entityMeta: { ...typography.caption, color: palette.muted, marginTop: 3 }, entityCount: { ...typography.micro, color: palette.tungsten, marginTop: spacing.xs },
  resultItem: { borderBottomWidth: 1, borderBottomColor: 'rgba(245,241,230,0.12)', paddingBottom: spacing.lg, marginBottom: spacing.lg }, drinkPressable: { paddingTop: spacing.sm }, drinkRowInner: { flexDirection: 'row', gap: spacing.lg, alignItems: 'flex-start' }, searchArtwork: { width: 72, height: 72, borderRadius: 8, overflow: 'hidden', backgroundColor: palette.black }, searchArtworkImage: { width: '100%', height: '100%' }, drinkCopy: { flex: 1, minWidth: 0 }, resultName: { ...typography.displayL, color: palette.text, fontSize: 22, lineHeight: 28 }, drinkStyle: { ...typography.caption, color: palette.faint, marginTop: spacing.xxs, lineHeight: 18 }, supplyLine: { ...typography.micro, color: palette.faint, marginTop: spacing.xs, lineHeight: 16 }, supplyLineAvailable: { color: palette.amber }, venuePills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs }, venuePill: { maxWidth: '100%', borderRadius: 5, borderWidth: 1, borderColor: 'rgba(198,168,117,0.24)', paddingHorizontal: spacing.xs, paddingVertical: 2 }, venuePillText: { ...typography.micro, color: palette.muted, fontSize: 10, lineHeight: 14 }, moreVenues: { ...typography.micro, color: palette.faint, alignSelf: 'center' },
  loading: { paddingVertical: spacing.xxl, alignItems: 'center', justifyContent: 'center', gap: spacing.sm }, loadingCompact: { paddingVertical: spacing.lg, flexDirection: 'row' }, muted: { ...typography.caption, color: palette.muted }, empty: { paddingVertical: spacing.xxl, borderTopWidth: 1, borderTopColor: palette.hairline, gap: spacing.sm }, emptyTitle: { ...typography.title, color: palette.text }, emptyBody: { ...typography.body, color: palette.muted }, retry: { alignSelf: 'flex-start', marginTop: spacing.xs, paddingVertical: spacing.xs }, retryText: { ...typography.caption, color: palette.amber }, listEnd: { ...typography.micro, color: palette.faint, textAlign: 'center', paddingVertical: spacing.lg }, pressed: { opacity: 0.72 },
})
