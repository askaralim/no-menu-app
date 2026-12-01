/**
 * DTO shapes for `get_public_taplist_*` RPC JSON.
 * Adjust when RPC payloads evolve (additive fields OK).
 */

/** `tenants.opening_hour` — daily hours as 24h `HH:mm`. */
export type OpeningHourJson = {
  open: string
  close: string
  closes_next_day?: boolean
}

/** Counts from `get_public_taplist_bars.status_counts` (Chinese labels, public drinks only). */
export type PublicBarStatusCounts = {
  上新: number
  在售: number
  少量: number
  售罄: number
  即将上新: number
}

export type BrewingType = 'house_brand' | 'on_site_brewery'

export type PublicBarTag = {
  key: string
  label: string
  label_en?: string | null
}

export type BreweryRef = {
  /** Canonical drink_companies identity. Null for unlinked/free-text brewery data. */
  id: string | null
  name: string | null
  name_en: string | null
  country_code: string | null
  /** Venue-aware display labels. These may include a leading country flag. */
  display_name: string | null
  display_name_en: string | null
}

export type PublicTaplistCity = {
  city: string
  label: string
  label_en?: string | null
  country: string
  /** Optional province-level metadata from the city catalog. */
  region_code?: string | null
  region_label?: string | null
  region_label_en?: string | null
  sort_order: number
  bar_count: number
}

export type PublicBarRow = {
  id: string
  slug: string
  name: string
  display_name: string
  display_name_en?: string | null
  district: string | null
  district_en?: string | null
  address: string | null
  address_en?: string | null
  opening_hour: OpeningHourJson | null
  opening_hour_source?: 'tenant_opening_periods' | 'tenants.opening_hour' | 'none' | null
  is_open_now?: boolean | null
  description: string | null
  cover_image_url: string | null
  city: string
  country: string
  latitude?: number | null
  longitude?: number | null
  last_menu_updated_at: string | null
  status_counts?: PublicBarStatusCounts
  brewing_type?: BrewingType | null
  brewing_label?: string | null
}

export type PublicTenantDetail = {
  id: string
  slug: string
  name: string
  display_name: string
  display_name_en?: string | null
  district: string | null
  district_en?: string | null
  address: string | null
  address_en?: string | null
  opening_hour: OpeningHourJson | null
  opening_hour_source?: 'tenant_opening_periods' | 'tenants.opening_hour' | 'none' | null
  is_open_now?: boolean | null
  description: string | null
  cover_image_url: string | null
  city: string
  /** Localized display name from taplist_public_cities.label */
  city_label?: string | null
  city_label_en?: string | null
  country: string
  latitude?: number | null
  longitude?: number | null
  last_menu_updated_at: string | null
  tags?: PublicBarTag[]
  brewing_type?: BrewingType | null
  brewing_label?: string | null
  qr_image_url?: string | null
  qr_image_path?: string | null
}

export type PublicBeerProfile = {
  brewery: string | null
  brewery_en?: string | null
  brewery_ref?: BreweryRef | null
  /** Co-breweries (0–3); bar taplist / detail / share as `主酒厂 × 合酿…`. */
  collab_breweries?: string[] | null
  beer_style: string | null
  beer_style_en?: string | null
  abv: number | null
  ibu: number | null
  country: string | null
  country_en?: string | null
  origin_region?: string | null
  origin_region_en?: string | null
  origin_city?: string | null
  origin_city_en?: string | null
  description: string | null
}

export type PublicServingOption = {
  id: string
  serving_type: string
  label: string
  volume_ml: number | null
  /** Null when tenant public_price_mode = hide, or unpriced. */
  price: number | null
  is_default: boolean
  is_active: boolean
  public_sort_order: number
}

export type PublicSearchServingOption = {
  label: string | null
  volume_ml: number | null
  price: number | null
}

export type PublicDrinkRow = {
  id: string
  category_id: string
  brand_name: string | null
  name: string
  name_en?: string | null
  image_url: string | null
  /** Chinese label from RPC (`上新` / `在售` / `少量` / `售罄` / `即将上新`). */
  public_status: string
  public_sort_order: number
  /** Canonical Product Pool link when bar drink is linked (additive). */
  product_id?: string | null
  /** Present on recently_sold_out rows (and optionally others). */
  public_status_changed_at?: string | null
  beer: PublicBeerProfile | null
  serving_options: PublicServingOption[]
}

/** RPC `get_public_taplist_tenant` JSON union */
export type PublicTaplistTenantRpc =
  | { ok: true; tenant: PublicTenantDetail }
  | { ok: false; code: string; name?: string }

