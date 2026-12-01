import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { HouseSubheader } from '../../../components/house/HouseSubheader'
import { Screen, SegmentedControl } from '../../../components/ui'
import { useAuth } from '../../../lib/authProvider'
import {
  getTapMonthlyDetail, getTapMonthlyReport, type TapMonthlyCycle, type TapMonthlyEvent,
  type TapMonthlyReport, type TapMonthlyView,
} from '../../../lib/tapLifecycleApi'
import {
  availableReportMonths, defaultMonthlyFilters, lastCompletedMonth, monthlyCycles,
  reportDateTime, reportDuration, reportMonthLabel, shanghaiMonth, tapForMonthlyView,
  type TapMonthlyFilters,
} from '../../../lib/tapMonthlyReport'
import { RADIUS, SPACING, THEME } from '../../../lib/theme'

const views: { key: TapMonthlyView; label: string }[] = [
  { key: 'ended', label: '本月结束' }, { key: 'started', label: '本月开始' },
  { key: 'month_end', label: '月末在枪' },
]
const completeness: { key: TapMonthlyFilters['completeness']; label: string }[] = [
  { key: 'all', label: '全部' }, { key: 'complete', label: '起止完整' }, { key: 'incomplete', label: '起点不完整' },
]
const reasons: Record<string, string> = { replace: '替换', sold_out: '售罄', clear: '清空', archive: '归档' }
const actions: Record<string, string> = {
  assign: '上枪', replace: '替换', sold_out: '售罄', clear: '清空', archive: '归档',
  reactivate: '恢复在售', keg_change: '记录换桶', move: '移枪', swap: '换位', baseline: '首次记录已在枪',
}
const tapLabel = (tap: number | null) => tap == null ? '枪位未记录' : `#${tap}`

function Button({ label, onPress, selected }: { label: string; onPress: () => void; selected?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={selected === undefined ? undefined : { selected }}
    onPress={onPress} style={[styles.button, selected && styles.selected]}>
    <Text style={styles.action}>{label}</Text>
  </Pressable>
}

function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  return <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
    <SafeAreaView style={styles.sheet}>
      <View style={styles.line}><Text style={styles.sectionTitle}>{title}</Text><Button label="关闭" onPress={close} /></View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetContent}>{children}</ScrollView>
    </SafeAreaView>
  </Modal>
}

function CycleRow({ cycle, view, open }: { cycle: TapMonthlyCycle; view: TapMonthlyView; open: () => void }) {
  const elapsed = cycle.status === 'month_end'
  const seconds = elapsed ? cycle.elapsed_at_month_end_seconds : cycle.completed_duration_seconds
  const timestamp = view === 'started' ? cycle.started_at : view === 'ended' ? cycle.ended_at : null
  return <Pressable accessibilityRole="button" onPress={open} style={[styles.line, styles.cycle]}>
    <View style={styles.grow}>
      <Text style={styles.body}>{cycle.drink_name || '未命名酒款'}</Text>
      <Text style={styles.muted}>{tapLabel(tapForMonthlyView(cycle, view))} · {cycle.raw_style || '风格未记录'}</Text>
      {timestamp && <Text style={styles.muted}>{reportDateTime(timestamp)}</Text>}
    </View>
    <View style={styles.right}>
      <Text style={styles.action}>{seconds == null ? '起点不完整' : reportDuration(seconds)}</Text>
      <Text style={styles.muted}>{elapsed ? '截至月底' : reasons[cycle.end_reason ?? ''] ?? '已结束'}</Text>
    </View>
  </Pressable>
}

function EventRow({ event }: { event: TapMonthlyEvent }) {
  const label = actions[event.action] ?? '状态更新'
  const positions = event.from_tap != null && event.to_tap != null && event.from_tap !== event.to_tap
    ? `#${event.from_tap} → #${event.to_tap}` : tapLabel(event.to_tap ?? event.from_tap)
  return <View style={[styles.line, styles.cycle]}>
    <View style={styles.grow}><Text style={styles.body}>{label}</Text><Text style={styles.muted}>{positions}</Text></View>
    <Text style={styles.muted}>{reportDateTime(event.occurred_at)}</Text>
  </View>
}

