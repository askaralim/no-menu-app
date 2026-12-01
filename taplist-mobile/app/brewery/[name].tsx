import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { LinearGradient } from 'expo-linear-gradient'
import { Link, type Href, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { trackEvent } from '@/lib/analytics'
import { listCapsuleVenueBadgeStyle } from '@/components/taplist/listCapsuleCardStyle'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { BackButton } from '@/components/taplist/BackButton'
import { CachedImage } from '@/components/taplist/CachedImage'
import { CityPickerModal } from '@/components/taplist/CityPickerModal'
import { CityPickerTrigger } from '@/components/taplist/CityPickerTrigger'
import {
  listCapsuleCardStyles,
  listCapsuleMetaStyle,
  listCapsuleTitleStyle,
} from '@/components/taplist/listCapsuleCardStyle'
import {
  BEER_CARD_GAP,
  BEER_CARD_PANEL_COLORS,
  BEER_CARD_PANEL_LOCATIONS,
} from '@/components/taplist/railCardStyle'
import { palette, spacing, typography } from '@/constants/design'
import { fetchMiniBrewery, searchMiniProducts, searchMiniProductsByBreweryId } from '@/lib/api/taplist'
import { useTaplistCity } from '@/lib/taplistCity'
import { useTaplistSupabaseReady } from '@/lib/useTaplistSupabaseReady'
import type { MiniProductSearchResult } from '@/lib/types'
import { localizedLocation, tr, useLanguage } from '@/lib/i18n'
import { localizeBeerStyle } from '@/lib/styleLocalization'

const CONTENT_MAX_WIDTH = 520
const LOGO_MAX_HEIGHT = 240

export default function BreweryScreen() {
  const { language, localized } = useLanguage()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const logoHeight = Math.min(LOGO_MAX_HEIGHT, (Math.min(width, CONTENT_MAX_WIDTH) - 2 * spacing.lg) * 3 / 4)
  const configured = useTaplistSupabaseReady()
  const { selectedCity, cities, canSelectCity, selectCity } = useTaplistCity()
  const { name, label } = useLocalSearchParams<{ name: string; label?: string }>()
  const [cityPickerVisible, setCityPickerVisible] = useState(false)
  const breweryName = typeof name === 'string' ? name.trim() : ''
  const breweryId = UUID_PATTERN.test(breweryName) ? breweryName : null
  const breweryQuery = useQuery({
    queryKey: ['taplist', 'mini-brewery', breweryName],
    queryFn: () => fetchMiniBrewery(breweryName),
    enabled: configured && breweryName.length > 0,
  })
  const productsQuery = useInfiniteQuery({
    queryKey: ['taplist', 'mini-brewery-products', selectedCity.city, breweryName],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => breweryId
      ? searchMiniProductsByBreweryId({
          breweryId,
          city: selectedCity.city,
          offset: pageParam,
          signal,
        })
      : searchMiniProducts({
          city: selectedCity.city,
          brewery: breweryName,
          offset: pageParam,
          signal,
        }),
    getNextPageParam: (lastPage) => lastPage.nextOffset ?? undefined,
    enabled: configured && breweryName.length > 0,
  })
  const brewery = breweryQuery.data?.brewery ?? null
  const products = dedupeProducts(productsQuery.data?.pages.flatMap((page) => page.results) ?? [])
  const routeLabel = typeof label === 'string' ? label.trim() : ''
  const fallbackName = routeLabel && !UUID_PATTERN.test(routeLabel) ? routeLabel : breweryId ? '' : breweryName
  const displayName = localized(brewery?.name_zh || brewery?.name_en, brewery?.name_en)
    || fallbackName || tr(language, '酒厂', 'Brewery')
  const origin = brewery ? localizedLocation(language, brewery) : ''

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent
    if (
      contentSize.height - layoutMeasurement.height - contentOffset.y < 240 &&
      productsQuery.hasNextPage &&
      !productsQuery.isFetchingNextPage
    ) {
      void productsQuery.fetchNextPage()
    }
  }

  return (
    <View style={styles.screen}>
      <View style={[styles.paddedContent, styles.toolbar, { paddingTop: insets.top + spacing.sm }]}>
        <BackButton inline />
        <CityPickerTrigger label={localized(selectedCity.label, selectedCity.label_en)} onPress={canSelectCity ? () => setCityPickerVisible(true) : undefined} />
      </View>
      <CityPickerModal
        visible={cityPickerVisible}
        cities={cities}
        selectedCity={selectedCity}
        onClose={() => setCityPickerVisible(false)}
        onSelect={(city) => {
          void selectCity(city)
          setCityPickerVisible(false)
        }}
      />
      <ScrollView
        style={styles.screen}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={handleScroll}
        contentContainerStyle={styles.scrollContent}>
        <View style={styles.paddedContent}>
          {brewery?.logo_url ? (
            <View style={[styles.logoHero, { height: logoHeight }]}>
              <CachedImage source={brewery.logo_url} contentFit="contain" style={styles.logoImage} />
            </View>
          ) : null}
          <View style={styles.header}>
            <Text style={styles.title}>{displayName}</Text>
            {language === 'zh' && brewery?.name_en && brewery.name_en !== displayName ? <Text style={styles.englishName}>{brewery.name_en}</Text> : null}
            {origin ? <Text style={styles.origin}>{origin}</Text> : null}
          </View>

        {!configured ? (
          <EmptyState body={tr(language, '尚未连接酒单服务。', 'Taplist service is not connected.')} />
        ) : breweryQuery.isLoading || productsQuery.isLoading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={palette.amber} />
            <Text style={styles.muted}>{tr(language, '正在加载酒厂酒款...', 'Loading brewery beers...')}</Text>
          </View>
        ) : breweryQuery.isError || productsQuery.isError ? (
          <EmptyState body={tr(language, '暂时无法加载酒厂酒款，请稍后重试。', 'Unable to load brewery beers. Please try again.')} />
        ) : products.length === 0 ? (
          <EmptyState body={tr(language, '这家酒厂暂无公开酒款。', 'This brewery has no public beers.')} />
        ) : (
          <View style={styles.list}>
            {products.map((product) => (
              <BreweryProductCard key={product.key} product={product} />
            ))}
            {productsQuery.isFetchingNextPage ? (
              <View style={styles.loadingMore}>
                <ActivityIndicator size="small" color={palette.amber} />
                <Text style={styles.muted}>{tr(language, '正在加载更多...', 'Loading more...')}</Text>
              </View>
            ) : null}
          </View>
        )}
        </View>
      </ScrollView>
    </View>
  )
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function BreweryProductCard({ product }: { product: MiniProductSearchResult }) {
  const { language, localized } = useLanguage()
  const beerStyle = localizeBeerStyle(product.beer_style, language, product.beer_style_en)
  const abv = typeof product.abv === 'number' ? `ABV ${product.abv}%` : null
  const meta = [beerStyle, abv].filter(Boolean).join(' · ')

  return (
    <Link href={`/product/${encodeURIComponent(product.key)}` as Href} asChild>
      <Pressable onPress={() => trackEvent('beer_opened', { product_id: product.product_id, drink_id: product.drink_id, source: 'brewery' })} style={({ pressed }) => [
        listCapsuleCardStyles.card,
        pressed && listCapsuleCardStyles.cardPressed,
      ]}>
        <View style={listCapsuleCardStyles.cardInner}>
          {product.image_url ? (
            <View style={listCapsuleCardStyles.artworkFrame}>
              <CachedImage
                accessibilityLabel={tr(language, `${product.name}酒款图片`, `${localized(product.name, product.name_en)} image`)}
                source={product.image_url}
                contentFit="contain"
                ossStyle="nm-thumb"
                style={listCapsuleCardStyles.artwork}
              />
            </View>
          ) : null}
          <View style={listCapsuleCardStyles.panel}>
            <LinearGradient
              colors={BEER_CARD_PANEL_COLORS}
              locations={BEER_CARD_PANEL_LOCATIONS}
              style={StyleSheet.absoluteFill}
            />
            <View style={listCapsuleCardStyles.panelContent}>
              <Text style={listCapsuleTitleStyle} numberOfLines={2} ellipsizeMode="tail">
                {localized(product.name, product.name_en)}
              </Text>
              {meta ? <Text style={[listCapsuleMetaStyle, styles.productMeta]}>{meta}</Text> : null}
              {product.venues.length > 0 ? (
                <>
                  <Text style={styles.availability}>{tr(language, `${product.venue_count} 家有售`, `Available at ${product.venue_count} bar${product.venue_count === 1 ? '' : 's'}`)}</Text>
                  <View style={styles.venueRow}>
                    {product.venues.slice(0, 2).map((venue) => (
                      <View key={venue.id} style={styles.venuePill}>
                        <Text style={styles.venuePillText} numberOfLines={1}>{localized(venue.name, venue.display_name_en)}</Text>
                      </View>
                    ))}
                  </View>
                </>
              ) : (
                <Text style={styles.unavailable}>{tr(language, '当前城市暂无供应', 'Not available in this city')}</Text>
              )}
            </View>
          </View>
        </View>
        <View pointerEvents="none" style={listCapsuleCardStyles.borderOverlay} />
      </Pressable>
    </Link>
  )
}

