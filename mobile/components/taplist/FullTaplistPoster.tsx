import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { Image, PixelRatio, Platform, StyleSheet, Text, View } from 'react-native'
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
  posterDate,
} from '../../lib/tonightShare'

export type FullTaplistTheme = PosterTheme
export type FullTaplistColumns = 1 | 2
export type FullTaplistOutput = 'pages' | 'long'
export type FullTaplistLayout = 'single' | 'double' | 'landscape'

export type FullTaplistPosterHandle = {
  captureAll: () => Promise<string[]>
}

type CommonProps = {
  barName: string
  drinks: DraftDrink[]
  showPrices: boolean
  theme: FullTaplistTheme
  layout: FullTaplistLayout
  output: FullTaplistOutput
  qrImageUrl?: string | null
  generatedDate?: string
  previewWidth?: number
}

type ExportProps = CommonProps & {
  onReadyChange?: (ready: boolean) => void
  onQrLoadError?: () => void
}

type PosterDrink = {
  drink: DraftDrink
  servingLines: string[]
}

type LandscapeRowStyle = {
  artwork: number
  artRadius: number
  cardRadius: number
  padX: number
  padY: number
  gap: number
  badgeFont: number
  badgeHeight: number
  nameFont: number
  nameLine: number
  statusFont: number
  styleFont: number
  styleLine: number
  breweryFont: number
  breweryLine: number
  abvFont: number
  abvLine: number
  servingFont: number
  servingLine: number
  textGap: number
}

type PosterPage = {
  layout: FullTaplistLayout
  designWidth: number
  fixedHeight: number | null
  estimatedHeight: number
  headerHeight: number
  footerHeight: number
  sidePadding: number
  columnGap: number
  rowGap: number
  columnsCount: number
  cardWidth: number
  rows: PosterDrink[][]
  landscapeRowHeights?: number[]
  landscapeStyle?: LandscapeRowStyle
}

const DEFAULT_PREVIEW_WIDTH = 350
const PAGE_WIDTH: Record<FullTaplistColumns, number> = { 1: 740, 2: 1080 }
const HEADER_HEIGHT: Record<FullTaplistColumns, number> = { 1: 112, 2: 120 }
const FOOTER_HEIGHT: Record<FullTaplistColumns, number> = { 1: 146, 2: 162 }
const SIDE_PADDING: Record<FullTaplistColumns, number> = { 1: 32, 2: 36 }
const COLUMN_GAP = 16
const ROW_GAP: Record<FullTaplistColumns, number> = { 1: 14, 2: 16 }
const PAGE_CAPACITY: Record<FullTaplistColumns, number> = { 1: 6, 2: 12 }

const LANDSCAPE_PAGE_WIDTH = 1600
const LANDSCAPE_PAGE_HEIGHT = 1200
const LANDSCAPE_HEADER_HEIGHT = 102
const LANDSCAPE_FOOTER_HEIGHT = 136
const LANDSCAPE_CONTENT_HEIGHT = LANDSCAPE_PAGE_HEIGHT - LANDSCAPE_HEADER_HEIGHT - LANDSCAPE_FOOTER_HEIGHT
const LANDSCAPE_SIDE_PADDING = 36
const LANDSCAPE_COLUMN_GAP = 16
const LANDSCAPE_ROW_GAP = 14
const LANDSCAPE_MAX_ITEMS = 16

const MAX_CAPTURE_PIXEL_HEIGHT = 7600

const SANS = Platform.select({ ios: 'PingFangSC-Regular', android: 'sans-serif', default: 'sans-serif' })
const SANS_MEDIUM = Platform.select({ ios: 'PingFangSC-Medium', android: 'sans-serif-medium', default: 'sans-serif' })
const SANS_SEMIBOLD = Platform.select({ ios: 'PingFangSC-Semibold', android: 'sans-serif-medium', default: 'sans-serif' })

export function FullTaplistPreview({
  barName,
  drinks,
  showPrices,
  theme,
  layout,
  output,
  qrImageUrl,
  generatedDate,
  previewWidth = DEFAULT_PREVIEW_WIDTH,
}: CommonProps) {
  const pages = useMemo(
    () => buildPosterPages(drinks, showPrices, layout, output),
    [drinks, layout, output, showPrices],
  )
  const palette = posterPalette(theme)
  const onSaleCount = drinks.filter(
    (drink) => drink.public_status !== 'sold_out' && drink.public_status !== 'coming_soon',
  ).length
  const newCount = drinks.filter((drink) => drink.public_status === 'new').length
  const dateLabel = generatedDate || posterDate()
  const countText = `${onSaleCount} 款在售${newCount ? ` · ${newCount} 款上新` : ''}`

  return (
    <View style={styles.pageStack}>
      {pages.map((page, pageIndex) => {
        const scale = previewWidth / page.designWidth
        return (
          <View key={`preview:${layout}:${output}:${pageIndex}`} style={styles.pageWrap}>
            {pages.length > 1 ? (
              <Text style={styles.pageLabel}>第 {pageIndex + 1} / {pages.length} 页</Text>
            ) : null}
            <View style={[styles.previewFrame, { width: previewWidth }]}>
              <FullTaplistPageView
                barName={barName}
                countText={countText}
                dateLabel={dateLabel}
                page={page}
                pageIndex={pageIndex}
                pageCount={pages.length}
                palette={palette}
                qrImageUrl={qrImageUrl}
                qrFailed={false}
                scale={scale}
              />
            </View>
          </View>
        )
      })}
    </View>
  )
}

