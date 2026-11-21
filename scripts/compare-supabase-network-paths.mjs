#!/usr/bin/env node

import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { performance } from 'node:perf_hooks'

const DIRECT_BASE_URL = 'https://agtujigvxxdppngirqtu.supabase.co'
const PROXY_BASE_URL = 'https://nomenuapp.com/api/supabase'
const SEARCH_RPC = 'search_public_taplist_i18n'
const PUBLIC_BUCKET = 'taplist-media'
const DEFAULT_COUNT = 30
const DEFAULT_DELAY_MS = 1000
const DEFAULT_TIMEOUT_MS = 20_000

function usage() {
  return `Usage:
  SUPABASE_ANON_KEY=... node scripts/compare-supabase-network-paths.mjs --label wifi

Options:
  --label <name>       Environment label, for example wifi, hotspot, vpn-on (required)
  --city <city>        Search city (default: Shanghai; use "null" for JSON null)
  --query <query>      Search query (default: IPA)
  --count <n>          Requests per path and test kind (default: 30)
  --delay-ms <ms>      Serial delay between requests (default: 1000)
  --timeout-ms <ms>    Per-request timeout, with no retry (default: 20000)
  --first <path>       First path: direct or proxy (default: direct)
  --image-url <url>    Public Supabase Storage URL to test. If omitted, discover one
                      from a valid search response.
  --output <dir>       Output root (default: output/network-path-comparison)
  --self-test          Run local parsing/statistics checks without network access
  --help               Show this help

The key is read only from SUPABASE_ANON_KEY, EXPO_PUBLIC_SUPABASE_ANON_KEY, or
NEXT_PUBLIC_SUPABASE_ANON_KEY. It is never written to output or printed.`
}

function parseArgs(argv) {
  const options = {
    city: 'Shanghai',
    query: 'IPA',
    count: DEFAULT_COUNT,
    delayMs: DEFAULT_DELAY_MS,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    first: 'direct',
    output: 'output/network-path-comparison',
    imageUrl: null,
    label: null,
    selfTest: false,
    help: false,
  }
  const valueOptions = new Map([
    ['--label', 'label'],
    ['--city', 'city'],
    ['--query', 'query'],
    ['--count', 'count'],
    ['--delay-ms', 'delayMs'],
    ['--timeout-ms', 'timeoutMs'],
    ['--first', 'first'],
    ['--image-url', 'imageUrl'],
    ['--output', 'output'],
  ])

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--self-test') {
      options.selfTest = true
      continue
    }
    if (arg === '--help' || arg === '-h') {
      options.help = true
      continue
    }
    const key = valueOptions.get(arg)
    if (!key) throw new Error(`Unknown option: ${arg}`)
    const value = argv[index + 1]
    if (value === undefined) throw new Error(`Missing value for ${arg}`)
    options[key] = value
    index += 1
  }

  for (const key of ['count', 'delayMs', 'timeoutMs']) {
    const value = Number(options[key])
    if (!Number.isInteger(value) || value < (key === 'delayMs' ? 0 : 1)) {
      throw new Error(`--${key.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)} must be a valid integer`)
    }
    options[key] = value
  }
  if (!['direct', 'proxy'].includes(options.first)) {
    throw new Error('--first must be direct or proxy')
  }
  if (options.city === 'null') options.city = null
  return options
}

function readPublicKey() {
  return (
    process.env.SUPABASE_ANON_KEY ||
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim()
}

function decodeJwtPayload(value) {
  const parts = value.split('.')
  if (parts.length !== 3) return null
  try {
    return JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
  } catch {
    return null
  }
}

function assertPublicKey(key) {
  if (!key) {
    throw new Error('Missing public client key. Set SUPABASE_ANON_KEY or an EXPO_PUBLIC_/NEXT_PUBLIC_ equivalent.')
  }
  if (key.startsWith('sb_secret_')) {
    throw new Error('Refusing a Supabase secret key; use a publishable/anon public client key.')
  }
  const payload = decodeJwtPayload(key)
  if (payload?.role === 'service_role') {
    throw new Error('Refusing a service_role key; use the public anon client key.')
  }
}

function sanitizeLabel(label) {
  const sanitized = label.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
  if (!sanitized) throw new Error('--label must contain at least one letter or number')
  return sanitized
}

function percentile(values, fraction) {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)]
}

function round(value) {
  return value === null ? null : Math.round(value * 10) / 10
}

function ratio(count, total) {
  return total === 0 ? null : Math.round((count / total) * 10_000) / 100
}

