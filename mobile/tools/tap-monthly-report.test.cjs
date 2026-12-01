const { readFileSync } = require('node:fs')
const { runInNewContext } = require('node:vm')
const test = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')

function load(path, rpc) {
  const exports = {}
  const { outputText } = ts.transpileModule(readFileSync(require.resolve(path), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  })
  // Include the real POS Supabase boundary as a mock, without invoking a server.
  runInNewContext(outputText, { exports, require(name) {
    assert.equal(name, './supabase')
    return { supabase: { rpc } }
  } })
  return exports
}

const model = load('../lib/tapMonthlyReport.ts')
const cycle = {
  session_id: 'A', style_group_key: 'group:IPA', raw_style: '西海岸IPA',
  start_tap: 3, end_tap: 7, month_end_tap: null, completed_duration_seconds: 0,
}
const partial = {
  session_id: 'B', style_group_key: 'unrecorded', raw_style: null,
  start_tap: null, end_tap: null, month_end_tap: 12, completed_duration_seconds: null,
}
const report = {
  ok: true, tenant_id: 'T', month: '2026-11', report_version: 'v1',
  views: { started: ['A'], ended: ['A'], month_end: ['B'] },
  cycles: [cycle, partial], summary: {}, style_groups: [],
}

test('POS uses Beijing month boundaries and retains partial coverage months', () => {
  assert.equal(model.lastCompletedMonth(new Date('2026-11-30T15:59:59Z')), '2026-10')
  assert.equal(model.lastCompletedMonth(new Date('2026-11-30T16:00:00Z')), '2026-11')
  assert.equal(model.lastCompletedMonth(new Date('2026-12-31T16:00:00Z')), '2026-12')
  assert.deepEqual([...model.availableReportMonths('2026-10-31T16:00:01Z', '2026-12')], ['2026-12', '2026-11'])
  assert.deepEqual([...model.availableReportMonths('2026-12-03T01:00:00Z', '2026-11')], [])
})

test('every metric intersects the correct view, style, time and scoped tap', () => {
  const select = overrides => [...model.monthlyCycles(report, { ...model.defaultMonthlyFilters, ...overrides })]
  assert.deepEqual(select({ view: 'started', tap: 3 }), [cycle])
  assert.deepEqual(select({ view: 'ended', tap: 3 }), [])
  assert.deepEqual(select({ view: 'ended', tap: 7, completeness: 'complete', byDuration: true }), [cycle])
  assert.deepEqual(select({ view: 'ended', completeness: 'incomplete' }), [])
  assert.deepEqual(select({ view: 'month_end', tap: 12, rawStyle: { value: null } }), [partial])
  assert.deepEqual(select({ view: 'month_end', group: 'group:IPA' }), [])
  assert.equal(model.reportDuration(0), '0 分钟')
  assert.equal(model.reportDuration(527040), '6.1 天')
})

test('RPC validates scope and forwards report version to the detail endpoint', async () => {
  const calls = []
  let data = report
  const api = load('../lib/tapLifecycleApi.ts', async (name, args) => {
    calls.push([name, { ...args }])
    return { data }
  })
  assert.equal(await api.getTapMonthlyReport('T', '2026-11'), report)
  assert.deepEqual(calls[0], ['get_tap_lifecycle_monthly_report', { p_tenant_id: 'T', p_month: '2026-11' }])
  await assert.rejects(api.getTapMonthlyReport('other', '2026-11'), /月报数据不完整/)
  data = { ok: false, code: 'report_changed' }
  assert.equal((await api.getTapMonthlyDetail(report, 'A', 'started')).code, 'report_changed')
  assert.deepEqual(calls[2], ['get_tap_lifecycle_monthly_cycle_detail', {
    p_tenant_id: 'T', p_month: '2026-11', p_session_id: 'A', p_view: 'started', p_report_version: 'v1',
  }])
  data = { ok: true, session_id: 'A', report_version: 'old', timeline: [] }
  await assert.rejects(api.getTapMonthlyDetail(report, 'A', 'started'), /周期详情不完整/)
  data = { ...data, report_version: 'v1' }
  assert.equal(await api.getTapMonthlyDetail(report, 'A', 'started'), data)
})