/** RPC `get_public_taplist_drink` JSON union (additive optimized detail endpoint). */
export type PublicTaplistDrinkRpc =
  | { ok: true; tenant: PublicTenantDetail; drink: PublicDrinkRow; venues?: PublicProductVenue[] }
  | { ok: false; code: string; name?: string }

/** RPC `get_public_taplist_cities` JSON union */
export type PublicTaplistCitiesRpc =
  | { ok: true; cities: PublicTaplistCity[] }
  | { ok: false; code?: string }

/** RPC `get_public_taplist_drinks` JSON union (Phase 6 partitions). */
export type PublicTaplistDrinksRpc =
  | {
      ok: true
      drinks: PublicDrinkRow[]
      coming_soon?: PublicDrinkRow[]
      recently_sold_out?: PublicDrinkRow[]
      public_price_mode?: 'show' | 'hide'
      business_day_start?: string
    }
  | { ok: false; code: string }

/** Normalize Phase 6 (or legacy flat) drinks payload for list/detail screens. */
export function partitionPublicDrinks(payload: Extract<PublicTaplistDrinksRpc, { ok: true }>): {
  drinks: PublicDrinkRow[]
  comingSoon: PublicDrinkRow[]
  recentlySoldOut: PublicDrinkRow[]
  allForLookup: PublicDrinkRow[]
} {
  const comingSoon = payload.coming_soon ?? []
  const recentlySoldOut = payload.recently_sold_out ?? []
  // Legacy: sold_out / coming_soon still inside drinks → split client-side.
  if (!payload.coming_soon && !payload.recently_sold_out) {
    const drinks = payload.drinks.filter(
      (d) => d.public_status !== '售罄' && d.public_status !== '即将上新',
    )
    const legacyComing = payload.drinks.filter((d) => d.public_status === '即将上新')
    const legacySold = payload.drinks.filter((d) => d.public_status === '售罄')
    return {
      drinks,
      comingSoon: legacyComing,
      recentlySoldOut: legacySold,
      allForLookup: [...drinks, ...legacyComing, ...legacySold],
    }
  }
  return {
    drinks: payload.drinks,
    comingSoon,
    recentlySoldOut,
    allForLookup: [...payload.drinks, ...comingSoon, ...recentlySoldOut],
  }
}

/** Row from `search_public_taplist` */
export type PublicTaplistSearchResult = {
  drink_id: string
  name: string
  name_en?: string | null
  brand_name: string | null
  image_url: string | null
  public_status: string
  /** Canonical Product Pool link when bar drink is linked (additive). */
  product_id?: string | null
  tenant_id: string
  tenant_slug: string
  tenant_display_name: string
  tenant_display_name_en?: string | null
  tenant_district: string | null
  tenant_address: string | null
  brewery: string | null
  brewery_en?: string | null
  brewery_ref?: BreweryRef | null
  country?: string | null
  country_en?: string | null
  origin_region?: string | null
  origin_region_en?: string | null
  origin_city?: string | null
  origin_city_en?: string | null
  /**
   * Not returned by search / NEW ON TAP RPCs (bar taplist only).
   * Kept optional so older payloads remain type-safe.
   */
  collab_breweries?: string[] | null
  beer_style: string | null
  beer_style_en?: string | null
  abv: number | null
  default_serving: PublicSearchServingOption | null
  venue_count?: number
  venues?: PublicProductVenue[]
}

export type PublicProductVenue = {
  drink_id: string
  tenant_id: string
  tenant_slug: string
  tenant_display_name: string
  tenant_display_name_en?: string | null
  tenant_district: string | null
  tenant_address: string | null
  public_status: string
  default_serving: PublicSearchServingOption | null
  last_menu_updated_at: string | null
}

export type PublicNewTapRow = PublicTaplistSearchResult

export type PublicTaplistBreweryDiscoveryRow = {
  brewery_name: string
  brewery_name_en?: string | null
  brewery_ref?: BreweryRef | null
  tap_count: number
  logo_url: string | null
}

export type MiniBreweryListRow = {
  brewery: string
  display_name: string
  name_en: string | null
  brewery_ref?: BreweryRef | null
  product_count: number
  logo_url: string | null
}

export type MiniBreweryListRpc =
  | {
      ok: true
      results: MiniBreweryListRow[]
      next_offset: number | null
    }
  | { ok: false; code?: string }

export type MiniProductSearchVenue = {
  id: string
  name: string
  display_name_en?: string | null
  slug: string
}

