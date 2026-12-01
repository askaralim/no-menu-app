import { readFileSync } from 'node:fs'

function required(env, name) {
  const value = env[name]?.trim()
  if (!value) throw new Error(`Missing ${name}`)
  return value
}

function integer(env, name, fallback, min, max) {
  const value = env[name] === undefined ? fallback : Number(env[name])
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`Invalid ${name}`)
  return value
}

export function loadConfig(env = process.env) {
  const databaseUrl = required(env, 'SEARCH_DATABASE_URL')
  const database = new URL(databaseUrl)
  if (!['postgres:', 'postgresql:'].includes(database.protocol)) throw new Error('SEARCH_DATABASE_URL must be PostgreSQL')
  if ([...database.searchParams.keys()].some(key => key.startsWith('ssl'))) throw new Error('Configure TLS with SEARCH_DATABASE_CA_FILE')
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(database.hostname)
  const tls = env.SEARCH_DATABASE_TLS ?? 'verify-full'
  if (!['verify-full', 'disable'].includes(tls) || (tls === 'disable' && (!local || env.NODE_ENV === 'production'))) {
    throw new Error('TLS may be disabled only for local non-production PostgreSQL')
  }
  const supabaseUrl = env.SUPABASE_URL?.trim() ? new URL(env.SUPABASE_URL.trim()) : null
  if (supabaseUrl && supabaseUrl.protocol !== 'https:' && !(supabaseUrl.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(supabaseUrl.hostname))) {
    throw new Error('SUPABASE_URL must use HTTPS')
  }
  return {
    canonicalBreweries: env.CANONICAL_BREWERIES === '1',
    databaseUrl,
    databaseSsl: tls === 'disable' ? false : {
      rejectUnauthorized: true,
      ...(env.SEARCH_DATABASE_CA_FILE ? { ca: readFileSync(env.SEARCH_DATABASE_CA_FILE, 'utf8') } : {}),
    },
    poolMax: integer(env, 'SEARCH_DB_POOL_MAX', 4, 1, 12),
    host: env.HOST ?? '127.0.0.1',
    port: integer(env, 'PORT', 8792, 1, 65535),
    maxStaleSeconds: integer(env, 'SEARCH_MAX_STALE_SECONDS', 600, 60, 3600),
    requestsPerMinute: integer(env, 'SEARCH_REQUESTS_PER_MINUTE', 120, 1, 10000),
    corsOrigins: new Set((env.CORS_ORIGINS ?? '').split(',').map(value => value.trim()).filter(Boolean)),
    supabaseUrl: supabaseUrl?.toString().replace(/\/$/, '') ?? null,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null,
  }
}
