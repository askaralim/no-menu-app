import type { PublicBarRow, PublicBarStatusCounts, PublicDrinkRow, PublicServingOption } from '@/lib/types'

const STATUS_DISPLAY_ORDER: (keyof PublicBarStatusCounts)[] = ['在售', '上新', '少量', '售罄', '即将上新']

/** Compact line for Tonight feed, e.g. "3 在售 · 1 上新" */
export function formatBarStatusSummary(counts?: PublicBarStatusCounts | null) {
  if (!counts) return null

  const parts = STATUS_DISPLAY_ORDER.filter((label) => (counts[label] ?? 0) > 0).map(
    (label) => `${counts[label]} ${label}`
  )

  if (parts.length === 0) return '暂无公开酒款'
  return parts.join(' · ')
}

export function formatRelativeUpdatedAt(
  value?: string | null,
  language: 'zh' | 'en' = 'zh',
): string | null {
  if (!value) return null
  const then = new Date(value).getTime()
  if (Number.isNaN(then)) return null

  const diffMs = Date.now() - then
  if (diffMs < 0) return null

  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 1) return language === 'en' ? 'Updated just now' : '刚刚更新'
  if (minutes < 60) {
    return language === 'en' ? `Updated ${minutes} min ago` : `${minutes} 分钟前更新`
  }

  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    return language === 'en' ? `Updated ${hours} hr ago` : `${hours} 小时前更新`
  }

  const days = Math.floor(hours / 24)
  if (days === 1) return language === 'en' ? 'Updated yesterday' : '昨天更新'
  if (days < 7) {
    return language === 'en' ? `Updated ${days} days ago` : `${days} 天前更新`
  }

  return null
}

/** Tonight feed status chips: 正在供应、今晚 N 款上新、相对更新时间 */
export function formatBarFeedLabels(bar: PublicBarRow): string[] {
  const labels: string[] = []
  const onTap = bar.status_counts?.在售 ?? 0
  const newCount = bar.status_counts?.上新 ?? 0

  if (onTap > 0) labels.push('在售' + onTap)
  if (newCount > 0) labels.push('上新' + newCount)

  return labels
}

export function formatServing(option?: PublicServingOption | null) {
  if (!option) return null

  const parts = servingParts(option)
  return parts.length > 0 ? parts.join(' · ') : null
}

export function defaultServing(drink: PublicDrinkRow) {
  const visibleOptions = displayServingOptions(drink.serving_options)

  return (
    visibleOptions.find((option) => option.is_default) ??
    visibleOptions[0] ??
    null
  )
}

/**
 * Public servings for display.
 * - When tenant public_price_mode=hide, API returns [] (no prices / cup rows).
 * - When show: only active options with price > 0 (unpriced options stay private).
 */
export function displayServingOptions(options: PublicServingOption[]) {
  const seen = new Set<string>()

  return options
    .filter((option) => option.is_active && typeof option.price === 'number' && option.price > 0)
    .filter((option) => {
      const key = `${option.label || option.serving_type}:${option.volume_ml ?? 'unknown'}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
}

export function beerStyleLine(drink: PublicDrinkRow) {
  return [drink.beer?.beer_style, typeof drink.beer?.abv === 'number' ? `${drink.beer.abv}%` : null]
    .filter(Boolean)
    .join(' · ')
}

/** Primary brewery only (search / NEW ON TAP compact cards). */
export function formatPrimaryBrewery(
  brewery?: string | null,
  brandFallback?: string | null,
): string | null {
  return (brewery || brandFallback || '').trim() || null
}

/**
 * Primary brewery + collabs, e.g. `主酒厂 × 合酿A × 合酿B`.
 * Use on bar taplist, beer detail, and share images only — not search / NEW ON TAP.
 */
export function formatBreweryWithCollab(
  brewery?: string | null,
  collabs?: string[] | null,
  brandFallback?: string | null,
): string | null {
  const primary = formatPrimaryBrewery(brewery, brandFallback)
  const extras = (collabs ?? [])
    .map((x) => (typeof x === 'string' ? x.trim() : ''))
    .filter(Boolean)
    .filter((x) => !primary || x !== primary)
    .slice(0, 3)
  if (!primary && extras.length === 0) return null
  if (!primary) return extras.join(' × ')
  if (extras.length === 0) return primary
  return [primary, ...extras].join(' × ')
}

export function menuUpdatedLabel(value?: string | null) {
  if (!value) return '酒单更新 · 待同步'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '酒单更新 · 待同步'

  return `酒单更新 · ${date.toLocaleDateString('zh-CN')}`
}

export function localizeServingLabel(label: string) {
  const normalized = label.toLowerCase()
  const labels: Record<string, string> = {
    small: '小杯',
    medium: '标准杯',
    large: '大杯',
    pint: '品脱',
    glass: '杯装',
    draft: '杯装',
    bottle: '瓶装',
    can: '罐装',
    tulip: '郁金香杯',
  }

  return labels[normalized] ?? label
}

function formatPublicPrice(price: number | null | undefined): string | null {
  if (typeof price === 'number' && price > 0) return `¥${price}`
  return null
}

export function servingParts(option: Pick<PublicServingOption, 'label' | 'serving_type' | 'volume_ml' | 'price'>) {
  const label = option.label || option.serving_type
  return [
    label ? localizeServingLabel(label) : null,
    option.volume_ml ? `${option.volume_ml}ml` : null,
    formatPublicPrice(option.price),
  ].filter((part): part is string => Boolean(part))
}

/** Compact price + volume for bar list cards (no cup label). */
export function formatCardPriceVolume(option?: PublicServingOption | null): string | null {
  if (!option) return null

  const parts = [
    formatPublicPrice(option.price),
    option.volume_ml ? `${option.volume_ml}ml` : null,
  ].filter((part): part is string => Boolean(part))

  return parts.length > 0 ? parts.join(' · ') : null
}

/** Tonight feed order: matches `get_public_taplist_bars` (`ORDER BY last_menu_updated_at DESC NULLS LAST`). */
export function sortPublicBarsByMenuUpdated(bars: PublicBarRow[]): PublicBarRow[] {
  return [...bars].sort((a, b) => {
    const ta = a.last_menu_updated_at ? new Date(a.last_menu_updated_at).getTime() : null
    const tb = b.last_menu_updated_at ? new Date(b.last_menu_updated_at).getTime() : null
    if (ta === null && tb === null) return 0
    if (ta === null) return 1
    if (tb === null) return -1
    if (Number.isNaN(ta) && Number.isNaN(tb)) return 0
    if (Number.isNaN(ta)) return 1
    if (Number.isNaN(tb)) return -1
    return tb - ta
  })
}

export function shanghaiDate(value: string | number) {
  const instant = new Date(value).getTime()
  if (!Number.isFinite(instant)) return ''
  return new Date(instant + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
}
