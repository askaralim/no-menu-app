import FontAwesome from '@expo/vector-icons/FontAwesome'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useIntelligenceDetail } from '@/lib/useIntelligenceDetail'
import { type Href, router, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { AtmosphereImage } from '@/components/taplist/AtmosphereImage'
import { RefreshNotice } from '@/components/taplist/RefreshNotice'
import { withOssImageStyle } from '@/lib/ossImageUrl'
import { BackButton } from '@/components/taplist/BackButton'
import { BeerRoadmapSection } from '@/components/taplist/BeerRoadmapSection'
import { DrinkLightAction, DrinkLightFeedback, useDrinkLightController } from '@/components/taplist/DrinkLightSection'
import { DrinkRecordSuccessSheet } from '@/components/taplist/DrinkRecordSuccessSheet'
import { CachedImage } from '@/components/taplist/CachedImage'
import { defaultBeerArtwork } from '@/components/taplist/defaultBeerArtwork'
import { ShareImagePreviewModal } from '@/components/taplist/ShareImagePreviewModal'
import { ShareableBeerImage, type ShareableBeerImageHandle } from '@/components/taplist/ShareableBeerImage'
import { palette, spacing, typography } from '@/constants/design'
import { TAPLIST_LEGAL_DISCLAIMER, TAPLIST_LEGAL_DISCLAIMER_EN } from '@/constants/compliance'
import { displayServingOptions, formatPrimaryBrewery, localizeServingLabel } from '@/lib/formatTaplist'
import { fetchPublicDrink } from '@/lib/api/taplist'
import { getMyDrinkInsights, getMyDrinkState } from '@/lib/api/drinkLog'
import { useTaplistSupabaseReady } from '@/lib/useTaplistSupabaseReady'
import { partitionPublicDrinks } from '@/lib/types'
import type { PublicDrinkRow, PublicProductVenue, PublicServingOption, PublicTaplistDrinksRpc, PublicTaplistTenantRpc, PublicTenantDetail } from '@/lib/types'
import { localizedLocation, tr, useLanguage } from '@/lib/i18n'
import { localizeBeerStyle } from '@/lib/styleLocalization'

export default function BeerDetailScreen() {
  const { language, localized } = useLanguage()
  const insets = useSafeAreaInsets()
  const shareableRef = useRef<ShareableBeerImageHandle>(null)
  const [isSavingBeer, setIsSavingBeer] = useState(false)
  const [beerPreviewUri, setBeerPreviewUri] = useState<string | null>(null)
  const { slug, drinkId, fromPush, discovery } = useLocalSearchParams<{
    slug: string
    drinkId: string
    fromPush?: string
    discovery?: string
  }>()
  const configured = useTaplistSupabaseReady()

  const detailQuery = useQuery({
    queryKey: ['taplist', 'drink', slug, drinkId],
    queryFn: () => fetchPublicDrink(slug, drinkId),
    enabled: configured && !!slug && !!drinkId,
  })

  const queryClient = useQueryClient()
  const listPreview = useMemo(() => {
    const bar = queryClient.getQueryData<PublicTaplistTenantRpc>(['taplist', 'tenant', slug])
    if (!bar?.ok || bar.tenant.slug !== slug) return null
    const list = queryClient.getQueryData<PublicTaplistDrinksRpc>(['taplist', 'drinks', bar.tenant.id])
    if (!list?.ok) return null
    const row = partitionPublicDrinks(list).allForLookup.find(item => item.id === drinkId)
    return row ? { tenant: bar.tenant, drink: row } : null
  }, [queryClient, slug, drinkId])

  const detailResult = detailQuery.data
  const confirmed = detailResult?.ok ? detailResult : null
  const visible = detailResult === undefined && configured ? listPreview : confirmed
  const tenant = visible?.tenant
  const drink = visible?.drink
  const thumbnail = useMemo(() => {
    if (!drink?.image_url || drink.image_url !== listPreview?.drink.image_url) return undefined
    const uri = withOssImageStyle(drink.image_url, 'nm-thumb')
    return uri ? { uri } : undefined
  }, [drink?.image_url, listPreview])
  useIntelligenceDetail('beer_opened', { tenant_id: confirmed?.tenant.id, source_drink_id: confirmed?.drink.id, product_id: confirmed?.drink.product_id }, fromPush === '1' ? 'push' : 'direct')
  const primaryBreweryName = drink
    ? formatPrimaryBrewery(drink.beer?.brewery, drink.brand_name)
    : null
  const primaryBreweryKey = drink?.beer?.brewery_ref?.id || primaryBreweryName
  const primaryBrewery = drink
    ? formatPrimaryBrewery(
        localized(
          drink.beer?.brewery_ref?.display_name || drink.beer?.brewery,
          drink.beer?.brewery_ref?.display_name_en || drink.beer?.brewery_en,
        ),
        drink.brand_name,
      )
    : null
  const collabBreweries = (drink?.beer?.collab_breweries ?? [])
    .map((brewery) => brewery.trim())
    .filter((brewery) => brewery && brewery !== primaryBreweryName)
    .slice(0, 3)
  const artworkUrl = drink?.image_url
  const servingOptions = confirmed ? displayServingOptions(confirmed.drink.serving_options) : []
  const servingGroups = groupServingOptions(servingOptions)
  const metadata = drink ? beerMetadata(drink, language) : []
  const productVenues = detailResult?.ok
    ? discovery === 'product' && detailResult.venues?.length
      ? detailResult.venues
      : tenant && drink
        ? [sourceVenue(tenant, drink)]
        : []
    : []
  const isResolvingDrink = configured && detailQuery.isPending && !drink
  const drinkLogStateQuery = useQuery({
    queryKey: ['drink-log', 'state', drink?.id],
    queryFn: () => getMyDrinkState(drink!.id),
    enabled: Boolean(drink?.id),
  })
  const canSaveBeer = Boolean(confirmed && !isSavingBeer && !drinkLogStateQuery.isPending)
  const drinkLightController = useDrinkLightController({
    drinkId: drink?.id ?? '',
    tenantId: tenant?.id ?? '',
  })
  const insightsQuery = useQuery({
    queryKey: ['drink-log', 'insights'],
    queryFn: () => getMyDrinkInsights(),
    enabled: Boolean(drinkLightController.lastResult?.created_venue),
  })
  const handleReviewTonight = () => {
    drinkLightController.clearLastResult()
    setTimeout(() => router.push('/tonight-recap' as Href), 250)
  }

  useEffect(() => {
    if (fromPush !== '1' || isResolvingDrink || !configured) return
    if (detailResult?.ok === false && detailResult.code.startsWith('tenant_')) {
      router.replace('/')
    } else if (detailResult?.ok === false) {
      router.replace(`/bar/${slug}?fromPush=1`)
    }
  }, [configured, detailResult, fromPush, isResolvingDrink, slug])

  const handlePreviewBeerImage = async () => {
    if (!confirmed || isSavingBeer) return
    if (drinkLogStateQuery.isPending) return
    if (drinkLogStateQuery.isError) {
      Alert.alert(tr(language, '暂时无法生成图片', 'Unable to create image'), tr(language, '无法确认这款酒的喝过状态，请稍后重试。', 'Unable to confirm your beer history. Please try again.'))
      void drinkLogStateQuery.refetch()
      return
    }
    try {
      setIsSavingBeer(true)
      const uri = await shareableRef.current?.capture()
      if (!uri) {
        Alert.alert(tr(language, '生成失败', 'Generation failed'), tr(language, '酒款图片生成失败，请稍后再试', 'Unable to create the beer image. Please try again.'))
        return
      }
      setBeerPreviewUri(uri)
    } catch {
      Alert.alert(tr(language, '生成失败', 'Generation failed'), tr(language, '酒款图片生成失败，请稍后再试', 'Unable to create the beer image. Please try again.'))
    } finally {
      setIsSavingBeer(false)
    }
  }

  return (
    <View style={styles.screen}>
      <BackButton />
      {confirmed ? (
        <Pressable
          accessibilityLabel={tr(language, '分享酒款图片', 'Share beer image')}
          hitSlop={10}
          disabled={!canSaveBeer}
          onPress={() => void handlePreviewBeerImage()}
          style={({ pressed }) => [
            styles.shareButton,
            { top: insets.top + 14 },
            !canSaveBeer && styles.downloadButtonDisabled,
            pressed && canSaveBeer && styles.downloadButtonPressed,
          ]}>
          <FontAwesome name="share-square-o" size={16} color={canSaveBeer ? palette.text : palette.faint} />
        </Pressable>
      ) : null}
      <DrinkRecordSuccessSheet
        result={drinkLightController.lastResult}
        insights={insightsQuery.data}
        insightsLoading={insightsQuery.isLoading}
        drinkImageUrl={drink?.image_url}
        drinkName={drink ? localized(drink.name, drink.name_en) : undefined}
        onDismiss={drinkLightController.clearLastResult}
        onReviewTonight={handleReviewTonight}
      />
      <ShareImagePreviewModal uri={beerPreviewUri} onClose={() => setBeerPreviewUri(null)} />
      {confirmed ? (
        <Pressable
          accessibilityLabel={tr(language, '保存酒款图片', 'Save beer image')}
          hitSlop={10}
          disabled={!canSaveBeer}
          onPress={() => void handlePreviewBeerImage()}
          style={({ pressed }) => [
            styles.downloadButton,
            { top: insets.top + 14 },
            !canSaveBeer && styles.downloadButtonDisabled,
            pressed && canSaveBeer && styles.downloadButtonPressed,
          ]}>
          {isSavingBeer ? (
            <ActivityIndicator size="small" color={palette.amber} />
          ) : (
            <FontAwesome name="download" size={16} color={canSaveBeer ? palette.text : palette.faint} />
          )}
        </Pressable>
      ) : null}
      <ScrollView
        style={styles.screen}
        contentContainerStyle={artworkUrl ? styles.scrollContent : [styles.paddedContent, { paddingTop: insets.top + spacing.xxxl, paddingBottom: spacing.xxl }]}>
        {artworkUrl ? (
          <AtmosphereImage source={artworkUrl} placeholder={thumbnail} ossStyle="nm-detail" aspectRatio={1} overlayOpacity={0.18} scrimOpacity={1} topScrimOpacity={0.58} borderRadius={0} />
        ) : null}

        <View style={artworkUrl ? styles.paddedContent : undefined}>
          {!artworkUrl && confirmed && drink ? (
            <CachedImage
              accessibilityLabel={tr(language, `${drink.name}默认酒款图片`, `Default artwork for ${localized(drink.name, drink.name_en)}`)}
              source={defaultBeerArtwork}
              style={styles.fallbackHero}
            />
          ) : null}
          {detailQuery.isError && detailResult?.ok !== false ? (
            <RefreshNotice message={drink
              ? tr(language, '详情刷新失败，显示上次资料', 'Showing the last beer details')
              : tr(language, '暂时无法加载酒款', 'Unable to load beer')}
              busy={detailQuery.isFetching} onRetry={() => void detailQuery.refetch()} />
          ) : null}
          {!configured ? (
            <EmptyState title={tr(language, '尚未连接酒单服务', 'Taplist service is not connected')} body={tr(language, '请配置 Supabase 环境变量后查看实时公开酒单。', 'Configure Supabase to view live public taplists.')} />
          ) : isResolvingDrink ? (
            <View style={styles.loading}>
              <ActivityIndicator color={palette.amber} />
              <Text style={styles.loadingText}>{tr(language, '正在加载酒款...', 'Loading beer...')}</Text>
            </View>
          ) : detailResult?.ok === false && detailResult.code.startsWith('tenant_') ? (
            <EmptyState title={tr(language, '找不到这家酒吧', 'Bar not found')} body={tr(language, '该酒吧可能尚未发布公开酒单，或链接已经失效。', 'This bar may not have a public taplist, or the link has expired.')} />
          ) : detailResult?.ok === false || (!drink && !detailQuery.isPending && !detailQuery.isError) ? (
            <EmptyState title={tr(language, '找不到这款酒', 'Beer not found')} body={tr(language, '这款酒可能已经下架，或不再公开展示。', 'This beer may be off tap or no longer public.')} />
          ) : drink ? (
            <>
              <Text style={styles.kicker}>{tenant ? localized(tenant.display_name || tenant.name, tenant.display_name_en) : tr(language, '酒吧', 'Bar')}</Text>
              <View style={styles.titleRow}>
                <View style={styles.titleCopy}>
                  <Text style={styles.title}>{localized(drink.name, drink.name_en)}</Text>
                </View>
                {confirmed ? (
                  <View style={styles.detailActions}>
                    <SupplyStatus status={drink.public_status} />
                    <DrinkLightAction
                      controller={drinkLightController}
                      onOpenHistory={drinkLightController.state?.light_id
                        ? () => router.push(`/drink-log/${drinkLightController.state!.light_id}` as Href)
                        : undefined}
                    />
                    {drinkLightController.state?.is_lit &&
                    !drinkLightController.state.is_current_venue_lit &&
                    drinkLightController.state.light_id ? (
                      <Pressable
                        accessibilityRole="link"
                        accessibilityLabel={tr(language, '查看 TAP 记录', 'View TAP history')}
                        onPress={() => router.push(`/drink-log/${drinkLightController.state!.light_id}` as Href)}
                        style={({ pressed }) => [styles.historyTextLink, pressed && styles.drinkHistoryLinkPressed]}>
                        <Text style={styles.historyTextLinkLabel}>{tr(language, 'TAP 记录', 'TAP history')}</Text>
                        <FontAwesome name="angle-right" size={13} color={palette.faint} />
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </View>

              {primaryBrewery || collabBreweries.length > 0 ? (
                <View style={styles.breweryRow}>
                  {primaryBrewery ? (
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel={tr(language, `查看${primaryBrewery}酒厂`, `View ${primaryBrewery}`)}
                      onPress={() => router.push({ pathname: '/brewery/[name]', params: { name: primaryBreweryKey || primaryBrewery, label: primaryBrewery } })}
                      style={({ pressed }) => [styles.breweryButton, pressed && styles.breweryButtonPressed]}>
                      <Text style={styles.breweryButtonText}>{primaryBrewery}</Text>
                      <FontAwesome name="angle-right" size={16} color={palette.tungsten} />
                    </Pressable>
                  ) : null}
                  {collabBreweries.length > 0 ? (
                    <Text style={styles.collabBreweries}>× {collabBreweries.join(' × ')}</Text>
                  ) : null}
                </View>
              ) : null}

              <DrinkLightFeedback controller={drinkLightController} />

              {drink.beer?.description ? (
                <Text style={styles.description}>{drink.beer.description}</Text>
              ) : null}

              {metadata.length > 0 ? (
                <View style={styles.metadataChips}>
                  {metadata.map((item, index) => (
                    <Meta key={item.label} label={item.label} value={item.value} divided={index > 0} />
                  ))}
                </View>
              ) : null}
            {servingGroups.length > 0 ? (
              <>
                <Text style={styles.sectionTitle}>
                  {servingOptions.some((o) => typeof o.price === 'number' && o.price > 0)
                    ? tr(language, '杯型与价格', 'Servings and prices')
                    : tr(language, '杯型', 'Servings')}
                </Text>
                <View style={styles.servingList}>
                  {servingGroups.map((group) => (
                    <View key={group.servingType} style={styles.primaryServing}>
                      {servingGroups.length > 1 ? (
                        <Text style={styles.primaryServingLabel}>{group.label}</Text>
                      ) : null}
                      <View style={[styles.servingValues, servingGroups.length === 1 && styles.servingValuesSingle]}>
                        {group.options.map((option) => {
                          const priceText =
                            typeof option.price === 'number' && option.price > 0
                              ? `¥${option.price}`
                              : null
                          const volumeText = option.volume_ml ? `${option.volume_ml}ml` : null
                          const meta = [volumeText, priceText].filter(Boolean).join(' ')
                          if (!meta) return null
                          return (
                            <View key={option.id} style={styles.servingOption}>
                              {volumeText ? <Text style={styles.primaryServingMeta}>{volumeText}</Text> : null}
                              {priceText ? (
                                <Text style={styles.primaryServingPrice}>{priceText}</Text>
                              ) : null}
                            </View>
                          )
                        })}
                      </View>
                    </View>
                  ))}
                </View>
              </>
            ) : null}

            {productVenues.length > 0 ? (
              <View style={[styles.venueSection, discovery !== 'product' && styles.venueSectionCompact]}>
                {discovery === 'product' && productVenues.length > 1 ? (
                  <Text style={styles.sectionTitle}>{tr(language, `${productVenues.length} 家门店供应`, `Available at ${productVenues.length} bars`)}</Text>
                ) : null}
                {productVenues.map((venue) => (
                  <Pressable
                    key={`${venue.tenant_id}:${venue.drink_id}`}
                    accessibilityRole="link"
                    accessibilityLabel={tr(language, `查看${venue.tenant_display_name}酒吧详情`, `View ${localized(venue.tenant_display_name, venue.tenant_display_name_en)}`)}
                    onPress={() => router.push(`/bar/${venue.tenant_slug}` as Href)}
                    style={({ pressed }) => [styles.venueCard, pressed && styles.venueCardPressed]}>
                    <View style={styles.venueIcon}>
                      <FontAwesome name="building-o" size={14} color={palette.amber} />
                    </View>
                    <Text style={styles.venueName} numberOfLines={1}>{localized(venue.tenant_display_name, venue.tenant_display_name_en)}</Text>
                    <FontAwesome name="angle-right" size={17} color={palette.faint} />
                  </Pressable>
                ))}
              </View>
            ) : null}

            <BeerRoadmapSection startTenantId={confirmed?.tenant.id} enabled={configured && !!confirmed} />

            <View style={styles.complianceFooter}>
              <Text style={styles.complianceText}>{language === 'en' ? TAPLIST_LEGAL_DISCLAIMER_EN : TAPLIST_LEGAL_DISCLAIMER}</Text>
            </View>
          </>
        ) : null}
        </View>
      </ScrollView>
      {confirmed ? (
        <View pointerEvents="none" style={styles.shareableCanvas}>
          <ShareableBeerImage ref={shareableRef} tenant={confirmed.tenant} drink={confirmed.drink} litAt={drinkLogStateQuery.data?.is_lit ? drinkLogStateQuery.data.first_lit_at : null} />
        </View>
      ) : null}
      {isSavingBeer ? (
        <View style={styles.saveOverlay} pointerEvents="none">
          <View style={styles.saveToast}>
            <ActivityIndicator size="small" color={palette.amber} />
            <Text style={styles.saveText}>{tr(language, '正在生成预览', 'Creating preview')}</Text>
          </View>
        </View>
      ) : null}
    </View>
  )
}

function SupplyStatus({ status }: { status: string }) {
  const { language } = useLanguage()
  const color = status === '在售'
    ? '#8BC3A2'
    : status === '上新'
      ? palette.liveGreen
      : status === '即将上新'
        ? '#7FA9CC'
        : status === '少量'
          ? palette.amber
          : palette.faint
  return (
    <View style={styles.supplyStatus}>
      <View style={[styles.supplyDot, { backgroundColor: color }]} />
      <Text style={styles.supplyStatusText}>{language === 'en' ? ({ 在售: 'Available', 上新: 'New', 即将上新: 'Coming soon', 少量: 'Low stock', 售罄: 'Sold out' }[status] || status) : status}</Text>
    </View>
  )
}

function Meta({ label, value, divided }: { label: string; value: string; divided: boolean }) {
  return (
    <View style={[styles.metaChip, label === '风格' && styles.metaChipWide, divided && styles.metaChipDivided]}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  )
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.emptyState}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
    </View>
  )
}

function groupServingOptions(options: PublicServingOption[]) {
  const groups = new Map<string, PublicServingOption[]>()
  options.forEach((option) => {
    const current = groups.get(option.serving_type) ?? []
    current.push(option)
    groups.set(option.serving_type, current)
  })
  return Array.from(groups, ([servingType, groupedOptions]) => ({
    servingType,
    label: localizeServingLabel(servingType),
    options: groupedOptions,
  }))
}

function beerMetadata(drink: PublicDrinkRow, language: 'zh' | 'en') {
  const location = drink.beer ? localizedLocation(language, drink.beer) : ''
  return [
    drink.beer?.beer_style ? { label: tr(language, '风格', 'Style'), value: localizeBeerStyle(drink.beer.beer_style, language, drink.beer.beer_style_en) } : null,
    typeof drink.beer?.abv === 'number' ? { label: 'ABV', value: `${drink.beer.abv}%` } : null,
    typeof drink.beer?.ibu === 'number' ? { label: 'IBU', value: `${drink.beer.ibu}` } : null,
    location ? { label: tr(language, '产地', 'Origin'), value: location } : null,
  ].filter((item): item is { label: string; value: string } => item !== null)
}

function sourceVenue(
  tenant: PublicTenantDetail,
  drink: PublicDrinkRow,
): PublicProductVenue {
  return {
    drink_id: drink.id,
    tenant_id: tenant.id,
    tenant_slug: tenant.slug,
    tenant_display_name: tenant.display_name || tenant.name,
    tenant_display_name_en: tenant.display_name_en,
    tenant_district: tenant.district,
    tenant_address: tenant.address,
    public_status: drink.public_status,
    default_serving: null,
    last_menu_updated_at: tenant.last_menu_updated_at,
  }
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: palette.background,
  },
  downloadButton: {
    position: 'absolute',
    right: 16,
    zIndex: 10,
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(17,17,17,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(245,241,230,0.14)',
  },
  shareButton: {
    position: 'absolute',
    right: 62,
    zIndex: 10,
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(17,17,17,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(245,241,230,0.14)',
  },
  downloadButtonPressed: {
    transform: [{ scale: 0.96 }],
  },
  downloadButtonDisabled: {
    opacity: 0.48,
  },
  shareableCanvas: {
    position: 'absolute',
    left: -10000,
    top: 0,
  },
  saveOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  saveToast: {
    minWidth: 148,
    minHeight: 52,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(245,241,230,0.14)',
    backgroundColor: 'rgba(17,17,17,0.92)',
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  saveText: {
    ...typography.caption,
    color: palette.text,
  },
  scrollContent: {
    paddingBottom: spacing.xxl,
  },
  paddedContent: {
    paddingHorizontal: spacing.lg,
  },
  fallbackHero: {
    width: 238,
    height: 238,
    alignSelf: 'center',
    borderRadius: 8,
    marginBottom: spacing.lg,
  },
  loading: {
    marginTop: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: palette.hairline,
    paddingTop: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    ...typography.caption,
    color: palette.muted,
  },
  kicker: {
    ...typography.label,
    color: palette.tungsten,
    fontSize: 11,
    lineHeight: 15,
    marginBottom: spacing.sm,
  },
  title: {
    ...typography.displayL,
    color: palette.text,
    fontSize: 36,
    lineHeight: 43,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  titleCopy: {
    flex: 1,
    minWidth: 0,
  },
  breweryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  breweryButton: {
    maxWidth: '100%',
    paddingVertical: spacing.xs,
    minHeight: 38,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(198,168,117,0.34)',
    backgroundColor: 'rgba(211,154,69,0.08)',
    paddingHorizontal: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  breweryButtonPressed: {
    opacity: 0.72,
  },
  breweryButtonText: {
    flexShrink: 1,
    ...typography.title,
    color: palette.tungsten,
    fontSize: 16,
    lineHeight: 22,
  },
  collabBreweries: {
    ...typography.title,
    color: palette.muted,
    fontSize: 16,
    lineHeight: 22,
  },
  description: {
    ...typography.body,
    color: palette.muted,
    marginTop: spacing.lg,
  },
  detailActions: {
    minWidth: 72,
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  supplyStatus: {
    minHeight: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: 'transparent',
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  supplyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  supplyStatusText: {
    ...typography.micro,
    color: palette.muted,
  },
  drinkHistoryLinkPressed: {
    opacity: 0.72,
  },
  historyTextLink: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    paddingHorizontal: spacing.xs,
  },
  historyTextLinkLabel: {
    ...typography.micro,
    color: palette.tungsten,
  },
  metadataChips: {
    flexDirection: 'row',
    marginTop: spacing.xl,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: palette.hairline,
  },
  metaChip: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
  },
  metaChipWide: {
    flex: 1.45,
  },
  metaChipDivided: {
    borderLeftWidth: 1,
    borderLeftColor: palette.hairline,
  },
  metaLabel: {
    ...typography.label,
    color: palette.faint,
    fontSize: 10,
    marginBottom: spacing.xxs,
  },
  metaValue: {
    ...typography.caption,
    color: palette.text,
  },
  sectionTitle: {
    ...typography.label,
    color: palette.tungsten,
    fontSize: 12,
    lineHeight: 17,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  primaryServing: {
    minHeight: 48,
    borderTopWidth: 1,
    borderTopColor: palette.hairline,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  primaryServingLabel: {
    ...typography.body,
    color: palette.text,
    width: 76,
    paddingVertical: spacing.sm,
    paddingRight: spacing.sm,
  },
  primaryServingMeta: {
    ...typography.body,
    color: palette.muted,
    fontSize: 16,
    lineHeight: 23,
  },
  primaryServingPrice: {
    ...typography.body,
    color: palette.tungsten,
    fontSize: 16,
    lineHeight: 23,
  },
  servingOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  servingValues: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.lg,
    rowGap: spacing.xs,
    borderLeftWidth: 1,
    borderLeftColor: palette.hairline,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.md,
  },
  servingValuesSingle: {
    borderLeftWidth: 0,
    paddingLeft: 0,
  },
  servingList: {
    borderBottomWidth: 1,
    borderBottomColor: palette.hairline,
  },
  venueSection: {
    paddingVertical: spacing.xl,
  },
  venueSectionCompact: {
    paddingTop: spacing.xl,
  },
  venueCard: {
    minHeight: 58,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(198,168,117,0.28)',
    backgroundColor: palette.bgSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  venueIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(211,154,69,0.10)',
  },
  venueCardPressed: {
    opacity: 0.82,
    backgroundColor: 'rgba(21,21,21,0.72)',
  },
  venueName: {
    ...typography.body,
    flex: 1,
    minWidth: 0,
    color: palette.text,
    fontWeight: '600',
  },
  complianceFooter: {
    marginTop: 0,
    paddingTop: spacing.xl,
  },
  complianceText: {
    ...typography.micro,
    color: palette.faint,
  },
  emptyState: {
    borderTopWidth: 1,
    borderTopColor: palette.hairline,
    paddingTop: spacing.lg,
  },
  emptyTitle: {
    ...typography.title,
    color: palette.text,
  },
  emptyBody: {
    ...typography.body,
    color: palette.muted,
    marginTop: spacing.xs,
  },
})
