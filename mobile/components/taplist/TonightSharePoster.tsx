import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { Image, Platform, StyleSheet, Text, View } from 'react-native'
import ViewShot, { type ViewShotRef } from 'react-native-view-shot'

import type { DraftDrink } from '../../lib/taplistOwnerApi'
import { withOssImageStyle } from '../../lib/ossImageUrl'
import {
  POSTER_STATUS_LABELS,
  posterPalette,
  posterStatusStyle,
  type PosterPalette,
  type PosterTheme,
} from '../../lib/posterTheme'
import {
  abvLabel,
  breweryName,
  breweryOriginName,
  displayDrinkName,
  drinkShareDescription,
  posterDate,
  posterTapLabel,
  sharePriceItems,
  type SharePriceItem,
} from '../../lib/tonightShare'
import { BeerArtworkImage } from './BeerArtworkImage'

export type TonightSharePosterHandle = {
  capture: () => Promise<string | undefined>
}

type CommonProps = {
  barName: string
  drinks: DraftDrink[]
  showPrices: boolean
  theme: PosterTheme
  qrImageUrl?: string | null
  generatedDate?: string
  previewWidth?: number
}

type ExportProps = CommonProps & {
  onReadyChange?: (ready: boolean) => void
  onQrLoadError?: () => void
}

const DESIGN_WIDTH = 1080
const DESIGN_HEIGHT = 1440
const HEADER_HEIGHT = 126
const FOOTER_HEIGHT = 148
const BODY_HEIGHT = DESIGN_HEIGHT - HEADER_HEIGHT - FOOTER_HEIGHT
const SIDE_PADDING = 36
const BODY_PAD_TOP = 20
const BODY_PAD_BOTTOM = 16
const INNER_BODY_WIDTH = DESIGN_WIDTH - SIDE_PADDING * 2
const INNER_BODY_HEIGHT = BODY_HEIGHT - BODY_PAD_TOP - BODY_PAD_BOTTOM
const DEFAULT_PREVIEW_WIDTH = 350
const EXPORT_SCALE = 0.5

const SANS = Platform.select({ ios: 'PingFangSC-Regular', android: 'sans-serif', default: 'sans-serif' })
const SANS_MEDIUM = Platform.select({ ios: 'PingFangSC-Medium', android: 'sans-serif-medium', default: 'sans-serif' })
const SANS_SEMIBOLD = Platform.select({ ios: 'PingFangSC-Semibold', android: 'sans-serif-medium', default: 'sans-serif' })

export function TonightSharePreview({
  barName,
  drinks,
  showPrices,
  theme,
  qrImageUrl,
  generatedDate,
  previewWidth = DEFAULT_PREVIEW_WIDTH,
}: CommonProps) {
  const scale = previewWidth / DESIGN_WIDTH
  const palette = posterPalette(theme)
  const dateLabel = generatedDate || posterDate()

  return (
    <View style={[styles.previewFrame, { width: previewWidth }]}>
      <TonightShareCanvasView
        barName={barName}
        drinks={drinks}
        showPrices={showPrices}
        palette={palette}
        qrImageUrl={qrImageUrl}
        qrFailed={false}
        dateLabel={dateLabel}
        scale={scale}
      />
    </View>
  )
}