function cacheInfo(headers) {
  const values = {}
  for (const name of [
    'age',
    'cache-control',
    'cf-cache-status',
    'server-timing',
    'via',
    'x-cache',
    'x-cache-hits',
    'x-proxy-cache',
    'x-served-by',
  ]) {
    const value = headers.get(name)
    if (value !== null) values[name] = value
  }
  const signal = Object.entries(values)
    .filter(([name]) => name !== 'cache-control')
    .map(([, value]) => value)
    .join(' ')
    .toLowerCase()
  let classification = 'unknown'
  if (/\b(hit|cached)\b/.test(signal) && !/\bmiss\b/.test(signal)) classification = 'hit'
  else if (/\bmiss\b/.test(signal)) classification = 'miss'
  else if (Number(values.age) > 0) classification = 'age-present'
  return { classification, headers: values }
}

function normalizeImageObjectPath(input) {
  if (!input) return null
  let url
  try {
    url = new URL(input)
  } catch {
    return null
  }
  const prefixes = [
    '/storage/v1/object/public/',
    '/api/supabase/storage/v1/object/public/',
  ]
  const prefix = prefixes.find(candidate => url.pathname.startsWith(candidate))
  if (!prefix) return null
  const bucketAndPath = decodeURIComponent(url.pathname.slice(prefix.length))
  const expectedPrefix = `${PUBLIC_BUCKET}/`
  if (!bucketAndPath.startsWith(expectedPrefix) || bucketAndPath.length === expectedPrefix.length) return null
  return bucketAndPath.slice(expectedPrefix.length)
}

function encodeObjectPath(path) {
  return path.split('/').map(segment => encodeURIComponent(segment)).join('/')
}

function buildImageUrl(baseUrl, objectPath) {
  return `${baseUrl}/storage/v1/object/public/${PUBLIC_BUCKET}/${encodeObjectPath(objectPath)}`
}

function findImageObjectPath(payload) {
  if (!payload || payload.ok !== true || !Array.isArray(payload.results)) return null
  for (const row of payload.results) {
    const path = normalizeImageObjectPath(row?.image_url)
    if (path) return path
  }
  return null
}

function responseIsRedirect(status) {
  return [301, 302, 303, 307, 308].includes(status)
}

function failureReason(sample) {
  if (sample.network_error) return 'network_error'
  if (sample.redirect_location) return 'http_redirect'
  if (!sample.http_ok) return `http_${sample.http_status}`
  if (!sample.business_valid) return sample.validation_error || 'invalid_business_response'
  return null
}

async function requestOnce({ kind, pathName, url, key, body, timeoutMs }) {
  const startedAt = new Date().toISOString()
  const start = performance.now()
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  const sample = {
    kind,
    path: pathName,
    started_at: startedAt,
    duration_ms: null,
    network_error: null,
    http_status: null,
    http_ok: false,
    redirect_location: null,
    business_valid: false,
    result_count: null,
    response_bytes: null,
    content_type: null,
    cache: { classification: 'unknown', headers: {} },
    validation_error: null,
    success: false,
  }

  try {
    const response = await fetch(url, {
      method: kind === 'search' ? 'POST' : 'GET',
      headers: kind === 'search'
        ? {
            apikey: key,
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            'X-Client-Info': 'no-menu-network-compare',
          }
        : { 'X-Client-Info': 'no-menu-network-compare' },
      body: kind === 'search' ? JSON.stringify(body) : undefined,
      redirect: 'manual',
      signal: controller.signal,
    })
    sample.http_status = response.status
    sample.http_ok = response.status >= 200 && response.status < 300
    sample.redirect_location = responseIsRedirect(response.status)
      ? response.headers.get('location') || '(location header absent)'
      : null
    sample.content_type = response.headers.get('content-type')
    sample.cache = cacheInfo(response.headers)

    if (kind === 'search') {
      const text = await response.text()
      sample.response_bytes = Buffer.byteLength(text)
      try {
        const payload = JSON.parse(text)
        sample.business_valid = payload?.ok === true && Array.isArray(payload.results)
        sample.result_count = sample.business_valid ? payload.results.length : null
        sample.discovered_image_path = findImageObjectPath(payload)
        if (!sample.business_valid) sample.validation_error = 'expected_ok_true_and_results_array'
      } catch {
        sample.validation_error = 'response_is_not_json'
      }
    } else {
      const bytes = Buffer.from(await response.arrayBuffer())
      sample.response_bytes = bytes.length
      sample.business_valid =
        sample.http_ok &&
        typeof sample.content_type === 'string' &&
        sample.content_type.toLowerCase().startsWith('image/') &&
        bytes.length > 0
      if (!sample.business_valid) sample.validation_error = 'expected_nonempty_image_response'
    }
  } catch (error) {
    sample.network_error = error?.name === 'AbortError'
      ? `timeout_after_${timeoutMs}ms`
      : String(error?.code || error?.cause?.code || error?.name || 'request_failed')
  } finally {
    clearTimeout(timeout)
    sample.duration_ms = round(performance.now() - start)
  }

  sample.success = !sample.network_error && sample.http_ok && !sample.redirect_location && sample.business_valid
  sample.failure_reason = failureReason(sample)
  return sample
}

