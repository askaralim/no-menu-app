import pg from 'pg'

export function createPool(config) {
  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    ssl: config.databaseSsl,
    max: config.poolMax,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 30000,
    statement_timeout: 5000,
    idle_in_transaction_session_timeout: 10000,
    application_name: 'nomenu-consumer-search',
  })
  pool.on('error', () => console.error(JSON.stringify({ level: 'error', code: 'DATABASE_POOL_ERROR' })))
  return pool
}

export async function transaction(pool, fn) {
  const client = await pool.connect()
  let discard = false
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    discard = /^(08...|57P0[123]|ECONNRESET|EPIPE)$/.test(error.code)
    try { await client.query('ROLLBACK') } catch { discard = true }
    throw error
  } finally {
    client.release(discard)
  }
}