export type MiniProductSearchResult = {
  key: string
  product_id: string | null
  drink_id: string | null
  name: string
  name_en?: string | null
  image_url: string | null
  brewery: string | null
  brewery_en?: string | null
  brewery_ref?: BreweryRef | null
  country?: string | null
  country_en?: string | null
  origin_region?: string | null
  origin_region_en?: string | null
  origin_city?: string | null
  origin_city_en?: string | null
  beer_style: string | null
  beer_style_en?: string | null
  abv: number | null
  venue_count: number
  last_menu_updated_at: string | null
  venues: MiniProductSearchVenue[]
}

export type MiniProductSearchRpc =
  | {
      ok: true
      results: MiniProductSearchResult[]
      next_offset: number | null
    }
  | { ok: false; code?: string }

export type MiniProductDetailVenue = {
  id: string
  name: string
  display_name_en?: string | null
  slug: string
  district: string | null
  is_source: boolean
  available: boolean
  group: 'available' | 'coming_soon' | 'sold_out'
  listings: Array<{
    drink_id: string
    status: string
    servings: PublicServingOption[]
  }>
}

export type MiniProductDetail = {
  key: string
  product_id: string | null
  drink_id: string | null
  name: string
  name_en?: string | null
  image_url: string | null
  brewery: string | null
  brewery_en?: string | null
  brewery_ref?: BreweryRef | null
  collab_breweries: string[] | null
  beer_style: string | null
  beer_style_en?: string | null
  abv: number | null
  ibu: number | null
  country: string | null
  country_en?: string | null
  origin_region?: string | null
  origin_region_en?: string | null
  origin_city?: string | null
  origin_city_en?: string | null
  description: string | null
}

export type MiniProductDetailRpc =
  | {
      ok: true
      product: MiniProductDetail
      venues: MiniProductDetailVenue[]
      source_unavailable: boolean
    }
  | { ok: false; code?: string }

export type PublicEventDisplayState = 'TONIGHT' | 'ONGOING' | 'UPCOMING'

export type PublicCampaignSummary = {
  kind: 'campaign'
  id: string
  slug: string
  title: string
  subtitle: string | null
  card_image_url: string | null
  start_at: string
  end_at: string
  stop_count: number
  tenant_display_name: string | null
}

export type PublicCampaignDetail = Omit<PublicCampaignSummary, 'kind' | 'stop_count' | 'tenant_display_name'> & {
  description: string | null
  detail_image_urls: string[]
  has_started: boolean
  has_ended: boolean
  stops: { id: string; tenant_name: string; brewery_label: string; drink_name: string }[]
}

export type PublicCampaignRpc =
  | { ok: true; campaign: PublicCampaignDetail }
  | { ok: false; code?: string }

export type HomeDiscoveryEvent = PublicEventRow | PublicCampaignSummary

export type PublicEventRow = {
  id: string
  title: string
  subtitle: string | null
  description: string | null
  event_type: string
  event_type_label: string
  image_url: string | null
  start_at: string | null
  end_at: string | null
  date_label: string | null
  time_label: string | null
  display_state: PublicEventDisplayState
  display_time: string | null
  tenant_id: string
  tenant_slug: string
  tenant_display_name: string
  tenant_district: string | null
  tenant_address: string | null
  tenant_cover_image_url: string | null
}

/** RPC `search_public_taplist` JSON union */
export type PublicTaplistSearchRpc =
  | { ok: true; results: PublicTaplistSearchResult[] }
  | { ok: false; code?: string }

export type PublicTaplistBreweryRpc =
  | { ok: true; brewery_name: string; results: PublicTaplistSearchResult[] }
  | { ok: false; code?: string }

/** RPC `get_public_taplist_new_drinks` JSON union */
export type PublicTaplistNewDrinksRpc =
  | { ok: true; results: PublicNewTapRow[] }
  | { ok: false; code?: string }

/** Mini-program RPC `get_mini_breweries` JSON union, normalized by the Taplist API adapter. */
export type PublicTaplistBreweriesRpc =
  | {
      ok: true
      results: Array<{
        brewery: string
        name_en?: string | null
        brewery_ref?: BreweryRef | null
        product_count: number
        logo_url: string | null
      }>
    }
  | { ok: false; code?: string }

export type MiniBrewery = {
  id?: string | null
  name_zh: string | null
  name_en: string | null
  country: string | null
  country_en?: string | null
  origin_region?: string | null
  origin_region_en?: string | null
  origin_city?: string | null
  origin_city_en?: string | null
  city: string | null
  logo_url: string | null
}

export type MiniBreweryRpc = {
  ok: true
  brewery: MiniBrewery | null
}

/** RPC `get_public_taplist_events` JSON union */
export type PublicTaplistEventsRpc =
  | { ok: true; results: PublicEventRow[] }
  | { ok: false; code?: string }

