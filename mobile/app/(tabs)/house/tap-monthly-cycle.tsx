import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import {
  getTapMonthlyDetail,
  getTapMonthlyReport,
  type TapMonthlyEvent,
} from '../../../lib/tapLifecycleApi'
import {
  completeMonthlyCycles,
  cycleDateRangeText,
  cycleTapTrajectory,
  endOperationLabel,
  midCycleOperationsSummary,
  reportDateTime,
  reportDuration,
  reportMonthLabel,
  timelineStageDuration,
  type CompleteMonthlyCycle,
} from '../../../lib/tapMonthlyReport'
import { getMonthlyCycleDetailContext } from '../../../lib/tapMonthlyReportStore'
import { BeerArtworkImage } from '../../../components/taplist/BeerArtworkImage'
import { HouseSubheader } from '../../../components/house/HouseSubheader'
import { RADIUS, THEME } from '../../../lib/theme'

const PAGE_PAD = 16
const CARD_PAD = 16
const SECTION_GAP = 24
const HEADING_GAP = 12
const ART_SIZE = 56

const SURFACE_LIFTED = '#131311'
const ART_FRAME_BG = '#181815'

const TIMELINE_ACTION_TITLES: Record<string, string> = {
  assign: '上枪',
  move: '移枪',
  swap: '换位',
  keg_change: '换桶',
  reactivate: '恢复在售',
  sold_out: '结束供应',
  replace: '结束供应',
  replaced: '结束供应',
  clear: '结束供应',
  manual_clear: '结束供应',
  archive: '结束供应',
  archived: '结束供应',
}

function eventTitle(event: TapMonthlyEvent, isLast: boolean): string {
  if (isLast && event.action !== 'assign') return '结束供应'
  return TIMELINE_ACTION_TITLES[event.action] ?? '结束供应'
}

function eventTapLine(event: TapMonthlyEvent): string {
  if (event.from_tap != null && event.to_tap != null && event.from_tap !== event.to_tap) {
    return `枪位 #${event.from_tap} → #${event.to_tap}`
  }
  const tap = event.to_tap ?? event.from_tap
  return tap != null ? `枪位 #${tap}` : ''
}

function shortMonthNum(month: string): string {
  const num = Number(month.split('-')[1])
  return Number.isFinite(num) ? `${num} 月` : reportMonthLabel(month)
}