export default function TapMonthlyReportScreen() {
  const { tenantId, memberships } = useAuth()
  const [month, setMonth] = useState(lastCompletedMonth)
  const membership = memberships.find(item => item.tenant_id === tenantId)
  return <Screen>
    <HouseSubheader title="酒单月报" />
    {tenantId ? <MonthlyReport key={tenantId} tenantId={tenantId} month={month} setMonth={setMonth}
      name={membership?.display_name || membership?.name || '当前门店'} /> : <Text style={styles.muted}>未找到当前门店</Text>}
  </Screen>
}

function MonthlyReport({ tenantId, month, setMonth, name }: {
  tenantId: string; month: string; setMonth: (value: string) => void; name: string
}) {
  const latest = lastCompletedMonth()
  const [report, setReport] = useState<TapMonthlyReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [filters, setFilters] = useState(defaultMonthlyFilters)
  const [showStyles, setShowStyles] = useState(false)
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null)
  const [picker, setPicker] = useState<'month' | 'style' | 'tap' | null>(null)
  const [detail, setDetail] = useState<{ cycle: TapMonthlyCycle; events?: TapMonthlyEvent[]; error?: string } | null>(null)
  const reportRequest = useRef(0)
  const detailRequest = useRef(0)
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const listY = useRef(0)

  const load = useCallback(async () => {
    const request = ++reportRequest.current
    detailRequest.current++
    setLoading(true)
    setError(null)
    try {
      const next = await getTapMonthlyReport(tenantId, month)
      if (request !== reportRequest.current) return
      const months = availableReportMonths(next.data_since, latest)
      if (months.length > 0 && !months.includes(month)) {
        setMonth(months[0])
        return
      }
      setReport(next)
    } catch (cause) {
      if (request === reportRequest.current) setError(cause instanceof Error ? cause.message : '暂时无法读取月报')
    } finally {
      if (request === reportRequest.current) setLoading(false)
    }
  }, [latest, month, setMonth, tenantId])

  useEffect(() => {
    void load()
    return () => { reportRequest.current++; detailRequest.current++ }
  }, [load])

  const visible = report?.month === month ? report : null
  const months = visible ? availableReportMonths(visible.data_since, latest) : []
  const matching = useMemo(() => visible ? monthlyCycles(visible, filters) : [], [visible, filters])
  const allInView = useMemo(() => visible ? monthlyCycles(visible, { ...defaultMonthlyFilters, view: filters.view }) : [], [visible, filters.view])
  const taps = [...new Set(allInView.map(cycle => tapForMonthlyView(cycle, filters.view)))]
    .filter((tap): tap is number => tap != null).sort((a, b) => a - b)
  const filterStyles = [...new Map(allInView.map(cycle => [cycle.style_group_key, cycle.style_group_label]))].sort((a, b) => a[1].localeCompare(b[1], 'zh-CN'))

  function selectMonth(next: string) {
    setPicker(null)
    if (next === month) return
    reportRequest.current++
    detailRequest.current++
    setLoading(true)
    setReport(null)
    setNotice(null)
    setDetail(null)
    setFilters(defaultMonthlyFilters)
    setShowStyles(false)
    setExpandedGroup(null)
    setMonth(next)
    scroll.current?.scrollTo({ y: 0, animated: false })
  }

  function jumpToList(next: Partial<TapMonthlyFilters>) {
    setFilters({ ...defaultMonthlyFilters, ...next })
    requestAnimationFrame(() => scroll.current?.scrollTo({ y: listY.current, animated: true }))
  }

  function closeDetail() {
    detailRequest.current++
    setDetail(null)
  }

  async function openCycle(cycle: TapMonthlyCycle) {
    if (!visible) return
    const request = ++detailRequest.current
    const stillOpen = () => request === detailRequest.current
    setDetail({ cycle })
    setNotice(null)
    try {
      let response = await getTapMonthlyDetail(visible, cycle.session_id, filters.view)
      if (!stillOpen()) return
      if (!response.ok) {
        setNotice('记录已更新')
        const fresh = await getTapMonthlyReport(tenantId, month)
        if (!stillOpen()) return
        setReport(fresh)
        const nextCycle = monthlyCycles(fresh, filters).find(row => row.session_id === cycle.session_id)
        if (!nextCycle) {
          setDetail(null)
          setNotice('记录已更新，这段周期已移出当前列表')
          return
        }
        cycle = nextCycle
        setDetail({ cycle })
        response = await getTapMonthlyDetail(fresh, cycle.session_id, filters.view)
        if (!stillOpen()) return
        if (!response.ok) throw new Error('记录再次更新，请重试')
      }
      setDetail({ cycle, events: response.timeline })
    } catch (cause) {
      if (stillOpen()) setDetail({ cycle, error: cause instanceof Error ? cause.message : '暂时无法读取详情' })
    }
  }

  const summary = visible?.summary
  const metrics: { label: string; value: string; filter: Partial<TapMonthlyFilters> }[] = summary ? [
    { label: '本月开始', value: `${summary.started_count} 段`, filter: { view: 'started' } },
    { label: '本月结束 · 起止完整', value: `${summary.completed_count} 段`, filter: { completeness: 'complete' } },
    { label: '在枪时长中位数', value: summary.median_duration_seconds == null ? '暂无完整周期' : reportDuration(summary.median_duration_seconds),
      filter: { completeness: 'complete', byDuration: true } },
    { label: '月末仍在枪', value: `${summary.month_end_count} 段`, filter: { view: 'month_end' } },
  ] : []
  const styleScale = Math.max(1, ...(visible?.style_groups ?? []).map(group => group.median_duration_seconds ?? 0))
  const stylesToShow = showStyles ? visible?.style_groups ?? [] :
    (visible?.style_groups ?? []).filter(group => group.completed_count > 0).slice(0, 3)
  const groupLabel = filters.group == null ? null : filterStyles.find(([key]) => key === filters.group)?.[1] ?? '所选风格'

  return <>
    <ScrollView ref={scroll} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <Text style={styles.eyebrow}>{name}</Text>
      <View style={styles.line}>
        <Text style={styles.month}>{reportMonthLabel(month)}</Text>
        {months.length > 0 && <Button label="切换月份" onPress={() => setPicker('month')} />}
      </View>
      {loading && <ActivityIndicator color={THEME.gold} style={styles.progress} accessibilityLabel="正在加载月报" />}
      {error && <View style={styles.card}><Text style={styles.body}>{error}</Text><Button label="重试" onPress={() => void load()} /></View>}
      {notice && <Text accessibilityLiveRegion="polite" style={styles.callout}>{notice}</Text>}
      {visible && !loading && months.length === 0 && <View style={styles.card}>
        <Text style={styles.sectionTitle}>暂无可查月报</Text>
        <Text style={styles.muted}>{visible.data_since
          ? `${reportMonthLabel(shanghaiMonth(new Date(visible.data_since)))}结束后可查看首份月报。`
          : '开始记录在枪周期后，可在完整自然月结束后查看月报。'}</Text>
      </View>}
      {visible && summary && months.length > 0 && <>
        <Text style={styles.muted}>{reportDateTime(visible.month_start, false)} – {reportDateTime(new Date(Date.parse(visible.month_end) - 1).toISOString(), false)} · 北京时间</Text>
        {visible.data_since && Date.parse(visible.data_since) > Date.parse(visible.month_start) &&
          <Text style={styles.callout}>本店自 {reportDateTime(visible.data_since, false)} 开始记录，本月覆盖不足整月。</Text>}
        {visible.cycles.length === 0 && <Text style={styles.callout}>该月暂无周期记录</Text>}
        <View style={styles.metrics}>{metrics.map(metric => <Pressable key={metric.label}
          accessibilityRole="button" accessibilityLabel={`${metric.label}，${metric.value}`} style={styles.metric}
          onPress={() => jumpToList(metric.filter)}>
          <Text style={styles.muted}>{metric.label}</Text><Text style={styles.metricValue}>{metric.value}</Text>
        </Pressable>)}</View>
        {summary.cross_month_count > 0 && <Text style={styles.muted}>完整结束周期中，{summary.cross_month_count} 段在本月之前开始。</Text>}
        {summary.incomplete_count > 0 && <Button label={`另有 ${summary.incomplete_count} 段本月结束，起点不完整 ›`}
          onPress={() => jumpToList({ completeness: 'incomplete' })} />}
        <View style={styles.line}>
          <Text style={styles.sectionTitle}>风格轮转</Text>
          {visible.style_groups.length > 0 && <Button label={showStyles ? '收起风格' : '全部风格 ›'}
            onPress={() => setShowStyles(!showStyles)} />}
        </View>
        {stylesToShow.length === 0 && <Text style={styles.muted}>{visible.style_groups.length > 0
          ? '暂无完整时长，可在全部风格查看记录。' : '本月暂无结束周期'}</Text>}
        {stylesToShow.map(group => <View key={group.style_group_key} style={styles.card}>
          <Pressable accessibilityRole="button" onPress={() => jumpToList({ group: group.style_group_key })}>
            <View style={styles.line}>
              <Text style={[styles.body, styles.grow]}>{group.style_group_label}</Text>
              <Text style={styles.action}>{group.median_duration_seconds == null ? '暂无完整时长' : reportDuration(group.median_duration_seconds)} ›</Text>
            </View>
            <Text style={styles.muted}>{group.completed_count} 段完整{group.incomplete_count > 0 ? ` · ${group.incomplete_count} 段起点不明` : ''}</Text>
            {group.median_duration_seconds != null && <View style={styles.track}>
              <View style={[styles.bar, { width: `${100 * group.median_duration_seconds / styleScale}%` }]} />
            </View>}
          </Pressable>
          {showStyles && <Button label={expandedGroup === group.style_group_key ? '收起原始风格' : '查看原始风格'}
            onPress={() => setExpandedGroup(expandedGroup === group.style_group_key ? null : group.style_group_key)} />}
          {showStyles && expandedGroup === group.style_group_key && group.raw_styles.map(raw =>
            <Pressable accessibilityRole="button" key={raw.raw_style ?? ''} style={[styles.line, styles.cycle]}
              onPress={() => jumpToList({ group: group.style_group_key, rawStyle: { value: raw.raw_style } })}>
              <Text style={[styles.body, styles.grow]}>{raw.raw_style ?? '风格未记录'}</Text>
              <Text style={styles.muted}>{raw.completed_count} 段完整{raw.incomplete_count ? ` · ${raw.incomplete_count} 段不明` : ''}
                {raw.median_duration_seconds == null ? '' : ` · ${reportDuration(raw.median_duration_seconds)}`}</Text>
            </Pressable>)}
        </View>)}
        <View onLayout={event => { listY.current = event.nativeEvent.layout.y }}>
          <Text style={styles.sectionTitle}>周期明细</Text>
          <SegmentedControl segments={views} value={filters.view} onChange={view => setFilters({ ...defaultMonthlyFilters, view })} />
          {filters.view === 'ended' && <SegmentedControl segments={completeness} value={filters.completeness}
            onChange={value => setFilters({ ...filters, completeness: value })} />}
          <View style={styles.wrap}>
            <Button label={`风格 · ${filters.rawStyle ? filters.rawStyle.value ?? '风格未记录' : groupLabel ?? '全部'}`}
              onPress={() => setPicker('style')} />
            <Button label={`枪位 · ${filters.tap == null ? '全部' : tapLabel(filters.tap)}`} onPress={() => setPicker('tap')} />
            {filters.view === 'ended' && <Button label={filters.byDuration ? '按时长' : '按结束时间'}
              selected={filters.byDuration} onPress={() => setFilters({ ...filters, byDuration: !filters.byDuration })} />}
            <Button label="清除筛选" onPress={() => setFilters({ ...defaultMonthlyFilters, view: filters.view })} />
          </View>
          <Text style={styles.muted}>{matching.length} 段</Text>
          {matching.length === 0 ? <Text style={styles.callout}>{allInView.length ? '当前筛选暂无周期' : '当前视图暂无周期'}</Text> :
            <View style={styles.card}>{matching.map(cycle =>
              <CycleRow key={cycle.session_id} cycle={cycle} view={filters.view} open={() => void openCycle(cycle)} />)}</View>}
        </View>
        <Text style={styles.muted}>更新于 {reportDateTime(visible.read_at)} · 历史数据随记录修正更新</Text>
      </>}
    </ScrollView>
    {picker && <Sheet title={picker === 'month' ? '切换月份' : picker === 'style' ? '按风格筛选' : '按枪位筛选'} close={() => setPicker(null)}>
      {picker === 'month' && months.map(item => <Button key={item} label={reportMonthLabel(item)}
        selected={item === month} onPress={() => selectMonth(item)} />)}
      {picker === 'style' && <>
        <Button label="全部风格" onPress={() => { setFilters({ ...filters, group: null, rawStyle: null }); setPicker(null) }} />
        {filterStyles.map(([key, label]) => <Button key={key} label={label} selected={key === filters.group}
          onPress={() => { setFilters({ ...filters, group: key, rawStyle: null }); setPicker(null) }} />)}
      </>}
      {picker === 'tap' && <>
        <Button label="全部枪位" onPress={() => { setFilters({ ...filters, tap: null }); setPicker(null) }} />
        {taps.map(tap => <Button key={tap} label={tapLabel(tap)} selected={tap === filters.tap}
          onPress={() => { setFilters({ ...filters, tap }); setPicker(null) }} />)}
      </>}
    </Sheet>}
    {detail && <Sheet title="周期详情" close={closeDetail}>
      <Text style={styles.sectionTitle}>{detail.cycle.drink_name || '未命名酒款'}</Text>
      <Text style={styles.muted}>{detail.cycle.raw_style ?? '风格未记录'} · {tapLabel(tapForMonthlyView(detail.cycle, filters.view))}</Text>
      <Text style={styles.body}>上枪 · {detail.cycle.started_at ? reportDateTime(detail.cycle.started_at) : '起点不完整'}</Text>
      {detail.cycle.ended_at ? <Text style={styles.body}>结束 · {reportDateTime(detail.cycle.ended_at)} · {reasons[detail.cycle.end_reason ?? ''] ?? '已结束'}</Text> :
        <Text style={styles.body}>月末仍在枪{detail.cycle.elapsed_at_month_end_seconds == null ? '' :
          ` · 截至月底 ${reportDuration(detail.cycle.elapsed_at_month_end_seconds)}`}</Text>}
      {detail.cycle.completed_duration_seconds != null &&
        <Text style={styles.action}>完整在枪时长 · {reportDuration(detail.cycle.completed_duration_seconds)}</Text>}
      {notice && <Text accessibilityLiveRegion="polite" style={styles.callout}>{notice}</Text>}
      {detail.error ? <View style={styles.card}><Text style={styles.body}>{detail.error}</Text>
        <Button label="重试" onPress={() => void openCycle(detail.cycle)} /></View> :
        detail.events ? detail.events.map(event => <EventRow key={event.event_id} event={event} />) :
          <ActivityIndicator color={THEME.gold} accessibilityLabel="正在加载周期详情" />}
    </Sheet>}
  </>
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: SPACING.xxl, gap: SPACING.sm },
  sheet: { flex: 1, backgroundColor: THEME.background, paddingHorizontal: SPACING.lg },
  sheetContent: { paddingBottom: SPACING.xxl, gap: SPACING.sm },
  eyebrow: { fontSize: 13, color: THEME.gold, fontWeight: '700' },
  month: { color: THEME.text, fontSize: 23, fontWeight: '700' },
  progress: { margin: SPACING.lg },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs, marginVertical: SPACING.sm },
  grow: { flex: 1 },
  right: { alignItems: 'flex-end' },
  sectionTitle: { color: THEME.text, fontSize: 17, fontWeight: '700', marginVertical: SPACING.sm },
  action: { color: THEME.gold, fontSize: 13, fontWeight: '600' },
  muted: { color: THEME.muted, fontSize: 12, lineHeight: 18 },
  body: { color: THEME.text, fontWeight: '600', lineHeight: 20 },
  button: { borderRadius: RADIUS.sm, borderWidth: 1, borderColor: THEME.borderFaint,
    paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, alignSelf: 'flex-start', minHeight: 38, justifyContent: 'center' },
  selected: { backgroundColor: THEME.goldFill, borderColor: THEME.goldBorder },
  card: { padding: SPACING.md, borderRadius: RADIUS.md, backgroundColor: THEME.card, borderColor: THEME.borderFaint, borderWidth: 1 },
  callout: { color: THEME.textSoft, backgroundColor: THEME.goldFill, padding: SPACING.md, fontSize: 13, borderRadius: RADIUS.sm },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: SPACING.sm },
  metric: { width: '48.5%', padding: SPACING.md, borderRadius: RADIUS.md, backgroundColor: THEME.card,
    borderWidth: 1, borderColor: THEME.borderFaint, minHeight: 72 },
  metricValue: { color: THEME.text, fontSize: 21, fontWeight: '800', marginTop: SPACING.xs },
  track: { marginVertical: SPACING.sm, height: 3, backgroundColor: THEME.borderFaint, borderRadius: 2 },
  bar: { height: 3, borderRadius: 2, backgroundColor: THEME.gold },
  cycle: { paddingVertical: SPACING.sm, borderBottomColor: THEME.borderFaint, borderBottomWidth: 1 },
})
