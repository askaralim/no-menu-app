import assert from 'node:assert/strict'
import test from 'node:test'

import { createSearchServer } from '../src/server.js'

function fakePool(sourceAsOf = new Date().toISOString(), items = []) {
  const state = { export_id: '11111111-1111-4111-8111-111111111111', source_as_of: sourceAsOf, synced_at: sourceAsOf, published_counts: {} }
  const rows = (sql, params) => {
    if (sql.includes('FROM search.sync_state')) return [state]
    if (sql.includes('FROM search.cities WHERE')) return [{ city_code: params[0], timezone: 'Asia/Shanghai' }]
    if (sql.includes('FROM search.cities ORDER')) return [{ city_code: 'shanghai', source_city: 'Shanghai', display_name: '上海', display_name_en: 'Shanghai', timezone: 'Asia/Shanghai' }]
    if (sql.includes('FROM search.bars')) return [{ city_code: 'shanghai', id: 'bar-1', slug: 'beervibe', display_name: 'BEERVIBE', search_terms: ['beervibe'], active_item_count: 1 }]
    if (sql.includes('FROM search.breweries')) return []
    if (sql.includes('FROM search.items')) return items.filter(item => item.city_code === params[0])
    if (sql.includes('FROM search.styles')) return items.some(item => item.city_code === params[0])
      ? [{ style_key: 'ipa.hazy', name_zh: '浑浊IPA', name_en: 'Hazy IPA', search_terms: ['浑浊ipa'] }]
      : []
    return []
  }
  const client = { query: async (sql, params) => ({ rows: rows(sql, params) }), release() {} }
  return { query: client.query, connect: async () => client }
}

async function withServer(pool, fn) {
  const logs = []
  const server = createSearchServer(pool, { maxStaleSeconds: 600, requestsPerMinute: 120, corsOrigins: new Set() }, entry => logs.push(entry))
  const request = ({ url, method = 'GET', body = null }) => new Promise(resolve => {
    const source = body ? Buffer.from(JSON.stringify(body)) : null
    const incoming = {
      url,
      method,
      headers: source ? { 'content-type': 'application/json' } : {},
      socket: { remoteAddress: '127.0.0.1' },
      async *[Symbol.asyncIterator]() { if (source) yield source },
    }
    const outgoing = {
      status: 0,
      headers: {},
      writeHead(status, headers) { this.status = status; this.headers = headers },
      end(payload = '') { resolve({ status: this.status, headers: this.headers, json: () => JSON.parse(payload || '{}') }) },
    }
    server.emit('request', incoming, outgoing)
  })
  await fn(request, logs)
}

test('logs the original text and city for completed first-page searches including misses', async () => {
  await withServer(fakePool(), async (request, logs) => {
    const cities = (await request({ url: '/api/search/v1/cities' })).json()
    assert.equal(cities.cities[0].city_code, 'shanghai')
    const discovery = (await request({ url: '/api/search/v1/discovery?city_code=shanghai' })).json()
    assert.deepEqual(discovery.directories, { bars_count: 1, breweries_count: 0 })
    const response = await request({ url: '/api/search/v1/query', method: 'POST', body: { city_code: 'shanghai', query: 'BEERVIBE' } })
    const result = response.json()
    assert.equal(response.status, 200)
    assert.equal(result.intent, 'bar')
    assert.equal(result.results[0].slug, 'beervibe')
    assert.equal(logs.at(-1).requestId, result.requestId)
    assert.equal(logs.at(-1).query, 'BEERVIBE')
    assert.equal(logs.at(-1).result_count, 1)
    const original = '  查无此酒  '
    const query = extra => request({ url: '/api/search/v1/query', method: 'POST', body: { city_code: 'beijing', query: original, ...extra } })
    const miss = (await query({})).json()
    assert.deepEqual(logs.at(-1), {
      event: 'search_request', requestId: miss.requestId, route: 'query', status: 200,
      duration_ms: logs.at(-1).duration_ms, query: original, city_code: 'beijing',
      intent: 'beer', result_count: 0, data_as_of: miss.data_as_of, city_item_count: 0,
    })
    await query({ offset: 20 })
    await query({ style_group_id: 'ipa' })
    assert.equal(logs.filter(entry => 'query' in entry).length, 2)
  })
})

test('stale data returns an explicit error instead of an empty result', async () => {
  await withServer(fakePool('2026-01-01T00:00:00Z'), async request => {
    const response = await request({ url: '/api/search/v1/discovery?city_code=shanghai' })
    assert.equal(response.status, 503)
    assert.equal(response.json().error.code, 'SEARCH_DATA_STALE')
  })
})

test('style ID requests support empty local supply and reject unknown or ambiguous filters', async () => {
  await withServer(fakePool(), async request => {
    const query = body => request({ url: '/api/search/v1/query', method: 'POST', body: { city_code: 'shanghai', ...body } })
    const response = await query({ style_group_id: 'ipa' })
    assert.equal(response.status, 200)
    assert.equal(response.json().intent, 'style')
    assert.deepEqual(response.json().results, [])
    assert.equal((await query({ style_key: 'ipa.hazy' })).status, 200)
    assert.equal((await query({ style_key: 'unknown.key' })).status, 400)
    assert.equal((await query({ style_group_id: 'ipa', query: 'Lager' })).status, 400)
  })
})

test('city switches isolate discovery counts and search results while preserving the legacy response and text query', async () => {
  const item = (item_key, city_code, venues) => ({
    item_key, city_code, venues, style_key: 'ipa.hazy', name: item_key,
    name_terms: [item_key], all_terms: [item_key], abv: null, venue_count: venues.length,
  })
  const items = [
    item('shared', 'shanghai', [{ id: 'sh-a' }, { id: 'sh-b' }]),
    item('shared', 'beijing', [{ id: 'bj-a' }]),
    item('local', 'beijing', [{ id: 'bj-a' }]),
  ]
  await withServer(fakePool(undefined, items), async request => {
    const query = async (city_code, filter) => (await request({
      url: '/api/search/v1/query', method: 'POST', body: { city_code, ...filter },
    })).json()
    for (const [city, count] of [['shanghai', 1], ['beijing', 2]]) {
      const found = (await request({ url: `/api/search/v1/discovery?city_code=${city}` })).json()
      assert.equal(found.style_groups[0].product_count, count)
      assert.equal(found.styles[0].style_key, 'ipa.hazy')
      const clicked = await query(city, { style_group_id: 'ipa' })
      const legacy = await query(city, { query: '浑浊 IPA' })
      assert.deepEqual(clicked.results, legacy.results)
      assert.equal(clicked.results.length, count)
      const shared = clicked.results.find(row => row.key === 'shared')
      const venueIds = city === 'shanghai' ? ['sh-a', 'sh-b'] : ['bj-a']
      assert.equal(shared.venue_count, venueIds.length)
      assert.deepEqual(shared.venues.map(venue => venue.id), venueIds)
    }
  })
})
