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
    if (name === './tapMonthlyReport') return model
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

test('short-cycle detail can show Beijing times to the second', () => {
  const instant = '2026-11-30T16:00:05Z'
  assert.match(model.reportDateTime(instant, 'second'), /2026\/12\/1.*00:00:05$/)
  assert.match(model.reportDateTime(instant), /00:00$/)
  assert.equal(model.reportDateTime(instant, 'date'), '2026/12/1')
})

test('monthly charts and list share all and only complete ended cycles', () => {
  const instant = { ...cycle, drink_name: '同款', style_group_label: 'IPA',
    started_at: '2026-11-08T16:00:00Z', ended_at: '2026-11-08T16:00:00Z' }
  const crossover = { ...instant, session_id: 'C', started_at: '2026-10-31T00:00:00Z', completed_duration_seconds: 748800 }
  const boundary = { ...crossover, session_id: 'D', ended_at: '2026-11-30T16:00:00Z' }
  const stillOn = { ...crossover, session_id: 'E', ended_at: null, completed_duration_seconds: null }
  const unknownStart = { ...partial, ended_at: instant.ended_at }
  const invalid = { ...crossover, session_id: 'F', started_at: '2026-11-10T16:00:00Z' }
  const single = { ...crossover, session_id: 'G', style_group_key: 'raw:德式黑啤',
    style_group_label: '德式黑啤', ended_at: '2026-11-21T00:00:00Z', completed_duration_seconds: 1814400 }
  const snapshot = { ...report, month_start: '2026-10-31T16:00:00Z', month_end: boundary.ended_at,
    cycles: [unknownStart, instant, crossover, boundary, stillOn, invalid, single],
    views: { ended: ['A', 'B', 'C', 'C', 'D', 'F', 'G'], started: ['A'], month_end: ['D', 'E'] } }
  const rows = [...model.completeMonthlyCycles(snapshot)]
  assert.deepEqual(rows, [single, instant, crossover])
  const styles = [...model.monthlyStyleComparisons(rows)]
  assert.deepEqual(styles.map(style => [style.label, style.count, style.median]), [['IPA', 2, 374400], ['德式黑啤', 1, 1814400]])
  assert.equal(styles.reduce((sum, style) => sum + style.count, 0), rows.length)
  assert.deepEqual(rows.filter(row => row.style_group_key === styles[0].key), [instant, crossover])
  assert.equal(model.reportDuration(0), '0 分钟')
  assert.equal(model.reportDuration(527040), '6.1 天')
})

test('median handles zero and unknown durations', () => {
  const started = { ...cycle, completed_duration_seconds: 5.8 * 86400 }
  assert.equal(model.completedMonthlyStats([started]).median, started.completed_duration_seconds)
  const mixed = model.completedMonthlyStats([partial, cycle, started])
  assert.equal(mixed.count, 2)
  assert.equal(mixed.median, started.completed_duration_seconds / 2)
  assert.equal(model.completedMonthlyStats([partial]).median, null)
  assert.equal(model.completedMonthlyStats([]).count, 0)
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
  await assert.rejects(api.getTapMonthlyDetail(report, 'A', 'started'), /在枪详情不完整/)
  data = { ...data, report_version: 'v1' }
  assert.equal(await api.getTapMonthlyDetail(report, 'A', 'started'), data)
})