export const TonightSharePoster = forwardRef<TonightSharePosterHandle, ExportProps>(
  function TonightSharePoster(
    { barName, drinks, showPrices, theme, qrImageUrl, generatedDate, onReadyChange, onQrLoadError },
    ref,
  ) {
    const shotRef = useRef<ViewShotRef>(null)
    const settledUrls = useRef(new Set<string>())
    const [loadTick, setLoadTick] = useState(0)
    const [qrFailedUrl, setQrFailedUrl] = useState<string | null>(null)
    const palette = posterPalette(theme)
    const dateLabel = generatedDate || posterDate()

    const requiredArtworkUrls = useMemo(() => {
      const urls = new Set<string>()
      drinks.forEach((drink) => {
        const resolved = withOssImageStyle(drink.image_url, 'nm-poster')
        if (resolved) urls.add(resolved)
      })
      return Array.from(urls)
    }, [drinks])

    const requiredUrlKey = requiredArtworkUrls.join('|')

    const markUrlSettled = useCallback((url: string) => {
      if (!url || settledUrls.current.has(url)) return
      settledUrls.current.add(url)
      setLoadTick((value) => value + 1)
    }, [])

    useEffect(() => {
      const pending = requiredArtworkUrls.filter((url) => !settledUrls.current.has(url))
      if (!pending.length) return
      const timer = setTimeout(() => {
        pending.forEach((url) => settledUrls.current.add(url))
        setLoadTick((value) => value + 1)
      }, 6500)
      return () => clearTimeout(timer)
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [requiredUrlKey])

    useEffect(() => {
      if (!qrImageUrl) return
      if (settledUrls.current.has(qrImageUrl)) return
      const timer = setTimeout(() => {
        settledUrls.current.add(qrImageUrl)
        setLoadTick((value) => value + 1)
      }, 6500)
      return () => clearTimeout(timer)
    }, [qrImageUrl])

    useEffect(() => {
      const artworksReady = requiredArtworkUrls.every((url) => settledUrls.current.has(url))
      const qrReady = !qrImageUrl || settledUrls.current.has(qrImageUrl)
      onReadyChange?.(drinks.length > 0 && artworksReady && qrReady)
    }, [drinks.length, loadTick, onReadyChange, qrImageUrl, requiredArtworkUrls])

    useImperativeHandle(ref, () => ({
      capture: async () => {
        const uri = await shotRef.current?.capture?.()
        return uri ?? undefined
      },
    }))

    return (
      <View pointerEvents="none" style={styles.offscreenHost}>
        <ViewShot
          ref={shotRef}
          options={{
            format: 'png',
            quality: 1,
          }}
        >
          <TonightShareCanvasView
            barName={barName}
            drinks={drinks}
            showPrices={showPrices}
            palette={palette}
            qrImageUrl={qrImageUrl}
            qrFailed={Boolean(qrImageUrl && qrFailedUrl === qrImageUrl)}
            dateLabel={dateLabel}
            scale={EXPORT_SCALE}
            onArtworkSettled={markUrlSettled}
            onQrLoad={() => {
              if (qrImageUrl) markUrlSettled(qrImageUrl)
            }}
            onQrLoadError={() => {
              if (qrImageUrl) {
                setQrFailedUrl(qrImageUrl)
                markUrlSettled(qrImageUrl)
              }
              onQrLoadError?.()
            }}
          />
        </ViewShot>
      </View>
    )
  },
)

function TonightShareCanvasView({
  barName,
  drinks,
  showPrices,
  palette,
  qrImageUrl,
  qrFailed,
  dateLabel,
  scale,
  onArtworkSettled,
  onQrLoad,
  onQrLoadError,
}: {
  barName: string
  drinks: DraftDrink[]
  showPrices: boolean
  palette: PosterPalette
  qrImageUrl?: string | null
  qrFailed: boolean
  dateLabel: string
  scale: number
  onArtworkSettled?: (url: string) => void
  onQrLoad?: () => void
  onQrLoadError?: () => void
}) {
  const count = drinks.length
  const anyFourHasDesc = count === 4 && drinks.some((drink) => Boolean(drinkShareDescription(drink)))

  return (
    <View
      collapsable={false}
      style={{
        width: DESIGN_WIDTH * scale,
        height: DESIGN_HEIGHT * scale,
        backgroundColor: palette.background,
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <View
        style={{
          height: HEADER_HEIGHT * scale,
          paddingHorizontal: SIDE_PADDING * scale,
          paddingTop: 28 * scale,
          paddingBottom: 18 * scale,
          justifyContent: 'flex-end',
        }}
      >
        <View style={styles.headerRow}>
          <Text
            style={[
              styles.barName,
              {
                color: palette.text,
                fontSize: 54 * scale,
                lineHeight: 62 * scale,
                paddingRight: 20 * scale,
              },
            ]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {barName}
          </Text>
          <View style={[styles.headerMeta, { gap: 16 * scale, paddingBottom: 6 * scale }]}>
            <Text
              style={[
                styles.headerDate,
                { color: palette.muted, fontSize: 23 * scale, lineHeight: 29 * scale },
              ]}
            >
              {dateLabel}
            </Text>
            <Text
              style={[
                styles.releaseHeading,
                { color: palette.releaseAccent, fontSize: 30 * scale, lineHeight: 36 * scale },
              ]}
            >
              今晚上新
            </Text>
          </View>
        </View>
        <View
          style={{
            position: 'absolute',
            left: SIDE_PADDING * scale,
            right: SIDE_PADDING * scale,
            bottom: 0,
            height: Math.max(1, 1.5 * scale),
            backgroundColor: palette.hairline,
          }}
        />
      </View>

      {/* Body */}
      <View
        style={{
          height: BODY_HEIGHT * scale,
          paddingHorizontal: SIDE_PADDING * scale,
          paddingTop: BODY_PAD_TOP * scale,
          paddingBottom: BODY_PAD_BOTTOM * scale,
        }}
      >
        {count === 1 && drinks[0] ? (
          <SingleFeatureCard
            drink={drinks[0]}
            showPrices={showPrices}
            palette={palette}
            scale={scale}
            onArtworkSettled={onArtworkSettled}
          />
        ) : count === 4 ? (
          <View style={{ flex: 1, gap: 20 * scale }}>
            {[0, 2].map((rowStart) => (
              <View key={rowStart} style={{ flexDirection: 'row', gap: 20 * scale }}>
                {drinks.slice(rowStart, rowStart + 2).map((drink, offset) => (
                  <GridFourCard
                    key={drink.id}
                    drink={drink}
                    index={rowStart + offset}
                    cardWidth={(INNER_BODY_WIDTH - 20) / 2}
                    cardHeight={(INNER_BODY_HEIGHT - 20) / 2}
                    anyHasDesc={anyFourHasDesc}
                    showPrices={showPrices}
                    palette={palette}
                    scale={scale}
                    onArtworkSettled={onArtworkSettled}
                  />
                ))}
              </View>
            ))}
          </View>
        ) : count === 5 ? (
          <View style={{ flex: 1, gap: 15 * scale }}>
            {drinks.map((drink, index) => (
              <CompactFiveCard
                key={drink.id}
                drink={drink}
                index={index}
                cardHeight={(INNER_BODY_HEIGHT - 15 * 4) / 5}
                showPrices={showPrices}
                palette={palette}
                scale={scale}
                onArtworkSettled={onArtworkSettled}
              />
            ))}
          </View>
        ) : (
          <View style={{ flex: 1, gap: (count === 2 ? 22 : 19) * scale }}>
            {drinks.map((drink, index) => (
              <BalancedRowCard
                key={drink.id}
                drink={drink}
                index={index}
                variant={count === 2 ? 2 : 3}
                cardHeight={
                  count === 2
                    ? (INNER_BODY_HEIGHT - 22) / 2
                    : (INNER_BODY_HEIGHT - 19 * 2) / 3
                }
                showPrices={showPrices}
                palette={palette}
                scale={scale}
                onArtworkSettled={onArtworkSettled}
              />
            ))}
          </View>
        )}
      </View>

      {/* Footer (no top hairline) */}
      <View
        style={{
          height: FOOTER_HEIGHT * scale,
          paddingHorizontal: SIDE_PADDING * scale,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 * scale }}>
          <Text
            style={[
              styles.footerBrand,
              { color: palette.text, fontSize: 28 * scale, lineHeight: 34 * scale },
            ]}
          >
            No Menu
          </Text>
          <Text
            style={[
              styles.footerMeta,
              { color: palette.faint, fontSize: 22 * scale, lineHeight: 28 * scale },
            ]}
          >
            · {dateLabel}
          </Text>
        </View>
        {qrImageUrl && !qrFailed ? (
          <View
            style={{
              width: 128 * scale,
              height: 128 * scale,
              borderRadius: 12 * scale,
              padding: 8 * scale,
              backgroundColor: '#FFFFFF',
              borderWidth: palette.dark ? 0 : Math.max(1, scale),
              borderColor: palette.qrFrameBorder,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Image
              source={{ uri: qrImageUrl }}
              resizeMode="contain"
              style={{ width: '100%', height: '100%' }}
              onLoad={onQrLoad}
              onError={onQrLoadError}
            />
          </View>
        ) : null}
      </View>
    </View>
  )
}

function CornerStatusTag({
  drink,
  palette,
  scale,
  top,
  right,
  fontSize,
  padH,
  padV,
  radius,
}: {
  drink: DraftDrink
  palette: PosterPalette
  scale: number
  top: number
  right: number
  fontSize: number
  padH: number
  padV: number
  radius: number
}) {
  const statusText = drink.public_status === 'available' ? '' : POSTER_STATUS_LABELS[drink.public_status]
  if (!statusText) return null
  const statusColors = posterStatusStyle(drink.public_status, palette)

  return (
    <View
      style={{
        position: 'absolute',
        top: top * scale,
        right: right * scale,
        paddingHorizontal: padH * scale,
        paddingVertical: padV * scale,
        borderRadius: radius * scale,
        borderWidth: Math.max(1, scale),
        borderColor: statusColors.border,
        backgroundColor: statusColors.bg,
      }}
    >
      <Text
        style={[
          styles.statusText,
          {
            color: statusColors.text,
            fontSize: fontSize * scale,
            lineHeight: (fontSize + 4) * scale,
          },
        ]}
      >
        {statusText}
      </Text>
    </View>
  )
}

function ArtworkWithTap({
  imageUrl,
  tapLabel,
  size,
  radius,
  badgeFont,
  badgeHeight,
  badgeInset,
  palette,
  scale,
  onArtworkSettled,
}: {
  imageUrl: string | null
  tapLabel: string
  size: number
  radius: number
  badgeFont: number
  badgeHeight: number
  badgeInset: number
  palette: PosterPalette
  scale: number
  onArtworkSettled?: (url: string) => void
}) {
  const sourceUrl = withOssImageStyle(imageUrl, 'nm-poster')
  return (
    <View
      collapsable={false}
      style={{
        width: size * scale,
        height: size * scale,
        borderRadius: radius * scale,
        overflow: 'hidden',
        backgroundColor: palette.artworkPlaceholder,
        borderWidth: Math.max(1, 1.3 * scale),
        borderColor: palette.artworkBorder,
        flexShrink: 0,
      }}
    >
      <BeerArtworkImage
        imageUrl={imageUrl}
        ossStyle="nm-poster"
        style={{ width: '100%', height: '100%' }}
        resizeMode="cover"
        onLoadEnd={() => {
          if (sourceUrl) onArtworkSettled?.(sourceUrl)
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: badgeInset * scale,
          top: badgeInset * scale,
          minWidth: badgeHeight * 1.16 * scale,
          height: badgeHeight * scale,
          paddingHorizontal: badgeHeight * 0.25 * scale,
          borderRadius: badgeHeight * 0.24 * scale,
          backgroundColor: palette.badgeBg,
          borderWidth: Math.max(1, 1.2 * scale),
          borderColor: palette.badgeBorder,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text
          style={{
            color: palette.badgeText,
            fontFamily: SANS_SEMIBOLD,
            fontSize: badgeFont * scale,
            lineHeight: badgeFont * 1.15 * scale,
            fontVariant: ['tabular-nums'],
          }}
        >
          {tapLabel}
        </Text>
      </View>
    </View>
  )
}

function PriceBlock({
  items,
  palette,
  scale,
  stackedSingle,
  detailFont,
  priceFont,
  multiDetailFont,
  multiPriceFont,
}: {
  items: SharePriceItem[]
  palette: PosterPalette
  scale: number
  stackedSingle: boolean
  detailFont: number
  priceFont: number
  multiDetailFont: number
  multiPriceFont: number
}) {
  if (!items.length) return null

  if (items.length === 1) {
    const item = items[0]
    if (stackedSingle) {
      return (
        <View style={{ alignItems: 'flex-end', gap: 3 * scale }}>
          {item.detail ? (
            <Text
              style={[
                styles.priceDetail,
                {
                  color: palette.muted,
                  fontSize: detailFont * scale,
                  lineHeight: (detailFont + 6) * scale,
                },
              ]}
              numberOfLines={1}
            >
              {item.detail}
            </Text>
          ) : null}
          <Text
            style={[
              styles.priceHero,
              {
                color: palette.price,
                fontSize: priceFont * scale,
                lineHeight: (priceFont + 4) * scale,
              },
            ]}
            numberOfLines={1}
          >
            {item.price}
          </Text>
        </View>
      )
    }

    return (
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'flex-end', gap: 10 * scale }}>
        {item.detail ? (
          <Text
            style={[
              styles.priceDetail,
              {
                color: palette.muted,
                fontSize: detailFont * scale,
                lineHeight: (detailFont + 6) * scale,
              },
            ]}
            numberOfLines={1}
          >
            {item.detail}
          </Text>
        ) : null}
        <Text
          style={[
            styles.priceHero,
            {
              color: palette.price,
              fontSize: priceFont * scale,
              lineHeight: (priceFont + 4) * scale,
            },
          ]}
          numberOfLines={1}
        >
          {item.price}
        </Text>
      </View>
    )
  }

  return (
    <View style={{ alignItems: 'flex-end', gap: 4 * scale }}>
      {items.slice(0, 2).map((item, idx) => (
        <View key={`${item.detail}-${item.price}-${idx}`} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 * scale }}>
          {item.detail ? (
            <Text
              style={[
                styles.priceDetail,
                {
                  color: palette.muted,
                  fontSize: multiDetailFont * scale,
                  lineHeight: (multiDetailFont + 6) * scale,
                },
              ]}
              numberOfLines={1}
            >
              {item.detail}
            </Text>
          ) : null}
          <Text
            style={[
              styles.priceHero,
              {
                color: palette.price,
                fontSize: multiPriceFont * scale,
                lineHeight: (multiPriceFont + 4) * scale,
              },
            ]}
            numberOfLines={1}
          >
            {item.price}
          </Text>
        </View>
      ))}
    </View>
  )
}

function SingleFeatureCard({
  drink,
  showPrices,
  palette,
  scale,
  onArtworkSettled,
}: {
  drink: DraftDrink
  showPrices: boolean
  palette: PosterPalette
  scale: number
  onArtworkSettled?: (url: string) => void
}) {
  const tapLabel = posterTapLabel(drink, 0)
  const styleText = drink.profile.beer_style?.trim() || ''
  const breweryText = breweryOriginName(drink, breweryName(drink))
  const abvText = abvLabel(drink)
  const description = drinkShareDescription(drink)
  const prices = sharePriceItems(drink, showPrices)
  const artSize = description ? 560 : 650

  return (
    <View
      style={{
        flex: 1,
        borderRadius: 24 * scale,
        borderWidth: Math.max(1, 1.5 * scale),
        borderColor: palette.cardBorder,
        backgroundColor: palette.card,
        paddingHorizontal: 48 * scale,
        paddingTop: 44 * scale,
        paddingBottom: 40 * scale,
        justifyContent: 'space-between',
      }}
    >
      <CornerStatusTag
        drink={drink}
        palette={palette}
        scale={scale}
        top={32}
        right={32}
        fontSize={24}
        padH={18}
        padV={7}
        radius={10}
      />

      <View style={{ alignItems: 'center' }}>
        <ArtworkWithTap
          imageUrl={drink.image_url}
          tapLabel={tapLabel}
          size={artSize}
          radius={22}
          badgeFont={28}
          badgeHeight={52}
          badgeInset={18}
          palette={palette}
          scale={scale}
          onArtworkSettled={onArtworkSettled}
        />
      </View>

      <View style={{ flex: 1, marginTop: 34 * scale, justifyContent: 'space-between' }}>
        <View>
          <Text
            style={[
              styles.drinkName,
              {
                color: palette.text,
                fontSize: 56 * scale,
                lineHeight: 66 * scale,
              },
            ]}
            numberOfLines={2}
            ellipsizeMode="tail"
          >
            {displayDrinkName(drink)}
          </Text>

          {styleText ? (
            <Text
              style={[
                styles.drinkStyle,
                { color: palette.style, fontSize: 34 * scale, lineHeight: 42 * scale, marginTop: 10 * scale },
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {styleText}
            </Text>
          ) : null}

          <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 16 * scale, marginTop: 10 * scale }}>
            {breweryText ? (
              <Text
                style={[styles.brewery, { color: palette.muted, fontSize: 28 * scale, lineHeight: 36 * scale }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {breweryText}
              </Text>
            ) : null}
            {abvText ? (
              <Text
                style={[styles.abv, { color: palette.faint, fontSize: 26 * scale, lineHeight: 34 * scale }]}
                numberOfLines={1}
              >
                {abvText}
              </Text>
            ) : null}
          </View>

          {description ? (
            <>
              <View
                style={{
                  height: Math.max(1, 1.5 * scale),
                  backgroundColor: palette.hairline,
                  marginVertical: 18 * scale,
                }}
              />
              <Text
                style={[
                  styles.description,
                  { color: palette.description, fontSize: 26 * scale, lineHeight: 38 * scale },
                ]}
                numberOfLines={prices.length ? 5 : 6}
                ellipsizeMode="tail"
              >
                {description}
              </Text>
            </>
          ) : null}
        </View>

        {prices.length ? (
          <View style={{ alignItems: 'flex-end', marginTop: 16 * scale }}>
            <PriceBlock
              items={prices}
              palette={palette}
              scale={scale}
              stackedSingle={false}
              detailFont={26}
              priceFont={48}
              multiDetailFont={24}
              multiPriceFont={32}
            />
          </View>
        ) : null}
      </View>
    </View>
  )
}

function BalancedRowCard({
  drink,
  index,
  variant,
  cardHeight,
  showPrices,
  palette,
  scale,
  onArtworkSettled,
}: {
  drink: DraftDrink
  index: number
  variant: 2 | 3
  cardHeight: number
  showPrices: boolean
  palette: PosterPalette
  scale: number
  onArtworkSettled?: (url: string) => void
}) {
  const isTwo = variant === 2
  const padX = isTwo ? 30 : 26
  const padY = isTwo ? 30 : 24
  const artSize = Math.min(isTwo ? 468 : 316, cardHeight - padY * 2)
  const artGap = isTwo ? 30 : 26
  const tapLabel = posterTapLabel(drink, index)
  const hasStatus = drink.public_status !== 'available' && Boolean(POSTER_STATUS_LABELS[drink.public_status])
  const styleText = drink.profile.beer_style?.trim() || ''
  const breweryText = breweryOriginName(drink, breweryName(drink))
  const abvText = abvLabel(drink)
  const description = drinkShareDescription(drink)
  const prices = sharePriceItems(drink, showPrices)

  return (
    <View
      style={{
        height: cardHeight * scale,
        borderRadius: (isTwo ? 22 : 20) * scale,
        borderWidth: Math.max(1, 1.5 * scale),
        borderColor: palette.cardBorder,
        backgroundColor: palette.card,
        paddingHorizontal: padX * scale,
        paddingVertical: padY * scale,
        flexDirection: 'row',
        alignItems: 'center',
        gap: artGap * scale,
        overflow: 'hidden',
      }}
    >
      <CornerStatusTag
        drink={drink}
        palette={palette}
        scale={scale}
        top={isTwo ? 28 : 24}
        right={isTwo ? 28 : 26}
        fontSize={isTwo ? 22 : 20}
        padH={isTwo ? 14 : 12}
        padV={isTwo ? 6 : 5}
        radius={isTwo ? 9 : 8}
      />

      <ArtworkWithTap
        imageUrl={drink.image_url}
        tapLabel={tapLabel}
        size={artSize}
        radius={isTwo ? 18 : 14}
        badgeFont={isTwo ? 24 : 22}
        badgeHeight={isTwo ? 44 : 38}
        badgeInset={isTwo ? 12 : 10}
        palette={palette}
        scale={scale}
        onArtworkSettled={onArtworkSettled}
      />

      <View style={{ flex: 1, minWidth: 0, height: artSize * scale, justifyContent: 'space-between' }}>
        <View style={{ gap: (isTwo ? 8 : 6) * scale }}>
          <Text
            style={[
              styles.drinkName,
              {
                color: palette.text,
                fontSize: (isTwo ? 48 : 42) * scale,
                lineHeight: (isTwo ? 58 : 50) * scale,
                paddingRight: hasStatus ? (isTwo ? 104 : 96) * scale : 0,
              },
            ]}
            numberOfLines={2}
            ellipsizeMode="tail"
          >
            {displayDrinkName(drink)}
          </Text>

          {styleText ? (
            <Text
              style={[
                styles.drinkStyle,
                {
                  color: palette.style,
                  fontSize: (isTwo ? 31 : 28) * scale,
                  lineHeight: (isTwo ? 39 : 35) * scale,
                },
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {styleText}
            </Text>
          ) : null}

          {breweryText ? (
            <Text
              style={[
                styles.brewery,
                {
                  color: palette.muted,
                  fontSize: (isTwo ? 26 : 24) * scale,
                  lineHeight: (isTwo ? 34 : 31) * scale,
                },
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {breweryText}
            </Text>
          ) : null}

          {abvText ? (
            <Text
              style={[
                styles.abv,
                {
                  color: palette.faint,
                  fontSize: (isTwo ? 24 : 23) * scale,
                  lineHeight: (isTwo ? 31 : 29) * scale,
                },
              ]}
              numberOfLines={1}
            >
              {abvText}
            </Text>
          ) : null}

          {description ? (
            <Text
              style={[
                styles.description,
                {
                  color: palette.description,
                  fontSize: (isTwo ? 23 : 21) * scale,
                  lineHeight: (isTwo ? 33 : 29) * scale,
                  marginTop: (isTwo ? 6 : 2) * scale,
                },
              ]}
              numberOfLines={isTwo ? (prices.length ? 5 : 6) : (prices.length ? 3 : 4)}
              ellipsizeMode="tail"
            >
              {description}
            </Text>
          ) : null}
        </View>

        {prices.length ? (
          <View style={{ alignItems: 'flex-end' }}>
            <PriceBlock
              items={prices}
              palette={palette}
              scale={scale}
              stackedSingle={isTwo}
              detailFont={isTwo ? 24 : 23}
              priceFont={isTwo ? 48 : 40}
              multiDetailFont={isTwo ? 23 : 22}
              multiPriceFont={isTwo ? 30 : 27}
            />
          </View>
        ) : null}
      </View>
    </View>
  )
}

function GridFourCard({
  drink,
  index,
  cardWidth,
  cardHeight,
  anyHasDesc,
  showPrices,
  palette,
  scale,
  onArtworkSettled,
}: {
  drink: DraftDrink
  index: number
  cardWidth: number
  cardHeight: number
  anyHasDesc: boolean
  showPrices: boolean
  palette: PosterPalette
  scale: number
  onArtworkSettled?: (url: string) => void
}) {
  const tapLabel = posterTapLabel(drink, index)
  const styleText = drink.profile.beer_style?.trim() || ''
  const breweryText = breweryOriginName(drink, breweryName(drink))
  const abvText = abvLabel(drink)
  const description = drinkShareDescription(drink)
  const prices = sharePriceItems(drink, showPrices)
  const artSize = anyHasDesc ? 248 : 286

  return (
    <View
      style={{
        width: cardWidth * scale,
        height: cardHeight * scale,
        borderRadius: 20 * scale,
        borderWidth: Math.max(1, 1.5 * scale),
        borderColor: palette.cardBorder,
        backgroundColor: palette.card,
        paddingHorizontal: 24 * scale,
        paddingTop: 20 * scale,
        paddingBottom: 20 * scale,
        overflow: 'hidden',
      }}
    >
      <CornerStatusTag
        drink={drink}
        palette={palette}
        scale={scale}
        top={18}
        right={18}
        fontSize={18}
        padH={11}
        padV={4}
        radius={7}
      />

      <View style={{ alignItems: 'center' }}>
        <ArtworkWithTap
          imageUrl={drink.image_url}
          tapLabel={tapLabel}
          size={artSize}
          radius={14}
          badgeFont={20}
          badgeHeight={36}
          badgeInset={10}
          palette={palette}
          scale={scale}
          onArtworkSettled={onArtworkSettled}
        />
      </View>

      <View style={{ flex: 1, marginTop: 18 * scale, justifyContent: 'space-between' }}>
        <View style={{ gap: 4 * scale }}>
          <Text
            style={[
              styles.drinkName,
              {
                color: palette.text,
                fontSize: 34 * scale,
                lineHeight: 42 * scale,
              },
            ]}
            numberOfLines={anyHasDesc ? 1 : 2}
            ellipsizeMode="tail"
          >
            {displayDrinkName(drink)}
          </Text>

          {styleText ? (
            <Text
              style={[
                styles.drinkStyle,
                { color: palette.style, fontSize: 24 * scale, lineHeight: 30 * scale },
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {styleText}
            </Text>
          ) : null}

          {breweryText || abvText ? (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 * scale }}>
              {breweryText ? (
                <Text
                  style={[
                    styles.brewery,
                    { color: palette.muted, fontSize: 21 * scale, lineHeight: 27 * scale, flexShrink: 1 },
                  ]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {breweryText}
                </Text>
              ) : null}
              {abvText ? (
                <Text
                  style={[
                    styles.abv,
                    { color: palette.faint, fontSize: 20 * scale, lineHeight: 26 * scale, flexShrink: 0 },
                  ]}
                  numberOfLines={1}
                >
                  {abvText}
                </Text>
              ) : null}
            </View>
          ) : null}

          {description ? (
            <Text
              style={[
                styles.description,
                {
                  color: palette.description,
                  fontSize: 20 * scale,
                  lineHeight: 26 * scale,
                  marginTop: 4 * scale,
                },
              ]}
              numberOfLines={prices.length > 1 ? 2 : prices.length === 1 ? 3 : 4}
              ellipsizeMode="tail"
            >
              {description}
            </Text>
          ) : null}
        </View>

        {prices.length ? (
          <View style={{ alignItems: 'flex-end', marginTop: 8 * scale }}>
            <PriceBlock
              items={prices}
              palette={palette}
              scale={scale}
              stackedSingle={false}
              detailFont={19}
              priceFont={30}
              multiDetailFont={18}
              multiPriceFont={22}
            />
          </View>
        ) : null}
      </View>
    </View>
  )
}

function CompactFiveCard({
  drink,
  index,
  cardHeight,
  showPrices,
  palette,
  scale,
  onArtworkSettled,
}: {
  drink: DraftDrink
  index: number
  cardHeight: number
  showPrices: boolean
  palette: PosterPalette
  scale: number
  onArtworkSettled?: (url: string) => void
}) {
  const padX = 22
  const padY = 16
  const artSize = Math.min(182, cardHeight - padY * 2)
  const tapLabel = posterTapLabel(drink, index)
  const hasStatus = drink.public_status !== 'available' && Boolean(POSTER_STATUS_LABELS[drink.public_status])
  const styleText = drink.profile.beer_style?.trim() || ''
  const breweryText = breweryOriginName(drink, breweryName(drink))
  const abvText = abvLabel(drink)
  const description = drinkShareDescription(drink)
  const prices = sharePriceItems(drink, showPrices)

  return (
    <View
      style={{
        height: cardHeight * scale,
        borderRadius: 16 * scale,
        borderWidth: Math.max(1, 1.5 * scale),
        borderColor: palette.cardBorder,
        backgroundColor: palette.card,
        paddingHorizontal: padX * scale,
        paddingVertical: padY * scale,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 20 * scale,
        overflow: 'hidden',
      }}
    >
      <CornerStatusTag
        drink={drink}
        palette={palette}
        scale={scale}
        top={16}
        right={22}
        fontSize={17}
        padH={10}
        padV={4}
        radius={7}
      />

      <ArtworkWithTap
        imageUrl={drink.image_url}
        tapLabel={tapLabel}
        size={artSize}
        radius={12}
        badgeFont={17}
        badgeHeight={30}
        badgeInset={8}
        palette={palette}
        scale={scale}
        onArtworkSettled={onArtworkSettled}
      />

      <View
        style={{
          flex: 1,
          minWidth: 0,
          height: artSize * scale,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 16 * scale,
        }}
      >
        <View style={{ flex: 1, minWidth: 0, justifyContent: 'center', gap: 5 * scale }}>
          <Text
            style={[
              styles.drinkName,
              {
                color: palette.text,
                fontSize: 33 * scale,
                lineHeight: 40 * scale,
                paddingRight: !prices.length && hasStatus ? 84 * scale : 0,
              },
            ]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {displayDrinkName(drink)}
          </Text>

          {styleText ? (
            <Text
              style={[
                styles.drinkStyle,
                { color: palette.style, fontSize: 24 * scale, lineHeight: 30 * scale },
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {styleText}
            </Text>
          ) : null}

          {breweryText || abvText ? (
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 * scale }}>
              {breweryText ? (
                <Text
                  style={[
                    styles.brewery,
                    { color: palette.muted, fontSize: 21 * scale, lineHeight: 27 * scale, flexShrink: 1 },
                  ]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {breweryText}
                </Text>
              ) : null}
              {abvText ? (
                <Text
                  style={[
                    styles.abv,
                    { color: palette.faint, fontSize: 20 * scale, lineHeight: 26 * scale, flexShrink: 0 },
                  ]}
                  numberOfLines={1}
                >
                  {abvText}
                </Text>
              ) : null}
            </View>
          ) : null}

          {description ? (
            <Text
              style={[
                styles.description,
                {
                  color: palette.description,
                  fontSize: 20 * scale,
                  lineHeight: 26 * scale,
                  marginTop: 2 * scale,
                },
              ]}
              numberOfLines={2}
              ellipsizeMode="tail"
            >
              {description}
            </Text>
          ) : null}
        </View>

        {prices.length ? (
          <View
            style={{
              height: artSize * scale,
              justifyContent: 'flex-end',
              alignItems: 'flex-end',
              paddingTop: hasStatus ? 40 * scale : 0,
              flexShrink: 0,
            }}
          >
            <PriceBlock
              items={prices}
              palette={palette}
              scale={scale}
              stackedSingle
              detailFont={20}
              priceFont={34}
              multiDetailFont={19}
              multiPriceFont={24}
            />
          </View>
        ) : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  offscreenHost: {
    position: 'absolute',
    left: -10000,
    top: 0,
  },
  previewFrame: {
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(245,241,230,0.08)',
  },
  headerRow: { flexDirection: 'row', alignItems: 'flex-end' },
  barName: { flex: 1, minWidth: 0, fontFamily: SANS_SEMIBOLD, letterSpacing: -0.4 },
  headerMeta: { flexShrink: 0, flexDirection: 'row', alignItems: 'baseline' },
  headerDate: { fontFamily: SANS_MEDIUM, fontVariant: ['tabular-nums'] },
  releaseHeading: { fontFamily: SANS_SEMIBOLD, letterSpacing: 1.4 },
  drinkName: { fontFamily: SANS_SEMIBOLD },
  drinkStyle: { fontFamily: SANS_MEDIUM },
  brewery: { fontFamily: SANS },
  abv: { fontFamily: SANS, fontVariant: ['tabular-nums'] },
  description: { fontFamily: SANS },
  priceDetail: { fontFamily: SANS, fontVariant: ['tabular-nums'] },
  priceHero: { fontFamily: SANS_SEMIBOLD, fontVariant: ['tabular-nums'] },
  statusText: { fontFamily: SANS_MEDIUM },
  footerBrand: { fontFamily: SANS_SEMIBOLD, letterSpacing: 0.4 },
  footerMeta: { fontFamily: SANS, fontVariant: ['tabular-nums'] },
})
