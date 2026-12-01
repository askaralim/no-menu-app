export interface Category {
  id: string
  name: string
  sort_order: number
  enabled: boolean
  created_at: string
  /** Tap List: when false, drinks in this category are hidden from public RPCs */
  is_public_visible?: boolean
}

export interface DrinkServingOption {
  id: string
  label: string | null
  volume_ml: number | null
  price: number
  serving_type?: string | null
  is_default?: boolean
  is_active?: boolean
}

export interface Drink {
  id: string
  category_id: string
  brand_name?: string | null
  company_canonical_name?: string | null
  /** English brewery name. Display falls back to brand_name when empty. */
  brand_name_en?: string | null
  name: string
  /** English beer name from the linked product. Display falls back to name. */
  name_en?: string | null
  /** Beer style from profile / product pool; used by in-bar /display */
  beer_style?: string | null
  /** Approved Product Pool English style. Display falls back to beer_style. */
  beer_style_en?: string | null
  /** Short origin shown in front of the name on in-bar /display */
  origin_region?: string | null
  /** English twin of the displayed origin. Falls back to origin_region. */
  origin_region_en?: string | null
  volume_ml?: number | null
  /** @deprecated POS uses drink_serving_options */
  price: number
  price_unit: string
  price_bottle: number | null
  price_unit_bottle: string
  sort_order: number
  enabled: boolean
  stock?: number | null
  ml_per_cup?: number | null
  ml_per_bottle?: number | null
  created_at: string
  image_url?: string | null
  is_public_visible?: boolean
  public_status?: string | null
  public_sort_order?: number | null
  product_id?: string | null
  display_name?: string | null
  display_description?: string | null
  drink_serving_options?: DrinkServingOption[]
}

export interface CategoryWithDrinks extends Category {
  drinks: Drink[]
}

export interface Settings {
  id: string
  theme: 'dark' | 'minimal' | 'luxury'
  auto_refresh: boolean
  refresh_interval: number
  updated_at: string
}

export type OrderStatus = 'active' | 'checked_out' | 'finished' // finished = legacy settled

export interface BusinessDay {
  id: string
  business_date: string
  opened_at: string
  closed_at: string | null
  /** Set on first close; never cleared on reopen — blocks restoring settled orders. */
  ever_closed_at?: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export interface Order {
  id: string
  customer_name: string
  status: OrderStatus
  order_date: string
  business_day_id: string | null
  total_amount: number
  notes: string | null
  created_at: string
  updated_at: string
  checked_out_at: string | null
}

export interface OrderItem {
  id: string
  order_id: string
  drink_id: string
  serving_option_id: string
  quantity: number
  unit_price: number
  label_snapshot: string | null
  created_at: string
}

export interface OrderWithItems extends Order {
  items: (OrderItem & {
    drink: Drink
  })[]
}

export interface CartItem {
  drink_id: string
  drink: Drink
  serving_option_id: string
  serving_label: string
  unit_price: number
  quantity: number
}

export type UserRole = 'owner' | 'staff' | 'super_admin'

export interface TenantInfo {
  id: string
  name: string
  slug: string
  status: string
  created_at: string
  owner_email: string
  staff_count: number
  ordering_enabled?: boolean
}

/** Row from `admin_list_taplist_cities` */
export interface AdminTaplistCityRow {
  city: string
  label: string
  label_en: string | null
  country: string
  region_code: string | null
  region_label: string | null
  region_label_en: string | null
  sort_order: number
  is_enabled: boolean
  updated_at: string
  active_bar_count: number
  public_bar_count: number
}

export type DrinkCompanyEntityType =
  | 'brewery'
  | 'brand'
  | 'brewery_brand'
  | 'cidery'
  | 'meadery'
  | 'distillery'
  | 'importer'
  | 'other'

export type DrinkCompanyReviewStatus = 'pending' | 'reviewed' | 'rejected'

export type DrinkCompanyConfidence = 'high' | 'medium' | 'low'

export type DrinkCompanyStatus = 'active' | 'archived'

export type DrinkCompanyAliasLanguage = 'zh' | 'en' | 'mixed' | 'unknown'

export type DrinkCompanyAliasType =
  | 'name'
  | 'legal_name'
  | 'old_name'
  | 'spelling'
  | 'translation'
  | 'collaboration_text'
  | 'source_value'

/** Row from `admin_list_drink_companies` */
export interface AdminDrinkCompanyRow {
  id: string
  normalized_key: string
  canonical_name: string
  canonical_name_en: string | null
  display_name: string
  entity_type: DrinkCompanyEntityType
  country: string | null
  country_en: string | null
  country_code: string | null
  origin_region: string | null
  origin_region_en: string | null
  origin_city: string | null
  origin_city_en: string | null
  raw_country_values: string[]
  confidence: DrinkCompanyConfidence
  review_status: DrinkCompanyReviewStatus
  source: string | null
  source_note: string | null
  status: DrinkCompanyStatus
  logo_url: string | null
  created_at: string
  updated_at: string
  alias_count: number
  global_alias_collision_count: number
}

/** Row from `admin_list_drink_company_aliases` */
export interface AdminDrinkCompanyAliasRow {
  id: string
  company_id: string
  alias: string
  alias_language: DrinkCompanyAliasLanguage | null
  alias_type: DrinkCompanyAliasType
  source: string | null
  created_at: string
  collision_company_count: number
}

export type DrinkProductReviewStatus = 'pending' | 'reviewed' | 'rejected'

export type DrinkProductStatus = 'active' | 'archived'

/** Row from `admin_list_drink_products` */
export interface AdminDrinkProductRow {
  id: string
  name: string
  name_en: string | null
  aliases: string[]
  brand_name: string | null
  brewery: string | null
  collab_breweries: string[]
  beer_style: string | null
  beer_style_en: string | null
  beer_style_en_source: 'dictionary' | 'style_key_fallback' | 'manual' | null
  beer_style_en_status: 'approved' | 'needs_review'
  beer_style_en_version: string | null
  abv: number | null
  ibu: number | null
  country: string | null
  country_en: string | null
  origin_region: string | null
  origin_city: string | null
  origin_city_en: string | null
  image_url: string | null
  description: string | null
  tasting_note: string | null
  status: DrinkProductStatus
  source: string | null
  company_id: string | null
  normalized_key: string | null
  review_status: DrinkProductReviewStatus
  review_note: string | null
  beer_verification_status: string | null
  brewery_verification_status: string | null
  created_at: string
  updated_at: string
  company_canonical_name?: string | null
  company_display_name: string | null
  company_normalized_key: string | null
  linked_drink_count: number
}

/** Row from `admin_list_unlinked_drinks` */
export interface AdminUnlinkedDrinkRow {
  id: string
  tenant_id: string
  tenant_name: string
  tenant_slug: string | null
  tenant_display_name: string | null
  category_id: string | null
  category_name: string | null
  name: string
  brand_name: string | null
  image_url: string | null
  enabled: boolean
  is_public_visible: boolean
  public_status: string | null
  public_sort_order: number | null
  product_id: string | null
  display_name: string | null
  display_description: string | null
  created_at: string
  brewery: string | null
  beer_style: string | null
  abv: number | null
  ibu: number | null
  country: string | null
  description: string | null
  collab_breweries: string[]
}