/** RPC `get_public_taplist_event` JSON union */
export type PublicTaplistEventRpc =
  | { ok: true; event: PublicEventRow }
  | { ok: false; code: 'expired' | 'cancelled' | 'not_found' | 'not_public' | string }

export type BeerRoadmapStop = {
  tenantId: string
  tenantSlug: string
  displayName: string
  district: string | null
  address: string | null
  latitude: number
  longitude: number
  qualifyingNewTapCount: number
  isOpenNow?: boolean
  todayOpensAt?: string | null
  todayClosesAt?: string | null
  closesNextDay?: boolean
  opensLaterToday?: boolean
}

export type BeerRoadmapLeg = {
  fromStopIndex: number
  toStopIndex: number
}

export type BeerRoadmapRoute = {
  routeId: string
  startTenantId: string
  stops: BeerRoadmapStop[]
  legs: BeerRoadmapLeg[]
  generatedAt: string
}

export type BeerRoadmapFailureCode =
  | 'FEATURE_DISABLED'
  | 'INVALID_START_TENANT'
  | 'START_NOT_ELIGIBLE'
  | 'INSUFFICIENT_CANDIDATES'
  | 'NO_VALID_ROUTE'
  | string

export type BeerRoadmapResponse =
  | { ok: true; route: BeerRoadmapRoute }
  | { ok: false; code: BeerRoadmapFailureCode }

export type MyDrinkVenue = {
  tenant_id: string
  tenant_name: string
  tenant_name_en?: string | null
  tenant_slug: string
  country: string | null
  city: string | null
  city_label: string | null
  city_label_en?: string | null
  district: string | null
  district_en?: string | null
  address: string | null
  address_en?: string | null
  first_drank_at: string
}

export type MyDrinkHistoryRow = {
  light_id: string
  product_id: string | null
  source_drink_id: string | null
  source_drink_is_public: boolean
  tenant_slug: string | null
  name: string
  name_en?: string | null
  brewery: string | null
  brewery_en?: string | null
  beer_style: string | null
  beer_style_en?: string | null
  abv: number | null
  ibu: number | null
  country: string | null
  country_en?: string | null
  origin_region?: string | null
  origin_region_en?: string | null
  origin_city?: string | null
  origin_city_en?: string | null
  image_url: string | null
  first_lit_at: string
  last_activity_at: string
  venue_count: number
  venues: MyDrinkVenue[]
}

export type MyDrinkState = {
  ok: true
  light_id: string | null
  is_lit: boolean
  is_current_venue_lit: boolean
  first_lit_at: string | null
  venue_count: number
}

export type MyDrinkListState = {
  drink_id: string
  light_id: string | null
  is_lit: boolean
  is_current_venue_lit: boolean
}

export type LightDrinkResult = MyDrinkState & {
  created_light: boolean
  created_venue: boolean
  drink_count: number
  bar_count: number
}

export type MyDrinkSummary = {
  ok: true
  drink_count: number
  bar_count: number
  started_at: string | null
  recent: MyDrinkHistoryRow[]
}

export type MyDrinkInsightRow = {
  light_id: string
  name: string
  name_en?: string | null
  brewery: string | null
  brewery_en?: string | null
  beer_style: string | null
  style_key?: string | null
  beer_style_en?: string | null
  image_url: string | null
  recorded_at: string
  bar_names: string[]
}

export type MyDrinkInsights = {
  ok: true
  generated_at: string
  tonight: {
    business_day_start: string
    drink_count: number
    bar_count: number
    drinks: MyDrinkInsightRow[]
  }
  month: {
    month_start: string
    month_end: string
    drink_count: number
    new_drink_count: number
    bar_count: number
    style_counts: Array<{ style: string; count: number }>
    first_drink_id: string | null
    first_new_style: string | null
    first_new_style_drink_id: string | null
    top_style: string | null
    top_style_drink_id: string | null
    latest_drink_id: string | null
    drinks: MyDrinkInsightRow[]
  }
}

export type AccountProtectionState = 'anonymous' | 'apple' | 'unavailable'

export type ConsumerProfile = {
  ok: true
  consumer_username: string
  is_default: boolean
}

export type BarFollowState = {
  ok: true
  followed: boolean
  notify_new_taps: boolean
  followed_at: string | null
}

export type FollowedBarRow = {
  tenant_id: string
  tenant_slug: string
  tenant_display_name: string
  tenant_display_name_en?: string | null
  tenant_district: string | null
  tenant_district_en?: string | null
  tenant_city: string | null
  tenant_city_label: string | null
  tenant_city_label_en?: string | null
  cover_image_url: string | null
  notify_new_taps: boolean
  followed_at: string
}
