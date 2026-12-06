import type { TapMonthlyCycle, TapMonthlyReport } from './tapLifecycleApi'

const shanghai = { timeZone: 'Asia/Shanghai' } as const
const monthFormatter = new Intl.DateTimeFormat('en-CA', { ...shanghai, year: 'numeric', month: '2-digit' })

export function shanghaiMonth(date: Date): string {
  const parts = monthFormatter.formatToParts(date)
  return parts.find(part => part.type === 'year')!.value + '-' + parts.find(part => part.type === 'month')!.value
}

function offsetMonth(month: string, offset: number): string {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0, 7)
}

export function lastCompletedMonth(now = new Date()): string {
  return offsetMonth(shanghaiMonth(now), -1)
}

export function isCompletedReportMonth(month: string, now = new Date()): boolean {
  return /^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/.test(month) && month <= lastCompletedMonth(now)
}

export const monthlyReportExplanation = [
  '完整在枪周期指一次上枪到结束供应的记录，上枪与结束时间均已记录。按结束日期计入所选月份，跨月周期保留完整时长。同一款酒多次上枪，分别统计。期间移枪或在售换桶延续同一周期。',
  '风格统计和酒款记录仅包含这些完整周期。上枪次数和月底在枪另按所选月份统计。筛选仅改变酒款记录范围与图表高亮，顶部概况、各风格统计值与尺度始终展示全月数据。',
  '「涉及酒款」为完整周期中的去重酒款数；「月底在枪」按在枪周期计数，同款酒可能对应多段。',
  '中位数是将时长从短到长排列后取中间值；记录数为偶数时，取中间两项的平均值。在枪时长不代表销量或售罄速度。',
]

export function availableReportMonths(dataSince: string | null, latest: string): string[] {
  if (!dataSince || !Number.isFinite(Date.parse(dataSince))) return []
  const first = shanghaiMonth(new Date(dataSince))
  const months: string[] = []
  for (let month = latest; month >= first; month = offsetMonth(month, -1)) months.push(month)
  return months
}

export function reportMonthLabel(month: string): string {
  const [year, number] = month.split('-')
  return `${year} 年 ${Number(number)} 月`
}

export function reportDateTime(value: string, precision: 'day' | 'date' | 'minute' | 'second' = 'minute'): string {
  return new Intl.DateTimeFormat('zh-CN', {
    ...shanghai, month: 'numeric', day: 'numeric',
    ...(precision !== 'day' ? { year: 'numeric' } as const : {}),
    ...(precision === 'minute' || precision === 'second' ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const : {}),
    ...(precision === 'second' ? { second: '2-digit' } as const : {}),
  }).format(new Date(value))
}

export function completedMonthlyStats(cycles: TapMonthlyCycle[]) {
  const durations = cycles.flatMap(cycle => cycle.completed_duration_seconds ?? []).sort((a, b) => a - b)
  const count = durations.length
  const middle = Math.floor(count / 2)
  return {
    count,
    median: count === 0 ? null : count % 2 === 1 ? durations[middle] : (durations[middle - 1] + durations[middle]) / 2,
  }
}

export function reportDuration(seconds: number): string {
  if (seconds === 0) return '0 分钟'
  if (seconds < 60) return '不足 1 分钟'
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分钟`
  if (seconds < 86400) return `${(seconds / 3600).toFixed(1)} 小时`
  return `${(seconds / 86400).toFixed(1)} 天`
}

export type CompleteMonthlyCycle = TapMonthlyCycle & {
  started_at: string
  ended_at: string
  completed_duration_seconds: number
}

export function completeMonthlyCycles(report: TapMonthlyReport): CompleteMonthlyCycle[] {
  const byId = new Map(report.cycles.map(cycle => [cycle.session_id, cycle]))
  const start = Date.parse(report.month_start)
  const end = Date.parse(report.month_end)
  return [...new Set(report.views.ended)]
    .map(id => byId.get(id))
    .filter((cycle): cycle is CompleteMonthlyCycle => {
      if (!cycle?.started_at || !cycle.ended_at || cycle.completed_duration_seconds == null) return false
      const finished = Date.parse(cycle.ended_at)
      return finished >= start && finished < end && finished >= Date.parse(cycle.started_at)
        && Number.isFinite(cycle.completed_duration_seconds) && cycle.completed_duration_seconds >= 0
    })
    .sort((a, b) => a.ended_at === b.ended_at ? a.session_id.localeCompare(b.session_id)
      : Date.parse(b.ended_at) - Date.parse(a.ended_at))
}

export function monthlyStyleComparisons(cycles: CompleteMonthlyCycle[]) {
  const groups = new Map<string, CompleteMonthlyCycle[]>()
  for (const cycle of cycles) {
    const existing = groups.get(cycle.style_group_key)
    if (existing) existing.push(cycle)
    else groups.set(cycle.style_group_key, [cycle])
  }
  return [...groups].map(([key, rows]) => {
    const label = rows[0].style_group_label
    const { median } = completedMonthlyStats(rows)
    return {
      key, label: label === '拉格／皮尔森' ? '拉格' : label === '酸啤相关' ? '酸啤' : label,
      count: rows.length, median: median ?? 0,
    }
  }).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, 'zh-CN'))
}

export type MonthlyStyleGroupSummary = ReturnType<typeof monthlyStyleComparisons>[number]
export type MonthlyStyleSort = 'count' | 'duration'
export type MonthlyCycleSort = 'recent' | 'longest' | 'fastest'

export function sortMonthlyStyleGroups(
  groups: MonthlyStyleGroupSummary[],
  sortBy: MonthlyStyleSort,
): MonthlyStyleGroupSummary[] {
  const list = groups.slice()
  if (sortBy === 'duration') {
    return list.sort((a, b) => a.median - b.median || b.count - a.count || a.key.localeCompare(b.key, 'zh-CN'))
  }
  return list.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, 'zh-CN'))
}

export function sortMonthlyCycles(
  cycles: CompleteMonthlyCycle[],
  sortBy: MonthlyCycleSort,
): CompleteMonthlyCycle[] {
  const list = cycles.slice()
  if (sortBy === 'longest') {
    return list.sort((a, b) =>
      b.completed_duration_seconds - a.completed_duration_seconds
      || Date.parse(b.ended_at) - Date.parse(a.ended_at)
      || a.session_id.localeCompare(b.session_id))
  }
  if (sortBy === 'fastest') {
    return list.sort((a, b) =>
      a.completed_duration_seconds - b.completed_duration_seconds
      || Date.parse(b.ended_at) - Date.parse(a.ended_at)
      || a.session_id.localeCompare(b.session_id))
  }
  return list
}

export function cycleDrinkKey(cycle: CompleteMonthlyCycle): string {
  if (cycle.drink_id) return `id:${cycle.drink_id}`
  return `name:${cycle.brewery_name ?? ''}|${cycle.drink_name ?? ''}`
}

export function monthlyDrinkStats(cycles: CompleteMonthlyCycle[]) {
  const keys = new Set<string>()
  for (const cycle of cycles) {
    keys.add(cycleDrinkKey(cycle))
  }
  return { uniqueCount: keys.size }
}

export function cycleTapTrajectory(cycle: CompleteMonthlyCycle): string | null {
  const start = cycle.start_tap
  const end = cycle.end_tap
  if (start != null && end != null) {
    return start === end ? `#${start}` : `#${start} → #${end}`
  }
  const single = end ?? start
  return single != null ? `#${single}` : null
}