test('redesign helpers preserve all complete cycles including sub-minute records and compute UI metrics', () => {
  const shortCycle = {
    ...cycle,
    session_id: 'S1',
    drink_id: 'D1',
    drink_name: '芭乐晴日',
    brewery_name: '金兰姐妹',
    style_group_key: 'group:西打／苹果酒',
    style_group_label: '西打／苹果酒',
    started_at: '2026-11-27T11:10:31Z',
    ended_at: '2026-11-27T11:11:26Z',
    start_tap: 10,
    end_tap: 10,
    completed_duration_seconds: 54,
  }
  const repeatCycle = {
    ...shortCycle,
    session_id: 'S2',
    started_at: '2026-11-12T10:31:18Z',
    ended_at: '2026-11-15T12:25:23Z',
    start_tap: 7,
    end_tap: 7,
    completed_duration_seconds: 3.1 * 86400,
  }
  const movedCycle = {
    ...cycle,
    session_id: 'S3',
    drink_id: 'D2',
    drink_name: '青山上撒野的龙',
    brewery_name: '滑雪佬',
    style_group_key: 'raw:德式黑啤',
    style_group_label: '德式黑啤',
    started_at: '2026-11-12T10:05:19Z',
    ended_at: '2026-11-27T16:36:35Z',
    start_tap: 2,
    end_tap: 1,
    completed_duration_seconds: 15.3 * 86400,
  }
  const rows = [shortCycle, repeatCycle, movedCycle]
  const drinkStats = model.monthlyDrinkStats(rows)
  assert.equal(drinkStats.uniqueCount, 2)

  assert.equal(model.cycleTapTrajectory(shortCycle), '#10')
  assert.equal(model.cycleTapTrajectory(movedCycle), '#2 → #1')

  assert.equal(model.endOperationLabel('sold_out'), '标记售罄')
  assert.equal(model.endOperationLabel('replace'), '换酒')
  assert.equal(model.endOperationLabel('clear'), '清空酒头')
  assert.equal(model.endOperationLabel('archive'), null)
  assert.equal(model.endOperationLabel('archived'), null)

  assert.equal(model.cycleDateRangeText(movedCycle), '11/12 上枪 → 11/28 结束')
  assert.equal(
    model.cycleDateRangeText({ started_at: '2025-12-29T10:00:00Z', ended_at: '2026-01-05T10:00:00Z' }),
    '2025/12/29 上枪 → 2026/1/5 结束',
  )

  const groups = model.monthlyStyleComparisons(rows)
  assert.equal(groups.reduce((sum, g) => sum + g.count, 0), 3)
  const byDuration = model.sortMonthlyStyleGroups(groups, 'duration')
  assert.equal(byDuration[0].key, 'group:西打／苹果酒')
  assert.equal(byDuration[1].key, 'raw:德式黑啤')

  assert.deepEqual(model.sortMonthlyCycles(rows, 'longest').map((r) => r.session_id), ['S3', 'S2', 'S1'])
  assert.deepEqual(model.sortMonthlyCycles(rows, 'fastest').map((r) => r.session_id), ['S1', 'S2', 'S3'])

  assert.equal(model.timelineStageDuration('2026-11-12T10:05:19Z', '2026-11-26T00:45:09Z'), '13.6 天')
  assert.deepEqual({ ...model.splitDurationParts(9.23 * 86400) }, { value: '9.2', unit: '天' })
  assert.deepEqual({ ...model.splitDurationParts(54) }, { value: '不足 1', unit: '分钟' })

  assert.deepEqual({ ...model.styleChartDurationScale(groups) }, { maxSeconds: 16 * 86400, upperLabel: '16 天' })
  assert.deepEqual(
    { ...model.styleChartDurationScale([{ key: 'g:ipa', label: 'IPA', count: 2, median: 1.8 * 3600 }]) },
    { maxSeconds: 2 * 3600, upperLabel: '2 小时' },
  )
  assert.deepEqual(
    { ...model.styleChartDurationScale([{ key: 'g:ipa', label: 'IPA', count: 1, median: 35 }]) },
    { maxSeconds: 60, upperLabel: '1 分钟' },
  )

  assert.equal(model.midCycleOperationsSummary([{ action: 'assign' }, { action: 'sold_out' }]), null)
  assert.equal(
    model.midCycleOperationsSummary([
      { action: 'assign' },
      { action: 'keg_change' },
      { action: 'move' },
      { action: 'swap' },
      { action: 'swap' },
      { action: 'clear' },
    ]),
    '换桶 1 次 · 移枪 1 次 · 换位 2 次',
  )
})

