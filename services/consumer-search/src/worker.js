import { randomUUID } from 'node:crypto'

import { loadConfig } from './config.js'
import { createPool, transaction } from './db.js'
import { normalize, uniqueTerms } from './normalize.js'
import { createSource } from './source.js'
import { STYLE_CATALOG, styleLabels } from './styles.js'

const LISTS = ['cities', 'bars', 'items']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CITY = /^[a-z][a-z0-9_-]{0,63}$/

function invalid(message) {
  throw Object.assign(new Error(message), { code: 'INVALID_SOURCE_EXPORT' })
}

function iso(value) {
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null
}

export function prepareExport(raw, now = Date.now()) {
  if (!raw || raw.schema_version !== 1 || raw.scope !== 'search' || raw.complete !== true || !UUID.test(raw.export_id ?? '')) invalid('Invalid envelope')
  const sourceMs = Date.parse(raw.source_as_of)
  if (!Number.isFinite(sourceMs) || sourceMs > now + 5000 || now - sourceMs > 10 * 60_000) invalid('Stale source timestamp')
  for (const list of LISTS) {
    if (!Array.isArray(raw[list]) || raw.counts?.[list] !== raw[list].length) invalid(`Invalid ${list}`)
  }
  if (!raw.cities.length) invalid('No cities')

  const cityCodes = new Set()
  const cities = raw.cities.map(row => {
    if (!CITY.test(row.city_code ?? '') || !row.source_city || !row.display_name || !row.timezone || cityCodes.has(row.city_code)) invalid('Invalid city')
    cityCodes.add(row.city_code)
    return {
      city_code: row.city_code,
      source_city: String(row.source_city),
      display_name: String(row.display_name),
      display_name_en: row.display_name_en || null,
      timezone: String(row.timezone),
    }
  })

  const barKeys = new Set()
  const bars = raw.bars.map(row => {
    const key = `${row.city_code}:${row.id}`
    if (!cityCodes.has(row.city_code) || !UUID.test(row.id ?? '') || !row.slug || !row.display_name || barKeys.has(key)) invalid('Invalid bar')
    barKeys.add(key)
    return {
      city_code: row.city_code,
      id: row.id,
      slug: String(row.slug),
      name: String(row.name || row.display_name),
      display_name: String(row.display_name),
      display_name_en: row.display_name_en || null,
      district: row.district || null,
      district_en: row.district_en || null,
      address: row.address || null,
      address_en: row.address_en || null,
      cover_image_url: row.cover_image_url || null,
      last_menu_updated_at: iso(row.last_menu_updated_at),
      active_item_count: Number.isInteger(row.active_item_count) && row.active_item_count >= 0 ? row.active_item_count : invalid('Invalid bar count'),
      search_terms: uniqueTerms([row.name, row.display_name, row.display_name_en, row.slug, ...(row.aliases ?? [])]),
    }
  })

  const itemKeys = new Set()
  const items = raw.items.map(row => {
    const key = `${row.city_code}:${row.key}`
    const product = row.product_id !== null && UUID.test(row.product_id ?? '')
    const provisional = row.drink_id !== null && UUID.test(row.drink_id ?? '')
    if (!cityCodes.has(row.city_code) || !row.key || !row.name || product === provisional || itemKeys.has(key)) invalid('Invalid item')
    if (!Number.isInteger(row.venue_count) || row.venue_count < 1 || !Array.isArray(row.venues) || row.venues.length !== row.venue_count) invalid('Invalid item venues')
    for (const venue of row.venues) if (!UUID.test(venue.id ?? '') || !venue.slug || !venue.name) invalid('Invalid venue')
    itemKeys.add(key)
    const nameTerms = uniqueTerms([row.name, row.name_en, ...(row.aliases ?? [])])
    const breweryTerms = uniqueTerms([row.brewery, row.brewery_en, ...(row.brewery_aliases ?? [])])
    const style = row.style_key && STYLE_CATALOG[row.style_key] ? styleLabels(row.style_key) : null
    const styleTerms = uniqueTerms([row.beer_style, row.beer_style_en, style?.name_zh, style?.name_en])
    return {
      city_code: row.city_code,
      item_key: String(row.key),
      product_id: product ? row.product_id : null,
      drink_id: provisional ? row.drink_id : null,
      name: String(row.name),
      name_en: row.name_en || null,
      image_url: row.image_url || null,
      brewery: row.brewery || null,
      brewery_en: row.brewery_en || null,
      brewery_key: row.brewery_key || null,
      brewery_route_key: row.brewery_route_key || null,
      brewery_company_id: row.brewery_company_id && UUID.test(row.brewery_company_id) ? row.brewery_company_id : null,
      brewery_logo_url: row.brewery_logo_url || null,
      brewery_aliases: row.brewery_aliases ?? [],
      beer_style: row.beer_style || null,
      beer_style_en: row.beer_style_en || null,
      style_key: style ? row.style_key : null,
      abv: row.abv === null ? null : Number(row.abv),
      venue_count: row.venue_count,
      last_menu_updated_at: iso(row.last_menu_updated_at),
      venues: row.venues.map(venue => ({ id: venue.id, slug: venue.slug, name: venue.name, name_en: venue.name_en || null })),
      name_terms: nameTerms,
      brewery_terms: breweryTerms,
      style_terms: styleTerms,
      all_terms: uniqueTerms([...nameTerms, ...breweryTerms, ...styleTerms]),
    }
  })

  const breweryMap = new Map()
  const styleMap = new Map()
  for (const item of items) {
    if (item.brewery_key && item.brewery && item.brewery_route_key) {
      const key = `${item.city_code}:${item.brewery_key}`
      const current = breweryMap.get(key) ?? {
        city_code: item.city_code,
        brewery_key: item.brewery_key,
        route_key: item.brewery_route_key,
        company_id: item.brewery_company_id,
        name: item.brewery,
        name_en: item.brewery_en,
        logo_url: item.brewery_logo_url,
        product_count: 0,
        last_menu_updated_at: null,
        terms: [],
      }
      current.product_count += 1
      if (!current.last_menu_updated_at || (item.last_menu_updated_at && item.last_menu_updated_at > current.last_menu_updated_at)) current.last_menu_updated_at = item.last_menu_updated_at
      current.terms.push(item.brewery, item.brewery_en, ...item.brewery_aliases)
      breweryMap.set(key, current)
    }
    if (item.style_key) {
      const key = `${item.city_code}:${item.style_key}`
      const labels = styleLabels(item.style_key)
      const current = styleMap.get(key) ?? {
        city_code: item.city_code,
        style_key: item.style_key,
        name_zh: labels.name_zh,
        name_en: labels.name_en,
        product_count: 0,
        terms: [],
      }
      current.product_count += 1
      current.terms.push(item.beer_style, item.beer_style_en, labels.name_zh, labels.name_en)
      styleMap.set(key, current)
    }
  }
  const breweries = [...breweryMap.values()].map(row => ({ ...row, search_terms: uniqueTerms(row.terms) }))
  const styles = [...styleMap.values()].map(row => ({ ...row, search_terms: uniqueTerms(row.terms) }))
  return {
    export_id: raw.export_id,
    source_as_of: new Date(sourceMs).toISOString(),
    source_counts: raw.counts,
    cities,
    bars,
    breweries,
    items,
    styles,
  }
}