function dedupeProducts(products: MiniProductSearchResult[]) {
  const seen = new Set<string>()
  return products.filter((product) => {
    if (seen.has(product.key)) return false
    seen.add(product.key)
    return true
  })
}

function EmptyState({ body }: { body: string }) {
  return <View style={styles.empty}><Text style={styles.muted}>{body}</Text></View>
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.background },
  scrollContent: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center', paddingBottom: spacing.xxl },
  paddedContent: {
    width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center',
    paddingHorizontal: spacing.lg,
  },
  header: {
    paddingBottom: spacing.md, marginBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.hairline,
  },
  logoHero: {
    alignSelf: 'stretch', borderRadius: 12,
    backgroundColor: palette.panelElevated, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg,
  },
  logoImage: { width: '88%', height: '88%' },
  productMeta: { flex: 0 },
  title: { ...typography.headline, color: palette.text, fontSize: 27, lineHeight: 35, fontWeight: '600' },
  englishName: { ...typography.caption, color: palette.muted, marginTop: 2 },
  origin: { ...typography.caption, color: palette.muted, marginTop: 3 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.sm },
  loading: { paddingVertical: spacing.xxl, flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  loadingMore: { paddingVertical: spacing.md, flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, alignItems: 'center' },
  empty: { paddingVertical: spacing.xxl, borderTopWidth: 1, borderTopColor: palette.hairline },
  muted: { ...typography.caption, color: palette.muted },
  list: { gap: BEER_CARD_GAP },
  availability: { ...typography.micro, color: palette.tungsten, marginTop: spacing.xxs },
  venueRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.xxs },
  venuePill: listCapsuleVenueBadgeStyle,
  venuePillText: { ...typography.micro, color: palette.muted },
  unavailable: { ...typography.micro, color: palette.faint, marginTop: spacing.xxs },
})