function summarize(samples) {
  const durations = samples.map(sample => sample.duration_ms).filter(Number.isFinite)
  const successfulDurations = samples.filter(sample => sample.success).map(sample => sample.duration_ms)
  const cacheCounts = {}
  const statuses = {}
  for (const sample of samples) {
    const cache = sample.cache?.classification || 'unknown'
    cacheCounts[cache] = (cacheCounts[cache] || 0) + 1
    const status = sample.http_status === null ? 'network_error' : String(sample.http_status)
    statuses[status] = (statuses[status] || 0) + 1
  }
  const successes = samples.filter(sample => sample.success).length
  return {
    attempts: samples.length,
    successes,
    success_rate_percent: ratio(successes, samples.length),
    network_errors: samples.filter(sample => sample.network_error).length,
    http_status_counts: statuses,
    business_invalid: samples.filter(sample => !sample.network_error && sample.http_ok && !sample.business_valid).length,
    result_count: {
      min: percentile(samples.map(sample => sample.result_count).filter(Number.isFinite), 0),
      median: percentile(samples.map(sample => sample.result_count).filter(Number.isFinite), 0.5),
      max: percentile(samples.map(sample => sample.result_count).filter(Number.isFinite), 1),
    },
    duration_ms_all_attempts: {
      median: round(percentile(durations, 0.5)),
      p95: round(percentile(durations, 0.95)),
      over_3000_percent: ratio(durations.filter(value => value > 3000).length, samples.length),
      over_5000_percent: ratio(durations.filter(value => value > 5000).length, samples.length),
    },
    duration_ms_successes_only: {
      median: round(percentile(successfulDurations, 0.5)),
      p95: round(percentile(successfulDurations, 0.95)),
    },
    cache_classification_counts: cacheCounts,
  }
}

function sleep(ms) {
  return new Promise(resolvePromise => setTimeout(resolvePromise, ms))
}

function orderedPaths(first, countPerPath) {
  const second = first === 'direct' ? 'proxy' : 'direct'
  return Array.from({ length: countPerPath * 2 }, (_, index) => index % 2 === 0 ? first : second)
}

function outputSample(sample) {
  const { discovered_image_path: _privateDiscoveryValue, ...safeSample } = sample
  return safeSample
}

async function runSeries({ kind, objectPath, options, key, outputDir, allSamples }) {
  const paths = orderedPaths(options.first, options.count)
  for (let index = 0; index < paths.length; index += 1) {
    const pathName = paths[index]
    const baseUrl = pathName === 'direct' ? DIRECT_BASE_URL : PROXY_BASE_URL
    const url = kind === 'search'
      ? `${baseUrl}/rest/v1/rpc/${SEARCH_RPC}`
      : buildImageUrl(baseUrl, objectPath)
    const sample = await requestOnce({
      kind,
      pathName,
      url,
      key,
      body: { p_city: options.city, p_query: options.query },
      timeoutMs: options.timeoutMs,
    })
    sample.sequence = allSamples.length + 1
    sample.attempt_for_path = allSamples.filter(item => item.kind === kind && item.path === pathName).length + 1
    allSamples.push(sample)
    appendFileSync(resolve(outputDir, 'samples.jsonl'), `${JSON.stringify(outputSample(sample))}\n`, { mode: 0o600 })
    if (!sample.success) {
      appendFileSync(resolve(outputDir, 'failures.jsonl'), `${JSON.stringify(outputSample(sample))}\n`, { mode: 0o600 })
    }
    const status = sample.network_error || sample.http_status
    console.log(`${String(sample.sequence).padStart(3, '0')} ${kind.padEnd(6)} ${pathName.padEnd(6)} ${String(status).padEnd(22)} ${String(sample.duration_ms).padStart(8)} ms cache=${sample.cache.classification}`)
    if (index < paths.length - 1 || kind === 'search') await sleep(options.delayMs)
  }
}

