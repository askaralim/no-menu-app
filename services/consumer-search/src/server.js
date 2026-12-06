import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'

import { loadConfig } from './config.js'
import { createPool } from './db.js'
import { discovery, loadCitiesSnapshot, loadCitySnapshot, syncState } from './repository.js'
import { search } from './search.js'

function error(status, code) {
  return Object.assign(new Error(code), { status, code })
}

function json(response, status, body, headers = {}) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers })
  response.end(JSON.stringify(body))
}

async function body(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > 8192) throw error(413, 'REQUEST_TOO_LARGE')
    chunks.push(chunk)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') }
  catch { throw error(400, 'INVALID_JSON') }
}

function route(pathname) {
  if (pathname === '/healthz') return 'health'
  if (pathname === '/readyz') return 'ready'
  if (pathname === '/api/search/v1/cities') return 'cities'
  if (pathname === '/api/search/v1/discovery') return 'discovery'
  if (pathname === '/api/search/v1/query') return 'query'
  return null
}

export function createSearchServer(pool, config, log = value => console.log(JSON.stringify(value))) {
  const cache = new Map()
  const buckets = new Map()
  let bucketMinute = -1
  async function context(cityCode) {
    if (!/^[a-z][a-z0-9_-]{0,63}$/.test(cityCode ?? '')) throw error(400, 'INVALID_CITY')
    const state = await syncState(pool)
    if (!state) throw error(503, 'SEARCH_DATA_UNAVAILABLE')
    if (Date.now() - new Date(state.source_as_of).getTime() > config.maxStaleSeconds * 1000) throw error(503, 'SEARCH_DATA_STALE')
    const cached = cache.get(cityCode)
    if (cached?.export_id === state.export_id) return { state, data: cached.data }
    const snapshot = await loadCitySnapshot(pool, cityCode)
    if (!snapshot.state) throw error(503, 'SEARCH_DATA_UNAVAILABLE')
    if (!snapshot.data) throw error(404, 'CITY_NOT_AVAILABLE')
    if (Date.now() - new Date(snapshot.state.source_as_of).getTime() > config.maxStaleSeconds * 1000) throw error(503, 'SEARCH_DATA_STALE')
    cache.set(cityCode, { export_id: snapshot.state.export_id, data: snapshot.data })
    return snapshot
  }
  return createServer(async (request, response) => {
    const started = Date.now()
    const requestId = randomUUID()
    let selectedRoute = 'unknown'
    let textSearch
    let status = 500
    const origin = request.headers.origin
    const cors = origin && config.corsOrigins.has(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {}
    try {
      const url = new URL(request.url, 'http://localhost')
      selectedRoute = route(url.pathname)
      if (!selectedRoute) throw error(404, 'NOT_FOUND')
      if (request.method === 'OPTIONS') {
        status = 204
        response.writeHead(204, { ...cors, 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' })
        response.end()
        return
      }
      const ip = request.headers['x-real-ip'] || request.socket.remoteAddress || 'unknown'
      const minute = Math.floor(Date.now() / 60000)
      if (minute !== bucketMinute) { buckets.clear(); bucketMinute = minute }
      const bucketKey = `${ip}:${minute}`
      const count = (buckets.get(bucketKey) ?? 0) + 1
      buckets.set(bucketKey, count)
      if (count > config.requestsPerMinute) throw error(429, 'RATE_LIMITED')
      if (selectedRoute === 'health') {
        status = 200
        return json(response, status, { status: 'ok' }, cors)
      }
      if (selectedRoute === 'ready') {
        const state = await syncState(pool)
        if (!state) throw error(503, 'SEARCH_DATA_UNAVAILABLE')
        if (Date.now() - new Date(state.source_as_of).getTime() > config.maxStaleSeconds * 1000) throw error(503, 'SEARCH_DATA_STALE')
        status = 200
        return json(response, status, { status: 'ready', data_as_of: state.source_as_of, synced_at: state.synced_at }, cors)
      }
      if (selectedRoute === 'cities') {
        if (request.method !== 'GET') throw error(405, 'METHOD_NOT_ALLOWED')
        const { state, cities } = await loadCitiesSnapshot(pool)
        if (!state) throw error(503, 'SEARCH_DATA_UNAVAILABLE')
        if (Date.now() - new Date(state.source_as_of).getTime() > config.maxStaleSeconds * 1000) throw error(503, 'SEARCH_DATA_STALE')
        status = 200
        return json(response, status, {
          requestId,
          server_time: new Date().toISOString(),
          data_as_of: state.source_as_of,
          cities,
        }, cors)
      }
      if (selectedRoute === 'discovery') {
        if (request.method !== 'GET') throw error(405, 'METHOD_NOT_ALLOWED')
        const { state, data } = await context(url.searchParams.get('city_code'))
        status = 200
        return json(response, status, {
          requestId,
          server_time: new Date().toISOString(),
          data_as_of: state.source_as_of,
          city_code: data.city.city_code,
          ...discovery(data),
        }, cors)
      }
      if (request.method !== 'POST') throw error(405, 'METHOD_NOT_ALLOWED')
      const input = await body(request)
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw error(400, 'INVALID_QUERY')
      const limit = input.limit === undefined ? 20 : Number(input.limit)
      const offset = input.offset === undefined ? 0 : Number(input.offset)
      if (!Number.isInteger(limit) || limit < 1 || limit > 20 || !Number.isInteger(offset) || offset < 0 || offset > 2000) throw error(400, 'INVALID_PAGE')
      const { style_group_id: groupKey, style_key: styleKey, query } = input
      if (groupKey !== undefined || styleKey !== undefined) {
        const key = groupKey ?? styleKey
        if (query !== undefined || (groupKey !== undefined && styleKey !== undefined)
          || typeof key !== 'string' || !/^[a-z][a-z_.]{0,63}$/.test(key)) throw error(400, 'INVALID_QUERY')
      } else if (typeof query !== 'string' || !query.trim() || query.length > 80) {
        throw error(400, 'INVALID_QUERY')
      }
      const { state, data } = await context(input.city_code)
      const result = search(data, query, offset, limit, { groupKey, styleKey })
      if (result.intent === 'invalid') throw error(400, 'INVALID_QUERY')
      if (typeof query === 'string' && offset === 0) {
        textSearch = {
          query, city_code: data.city.city_code, intent: result.intent,
          result_count: result.results.length, data_as_of: state.source_as_of,
          city_item_count: data.items.length,
        }
      }
      status = 200
      return json(response, status, {
        requestId,
        server_time: new Date().toISOString(),
        data_as_of: state.source_as_of,
        city_code: data.city.city_code,
        ...result,
      }, cors)
    } catch (caught) {
      status = caught.status ?? 503
      json(response, status, { requestId, error: { code: caught.code ?? 'SEARCH_UNAVAILABLE' } }, cors)
    } finally {
      log({ event: 'search_request', requestId, route: selectedRoute, status, duration_ms: Date.now() - started, ...textSearch })
    }
  })
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) {
  const config = loadConfig()
  const pool = createPool(config)
  const server = createSearchServer(pool, config)
  server.listen(config.port, config.host)
  const close = () => server.close(() => pool.end().finally(() => process.exit(0)))
  process.on('SIGTERM', close)
  process.on('SIGINT', close)
}
