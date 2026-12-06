import { loadConfig } from './config.js'
import { createPool } from './db.js'

// Retention uses receipt time. Bucket on that clock to capture late uploads
// without reopening archived days. Eligibility is based on occurrence time.
const query = `
  with bounds as (
    select (now() at time zone 'Asia/Shanghai')::date as last_day
  ), days as (
    select greatest(date '2026-11-22', last_day - 89) as first_day, last_day from bounds
  ), events as (
    select coalesce(enrichment->>'tenant_id',raw->>'tenant_id',raw#>>'{result,tenant_id}') as tenant_id,
      (received_at at time zone 'Asia/Shanghai')::date as received_day,
      enrichment#>>'{client,application}' as channel, raw->>'source' as source,
      raw->>'event_name' as name, raw->>'action' as action
    from ci.events, days
    where received_at >= (first_day::timestamp at time zone 'Asia/Shanghai') and received_at <= now()
      and occurred_at >= timestamptz '2026-11-22 00:00:00+08' and occurred_at <= now()
      and raw->>'environment'='release'
  ), counts as (
    select tenant_id, received_day, count(*) visits,
      count(*) filter(where channel='miniprogram' and source='qr') mini_qr,
      count(*) filter(where channel='consumer_web' and source='qr') web_qr
    from events where tenant_id is not null and (
      (channel in ('miniprogram','taplist') and name='bar_opened') or
      (channel='consumer_web' and name='consumer_entry' and action='menu_loaded')
    ) group by tenant_id, received_day
  )
  select first_day::text as p_from, last_day::text as p_until,
    coalesce((select jsonb_agg(to_jsonb(counts)) from counts),'[]'::jsonb) as p_days from days
`

const config = loadConfig()
if (!config.serviceRoleKey) throw new Error('Missing worker service key')
const pool = createPool(config)
try {
  const { rows: [payload] } = await pool.query(query)
  const response = await fetch(config.supabaseUrl + '/rest/v1/rpc/sync_merchant_visit_days', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { apikey: config.serviceRoleKey, Authorization: 'Bearer ' + config.serviceRoleKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!response.ok) throw new Error('Merchant visit sync failed: HTTP ' + response.status)
  console.log('Merchant visit days synced:', payload.p_days.length)
} finally {
  await pool.end()
}