export default function TapMonthlyCycleDetailScreen() {
  const router = useRouter()
  const ctx = getMonthlyCycleDetailContext()
  const [cycle, setCycle] = useState<CompleteMonthlyCycle | null>(ctx?.cycle ?? null)
  const [events, setEvents] = useState<TapMonthlyEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [changedNotice, setChangedNotice] = useState<string | null>(null)

  const loadDetail = useCallback(async () => {
    if (!ctx) return
    setLoading(true)
    setError(null)
    try {
      const first = await getTapMonthlyDetail(ctx.report, ctx.cycle.session_id, 'ended')
      if (first.ok) {
        setEvents(first.timeline)
        return
      }
      // Report version changed on server: refresh monthly report and re-query detail
      const fresh = await getTapMonthlyReport(ctx.tenantId, ctx.month)
      const freshCycles = completeMonthlyCycles(fresh)
      const updated = freshCycles.find((item) => item.session_id === ctx.cycle.session_id) ?? null
      ctx.onReportRefresh?.(fresh, '月报数据已更新，已同步最新记录。')
      setChangedNotice('月报数据已更新，已同步最新记录。')
      if (!updated) {
        setEvents([])
        setError('该条记录在最新月报中已变更，请返回月报查看最新数据。')
        return
      }
      setCycle(updated)
      const retry = await getTapMonthlyDetail(fresh, updated.session_id, 'ended')
      if (retry.ok) {
        setEvents(retry.timeline)
      } else {
        setError('月报正在更新，请稍后重试。')
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '加载操作记录失败')
    } finally {
      setLoading(false)
    }
  }, [ctx])

  useEffect(() => {
    if (!ctx) return
    void loadDetail()
  }, [ctx, loadDetail])

  const midSummary = useMemo(() => midCycleOperationsSummary(events), [events])
  const showStageStay = events.length > 2

  if (!ctx || !cycle) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.fallbackWrap}>
          <HouseSubheader title="在枪详情" compact />
          <Text style={styles.fallbackText}>未找到对应的在枪记录，请返回月报重新打开。</Text>
          <TouchableOpacity onPress={() => router.back()} style={styles.fallbackBtn}>
            <Text style={styles.fallbackBtnText}>返回月报</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  const brewery = cycle.brewery_name?.trim()
  const rawStyle = cycle.raw_style?.trim()
  const subtitle =
    brewery && rawStyle
      ? `${brewery} · ${rawStyle}`
      : brewery
        ? `${brewery} · 风格未记录`
        : rawStyle || '风格未记录'
  const trajectory = cycleTapTrajectory(cycle)
  const endOp = endOperationLabel(cycle.end_reason)
  const timePrecision = cycle.completed_duration_seconds < 60 ? 'second' : 'minute'
  const shortMonth = shortMonthNum(ctx.month)

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.fixedHeader}>
        <HouseSubheader
          title="在枪详情"
          context={ctx.tenantName ? `${ctx.tenantName} · ${shortMonth}` : shortMonth}
          compact
        />
      </View>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >

        {changedNotice ? (
          <View style={styles.changedNote}>
            <Ionicons name="information-circle-outline" size={16} color={THEME.muted} />
            <Text style={styles.changedText}>{changedNotice}</Text>
          </View>
        ) : null}

        {/* Summary card: subtle lifted surface, no gold border, borderless bottom facts */}
        <View style={styles.heroCard}>
          <View style={styles.identityRow}>
            <View style={styles.artBox}>
              {ctx.imageUrl ? (
                <BeerArtworkImage
                  imageUrl={ctx.imageUrl}
                  resizeMode="contain"
                  style={styles.artImg}
                />
              ) : (
                <Ionicons name="beer-outline" size={24} color={THEME.muted} />
              )}
            </View>
            <View style={styles.identityText}>
              <Text style={styles.drinkName}>{cycle.drink_name || '未命名酒款'}</Text>
              <Text style={styles.drinkSub}>{subtitle}</Text>
              <Text style={styles.styleGroupMeta}>风格归类 · {cycle.style_group_label}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.durationBlock}>
            <Text style={styles.durationLabel}>在枪时长</Text>
            <Text style={styles.durationValue}>
              {reportDuration(cycle.completed_duration_seconds)}
            </Text>
            <Text style={styles.durationRange}>{cycleDateRangeText(cycle)}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.factsRow}>
            <View style={styles.factColNarrow}>
              <Text style={styles.factLabel}>枪位轨迹</Text>
              <Text style={styles.factValue}>{trajectory || '—'}</Text>
            </View>
            {endOp ? <View style={styles.factColWide}>
              <Text style={styles.factLabel}>结束操作</Text>
              <Text style={styles.factValue}>{endOp}</Text>
            </View> : null}
          </View>

          {midSummary ? (
            <View style={styles.midFactRow}>
              <Text style={styles.factLabel}>期间操作</Text>
              <Text style={styles.factValue}>{midSummary}</Text>
            </View>
          ) : null}
        </View>

        {/* Operation Timeline: open directly on page background, 8pt dots, thin faint line */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleGroup}>
              <Text style={styles.sectionTitle}>操作记录</Text>
              {events.length > 0 ? (
                <Text style={styles.sectionCount}>{events.length} 条</Text>
              ) : null}
            </View>
            <Text style={styles.tzNote}>北京时间</Text>
          </View>

          {loading ? (
            <View style={styles.timelineLoading}>
              <ActivityIndicator color={THEME.gold} />
              <Text style={styles.timelineMuted}>正在加载操作记录…</Text>
            </View>
          ) : error ? (
            <View style={styles.timelineError}>
              <Text style={styles.timelineMuted}>{error}</Text>
              <TouchableOpacity onPress={() => void loadDetail()} style={styles.retryBtn}>
                <Text style={styles.retryText}>重试</Text>
              </TouchableOpacity>
            </View>
          ) : events.length === 0 ? (
            <Text style={styles.timelineMuted}>暂无操作记录</Text>
          ) : (
            <View style={styles.timelineList}>
              {events.map((event, index) => {
                const isFirst = index === 0
                const isLast = index === events.length - 1
                const title = eventTitle(event, isLast)
                const tapLine = eventTapLine(event)
                const timeLine = reportDateTime(event.occurred_at, timePrecision)
                const metaLine = tapLine ? `${timeLine} · ${tapLine}` : timeLine
                const nextEvent = !isLast ? events[index + 1] : null
                const stageStay =
                  showStageStay && nextEvent
                    ? timelineStageDuration(event.occurred_at, nextEvent.occurred_at)
                    : null
                const stageTap = event.to_tap ?? event.from_tap
                const endDetail = isLast
                  ? endOperationLabel(event.end_reason) ??
                    endOperationLabel(event.action) ??
                    endOperationLabel(cycle.end_reason)
                  : null
                const showLegacyEndHint = isLast && !endDetail

                return (
                  <View key={event.event_id} style={styles.timelineRow}>
                    <View style={styles.railCol}>
                      <View
                        style={[
                          styles.nodeDot,
                          isFirst || isLast ? styles.nodeDotPrimary : styles.nodeDotMid,
                        ]}
                      />
                      {!isLast ? <View style={styles.railLine} /> : null}
                    </View>
                    <View style={[styles.eventBody, !isLast && styles.eventBodySpaced]}>
                      <Text style={styles.eventTitle}>{title}</Text>
                      <Text style={styles.eventMeta}>{metaLine}</Text>
                      {endDetail ? (
                        <Text style={styles.eventEndNote}>结束操作：{endDetail}</Text>
                      ) : null}
                      {showLegacyEndHint ? (
                        <Text style={styles.eventEndNote}>历史记录未区分具体结束操作</Text>
                      ) : null}
                      {stageStay ? (
                        <Text style={styles.stageStayText}>
                          {stageTap != null
                            ? `在 #${stageTap} 停留 ${stageStay}`
                            : `停留 ${stageStay}`}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                )
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: THEME.background },
  fixedHeader: { paddingHorizontal: PAGE_PAD, paddingTop: 12 },
  scroll: {
    paddingHorizontal: PAGE_PAD,
    paddingTop: 12,
    paddingBottom: 48,
  },

  changedNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 14,
  },
  changedText: {
    flex: 1,
    color: THEME.muted,
    fontSize: 13,
    lineHeight: 19,
  },

  /* Hero Summary Card */
  heroCard: {
    backgroundColor: SURFACE_LIFTED,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: THEME.borderFaint,
    borderRadius: RADIUS.lg,
    padding: CARD_PAD,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  artBox: {
    width: ART_SIZE,
    height: ART_SIZE,
    borderRadius: 10,
    backgroundColor: ART_FRAME_BG,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: THEME.borderFaint,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  artImg: {
    width: ART_SIZE,
    height: ART_SIZE,
  },
  identityText: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  drinkName: {
    color: THEME.text,
    fontSize: 20,
    fontWeight: '600',
    lineHeight: 26,
  },
  drinkSub: {
    color: THEME.textSoft,
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
  },
  styleGroupMeta: {
    color: THEME.muted,
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 18,
  },

  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: THEME.borderFaint,
    marginVertical: 16,
  },

  durationBlock: {
    gap: 5,
  },
  durationLabel: {
    color: THEME.muted,
    fontSize: 13,
    fontWeight: '400',
  },
  durationValue: {
    color: THEME.gold,
    fontSize: 34,
    fontWeight: '600',
    lineHeight: 40,
    fontVariant: ['tabular-nums'],
  },
  durationRange: {
    color: THEME.textSoft,
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },

  /* Borderless facts columns */
  factsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  factColNarrow: {
    flex: 0.85,
    gap: 4,
  },
  factColWide: {
    flex: 1.15,
    gap: 4,
  },
  midFactRow: {
    marginTop: 14,
    gap: 4,
  },
  factLabel: {
    color: THEME.muted,
    fontSize: 13,
    fontWeight: '400',
  },
  factValue: {
    color: THEME.text,
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 21,
    fontVariant: ['tabular-nums'],
  },

  /* Timeline section */
  section: {
    marginTop: SECTION_GAP,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: HEADING_GAP,
  },
  sectionTitleGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  sectionTitle: {
    color: THEME.text,
    fontSize: 18,
    fontWeight: '600',
  },
  sectionCount: {
    color: THEME.muted,
    fontSize: 14,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
  },
  tzNote: {
    color: THEME.muted,
    fontSize: 13,
    fontWeight: '400',
  },
  timelineLoading: {
    paddingVertical: 24,
    alignItems: 'center',
    gap: 10,
  },
  timelineError: {
    paddingVertical: 16,
    gap: 10,
  },
  timelineMuted: {
    color: THEME.muted,
    fontSize: 14,
  },
  retryBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: THEME.goldFill,
  },
  retryText: {
    color: THEME.gold,
    fontSize: 13.5,
    fontWeight: '500',
  },

  timelineList: {
    paddingTop: 4,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 14,
  },
  railCol: {
    width: 12,
    alignItems: 'center',
  },
  nodeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 7,
  },
  nodeDotPrimary: {
    backgroundColor: THEME.gold,
  },
  nodeDotMid: {
    backgroundColor: THEME.muted,
  },
  railLine: {
    flex: 1,
    width: 1,
    backgroundColor: THEME.borderFaint,
    marginTop: 6,
  },
  eventBody: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  eventBodySpaced: {
    paddingBottom: 22,
  },
  eventTitle: {
    color: THEME.text,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
  },
  eventMeta: {
    color: THEME.textSoft,
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  eventEndNote: {
    color: THEME.textSoft,
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
  },
  stageStayText: {
    marginTop: 4,
    color: THEME.muted,
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },

  /* Fallback */
  fallbackWrap: {
    flex: 1,
    paddingHorizontal: PAGE_PAD,
    paddingTop: 12,
  },
  fallbackText: {
    color: THEME.muted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 12,
  },
  fallbackBtn: {
    alignSelf: 'flex-start',
    marginTop: 16,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: THEME.goldFill,
  },
  fallbackBtnText: {
    color: THEME.gold,
    fontSize: 14,
    fontWeight: '500',
  },
})