export const FullTaplistPoster = forwardRef<FullTaplistPosterHandle, ExportProps>(
  function FullTaplistPoster(
    { barName, drinks, showPrices, theme, layout, output, qrImageUrl, generatedDate, onReadyChange, onQrLoadError },
    ref,
  ) {
    const shots = useRef<Array<ViewShotRef | null>>([])
    const settledUrls = useRef(new Set<string>())
    const [loadTick, setLoadTick] = useState(0)
    const [qrFailedUrl, setQrFailedUrl] = useState<string | null>(null)

    const pages = useMemo(
      () => buildPosterPages(drinks, showPrices, layout, output),
      [drinks, layout, output, showPrices],
    )
    const palette = posterPalette(theme)
    const onSaleCount = drinks.filter(
      (drink) => drink.public_status !== 'sold_out' && drink.public_status !== 'coming_soon',
    ).length
    const newCount = drinks.filter((drink) => drink.public_status === 'new').length
    const dateLabel = generatedDate || posterDate()
    const countText = `${onSaleCount} 款在售${newCount ? ` · ${newCount} 款上新` : ''}`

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

    useImperativeHandle(
      ref,
      () => ({
        captureAll: async () => {
          const uris: string[] = []
          for (let index = 0; index < pages.length; index += 1) {
            const uri = await shots.current[index]?.capture?.()
            if (uri) uris.push(uri)
          }
          return uris
        },
      }),
      [pages],
    )

    return (
      <View pointerEvents="none" style={styles.offscreenHost}>
        {pages.map((page, pageIndex) => {
          const exportScale = computeExportScale(page.designWidth, page.fixedHeight ?? page.estimatedHeight)
          return (
            <ViewShot
              key={`export:${layout}:${output}:${pageIndex}`}
              ref={(node) => {
                shots.current[pageIndex] = node
              }}
              options={{
                format: 'png',
                quality: 1,
              }}
            >
              <FullTaplistPageView
                barName={barName}
                countText={countText}
                dateLabel={dateLabel}
                page={page}
                pageIndex={pageIndex}
                pageCount={pages.length}
                palette={palette}
                qrImageUrl={qrImageUrl}
                qrFailed={Boolean(qrImageUrl && qrFailedUrl === qrImageUrl)}
                scale={exportScale}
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
          )
        })}
      </View>
    )
  },
)

