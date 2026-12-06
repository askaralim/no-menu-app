import type { DraftDrink, TaplistDraft } from './taplistOwnerApi'

export const TONIGHT_SHARE_MAX_DRINKS = 5

export function defaultTonightShareDrinkIds(drinks: DraftDrink[]): string[] {
  const markedNew = drinks.filter((drink) => drink.public_status === 'new')
  return (markedNew.length ? markedNew : drinks)
    .slice(0, TONIGHT_SHARE_MAX_DRINKS)
    .map((drink) => drink.id)
}

export function shareableTonightDrinks(draft: TaplistDraft): DraftDrink[] {
  return draft.drinks
    .filter(
      (drink) =>
        drink.enabled &&
        drink.is_public_visible &&
        drink.public_status !== 'sold_out' &&
        drink.public_status !== 'coming_soon' &&
        typeof drink.public_sort_order === 'number' &&
        drink.public_sort_order > 0,
    )
    .sort((a, b) => (a.public_sort_order ?? 0) - (b.public_sort_order ?? 0))
}

export function shareableFullTaplistDrinks(draft: TaplistDraft): DraftDrink[] {
  const visibleCategoryIds = new Set(
    draft.categories
      .filter((category) => category.enabled && category.is_public_visible)
      .map((category) => category.id),
  )

  return draft.drinks
    .filter(
      (drink) =>
        drink.enabled &&
        drink.is_public_visible &&
        typeof drink.public_sort_order === 'number' &&
        drink.public_sort_order >= 1 &&
        (!drink.category_id || visibleCategoryIds.has(drink.category_id)),
    )
    .sort((a, b) => (a.public_sort_order ?? 0) - (b.public_sort_order ?? 0))
}

export function originName(drink: DraftDrink): string {
  if (drink.profile.linked_brewery_origin !== undefined) return drink.profile.linked_brewery_origin ?? ''
  return (drink.profile.origin_city || drink.profile.country || '').trim()
}

export function breweryOriginName(drink: DraftDrink, brewery?: string): string {
  const brewer = (brewery ?? breweryName(drink)).trim()
  const origin = originName(drink)
  return [origin, brewer === '未知酒厂' && origin ? '' : brewer].filter(Boolean).join(' · ')
}

export function abvLabel(drink: DraftDrink): string {
  return typeof drink.profile.abv === 'number' ? `ABV ${formatNumber(drink.profile.abv)}%` : ''
}

export function breweryName(drink: DraftDrink): string {
  const primary = (drink.profile.brewery || drink.brand_name || '').trim()
  const collabs = (drink.profile.collab_breweries ?? [])
    .map((name) => name.trim())
    .filter((name) => name && name !== primary)
  return [primary, ...collabs].filter(Boolean).join(' × ') || '未知酒厂'
}

export function displayDrinkName(drink: DraftDrink): string {
  return (drink.display_name || drink.name).trim()
}

export function posterTapLabel(drink: DraftDrink, index: number): string {
  return typeof drink.public_sort_order === 'number' && drink.public_sort_order > 0
    ? `#${drink.public_sort_order}`
    : `#${index + 1}`
}

export function drinkShareDescription(drink: DraftDrink): string {
  return (drink.display_description || drink.profile.description || '').trim()
}

export function styleAndAbvValue(drink: DraftDrink): string {
  return [
    drink.profile.beer_style?.trim() || null,
    typeof drink.profile.abv === 'number' ? `${formatNumber(drink.profile.abv)}%` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

export type SharePriceItem = {
  detail: string
  price: string
}

export function sharePriceItems(drink: DraftDrink, showPrices: boolean): SharePriceItem[] {
  if (!showPrices) return []
  return drink.servings
    .filter((serving) => !serving._deleted && serving.is_active && Number(serving.price) > 0)
    .sort((a, b) => {
      if (a.is_default !== b.is_default) return a.is_default ? -1 : 1
      return a.public_sort_order - b.public_sort_order
    })
    .map((serving) => {
      const label = serving.label?.trim() || ''
      const volume = serving.volume_ml ? `${formatNumber(serving.volume_ml)}ml` : ''
      const details = [label, volume].filter(
        (value, index, values) => value && values.indexOf(value) === index,
      )
      return {
        detail: details.join(' '),
        price: `¥${formatNumber(Number(serving.price))}`,
      }
    })
}

export function sharePrices(drink: DraftDrink, showPrices: boolean): string[] {
  return sharePriceItems(drink, showPrices).map((item) =>
    item.detail ? `${item.detail} ${item.price}` : item.price,
  )
}

export function buildTonightShareText(
  barName: string,
  drinks: DraftDrink[],
  showPrices: boolean,
  taplistUrl?: string | null,
): string {
  const lines = [barName.trim(), '今晚上新', '']
  drinks.forEach((drink, index) => {
    lines.push(`${posterTapLabel(drink, index)} ${breweryName(drink)} · ${displayDrinkName(drink)}`)
    const meta = styleAndAbvValue(drink)
    if (meta) lines.push(meta)
    const description = drinkShareDescription(drink)
    if (description) lines.push(description)
    const prices = sharePrices(drink, showPrices)
    if (prices.length) lines.push(prices.join(' / '))
    if (index < drinks.length - 1) lines.push('')
  })
  const url = taplistUrl?.trim()
  if (url) {
    lines.push('')
    lines.push(url)
  }
  return lines.join('\n')
}

export function posterDate(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value || ''
  return `${value('year')}.${value('month')}.${value('day')}`
}

export function posterTimestamp(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value || ''
  return `${value('year')}.${value('month')}.${value('day')} ${value('hour')}:${value('minute')}`
}

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(1)))
}