function runSelfTest() {
  assert.deepEqual(orderedPaths('direct', 3), ['direct', 'proxy', 'direct', 'proxy', 'direct', 'proxy'])
  assert.equal(percentile([1, 2, 3, 4], 0.5), 2)
  assert.equal(percentile([1, 2, 3, 4, 5], 0.95), 5)
  assert.equal(
    normalizeImageObjectPath(`${DIRECT_BASE_URL}/storage/v1/object/public/${PUBLIC_BUCKET}/tenant/a%20b.jpg`),
    'tenant/a b.jpg',
  )
  assert.equal(
    normalizeImageObjectPath(`${PROXY_BASE_URL}/storage/v1/object/public/${PUBLIC_BUCKET}/tenant/a.jpg`),
    'tenant/a.jpg',
  )
  assert.equal(normalizeImageObjectPath('https://img.nomenuapp.com/prod/a.jpg'), null)
  assert.throws(() => assertPublicKey('sb_secret_example'), /secret key/)
  const servicePayload = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url')
  assert.throws(() => assertPublicKey(`x.${servicePayload}.x`), /service_role/)
  const summary = summarize([
    { success: true, duration_ms: 100, result_count: 2, cache: { classification: 'hit' }, http_status: 200, network_error: null, http_ok: true, business_valid: true },
    { success: false, duration_ms: 6000, result_count: null, cache: { classification: 'miss' }, http_status: null, network_error: 'timeout', http_ok: false, business_valid: false },
  ])
  assert.equal(summary.success_rate_percent, 50)
  assert.equal(summary.duration_ms_all_attempts.over_5000_percent, 50)
  console.log('compare-supabase-network-paths self-test: OK')
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    console.log(usage())
    return
  }
  if (options.selfTest) {
    runSelfTest()
    return
  }
  if (!options.label) throw new Error('--label is required so Wi-Fi/hotspot/VPN runs stay distinguishable')
  const key = readPublicKey()
  assertPublicKey(key)
  const label = sanitizeLabel(options.label)
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').replace('Z', '')
  const outputLeaf = `${stamp}_${label}`
  const outputDir = resolve(options.output, outputLeaf)
  const displayOutputDir = `${options.output.replace(/\/+$/, '')}/${outputLeaf}`
  mkdirSync(outputDir, { recursive: true, mode: 0o700 })
  writeFileSync(resolve(outputDir, 'samples.jsonl'), '', { mode: 0o600 })
  writeFileSync(resolve(outputDir, 'failures.jsonl'), '', { mode: 0o600 })

  const metadata = {
    schema_version: 1,
    started_at: new Date().toISOString(),
    environment_label: label,
    request_contract: {
      search_method: 'POST',
      search_rpc: SEARCH_RPC,
      search_parameters: { p_city: options.city, p_query: options.query },
      credential: 'public publishable/anon key from environment; value never recorded',
      image_method: 'GET',
    },
    paths: { direct: DIRECT_BASE_URL, proxy: PROXY_BASE_URL },
    execution: {
      requests_per_path_and_kind: options.count,
      delay_ms: options.delayMs,
      timeout_ms: options.timeoutMs,
      first_path: options.first,
      serial: true,
      automatic_retries: 0,
      redirects_followed: false,
    },
    interpretation_note: 'This HTTP script (and curl) does not reproduce mini-program/App device runtime, DNS, TLS stack, connection pooling, radio state, or platform networking behavior.',
  }
  writeFileSync(resolve(outputDir, 'metadata.json'), `${JSON.stringify(metadata, null, 2)}\n`, { mode: 0o600 })

  console.log(`Output: ${displayOutputDir}`)
  console.log(`Search: alternating ${options.first} first, ${options.count} requests per path, no retries`)
  const samples = []
  await runSeries({ kind: 'search', options, key, outputDir, allSamples: samples })

  let objectPath = normalizeImageObjectPath(options.imageUrl)
  if (options.imageUrl && !objectPath) {
    throw new Error('--image-url must be a public taplist-media URL on the direct or ECS proxy Storage path')
  }
  objectPath ||= samples.map(sample => sample.discovered_image_path).find(Boolean) || null
  if (!objectPath) {
    throw new Error('No public Supabase Storage image was found in search results. Re-run with --image-url.')
  }
  console.log(`Image: testing one public ${PUBLIC_BUCKET} object through both paths (object path not printed)`)
  await runSeries({ kind: 'image', objectPath, options, key, outputDir, allSamples: samples })

  const summary = {
    schema_version: 1,
    completed_at: new Date().toISOString(),
    environment_label: label,
    denominator_note: 'Every scheduled attempt remains in the denominator, including network errors, redirects, HTTP errors, and invalid business responses.',
    cache_note: 'Cache classifications use response headers only; unknown means the response exposed no decisive hit/miss signal.',
    interpretation_note: metadata.interpretation_note,
    by_kind_and_path: {},
  }
  for (const kind of ['search', 'image']) {
    summary.by_kind_and_path[kind] = {}
    for (const pathName of ['direct', 'proxy']) {
      summary.by_kind_and_path[kind][pathName] = summarize(
        samples.filter(sample => sample.kind === kind && sample.path === pathName),
      )
    }
  }
  writeFileSync(resolve(outputDir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`, { mode: 0o600 })
  console.log(JSON.stringify(summary.by_kind_and_path, null, 2))
  console.log(`Done. Failures are preserved separately in ${displayOutputDir}/failures.jsonl`)
}

main().catch(error => {
  console.error(`ERROR: ${error.message}`)
  process.exitCode = 1
})