async function insertJson(client, table, columns, types, rows) {
  if (!rows.length) return
  const definition = columns.map((column, index) => `${column} ${types[index]}`).join(', ')
  await client.query(
    `INSERT INTO search.${table} (${columns.join(', ')}) SELECT ${columns.join(', ')} FROM jsonb_to_recordset($1::jsonb) AS x(${definition})`,
    [JSON.stringify(rows)],
  )
}

export async function publish(pool, prepared) {
  return transaction(pool, async client => {
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('search:publish', 0))")
    const current = (await client.query('SELECT source_as_of FROM search.sync_state WHERE singleton=true')).rows[0]
    if (current && new Date(current.source_as_of).getTime() > Date.parse(prepared.source_as_of)) {
      throw Object.assign(new Error('Source export regression'), { code: 'SOURCE_EXPORT_REGRESSION' })
    }
    await client.query('DELETE FROM search.styles')
    await client.query('DELETE FROM search.items')
    await client.query('DELETE FROM search.breweries')
    await client.query('DELETE FROM search.bars')
    await client.query('DELETE FROM search.cities')
    await insertJson(client, 'cities', ['city_code', 'source_city', 'display_name', 'display_name_en', 'timezone'], ['text', 'text', 'text', 'text', 'text'], prepared.cities)
    await insertJson(client, 'bars', ['city_code', 'id', 'slug', 'name', 'display_name', 'display_name_en', 'district', 'district_en', 'address', 'address_en', 'cover_image_url', 'last_menu_updated_at', 'active_item_count', 'search_terms'], ['text', 'uuid', 'text', 'text', 'text', 'text', 'text', 'text', 'text', 'text', 'text', 'timestamptz', 'integer', 'text[]'], prepared.bars)
    await insertJson(client, 'breweries', ['city_code', 'brewery_key', 'route_key', 'company_id', 'name', 'name_en', 'logo_url', 'product_count', 'last_menu_updated_at', 'search_terms'], ['text', 'text', 'text', 'uuid', 'text', 'text', 'text', 'integer', 'timestamptz', 'text[]'], prepared.breweries)
    await insertJson(client, 'items', ['city_code', 'item_key', 'product_id', 'drink_id', 'name', 'name_en', 'image_url', 'brewery', 'brewery_en', 'brewery_key', 'brewery_route_key', 'brewery_company_id', 'beer_style', 'beer_style_en', 'style_key', 'abv', 'venue_count', 'last_menu_updated_at', 'venues', 'name_terms', 'brewery_terms', 'style_terms', 'all_terms'], ['text', 'text', 'uuid', 'uuid', 'text', 'text', 'text', 'text', 'text', 'text', 'text', 'uuid', 'text', 'text', 'text', 'numeric', 'integer', 'timestamptz', 'jsonb', 'text[]', 'text[]', 'text[]', 'text[]'], prepared.items)
    await insertJson(client, 'styles', ['city_code', 'style_key', 'name_zh', 'name_en', 'product_count', 'search_terms'], ['text', 'text', 'text', 'text', 'integer', 'text[]'], prepared.styles)
    const publishedCounts = { cities: prepared.cities.length, bars: prepared.bars.length, breweries: prepared.breweries.length, items: prepared.items.length, styles: prepared.styles.length }
    await client.query(`INSERT INTO search.sync_state(singleton,export_id,source_as_of,synced_at,source_counts,published_counts)
      VALUES(true,$1,$2,now(),$3,$4)
      ON CONFLICT(singleton) DO UPDATE SET export_id=EXCLUDED.export_id,source_as_of=EXCLUDED.source_as_of,synced_at=now(),source_counts=EXCLUDED.source_counts,published_counts=EXCLUDED.published_counts`,
    [prepared.export_id, prepared.source_as_of, prepared.source_counts, publishedCounts])
    return publishedCounts
  })
}

export async function runWorker(pool, config, source = createSource(config), log = value => console.log(JSON.stringify(value))) {
  const lease = await pool.connect()
  let locked = false
  try {
    locked = (await lease.query("SELECT pg_try_advisory_lock(hashtextextended('search:worker',0)) AS locked")).rows[0].locked
    if (!locked) return { skipped: true }
    const prepared = prepareExport(await source.exportSearch())
    const counts = await publish(pool, prepared)
    log({ event: 'search_sync_published', export_id: prepared.export_id, source_as_of: prepared.source_as_of, counts })
    return { skipped: false, counts }
  } finally {
    try { if (locked) await lease.query("SELECT pg_advisory_unlock(hashtextextended('search:worker',0))") } finally { lease.release() }
  }
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) {
  const config = loadConfig()
  const pool = createPool(config)
  try { await runWorker(pool, config) }
  catch (error) {
    console.error(JSON.stringify({ event: 'search_sync_failed', run_id: randomUUID(), code: error.code ?? 'SEARCH_SYNC_FAILED' }))
    process.exitCode = 1
  } finally { await pool.end() }
}
