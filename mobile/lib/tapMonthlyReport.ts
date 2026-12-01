import type { TapMonthlyCycle, TapMonthlyReport, TapMonthlyView } from './tapLifecycleApi'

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

export function reportDateTime(value: string, time = true): string {
  return new Intl.DateTimeFormat('zh-CN', {
    ...shanghai, year: 'numeric', month: 'numeric', day: 'numeric',
    ...(time ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const : {}),
  }).format(new Date(value))
}

export function reportDuration(seconds: number): string {
  if (seconds === 0) return '0 分钟'
  if (seconds < 60) return '不足 1 分钟'
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分钟`
  if (seconds < 86400) return `${(seconds / 3600).toFixed(1)} 小时`
  return `${(seconds / 86400).toFixed(1)} 天`
}

export type TapMonthlyFilters = {
  view: TapMonthlyView
  completeness: 'all' | 'complete' | 'incomplete'
  group: string | null
  rawStyle: { value: string | null } | null
  tap: number | null
  byDuration: boolean
}

export const defaultMonthlyFilters: TapMonthlyFilters = {
  view: 'ended', completeness: 'all', group: null, rawStyle: null, tap: null, byDuration: false,
}

export function tapForMonthlyView(cycle: TapMonthlyCycle, view: TapMonthlyView): number | null {
  if (view === 'started') return cycle.start_tap
  if (view === 'ended') return cycle.end_tap
  return cycle.month_end_tap
}

export function monthlyCycles(report: TapMonthlyReport, filters: TapMonthlyFilters): TapMonthlyCycle[] {
  const cycles = new Map(report.cycles.map(cycle => [cycle.session_id, cycle]))
  const matched = report.views[filters.view].flatMap(id => {
    const cycle = cycles.get(id)
    if (!cycle) return []
    if (filters.group != null && cycle.style_group_key !== filters.group) return []
    if (filters.rawStyle && cycle.raw_style !== filters.rawStyle.value) return []
    if (filters.tap != null && tapForMonthlyView(cycle, filters.view) !== filters.tap) return []
    if (filters.view === 'ended' && filters.completeness !== 'all'
        && (cycle.completed_duration_seconds != null) !== (filters.completeness === 'complete')) return []
    return [cycle]
  })
  return filters.byDuration && filters.view === 'ended' ? matched.sort((a, b) =>
    (b.completed_duration_seconds ?? -1) - (a.completed_duration_seconds ?? -1)) : matched
}