function FullTaplistPageView({
  barName,
  countText,
  dateLabel,
  page,
  pageIndex,
  pageCount,
  palette,
  qrImageUrl,
  qrFailed,
  scale,
  onArtworkSettled,
  onQrLoad,
  onQrLoadError,
}: {
  barName: string
  countText: string
  dateLabel: string
  page: PosterPage
  pageIndex: number
  pageCount: number
  palette: PosterPalette
  qrImageUrl?: string | null
  qrFailed: boolean
  scale: number
  onArtworkSettled?: (url: string) => void
  onQrLoad?: () => void
  onQrLoadError?: () => void
}) {
  const isLandscape = page.layout === 'landscape'
  const isSingle = page.layout === 'single'
  const width = page.designWidth * scale
  const fixedHeight = page.fixedHeight ? page.fixedHeight * scale : undefined
  const cardWidth = page.cardWidth * scale

  return (
    <View
      collapsable={false}
      style={{
        width,
        height: fixedHeight,
        backgroundColor: palette.background,
        overflow: 'hidden',
      }}
    >
      <PosterHeader
        barName={barName}
        countText={countText}
        dateLabel={dateLabel}
        palette={palette}
        scale={scale}
        headerHeight={page.headerHeight}
        sidePadding={page.sidePadding}
        layout={page.layout}
      />

      <View
        style={{
          height: isLandscape ? LANDSCAPE_CONTENT_HEIGHT * scale : undefined,
          paddingHorizontal: page.sidePadding * scale,
          paddingTop: (isLandscape ? 12 : 18) * scale,
          paddingBottom: (isLandscape ? 12 : 14) * scale,
          gap: page.rowGap * scale,
        }}
      >
        {page.rows.map((row, rowIndex) => (
          <View
            key={`row-${rowIndex}`}
            style={{
              flexDirection: 'row',
              alignItems: 'stretch',
              gap: page.columnGap * scale,
              height: isLandscape && page.landscapeRowHeights ? page.landscapeRowHeights[rowIndex] * scale : undefined,
            }}
          >
            {row.map((item) =>
              isLandscape && page.landscapeStyle ? (
                <LandscapeDrinkCard
                  key={item.drink.id}
                  item={item}
                  cardWidth={cardWidth}
                  styleConfig={page.landscapeStyle}
                  palette={palette}
                  scale={scale}
                  onArtworkSettled={onArtworkSettled}
                />
              ) : (
                <PortraitDrinkCard
                  key={item.drink.id}
                  item={item}
                  cardWidth={cardWidth}
                  single={isSingle}
                  palette={palette}
                  scale={scale}
                  onArtworkSettled={onArtworkSettled}
                />
              ),
            )}
          </View>
        ))}
      </View>

      <PosterFooter
        dateLabel={dateLabel}
        pageIndex={pageIndex}
        pageCount={pageCount}
        palette={palette}
        qrImageUrl={qrImageUrl}
        qrFailed={qrFailed}
        layout={page.layout}
        footerHeight={page.footerHeight}
        sidePadding={page.sidePadding}
        scale={scale}
        onQrLoad={onQrLoad}
        onQrLoadError={onQrLoadError}
      />
    </View>
  )
}

