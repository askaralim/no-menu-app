import { Platform } from 'react-native'

import type { MiniBreweryListRow, MiniProductSearchResult } from '@/lib/types'

const ORIGIN = 'https://nomenuapp.com'
const TIMEOUT_MS = 8_000

export type SearchIntent = 'bar' | 'brewery' | 'style' | 'beer' | 'brewery_style'
export type SearchCity = {
  city_code: string
  source_city: string
  display_name: string
  display_name_en: string | null
  timezone: string
}
export type SearchStyleGroup = {
  group_key: string
  name_zh: string
  name_en: string
  product_count: number
}
export type SearchBar = {
  id: string
  slug: string
  name: string
  display_name: string
  display_name_en: string | null
  district: string | null
  district_en: string | null
  address: string | null
  address_en: string | null
  cover_image_url: string | null
  last_menu_updated_at: string | null
  active_item_count: number
}
export type SearchBrewery = {
  brewery_key: string
  route_key: string
  company_id: string | null
  name: string
  name_en: string | null
  logo_url: string | null
  product_count: number
  last_menu_updated_at: string | null
}
export type SearchDiscovery = {
  requestId: string
  server_time: string
  data_as_of: string
  city_code: string
  style_groups?: SearchStyleGroup[]
  directories: { bars_count: number; breweries_count: number }
  has_active_items: boolean
}
export type SearchResponse = {
  requestId: string
  server_time: string
  data_as_of: string
  city_code: string
  intent: SearchIntent
  query: string
  criteria: {
    brewery_key?: string
    brewery_name?: string
    style_keys?: string[]
    style_label?: string
  } | null
  alternate: {
    intent: 'bar' | 'brewery'
    label: string
    slug?: string
    route_key?: string
  } | null
  results: Array<SearchBar | SearchBrewery | MiniProductSearchResult>
  page: { offset: number; limit: number; has_more: boolean; next_offset: number | null }
}

export class SearchError extends Error {
  constructor(public status: number, public code: string) { super(code) }
}

function requestOrigin() {
  return __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined'
    && ['localhost', '127.0.0.1'].includes(window.location.hostname) ? '/__intelligence' : ORIGIN
}

async function searchRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  init.signal?.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, TIMEOUT_MS)
  try {
    const response = await fetch(`${requestOrigin()}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...init.headers },
      signal: controller.signal,
    })
    const body = await response.json().catch(() => null)
    if (!response.ok) throw new SearchError(response.status, body?.error?.code || 'SEARCH_UNAVAILABLE')
    return body as T
  } finally {
    clearTimeout(timer)
    init.signal?.removeEventListener('abort', abort)
  }
}

let citiesPromise: Promise<SearchCity[]> | null = null

export function fetchSearchCities() {
  if (!citiesPromise) {
    citiesPromise = searchRequest<{ cities: SearchCity[] }>('/api/search/v1/cities')
      .then(response => response.cities)
      .catch(error => { citiesPromise = null; throw error })
  }
  return citiesPromise
}

async function cityCode(sourceCity: string) {
  const normalized = sourceCity.trim().toLocaleLowerCase()
  const city = (await fetchSearchCities()).find(entry => entry.source_city.trim().toLocaleLowerCase() === normalized)
  if (!city) throw new SearchError(404, 'CITY_NOT_AVAILABLE')
  return city.city_code
}

export async function fetchSearchDiscovery(sourceCity: string, signal?: AbortSignal) {
  const code = await cityCode(sourceCity)
  return searchRequest<SearchDiscovery>(`/api/search/v1/discovery?city_code=${encodeURIComponent(code)}`, { signal })
}

export async function fetchSearchResults(sourceCity: string, filter: { query: string } | { style_group_id: string }, offset = 0, signal?: AbortSignal) {
  const code = await cityCode(sourceCity)
  return searchRequest<SearchResponse>('/api/search/v1/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ city_code: code, ...filter, offset, limit: 20 }),
    signal,
  })
}

export function asSearchBrewery(row: SearchBrewery): MiniBreweryListRow {
  return {
    brewery: row.name,
    display_name: row.name,
    name_en: row.name_en,
    brewery_ref: row.company_id ? {
      id: row.company_id,
      name: row.name,
      name_en: row.name_en,
      display_name: row.name,
      display_name_en: row.name_en,
      country_code: null,
    } : null,
    product_count: row.product_count,
    logo_url: row.logo_url,
  }
}
