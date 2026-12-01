CREATE SCHEMA IF NOT EXISTS search;
REVOKE ALL ON SCHEMA search FROM PUBLIC;

CREATE TABLE IF NOT EXISTS search.schema_migrations (
  version text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS search.sync_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  export_id uuid NOT NULL,
  source_as_of timestamptz NOT NULL,
  synced_at timestamptz NOT NULL DEFAULT now(),
  source_counts jsonb NOT NULL,
  published_counts jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS search.cities (
  city_code text PRIMARY KEY,
  source_city text NOT NULL UNIQUE,
  display_name text NOT NULL,
  display_name_en text,
  timezone text NOT NULL
);

CREATE TABLE IF NOT EXISTS search.bars (
  city_code text NOT NULL REFERENCES search.cities(city_code) ON DELETE CASCADE,
  id uuid NOT NULL,
  slug text NOT NULL,
  name text NOT NULL,
  display_name text NOT NULL,
  display_name_en text,
  district text,
  district_en text,
  address text,
  address_en text,
  cover_image_url text,
  last_menu_updated_at timestamptz,
  active_item_count integer NOT NULL CHECK (active_item_count >= 0),
  search_terms text[] NOT NULL,
  PRIMARY KEY (city_code, id),
  UNIQUE (city_code, slug)
);

CREATE TABLE IF NOT EXISTS search.breweries (
  city_code text NOT NULL REFERENCES search.cities(city_code) ON DELETE CASCADE,
  brewery_key text NOT NULL,
  route_key text NOT NULL,
  company_id uuid,
  name text NOT NULL,
  name_en text,
  logo_url text,
  product_count integer NOT NULL CHECK (product_count > 0),
  last_menu_updated_at timestamptz,
  search_terms text[] NOT NULL,
  PRIMARY KEY (city_code, brewery_key)
);

CREATE TABLE IF NOT EXISTS search.items (
  city_code text NOT NULL REFERENCES search.cities(city_code) ON DELETE CASCADE,
  item_key text NOT NULL,
  product_id uuid,
  drink_id uuid,
  name text NOT NULL,
  name_en text,
  image_url text,
  brewery text,
  brewery_en text,
  brewery_key text,
  brewery_route_key text,
  brewery_company_id uuid,
  beer_style text,
  beer_style_en text,
  style_key text,
  abv numeric,
  venue_count integer NOT NULL CHECK (venue_count > 0),
  last_menu_updated_at timestamptz,
  venues jsonb NOT NULL CHECK (jsonb_typeof(venues) = 'array'),
  name_terms text[] NOT NULL,
  brewery_terms text[] NOT NULL,
  style_terms text[] NOT NULL,
  all_terms text[] NOT NULL,
  PRIMARY KEY (city_code, item_key),
  CHECK ((product_id IS NULL) <> (drink_id IS NULL))
);

CREATE TABLE IF NOT EXISTS search.styles (
  city_code text NOT NULL REFERENCES search.cities(city_code) ON DELETE CASCADE,
  style_key text NOT NULL,
  name_zh text NOT NULL,
  name_en text NOT NULL,
  product_count integer NOT NULL CHECK (product_count > 0),
  search_terms text[] NOT NULL,
  PRIMARY KEY (city_code, style_key)
);

CREATE INDEX IF NOT EXISTS search_bars_city_updated_idx
  ON search.bars (city_code, last_menu_updated_at DESC NULLS LAST, id);
CREATE INDEX IF NOT EXISTS search_breweries_city_count_idx
  ON search.breweries (city_code, product_count DESC, brewery_key);
CREATE INDEX IF NOT EXISTS search_items_city_supply_idx
  ON search.items (city_code, venue_count DESC, last_menu_updated_at DESC NULLS LAST, item_key);
CREATE INDEX IF NOT EXISTS search_items_city_style_idx
  ON search.items (city_code, style_key, venue_count DESC, item_key)
  WHERE style_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS search_items_city_brewery_idx
  ON search.items (city_code, brewery_key, venue_count DESC, item_key)
  WHERE brewery_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS search_styles_city_count_idx
  ON search.styles (city_code, product_count DESC, style_key);

INSERT INTO search.schema_migrations(version) VALUES ('001_initial')
ON CONFLICT (version) DO NOTHING;