function PosterHeader({
  barName,
  countText,
  dateLabel,
  palette,
  scale,
  headerHeight,
  sidePadding,
  layout,
}: {
  barName: string
  countText: string
  dateLabel: string
  palette: PosterPalette
  scale: number
  headerHeight: number
  sidePadding: number
  layout: FullTaplistLayout
}) {
  const titleSize = layout === 'single' ? 48 : layout === 'double' ? 54 : 46
  const metaSize = layout === 'double' ? 23 : 21
  return (
    <View
      style={{
        height: headerHeight * scale,
        paddingHorizontal: sidePadding * scale,
        paddingTop: (layout === 'landscape' ? 22 : 28) * scale,
        paddingBottom: (layout === 'landscape' ? 16 : 18) * scale,
        justifyContent: 'flex-end',
      }}
    >
      <View style={styles.headerRow}>
        <Text
          style={[
            styles.barName,
            {
              color: palette.text,
              fontSize: titleSize * scale,
              lineHeight: (titleSize + 8) * scale,
              paddingRight: 20 * scale,
            },
          ]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {barName}
        </Text>
        <View style={[styles.headerStats, { gap: 10 * scale, paddingBottom: 6 * scale }]}>
          <Text
            style={[
              styles.headerDate,
              { color: palette.text, fontSize: metaSize * scale, lineHeight: (metaSize + 6) * scale },
            ]}
          >
            {dateLabel}
          </Text>
          <Text
            style={[
              styles.headerCount,
              { color: palette.muted, fontSize: metaSize * scale, lineHeight: (metaSize + 6) * scale },
            ]}
          >
            · {countText}
          </Text>
        </View>
      </View>
      <View
        style={{
          position: 'absolute',
          left: sidePadding * scale,
          right: sidePadding * scale,
          bottom: 0,
          height: Math.max(1, 1.5 * scale),
          backgroundColor: palette.hairline,
        }}
      />
    </View>
  )
}

function PortraitDrinkCard({
  item,
  cardWidth,
  single,
  palette,
  scale,
  onArtworkSettled,
}: {
  item: PosterDrink
  cardWidth: number
  single: boolean
  palette: PosterPalette
  scale: number
  onArtworkSettled?: (url: string) => void
}) {
  const { drink, servingLines } = item
  const soldOut = drink.public_status === 'sold_out'
  const statusText = drink.public_status === 'available' ? '' : POSTER_STATUS_LABELS[drink.public_status]
  const statusColors = posterStatusStyle(drink.public_status, palette)
  const styleText = drink.profile.beer_style?.trim() || ''
  const breweryText = breweryOriginName(drink, breweryName(drink))
  const abvText = abvLabel(drink)
  const tapLabel = `#${drink.public_sort_order ?? 0}`

  const artSize = single ? 142 : 126
  const padX = single ? 20 : 16
  const padY = single ? 18 : 16
  const artGap = single ? 20 : 16
  const nameFont = single ? 35 : 32
  const nameLine = single ? 44 : 40
  const statusFont = single ? 19 : 17
  const styleFont = single ? 25 : 24
  const styleLine = single ? 32 : 30
  const breweryFont = single ? 22 : 21
  const breweryLine = single ? 29 : 27
  const abvFont = single ? 21 : 20
  const abvLine = single ? 27 : 26
  const servingFont = single ? 23 : 22
  const servingLine = single ? 30 : 29

  return (
    <View
      style={{
        width: cardWidth,
        borderRadius: 16 * scale,
        borderWidth: Math.max(1, 1.2 * scale),
        borderColor: palette.cardBorder,
        backgroundColor: palette.card,
        paddingHorizontal: padX * scale,
        paddingVertical: padY * scale,
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: artGap * scale,
        opacity: soldOut ? 0.65 : 1,
      }}
    >
      <ArtworkWithBadge
        imageUrl={drink.image_url}
        tapLabel={tapLabel}
        size={artSize * scale}
        radius={(single ? 14 : 12) * scale}
        badgeFont={(single ? 20 : 18) * scale}
        badgeHeight={(single ? 36 : 32) * scale}
        badgeOffset={6 * scale}
        palette={palette}
        onSettled={onArtworkSettled}
      />

      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={[styles.titleRow, { gap: 10 * scale }]}>
          <Text
            style={[
              styles.drinkName,
              {
                flex: 1,
                minWidth: 0,
                color: soldOut ? palette.sold : palette.text,
                fontSize: nameFont * scale,
                lineHeight: nameLine * scale,
              },
            ]}
            numberOfLines={2}
            ellipsizeMode="tail"
          >
            {displayDrinkName(drink)}
          </Text>
          {statusText ? (
            <View
              style={{
                flexShrink: 0,
                marginTop: 3 * scale,
                paddingHorizontal: 10 * scale,
                paddingVertical: 4 * scale,
                borderRadius: 7 * scale,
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
                    fontSize: statusFont * scale,
                    lineHeight: (statusFont + 4) * scale,
                  },
                ]}
                numberOfLines={1}
              >
                {statusText}
              </Text>
            </View>
          ) : null}
        </View>

        {styleText ? (
          <Text
            style={[
              styles.drinkStyle,
              {
                color: palette.style,
                fontSize: styleFont * scale,
                lineHeight: styleLine * scale,
                marginTop: 5 * scale,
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
                fontSize: breweryFont * scale,
                lineHeight: breweryLine * scale,
                marginTop: 3 * scale,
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
                fontSize: abvFont * scale,
                lineHeight: abvLine * scale,
                marginTop: 3 * scale,
              },
            ]}
            numberOfLines={1}
          >
            {abvText}
          </Text>
        ) : null}

        {servingLines.length ? (
          <View style={{ marginTop: 6 * scale, gap: 2 * scale }}>
            {servingLines.map((line, index) => (
              <Text
                key={`${index}:${line}`}
                style={[
                  styles.serving,
                  {
                    color: palette.price,
                    fontSize: servingFont * scale,
                    lineHeight: servingLine * scale,
                  },
                ]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {line}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  )
}

function LandscapeDrinkCard({
  item,
  cardWidth,
  styleConfig,
  palette,
  scale,
  onArtworkSettled,
}: {
  item: PosterDrink
  cardWidth: number
  styleConfig: LandscapeRowStyle
  palette: PosterPalette
  scale: number
  onArtworkSettled?: (url: string) => void
}) {
  const { drink, servingLines } = item
  const soldOut = drink.public_status === 'sold_out'
  const statusText = drink.public_status === 'available' ? '' : POSTER_STATUS_LABELS[drink.public_status]
  const statusColors = posterStatusStyle(drink.public_status, palette)
  const styleText = drink.profile.beer_style?.trim() || ''
  const breweryText = breweryOriginName(drink, landscapeBreweryName(drink))
  const abvText = abvLabel(drink)
  const tapLabel = `#${drink.public_sort_order ?? 0}`

  return (
    <View
      style={{
        width: cardWidth,
        height: '100%',
        borderRadius: styleConfig.cardRadius * scale,
        borderWidth: Math.max(1, 1.2 * scale),
        borderColor: palette.cardBorder,
        backgroundColor: palette.card,
        paddingHorizontal: styleConfig.padX * scale,
        paddingVertical: styleConfig.padY * scale,
        flexDirection: 'row',
        alignItems: 'center',
        gap: styleConfig.gap * scale,
        opacity: soldOut ? 0.65 : 1,
      }}
    >
      <ArtworkWithBadge
        imageUrl={drink.image_url}
        tapLabel={tapLabel}
        size={styleConfig.artwork * scale}
        radius={styleConfig.artRadius * scale}
        badgeFont={styleConfig.badgeFont * scale}
        badgeHeight={styleConfig.badgeHeight * scale}
        badgeOffset={6 * scale}
        palette={palette}
        onSettled={onArtworkSettled}
      />

      <View style={{ flex: 1, minWidth: 0, gap: styleConfig.textGap * scale }}>
        <View style={[styles.titleRow, { gap: 8 * scale }]}>
          <Text
            style={[
              styles.drinkName,
              {
                flex: 1,
                minWidth: 0,
                color: soldOut ? palette.sold : palette.text,
                fontSize: styleConfig.nameFont * scale,
                lineHeight: styleConfig.nameLine * scale,
              },
            ]}
            numberOfLines={2}
            ellipsizeMode="tail"
          >
            {displayDrinkName(drink)}
          </Text>
          {statusText ? (
            <View
              style={{
                flexShrink: 0,
                marginTop: 2 * scale,
                paddingHorizontal: 8 * scale,
                paddingVertical: 3 * scale,
                borderRadius: 6 * scale,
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
                    fontSize: styleConfig.statusFont * scale,
                    lineHeight: (styleConfig.statusFont + 4) * scale,
                  },
                ]}
                numberOfLines={1}
              >
                {statusText}
              </Text>
            </View>
          ) : null}
        </View>

        {styleText ? (
          <Text
            style={[
              styles.drinkStyle,
              {
                color: palette.style,
                fontSize: styleConfig.styleFont * scale,
                lineHeight: styleConfig.styleLine * scale,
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
                fontSize: styleConfig.breweryFont * scale,
                lineHeight: styleConfig.breweryLine * scale,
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
                fontSize: styleConfig.abvFont * scale,
                lineHeight: styleConfig.abvLine * scale,
              },
            ]}
            numberOfLines={1}
          >
            {abvText}
          </Text>
        ) : null}

        {servingLines.map((line, index) => (
          <Text
            key={`${index}:${line}`}
            style={[
              styles.serving,
              {
                color: palette.price,
                fontSize: styleConfig.servingFont * scale,
                lineHeight: styleConfig.servingLine * scale,
              },
            ]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {line}
          </Text>
        ))}
      </View>
    </View>
  )
}

function ArtworkWithBadge({
  imageUrl,
  tapLabel,
  size,
  radius,
  badgeFont,
  badgeHeight,
  badgeOffset,
  palette,
  onSettled,
}: {
  imageUrl?: string | null
  tapLabel: string
  size: number
  radius: number
  badgeFont: number
  badgeHeight: number
  badgeOffset: number
  palette: PosterPalette
  onSettled?: (url: string) => void
}) {
  const sourceUrl = withOssImageStyle(imageUrl, 'nm-poster')
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const failed = Boolean(sourceUrl && failedUrl === sourceUrl)

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        overflow: 'hidden',
        backgroundColor: palette.artworkPlaceholder,
        borderWidth: Math.max(1, size * 0.009),
        borderColor: palette.artworkBorder,
        flexShrink: 0,
      }}
    >
      {sourceUrl && !failed ? (
        <Image
          source={{ uri: sourceUrl }}
          resizeMode="cover"
          style={{ width: '100%', height: '100%' }}
          onLoad={() => onSettled?.(sourceUrl)}
          onError={() => {
            setFailedUrl(sourceUrl)
            onSettled?.(sourceUrl)
          }}
        />
      ) : null}
      <View
        style={{
          position: 'absolute',
          left: badgeOffset,
          top: badgeOffset,
          minWidth: badgeHeight * 1.12,
          height: badgeHeight,
          paddingHorizontal: badgeHeight * 0.24,
          borderRadius: badgeHeight * 0.24,
          backgroundColor: palette.badgeBg,
          borderWidth: Math.max(1, badgeHeight * 0.04),
          borderColor: palette.badgeBorder,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text
          style={{
            color: palette.badgeText,
            fontFamily: SANS_SEMIBOLD,
            fontSize: badgeFont,
            lineHeight: badgeFont * 1.15,
            fontVariant: ['tabular-nums'],
          }}
        >
          {tapLabel}
        </Text>
      </View>
    </View>
  )
}

function PosterFooter({
  dateLabel,
  pageIndex,
  pageCount,
  palette,
  qrImageUrl,
  qrFailed,
  layout,
  footerHeight,
  sidePadding,
  scale,
  onQrLoad,
  onQrLoadError,
}: {
  dateLabel: string
  pageIndex: number
  pageCount: number
  palette: PosterPalette
  qrImageUrl?: string | null
  qrFailed: boolean
  layout: FullTaplistLayout
  footerHeight: number
  sidePadding: number
  scale: number
  onQrLoad?: () => void
  onQrLoadError?: () => void
}) {
  const qrBoxSize = layout === 'landscape' ? 116 : layout === 'single' ? 120 : 136
  const qrPad = layout === 'landscape' ? 8 : 9
  const qrRadius = layout === 'landscape' ? 10 : 12
  const brandSize = layout === 'double' ? 28 : 26
  const dateSize = layout === 'double' ? 22 : 20

  return (
    <View
      style={{
        height: footerHeight * scale,
        paddingHorizontal: sidePadding * scale,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 * scale }}>
        <Text
          style={[
            styles.footerBrand,
            {
              color: palette.text,
              fontSize: brandSize * scale,
              lineHeight: (brandSize + 6) * scale,
            },
          ]}
        >
          No Menu
        </Text>
        <Text
          style={[
            styles.footerMeta,
            {
              color: palette.faint,
              fontSize: dateSize * scale,
              lineHeight: (dateSize + 6) * scale,
            },
          ]}
        >
          · {dateLabel}
        </Text>
      </View>

      {pageCount > 1 ? (
        <Text
          style={[
            styles.pageNumber,
            {
              color: palette.faint,
              fontSize: dateSize * scale,
              lineHeight: (dateSize + 6) * scale,
            },
          ]}
        >
          {pageIndex + 1} / {pageCount}
        </Text>
      ) : null}

      {qrImageUrl && !qrFailed ? (
        <View
          style={{
            width: qrBoxSize * scale,
            height: qrBoxSize * scale,
            borderRadius: qrRadius * scale,
            padding: qrPad * scale,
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
  )
}

function buildPosterPages(
  drinks: DraftDrink[],
  showPrices: boolean,
  layout: FullTaplistLayout,
  output: FullTaplistOutput,
): PosterPage[] {
  const orderedDrinks = [...drinks].sort(
    (a, b) => (a.public_sort_order ?? Number.MAX_SAFE_INTEGER) - (b.public_sort_order ?? Number.MAX_SAFE_INTEGER),
  )
  if (layout === 'landscape') return buildLandscapePages(orderedDrinks, showPrices)

  const columns: FullTaplistColumns = layout === 'single' ? 1 : 2
  const items: PosterDrink[] = orderedDrinks.map((drink) => ({
    drink,
    servingLines: menuServingLines(drink, showPrices),
  }))
  const batches = output === 'pages' ? balancedPages(items, PAGE_CAPACITY[columns]) : [items]
  const designWidth = PAGE_WIDTH[columns]
  const headerHeight = HEADER_HEIGHT[columns]
  const footerHeight = FOOTER_HEIGHT[columns]
  const sidePadding = SIDE_PADDING[columns]
  const columnGap = columns === 2 ? COLUMN_GAP : 0
  const rowGap = ROW_GAP[columns]
  const cardWidth = (designWidth - sidePadding * 2 - columnGap * (columns - 1)) / columns

  return (batches.length ? batches : [[]]).map((batch) => {
    const rows = chunkItems(batch, columns)
    const estimatedRowsHeight = rows.reduce((total, row) => {
      const maxServings = Math.max(0, ...row.map((item) => item.servingLines.length))
      const rowHeight = (columns === 1 ? 216 : 210) + Math.max(0, maxServings - 1) * 30
      return total + rowHeight
    }, 0)
    const estimatedHeight =
      headerHeight + footerHeight + 32 + estimatedRowsHeight + Math.max(0, rows.length - 1) * rowGap

    return {
      layout,
      designWidth,
      fixedHeight: null,
      estimatedHeight,
      headerHeight,
      footerHeight,
      sidePadding,
      columnGap,
      rowGap,
      columnsCount: columns,
      cardWidth,
      rows,
    }
  })
}

function buildLandscapePages(drinks: DraftDrink[], showPrices: boolean): PosterPage[] {
  const items: PosterDrink[] = drinks.map((drink) => ({
    drink,
    servingLines: menuServingLines(drink, showPrices),
  }))
  const batches = landscapeBatches(items)

  return batches.map((batch) => {
    const layoutInfo = landscapePageLayout(batch)
    const cardWidth =
      (LANDSCAPE_PAGE_WIDTH - LANDSCAPE_SIDE_PADDING * 2 - LANDSCAPE_COLUMN_GAP * (layoutInfo.columnsCount - 1)) /
      layoutInfo.columnsCount
    return {
      layout: 'landscape',
      designWidth: LANDSCAPE_PAGE_WIDTH,
      fixedHeight: LANDSCAPE_PAGE_HEIGHT,
      estimatedHeight: LANDSCAPE_PAGE_HEIGHT,
      headerHeight: LANDSCAPE_HEADER_HEIGHT,
      footerHeight: LANDSCAPE_FOOTER_HEIGHT,
      sidePadding: LANDSCAPE_SIDE_PADDING,
      columnGap: LANDSCAPE_COLUMN_GAP,
      rowGap: LANDSCAPE_ROW_GAP,
      columnsCount: layoutInfo.columnsCount,
      cardWidth,
      rows: layoutInfo.rows,
      landscapeRowHeights: layoutInfo.rowHeights,
      landscapeStyle: layoutInfo.style,
    }
  })
}

function landscapeColumnsForCount(count: number): number {
  if (count <= 4) return 2
  if (count <= 9) return 3
  return 4
}

function landscapeDrawStyle(rowsCount: number, columnsCount: number): LandscapeRowStyle {
  if (rowsCount <= 1) {
    return {
      artwork: 230,
      artRadius: 16,
      cardRadius: 20,
      padX: 28,
      padY: 26,
      gap: 26,
      badgeFont: 22,
      badgeHeight: 38,
      nameFont: 46,
      nameLine: 56,
      statusFont: 20,
      styleFont: 31,
      styleLine: 39,
      breweryFont: 26,
      breweryLine: 34,
      abvFont: 24,
      abvLine: 31,
      servingFont: 27,
      servingLine: 35,
      textGap: 6,
    }
  }
  if (rowsCount === 2) {
    const isTwoCol = columnsCount === 2
    return {
      artwork: isTwoCol ? 196 : 160,
      artRadius: 14,
      cardRadius: 18,
      padX: isTwoCol ? 24 : 20,
      padY: 20,
      gap: isTwoCol ? 22 : 18,
      badgeFont: isTwoCol ? 20 : 18,
      badgeHeight: isTwoCol ? 36 : 32,
      nameFont: isTwoCol ? 40 : 34,
      nameLine: isTwoCol ? 49 : 42,
      statusFont: isTwoCol ? 19 : 17,
      styleFont: isTwoCol ? 28 : 25,
      styleLine: isTwoCol ? 35 : 31,
      breweryFont: isTwoCol ? 24 : 21,
      breweryLine: isTwoCol ? 31 : 27,
      abvFont: isTwoCol ? 23 : 20,
      abvLine: isTwoCol ? 29 : 26,
      servingFont: isTwoCol ? 25 : 22,
      servingLine: isTwoCol ? 32 : 29,
      textGap: 5,
    }
  }
  if (rowsCount === 3) {
    const isThreeCol = columnsCount === 3
    return {
      artwork: isThreeCol ? 148 : 108,
      artRadius: 12,
      cardRadius: 16,
      padX: isThreeCol ? 20 : 14,
      padY: isThreeCol ? 16 : 14,
      gap: isThreeCol ? 18 : 14,
      badgeFont: isThreeCol ? 17 : 15,
      badgeHeight: isThreeCol ? 30 : 26,
      nameFont: isThreeCol ? 33 : 27,
      nameLine: isThreeCol ? 41 : 34,
      statusFont: isThreeCol ? 17 : 14,
      styleFont: isThreeCol ? 24 : 20,
      styleLine: isThreeCol ? 30 : 25,
      breweryFont: isThreeCol ? 21 : 18,
      breweryLine: isThreeCol ? 27 : 23,
      abvFont: isThreeCol ? 20 : 17,
      abvLine: isThreeCol ? 25 : 22,
      servingFont: isThreeCol ? 22 : 19,
      servingLine: isThreeCol ? 28 : 24,
      textGap: isThreeCol ? 4 : 3,
    }
  }
  return {
    artwork: 92,
    artRadius: 10,
    cardRadius: 14,
    padX: 12,
    padY: 12,
    gap: 12,
    badgeFont: 14,
    badgeHeight: 24,
    nameFont: 24,
    nameLine: 30,
    statusFont: 13,
    styleFont: 18,
    styleLine: 23,
    breweryFont: 16,
    breweryLine: 21,
    abvFont: 15,
    abvLine: 20,
    servingFont: 17,
    servingLine: 22,
    textGap: 2,
  }
}

function landscapePageLayout(items: PosterDrink[]) {
  const columnsCount = landscapeColumnsForCount(items.length)
  const rows = chunkItems(items, columnsCount)
  const rowsCount = Math.max(1, rows.length)
  const style = landscapeDrawStyle(rowsCount, columnsCount)
  const usableHeight = LANDSCAPE_CONTENT_HEIGHT - 24 - Math.max(0, rowsCount - 1) * LANDSCAPE_ROW_GAP
  const minContentHeight =
    style.nameLine * 2 + style.styleLine + style.breweryLine + style.abvLine + style.servingLine + style.textGap * 4
  const minBaseHeight = Math.max(style.artwork, minContentHeight) + style.padY * 2
  const rowExtras = rows.map((row) =>
    Math.max(
      0,
      ...row.map((item) => Math.max(0, item.servingLines.length - 1) * (style.servingLine + style.textGap)),
    ),
  )
  const totalExtra = rowExtras.reduce((sum, extra) => sum + extra, 0)
  const availableBaseHeight = Math.floor((usableHeight - totalExtra) / rowsCount)
  const baseHeight = Math.max(minBaseHeight, availableBaseHeight)
  const rowHeights = rowExtras.map((extra) => baseHeight + extra)

  return {
    columnsCount,
    rows,
    style,
    rowHeights,
    fits: availableBaseHeight >= minBaseHeight,
  }
}

function landscapeBatches(items: PosterDrink[]): PosterDrink[][] {
  if (!items.length) return [[]]
  let pageCount = Math.ceil(items.length / LANDSCAPE_MAX_ITEMS)
  while (pageCount <= items.length) {
    const capacity = Math.ceil(items.length / pageCount)
    const batches = balancedPages(items, capacity)
    if (batches.every((batch) => landscapePageLayout(batch).fits) || pageCount === items.length) {
      return batches
    }
    pageCount += 1
  }
  return [items]
}

function computeExportScale(designWidth: number, designHeight: number): number {
  const baseScale = 0.5
  const pixelRatio = PixelRatio.get() || 2
  const projectedHeight = designHeight * baseScale * pixelRatio
  if (projectedHeight <= MAX_CAPTURE_PIXEL_HEIGHT) return baseScale
  return Math.max(0.3, MAX_CAPTURE_PIXEL_HEIGHT / (designHeight * pixelRatio))
}

function chunkItems<T>(items: T[], size: number): T[][] {
  const rows: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    rows.push(items.slice(index, index + size))
  }
  return rows
}

function balancedPages<T>(items: T[], capacity: number): T[][] {
  if (!items.length) return [[]]
  const pageCount = Math.ceil(items.length / capacity)
  const baseSize = Math.floor(items.length / pageCount)
  const remainder = items.length % pageCount
  const pages: T[][] = []
  let offset = 0
  for (let index = 0; index < pageCount; index += 1) {
    const size = baseSize + (index < remainder ? 1 : 0)
    pages.push(items.slice(offset, offset + size))
    offset += size
  }
  return pages
}

function menuServingLines(drink: DraftDrink, showPrices: boolean): string[] {
  if (!showPrices) return []
  return drink.servings
    .filter((serving) => !serving._deleted && serving.is_active && Number(serving.price) > 0)
    .sort((a, b) => a.public_sort_order - b.public_sort_order)
    .map((serving) => {
      const label = serving.label?.trim() || ''
      const volume = serving.volume_ml ? `${formatNumber(serving.volume_ml)}ml` : ''
      const price = `¥${formatNumber(Number(serving.price))}`
      return [label, volume, price].filter(Boolean).join(' · ')
    })
}

function landscapeBreweryName(drink: DraftDrink): string {
  const primary = (drink.profile.brewery || drink.brand_name || '').trim()
  const collabs = (drink.profile.collab_breweries ?? [])
    .map((name) => name.trim())
    .filter((name) => name && name !== primary)
    .slice(0, 3)
  return [primary, ...collabs].filter(Boolean).join(' × ')
}

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(1)))
}

const styles = StyleSheet.create({
  offscreenHost: {
    position: 'absolute',
    left: -10000,
    top: 0,
  },
  pageStack: { gap: 18 },
  pageWrap: { alignItems: 'center' },
  pageLabel: { color: '#81796D', fontSize: 12, lineHeight: 17, marginBottom: 8 },
  previewFrame: {
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(245,241,230,0.08)',
  },
  headerRow: { flexDirection: 'row', alignItems: 'flex-end' },
  barName: { flex: 1, minWidth: 0, fontFamily: SANS_SEMIBOLD, letterSpacing: -0.4 },
  headerStats: { flexShrink: 0, flexDirection: 'row', alignItems: 'baseline' },
  headerDate: { fontFamily: SANS_MEDIUM, fontVariant: ['tabular-nums'] },
  headerCount: { fontFamily: SANS },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  drinkName: { fontFamily: SANS_SEMIBOLD },
  drinkStyle: { fontFamily: SANS_MEDIUM },
  brewery: { fontFamily: SANS },
  abv: { fontFamily: SANS, fontVariant: ['tabular-nums'] },
  serving: { fontFamily: SANS, fontVariant: ['tabular-nums'] },
  statusText: { fontFamily: SANS_MEDIUM },
  footerBrand: { fontFamily: SANS_SEMIBOLD, letterSpacing: 0.4 },
  footerMeta: { fontFamily: SANS, fontVariant: ['tabular-nums'] },
  pageNumber: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: SANS,
    fontVariant: ['tabular-nums'],
  },
})
