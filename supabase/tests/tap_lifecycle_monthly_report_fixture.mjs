// Print the isolated fixture, using the actual lifecycle view and report migration.
// Pipe to psql on an empty local database with Supabase's standard auth schema.
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const source = read('../migrations/20261028192300_tap_lifecycle_pending_status_and_safe_labels.sql')
const view = source.match(/CREATE OR REPLACE VIEW public\.tap_lifecycle_sessions_v1[\s\S]*?GROUP BY e\.tenant_id, e\.session_id;/)?.[0]
if (!view) throw new Error('Missing lifecycle view definition')
process.stdout.write(read('./tap_lifecycle_monthly_report.sql')
  .replace('\\ir monthly_report_fixture_view', () => view)
  .replace('\\ir ../migrations/20261201092537_tap_lifecycle_monthly_report.sql',
    () => read('../migrations/20261201092537_tap_lifecycle_monthly_report.sql'))
  .replace('\\ir ../migrations/20261204032138_tap_monthly_review_drink_identity.sql',
    () => read('../migrations/20261204032138_tap_monthly_review_drink_identity.sql')))