test('menus and requests use completed Beijing months including the year boundary', async () => {
  const now = new Date('2026-12-04T16:30:00Z')
  const months = [...model.availableReportMonths('2026-10-25T16:00:00Z', model.lastCompletedMonth(now))]
  assert.deepEqual(months, ['2026-11', '2026-10'])
  assert.equal(months.indexOf('2026-11') > 0, false)
  assert.equal(model.isCompletedReportMonth('2026-12', now), false)
  assert.equal(model.isCompletedReportMonth('2026-11', now), true)
  const january = new Date('2026-12-31T16:00:00Z')
  assert.equal(model.lastCompletedMonth(january), '2026-12')
  assert.equal(model.isCompletedReportMonth('2027-01', january), false)
  let calls = 0
  const api = load('../lib/tapLifecycleApi.ts', async () => { calls++; return { data: report } })
  await assert.rejects(api.getTapMonthlyReport('T', '2099-12'), /已结束的北京时间自然月/)
  assert.equal(calls, 0)
  const screen = readFileSync(require.resolve('../app/(tabs)/house/tap-monthly-report.tsx'), 'utf8')
  assert.match(screen, /const latestMonth = lastCompletedMonth\(\)/)
  assert.match(screen, /availableReportMonths\(report\?\.data_since \?\? null, latestMonth\)/)
  assert.match(screen, /disabled=\{!canGoNext\}/)
})

test('activation dates share Beijing formatting across the menu, coverage and entry', () => {
  assert.equal(model.reportDateTime('2026-10-25T16:00:00Z', 'day'), '10/26')
  assert.equal(model.reportDateTime('2026-12-31T16:00:01Z', 'day'), '1/1')
  assert.equal(model.shanghaiMonth(new Date('2026-10-31T16:01:00Z')), '2026-11')
  const screen = readFileSync(require.resolve('../app/(tabs)/house/tap-monthly-report.tsx'), 'utf8')
  assert.match(screen, /return reportDateTime\(iso, 'day'\)/)
  assert.match(screen, /shanghaiMonth\(new Date\(report.data_since\)\) === m/)
  assert.doesNotMatch(screen, /data_since\.slice|iso\.slice/)
  const entry = readFileSync(require.resolve('../app/(tabs)/house/tap-data.tsx'), 'utf8')
  assert.match(entry, /SHANGHAI_TIME_ZONE = 'Asia\/Shanghai'/)
})

test('definitions, timeline-only unknown reasons and fixed headers survive layout changes', () => {
  const explanation = [...model.monthlyReportExplanation].join('')
  for (const phrase of ['跨月周期保留完整时长', '同一款酒多次上枪', '去重酒款数', '按在枪周期计数',
    '同款酒可能对应多段', '偶数', '中间两项的平均值', '不代表销量或售罄速度']) {
    assert.ok(explanation.includes(phrase), phrase)
  }
  const screen = readFileSync(require.resolve('../app/(tabs)/house/tap-monthly-report.tsx'), 'utf8')
  assert.match(screen, /REPORT_EXPLANATION_PARAGRAPHS = monthlyReportExplanation/)
  const detail = readFileSync(require.resolve('../app/(tabs)/house/tap-monthly-cycle.tsx'), 'utf8')
  assert.equal(model.endOperationLabel('archive'), null)
  assert.match(detail, /\{endOp \? <View style=\{styles.factColWide\}>/)
  assert.equal((detail.match(/历史记录未区分具体结束操作/g) || []).length, 1)
  assert.ok(detail.indexOf('历史记录未区分具体结束操作') > detail.indexOf('eventBody'))
  for (const source of [screen, detail]) {
    const header = source.indexOf('<View style={styles.fixedHeader}>')
    assert.ok(header >= 0 && header < source.indexOf('<ScrollView', header))
    assert.ok(source.indexOf('</View>', header) < source.indexOf('<ScrollView', header))
  }
})
