import { readFileSync } from 'node:fs'

import { loadConfig } from './config.js'
import { createPool } from './db.js'

const migrations = ['001_initial.sql']

export async function migrate(pool) {
  for (const file of migrations) {
    const sql = readFileSync(new URL(`../db/${file}`, import.meta.url), 'utf8')
    await pool.query(sql)
  }
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) {
  const pool = createPool(loadConfig())
  try { await migrate(pool) } finally { await pool.end() }
}
