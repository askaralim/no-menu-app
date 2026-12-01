import { discoverStyleGroups } from './styles.js'

export async function syncState(pool) {
  return (await pool.query('SELECT export_id,source_as_of,synced_at,published_counts FROM search.sync_state WHERE singleton=true')).rows[0] ?? null
}

export async function loadCity(pool, cityCode) {
  const city = (await pool.query('SELECT * FROM search.cities WHERE city_code=$1', [cityCode])).rows[0]
  if (!city) return null
  const bars = await pool.query('SELECT * FROM search.bars WHERE city_code=$1', [cityCode])
  const breweries = await pool.query('SELECT * FROM search.breweries WHERE city_code=$1', [cityCode])
  const items = await pool.query('SELECT * FROM search.items WHERE city_code=$1', [cityCode])
  const styles = await pool.query('SELECT * FROM search.styles WHERE city_code=$1', [cityCode])
  return {
    city,
    bars: bars.rows,
    breweries: breweries.rows,
    items: items.rows,
    styles: styles.rows,
  }
}

export async function loadCities(pool) {
  return (await pool.query('SELECT city_code,source_city,display_name,display_name_en,timezone FROM search.cities ORDER BY city_code')).rows
}

async function readOnlySnapshot(pool, fn) {
  const client = await pool.connect()
  let discard = false
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    discard = /^(08...|57P0[123]|ECONNRESET|EPIPE)$/.test(error.code)
    try { await client.query('ROLLBACK') } catch { discard = true }
    throw error
  } finally { client.release(discard) }
}

export function loadCitySnapshot(pool, cityCode) {
  return readOnlySnapshot(pool, async client => ({ state: await syncState(client), data: await loadCity(client, cityCode) }))
}

export function loadCitiesSnapshot(pool) {
  return readOnlySnapshot(pool, async client => ({ state: await syncState(client), cities: await loadCities(client) }))
}

export function discovery(data) {
  return {
    style_groups: discoverStyleGroups(data.items),
    styles: [...data.styles]
      .sort((a, b) => b.product_count - a.product_count || a.style_key.localeCompare(b.style_key)),
    directories: { bars_count: data.bars.length, breweries_count: data.breweries.length },
    has_active_items: data.items.length > 0,
  }
}