export function endOperationLabel(reason: string | null | undefined): string | null {
  switch (reason) {
    case 'sold_out':
      return '标记售罄'
    case 'replace':
    case 'replaced':
      return '换酒'
    case 'clear':
    case 'manual_clear':
      return '清空酒头'
    default:
      return null
  }
}

export function cycleDateRangeText(cycle: Pick<CompleteMonthlyCycle, 'started_at' | 'ended_at'>): string {
  const start = reportDateTime(cycle.started_at, 'date')
  const finish = reportDateTime(cycle.ended_at, 'date')
  const sameYear = start.split('/')[0] === finish.split('/')[0]
  if (sameYear) {
    return `${reportDateTime(cycle.started_at, 'day')} 上枪 → ${reportDateTime(cycle.ended_at, 'day')} 结束`
  }
  return `${start} 上枪 → ${finish} 结束`
}

export function timelineStageDuration(fromAt: string, toAt: string): string | null {
  const start = Date.parse(fromAt)
  const end = Date.parse(toAt)
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null
  return reportDuration((end - start) / 1000)
}

export function splitDurationParts(seconds: number): { value: string; unit: string } {
  if (seconds === 0) return { value: '0', unit: '分钟' }
  if (seconds < 60) return { value: '不足 1', unit: '分钟' }
  if (seconds < 3600) return { value: `${Math.floor(seconds / 60)}`, unit: '分钟' }
  if (seconds < 86400) return { value: (seconds / 3600).toFixed(1), unit: '小时' }
  return { value: (seconds / 86400).toFixed(1), unit: '天' }
}

export function styleChartDurationScale(groups: MonthlyStyleGroupSummary[]): {
  maxSeconds: number
  upperLabel: string
} {
  const peak = groups.reduce((max, group) => Math.max(max, group.median), 0)
  if (peak >= 86400) {
    const days = Math.max(2, Math.ceil(peak / 86400 / 2) * 2)
    return { maxSeconds: days * 86400, upperLabel: `${days} 天` }
  }
  if (peak >= 3600) {
    const hours = Math.max(2, Math.ceil(peak / 3600 / 2) * 2)
    return { maxSeconds: hours * 3600, upperLabel: `${hours} 小时` }
  }
  if (peak >= 60) {
    const mins = Math.max(2, Math.ceil(peak / 60 / 2) * 2)
    return { maxSeconds: mins * 60, upperLabel: `${mins} 分钟` }
  }
  return { maxSeconds: 60, upperLabel: '1 分钟' }
}

export function midCycleOperationsSummary(events: ReadonlyArray<{ action: string }>): string | null {
  let kegCount = 0
  let moveCount = 0
  let swapCount = 0
  for (const event of events) {
    if (event.action === 'keg_change') kegCount += 1
    else if (event.action === 'move') moveCount += 1
    else if (event.action === 'swap') swapCount += 1
  }
  const parts: string[] = []
  if (kegCount > 0) parts.push(`换桶 ${kegCount} 次`)
  if (moveCount > 0) parts.push(`移枪 ${moveCount} 次`)
  if (swapCount > 0) parts.push(`换位 ${swapCount} 次`)
  return parts.length > 0 ? parts.join(' · ') : null
}
