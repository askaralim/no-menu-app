export const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

export type Slot = { start: string; end: string; next: boolean }
export type Week = Slot[][]
export type PeriodRow = {
  iso_day_of_week: number
  opens_at: string
  closes_at: string
  closes_next_day: boolean
}

export const evening = (): Slot => ({ start: '17:00:00', end: '02:00:00', next: true })
export function readWeek(rows: PeriodRow[]): Week {
  const week: Week = weekdays.map(() => [])
  for (const row of rows) {
    const { opens_at: start, closes_at: end, closes_next_day: next } = row
    // Historical 24/7 schedules use one overnight midnight row for the whole week.
    if (next && start === '00:00:00' && end === '00:00:00') {
      return weekdays.map(() => [{ start, end: '24:00:00', next: false }])
    }
    week[row.iso_day_of_week - 1].push({ start, end, next })
  }
  return week
}

export function clockLabel(time: string) {
  return time.startsWith('24:00') ? '00:00' : time.slice(0, 5)
}

function seconds(time: string) {
  const [hour, minute, second] = time.split(':').map(Number)
  return hour * 3600 + minute * 60 + (second || 0)
}

export function changeTime(slot: Slot, field: 'start' | 'end', value: string): Slot {
  if (clockLabel(slot[field]) === value) return slot
  const start = field === 'start' ? value + ':00' : slot.start
  let end = field === 'end' ? value + ':00' : slot.end
  if (end === '00:00:00') end = '24:00:00'
  return { start, end, next: seconds(end) <= seconds(start) }
}

export function periodRows(week: Week): PeriodRow[] {
  const ranges: { day: number; start: number; end: number }[] = []
  const rows: PeriodRow[] = []
  week.forEach((slots, day) => {
    for (const slot of slots) {
      const start = day * 86400 + seconds(slot.start)
      const end = day * 86400 + seconds(slot.end) + (slot.next ? 86400 : 0)
      const overlap = ranges.find(other => [-604800, 0, 604800].some(offset =>
        start < other.end + offset && end > other.start + offset))
      if (overlap) throw new Error(`${weekdays[day]}与${weekdays[overlap.day]}的营业时段重叠`)
      ranges.push({ day, start, end })
      rows.push({ iso_day_of_week: day + 1, opens_at: slot.start, closes_at: slot.end, closes_next_day: slot.next })
    }
  })
  return rows.sort((a, b) => a.iso_day_of_week - b.iso_day_of_week || a.opens_at.localeCompare(b.opens_at))
}
