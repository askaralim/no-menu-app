import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useAuth } from '../../../lib/authProvider'
import {
  getTapMonthlyReport,
  type TapMonthlyReport,
} from '../../../lib/tapLifecycleApi'
import {
  availableReportMonths,
  completeMonthlyCycles,
  completedMonthlyStats,
  cycleDateRangeText,
  cycleTapTrajectory,
  endOperationLabel,
  isCompletedReportMonth,
  lastCompletedMonth,
  monthlyReportExplanation,
  monthlyDrinkStats,
  monthlyStyleComparisons,
  reportDuration,
  reportDateTime,
  reportMonthLabel,
  shanghaiMonth,
  sortMonthlyCycles,
  sortMonthlyStyleGroups,
  splitDurationParts,
  styleChartDurationScale,
  type CompleteMonthlyCycle,
  type MonthlyCycleSort,
  type MonthlyStyleGroupSummary,
  type MonthlyStyleSort,
} from '../../../lib/tapMonthlyReport'
import { setMonthlyCycleDetailContext } from '../../../lib/tapMonthlyReportStore'
import { BeerArtworkImage } from '../../../components/taplist/BeerArtworkImage'
import { HouseSubheader } from '../../../components/house/HouseSubheader'
import { RADIUS, THEME } from '../../../lib/theme'

const PAGE_PAD = 16
const CARD_PAD = 16
const SECTION_GAP = 24
const HEADING_GAP = 12
const LINE_GAP = 5
const ART_SIZE = 48
const ART_GAP = 12

const SURFACE_LIFTED = '#131311'
const ART_FRAME_BG = '#181815'

const REPORT_EXPLANATION_PARAGRAPHS = monthlyReportExplanation

function shortMonthNum(month: string): string {
  const num = Number(month.split('-')[1])
  return Number.isFinite(num) ? `${num} 月` : reportMonthLabel(month)
}

function monthShortDay(iso: string | null | undefined): string {
  if (!iso) return ''
  return reportDateTime(iso, 'day')
}

function cycleSubtitle(cycle: CompleteMonthlyCycle): string {
  const brewery = cycle.brewery_name?.trim()
  const rawStyle = cycle.raw_style?.trim()
  if (brewery && rawStyle) return `${brewery} · ${rawStyle}`
  if (brewery) return `${brewery} · 风格未记录`
  if (rawStyle) return rawStyle
  return '风格未记录'
}

export default function TapMonthlyReportScreen() {
  const router = useRouter()
  const { tenantId, memberships } = useAuth()
  const tenantName = useMemo(() => {
    const active = memberships.find((m) => m.tenant_id === tenantId)
    return active?.display_name || active?.name || ''
  }, [memberships, tenantId])
  const latestMonth = lastCompletedMonth()
  const defaultMonth = useMemo(() => lastCompletedMonth(), [])
  const [selectedMonth, setSelectedMonth] = useState(defaultMonth)
  const [report, setReport] = useState<TapMonthlyReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [syncNotice, setSyncNotice] = useState<string | null>(null)

  const [styleSort, setStyleSort] = useState<MonthlyStyleSort>('count')
  const [selectedStyleKey, setSelectedStyleKey] = useState<string | null>(null)
  const [cycleSort, setCycleSort] = useState<MonthlyCycleSort>('recent')
  const [monthPickerOpen, setMonthPickerOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null)
  const recordsSectionYRef = useRef<number>(0)
  const requestIdRef = useRef(0)

  const loadReport = useCallback(
    async (month: string, opts?: { refresh?: boolean; silent?: boolean }) => {
      if (!tenantId) return
      if (!isCompletedReportMonth(month)) {
        setSelectedMonth(lastCompletedMonth())
        return
      }
      const reqId = ++requestIdRef.current
      if (opts?.refresh) setRefreshing(true)
      else if (!opts?.silent) setLoading(true)
      setError(null)
      try {
        const nextReport = await getTapMonthlyReport(tenantId, month)
        if (reqId !== requestIdRef.current) return
        setReport(nextReport)
        setSyncNotice(null)
      } catch (e: unknown) {
        if (reqId !== requestIdRef.current) return
        setError(e instanceof Error ? e.message : '加载月报失败，请稍后重试')
      } finally {
        if (reqId === requestIdRef.current) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    [tenantId],
  )

  useEffect(() => {
    setReport(null)
    setError(null)
    setLoading(Boolean(tenantId))
    setRefreshing(false)
    setSelectedStyleKey(null)
    setSyncNotice(null)
    void loadReport(selectedMonth)
    return () => {
      requestIdRef.current += 1
      setMonthlyCycleDetailContext(null)
    }
  }, [loadReport, selectedMonth, tenantId])

  const months = useMemo(() => {
    const list = availableReportMonths(report?.data_since ?? null, latestMonth)
    return list.length > 0 ? list : [selectedMonth]
  }, [report?.data_since, latestMonth, selectedMonth])

  const monthIndex = months.indexOf(selectedMonth)
  const canGoPrev = monthIndex >= 0 && monthIndex < months.length - 1
  const canGoNext = monthIndex > 0

  const goPrevMonth = () => {
    if (!canGoPrev) return
    setSelectedMonth(months[monthIndex + 1])
  }
  const goNextMonth = () => {
    if (!canGoNext) return
    setSelectedMonth(months[monthIndex - 1])
  }

  const completed = useMemo(
    () => (report ? completeMonthlyCycles(report) : []),
    [report],
  )
  const completedStats = useMemo(
    () => completedMonthlyStats(completed),
    [completed],
  )
  const drinkStats = useMemo(() => monthlyDrinkStats(completed), [completed])
  const rawGroups = useMemo(
    () => monthlyStyleComparisons(completed),
    [completed],
  )
  const sortedGroups = useMemo(
    () => sortMonthlyStyleGroups(rawGroups, styleSort),
    [rawGroups, styleSort],
  )
  const chartScale = useMemo(() => styleChartDurationScale(sortedGroups), [sortedGroups])

  const activeGroup: MonthlyStyleGroupSummary | null = useMemo(
    () => (selectedStyleKey ? rawGroups.find((g) => g.key === selectedStyleKey) ?? null : null),
    [rawGroups, selectedStyleKey],
  )

  useEffect(() => {
    if (selectedStyleKey && !rawGroups.some((g) => g.key === selectedStyleKey)) {
      setSelectedStyleKey(null)
    }
  }, [rawGroups, selectedStyleKey])

  const filteredRows = useMemo(() => {
    const base = selectedStyleKey
      ? completed.filter((row) => row.style_group_key === selectedStyleKey)
      : completed
    return sortMonthlyCycles(base, cycleSort)
  }, [completed, selectedStyleKey, cycleSort])

  const isPartialMonth = Boolean(
    report?.data_since &&
      report?.month_start &&
      Date.parse(report.data_since) > Date.parse(report.month_start),
  )

  const handleSelectStyleFromChart = (key: string) => {
    const nextKey = selectedStyleKey === key ? null : key
    setSelectedStyleKey(nextKey)
    if (nextKey && recordsSectionYRef.current > 0) {
      setTimeout(() => {
        scrollRef.current?.scrollTo({
          y: Math.max(0, recordsSectionYRef.current - 12),
          animated: true,
        })
      }, 60)
    }
  }

  const handleOpenCycle = (cycle: CompleteMonthlyCycle) => {
    if (!tenantId || !report) return
    const requestId = requestIdRef.current
    setMonthlyCycleDetailContext({
      tenantId,
      tenantName,
      month: selectedMonth,
      report,
      cycle,
      imageUrl: cycle.drink_id ? report.drink_images?.[cycle.drink_id] : undefined,
      onReportRefresh: (fresh, notice) => {
        if (requestId !== requestIdRef.current) return
        setReport(fresh)
        setSyncNotice(notice)
      },
    })
    router.push('/(tabs)/house/tap-monthly-cycle')
  }

  const shortMonth = shortMonthNum(selectedMonth)
  const storeMedian = completedStats.median
  const medianParts = storeMedian !== null ? splitDurationParts(storeMedian) : null
  const isCompactMedian = Boolean(
    medianParts && (medianParts.value.length >= 4 || (storeMedian !== null && storeMedian > 0 && storeMedian < 60)),
  )

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.fixedHeader}>
        <HouseSubheader title="酒单月报" context={tenantName || undefined} compact />
      </View>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadReport(selectedMonth, { refresh: true })}
            tintColor={THEME.gold}
          />
        }
      >
        {/* Month switcher: quiet borderless bar, 44pt hit targets, 20pt semibold center */}
        <View style={styles.monthBar}>
          <TouchableOpacity
            onPress={goPrevMonth}
            disabled={!canGoPrev}
            style={[styles.monthArrow, !canGoPrev && styles.monthArrowDisabled]}
            accessibilityRole="button"
            accessibilityLabel="上一个月"
          >
            <Ionicons
              name="chevron-back"
              size={18}
              color={canGoPrev ? THEME.textSoft : THEME.muted}
            />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setMonthPickerOpen(true)}
            style={styles.monthCenter}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="选择月份"
          >
            <Text style={styles.monthText}>{reportMonthLabel(selectedMonth)}</Text>
            <Ionicons name="chevron-down" size={16} color={THEME.gold} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={goNextMonth}
            disabled={!canGoNext}
            style={[styles.monthArrow, !canGoNext && styles.monthArrowDisabled]}
            accessibilityRole="button"
            accessibilityLabel="下一个月"
          >
            <Ionicons
              name="chevron-forward"
              size={18}
              color={canGoNext ? THEME.textSoft : THEME.muted}
            />
          </TouchableOpacity>
        </View>

        {loading && !report ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={THEME.gold} />
            <Text style={styles.loadingText}>正在加载 {reportMonthLabel(selectedMonth)} 月报…</Text>
          </View>
        ) : error ? (
          <View style={styles.stateBlock}>
            <Text style={styles.stateTitle}>暂时无法加载月报</Text>
            <Text style={styles.stateDesc}>{error}</Text>
            <TouchableOpacity
              onPress={() => void loadReport(selectedMonth)}
              style={styles.retryBtn}
              activeOpacity={0.8}
            >
              <Text style={styles.retryBtnText}>重试</Text>
            </TouchableOpacity>
          </View>
        ) : report ? (
          <>
            {syncNotice ? (
              <View style={styles.partialNote}>
                <Ionicons name="information-circle-outline" size={16} color={THEME.muted} />
                <Text style={styles.partialText}>{syncNotice}</Text>
              </View>
            ) : null}

            {isPartialMonth ? (
              <View style={styles.partialNote}>
                <Ionicons name="information-circle-outline" size={16} color={THEME.muted} />
                <Text style={styles.partialText}>
                  本门店从 {monthShortDay(report.data_since)} 起记录完整酒头流水，当月为部分数据。
                </Text>
              </View>
            ) : null}

            {/* Summary surface: subtle lifted bg, no gold border, borderless bottom 3 columns */}
            <View style={styles.heroCard}>
              <View style={styles.heroHead}>
                <View style={styles.heroHeadLeft}>
                  <Text style={styles.heroEyebrow}>{shortMonth}概况</Text>
                  <Text style={styles.heroScope}>统计 {shortMonth}结束的完整在枪周期</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setInfoOpen(true)}
                  style={styles.infoLink}
                  hitSlop={10}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="统计说明"
                >
                  <Text style={styles.infoLinkText}>统计说明</Text>
                  <Ionicons name="information-circle-outline" size={15} color={THEME.muted} />
                </TouchableOpacity>
              </View>

              <View style={styles.heroMainRow}>
                <View style={styles.heroMainCol}>
                  <Text style={styles.heroMetricLabel}>完整在枪周期</Text>
                  <View style={styles.heroNumRow}>
                    <Text style={styles.heroMainNum}>{completedStats.count}</Text>
                    <Text style={styles.heroMainUnit}>次</Text>
                  </View>
                </View>
                <View style={styles.heroMainCol}>
                  <Text style={styles.heroMetricLabel}>在枪时长中位数</Text>
                  <View style={styles.heroNumRow}>
                    {medianParts ? (
                      <>
                        <Text
                          style={[
                            styles.heroMainNum,
                            styles.heroMainNumGold,
                            isCompactMedian && styles.heroMainNumCompact,
                          ]}
                        >
                          {medianParts.value}
                        </Text>
                        <Text style={[styles.heroMainUnit, styles.heroMainUnitGold]}>
                          {medianParts.unit}
                        </Text>
                      </>
                    ) : (
                      <Text style={styles.heroMainNum}>—</Text>
                    )}
                  </View>
                </View>
              </View>

              <View style={styles.heroDivider} />

              <View style={styles.heroSubRow}>
                <View style={styles.heroSubCol}>
                  <Text style={styles.heroSubLabel}>涉及酒款</Text>
                  <View style={styles.heroSubNumRow}>
                    <Text style={styles.heroSubNum}>{drinkStats.uniqueCount}</Text>
                    <Text style={styles.heroSubUnit}>款</Text>
                  </View>
                </View>
                <View style={styles.heroSubCol}>
                  <Text style={styles.heroSubLabel}>{shortMonth}上枪</Text>
                  <View style={styles.heroSubNumRow}>
                    <Text style={styles.heroSubNum}>{report.summary.started_count}</Text>
                    <Text style={styles.heroSubUnit}>次</Text>
                  </View>
                </View>
                <View style={styles.heroSubCol}>
                  <Text style={styles.heroSubLabel}>{shortMonth}底在枪</Text>
                  <View style={styles.heroSubNumRow}>
                    <Text style={styles.heroSubNum}>{report.summary.month_end_count}</Text>
                    <Text style={styles.heroSubUnit}>段</Text>
                  </View>
                </View>
              </View>
            </View>

            {completed.length === 0 ? (
              <View style={styles.stateBlock}>
                <Text style={styles.stateTitle}>{shortMonth}暂无完整在枪周期</Text>
                <Text style={styles.stateDesc}>
                  当月共有 {report.summary.started_count} 次上枪操作，月底仍有{' '}
                  {report.summary.month_end_count} 段在枪；这些酒款结束供应后会计入结束当月。
                </Text>
              </View>
            ) : (
              <>
                {/* Style statistics use a shared duration scale for all bars. */}
                <View style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <View style={styles.sectionTitleGroup}>
                      <Text style={styles.sectionTitle}>风格统计</Text>
                      <Text style={styles.sectionCount}>{sortedGroups.length} 类</Text>
                    </View>
                    <View style={styles.segmentedControl}>
                      <TouchableOpacity
                        onPress={() => setStyleSort('count')}
                        style={[
                          styles.segmentItem,
                          styleSort === 'count' && styles.segmentItemActive,
                        ]}
                        activeOpacity={0.75}
                      >
                        <Text
                          style={[
                            styles.segmentText,
                            styleSort === 'count' && styles.segmentTextActive,
                          ]}
                        >
                          按次数
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setStyleSort('duration')}
                        style={[
                          styles.segmentItem,
                          styleSort === 'duration' && styles.segmentItemActive,
                        ]}
                        activeOpacity={0.75}
                      >
                        <Text
                          style={[
                            styles.segmentText,
                            styleSort === 'duration' && styles.segmentTextActive,
                          ]}
                        >
                          按时长
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.chartLabels}>
                    <Text style={styles.chartLabel}>风格 · 次数</Text>
                    <Text style={styles.chartLabel}>在枪时长中位数</Text>
                  </View>

                  <View style={styles.chartList}>
                    {sortedGroups.map((group, index) => {
                      const isSelected = selectedStyleKey === group.key
                      const barPct = Math.max(
                        2,
                        Math.min(100, (group.median / chartScale.maxSeconds) * 100),
                      )
                      const sharePct = Math.round((group.count / completed.length) * 100)
                      const metaLabel =
                        group.count <= 1 ? '仅 1 次' : `${group.count} 次 · ${sharePct}%`
                      return (
                        <TouchableOpacity
                          key={group.key}
                          onPress={() => handleSelectStyleFromChart(group.key)}
                          activeOpacity={0.75}
                          style={[
                            styles.chartRow,
                            index > 0 && styles.chartRowBorder,
                            isSelected && styles.chartRowSelected,
                          ]}
                        >
                          {isSelected ? <View style={styles.chartRowAccent} /> : null}
                          <View style={styles.chartRowTop}>
                            <View style={styles.chartLabelWrap}>
                              <Text
                                style={[
                                  styles.chartStyleName,
                                  isSelected && styles.chartStyleNameSelected,
                                ]}
                              >
                                {group.label}
                              </Text>
                              <Text style={styles.chartMeta}>{metaLabel}</Text>
                            </View>
                            <Text style={styles.chartDuration}>{reportDuration(group.median)}</Text>
                          </View>
                          <View style={styles.chartBarWrap}>
                            <View style={[styles.chartBarFill, { width: `${barPct}%` }]} />
                          </View>
                        </TouchableOpacity>
                      )
                    })}
                  </View>
                </View>

                {/* Records section: open list with indented hairlines */}
                <View
                  style={styles.section}
                  onLayout={(e) => {
                    recordsSectionYRef.current = e.nativeEvent.layout.y
                  }}
                >
                  <View style={styles.sectionHeader}>
                    <View style={styles.sectionTitleGroup}>
                      <Text style={styles.sectionTitle}>
                        {activeGroup ? activeGroup.label : '酒款记录'}
                      </Text>
                      <Text style={styles.sectionCount}>
                        {activeGroup
                          ? `· ${filteredRows.length} 条记录`
                          : `${filteredRows.length} 条`}
                      </Text>
                    </View>
                  </View>

                  {/* Full-bleed horizontal chip rail so next item naturally peeks */}
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.chipScroll}
                    contentContainerStyle={styles.chipRail}
                  >
                    <TouchableOpacity
                      onPress={() => setSelectedStyleKey(null)}
                      style={styles.chipTouch}
                      activeOpacity={0.75}
                    >
                      <View style={[styles.chip, !selectedStyleKey && styles.chipActive]}>
                        <Text
                          style={[styles.chipText, !selectedStyleKey && styles.chipTextActive]}
                        >
                          全部风格
                        </Text>
                      </View>
                    </TouchableOpacity>
                    {sortedGroups.map((group) => {
                      const active = selectedStyleKey === group.key
                      return (
                        <TouchableOpacity
                          key={group.key}
                          onPress={() => setSelectedStyleKey(active ? null : group.key)}
                          style={styles.chipTouch}
                          activeOpacity={0.75}
                        >
                          <View style={[styles.chip, active && styles.chipActive]}>
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {group.label} {group.count}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      )
                    })}
                  </ScrollView>

                  {/* Unified sort segmented control */}
                  <View style={styles.sortSegmented}>
                    {(
                      [
                        { key: 'recent', label: '最近结束' },
                        { key: 'longest', label: '时长从长到短' },
                        { key: 'fastest', label: '时长从短到长' },
                      ] as const
                    ).map((opt) => {
                      const active = cycleSort === opt.key
                      return (
                        <TouchableOpacity
                          key={opt.key}
                          onPress={() => setCycleSort(opt.key)}
                          style={[styles.sortOption, active && styles.sortOptionActive]}
                          activeOpacity={0.75}
                        >
                          <Text
                            style={[styles.sortOptionText, active && styles.sortOptionTextActive]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      )
                    })}
                  </View>

                  {/* Drink list rows: 48x48 uniform artwork, 16pt name + 17pt duration baseline, 14pt brewery/style & date */}
                  <View style={styles.listWrap}>
                    {filteredRows.map((cycle, index) => {
                      const imageUrl = cycle.drink_id
                        ? report.drink_images?.[cycle.drink_id]
                        : undefined
                      const trajectory = cycleTapTrajectory(cycle)
                      const endOp = endOperationLabel(cycle.end_reason)
                      const auxParts = [trajectory, endOp].filter(Boolean)
                      return (
                        <View key={cycle.session_id}>
                          {index > 0 ? <View style={styles.rowDivider} /> : null}
                          <TouchableOpacity
                            onPress={() => handleOpenCycle(cycle)}
                            activeOpacity={0.72}
                            style={styles.drinkRow}
                          >
                            <View style={styles.rowArtBox}>
                              {imageUrl ? (
                                <BeerArtworkImage
                                  imageUrl={imageUrl}
                                  resizeMode="contain"
                                  style={styles.rowArtImg}
                                />
                              ) : (
                                <Ionicons name="beer-outline" size={20} color={THEME.muted} />
                              )}
                            </View>
                            <View style={styles.rowBody}>
                              <View style={styles.rowTopLine}>
                                <Text style={styles.rowName}>{cycle.drink_name || '未命名酒款'}</Text>
                                <Text style={styles.rowDuration}>
                                  {reportDuration(cycle.completed_duration_seconds)}
                                </Text>
                              </View>
                              <Text style={styles.rowSub}>{cycleSubtitle(cycle)}</Text>
                              <Text style={styles.rowDate}>{cycleDateRangeText(cycle)}</Text>
                              {auxParts.length > 0 ? (
                                <Text style={styles.rowAux}>{auxParts.join(' · ')}</Text>
                              ) : null}
                            </View>
                          </TouchableOpacity>
                        </View>
                      )
                    })}
                  </View>
                </View>
              </>
            )}
          </>
        ) : null}
      </ScrollView>

      {/* Month Picker Sheet */}
      <Modal
        visible={monthPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMonthPickerOpen(false)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setMonthPickerOpen(false)}>
          <Pressable style={styles.sheetBox} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>选择月份</Text>
              <TouchableOpacity onPress={() => setMonthPickerOpen(false)} hitSlop={12}>
                <Ionicons name="close" size={20} color={THEME.muted} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.sheetScroll} showsVerticalScrollIndicator={false}>
              {months.map((m) => {
                const active = m === selectedMonth
                const isDataStartMonth = Boolean(
                  report?.data_since && shanghaiMonth(new Date(report.data_since)) === m,
                )
                return (
                  <TouchableOpacity
                    key={m}
                    onPress={() => {
                      setSelectedMonth(m)
                      setMonthPickerOpen(false)
                    }}
                    style={[styles.monthOption, active && styles.monthOptionActive]}
                    activeOpacity={0.75}
                  >
                    <View>
                      <Text style={[styles.monthOptionText, active && styles.monthOptionTextActive]}>
                        {reportMonthLabel(m)}
                      </Text>
                      {isDataStartMonth ? (
                        <Text style={styles.monthOptionNote}>
                          自 {monthShortDay(report?.data_since)} 起有完整记录
                        </Text>
                      ) : null}
                    </View>
                    {active ? <Ionicons name="checkmark" size={18} color={THEME.gold} /> : null}
                  </TouchableOpacity>
                )
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Metric Definition Sheet */}
      <Modal
        visible={infoOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setInfoOpen(false)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setInfoOpen(false)}>
          <Pressable style={styles.sheetBox} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>统计说明</Text>
              <TouchableOpacity onPress={() => setInfoOpen(false)} hitSlop={12}>
                <Ionicons name="close" size={20} color={THEME.muted} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.infoBody}>
              {REPORT_EXPLANATION_PARAGRAPHS.map((paragraph, idx) => (
                <Text key={idx} style={styles.infoParagraph}>
                  {paragraph}
                </Text>
              ))}
            </ScrollView>
            <TouchableOpacity
              onPress={() => setInfoOpen(false)}
              style={styles.sheetDoneBtn}
              activeOpacity={0.8}
            >
              <Text style={styles.sheetDoneText}>知道了</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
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

  /* Month switcher */
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingVertical: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: THEME.borderFaint,
  },
  monthArrow: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthArrowDisabled: { opacity: 0.25 },
  monthCenter: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  monthText: {
    color: THEME.text,
    fontSize: 20,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },

  /* Partial-month / sync note */
  partialNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 14,
  },
  partialText: {
    flex: 1,
    color: THEME.muted,
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 19,
  },

  /* Hero summary surface */
  heroCard: {
    backgroundColor: SURFACE_LIFTED,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: THEME.borderFaint,
    borderRadius: RADIUS.lg,
    padding: CARD_PAD,
  },
  heroHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  heroHeadLeft: { flex: 1, gap: 4 },
  heroEyebrow: {
    color: THEME.textSoft,
    fontSize: 14,
    fontWeight: '500',
  },
  heroScope: {
    color: THEME.muted,
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 18,
  },
  infoLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  infoLinkText: {
    color: THEME.muted,
    fontSize: 13,
    fontWeight: '400',
  },
  heroMainRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  heroMainCol: {
    flex: 1,
    gap: 6,
  },
  heroMetricLabel: {
    color: THEME.textSoft,
    fontSize: 13.5,
    fontWeight: '400',
    lineHeight: 18,
  },
  heroNumRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  heroMainNum: {
    color: THEME.text,
    fontSize: 32,
    fontWeight: '600',
    lineHeight: 38,
    fontVariant: ['tabular-nums'],
  },
  heroMainNumGold: {
    color: THEME.gold,
  },
  heroMainNumCompact: {
    fontSize: 24,
    lineHeight: 38,
  },
  heroMainUnit: {
    color: THEME.muted,
    fontSize: 14,
    fontWeight: '400',
  },
  heroMainUnitGold: {
    color: THEME.gold,
  },
  heroDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: THEME.borderFaint,
    marginVertical: 16,
  },
  heroSubRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  heroSubCol: {
    flex: 1,
    gap: 4,
  },
  heroSubLabel: {
    color: THEME.muted,
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 18,
  },
  heroSubNumRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  heroSubNum: {
    color: THEME.text,
    fontSize: 19,
    fontWeight: '600',
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
  },
  heroSubUnit: {
    color: THEME.muted,
    fontSize: 13,
    fontWeight: '400',
  },

  /* Sections */
  section: {
    marginTop: SECTION_GAP,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: HEADING_GAP,
  },
  sectionTitleGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 8,
    flex: 1,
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

  /* Style sort segmented control */
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: SURFACE_LIFTED,
    borderRadius: 9,
    padding: 3,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: THEME.borderFaint,
  },
  segmentItem: {
    minHeight: 36,
    paddingHorizontal: 11,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentItemActive: {
    backgroundColor: THEME.goldFill,
  },
  segmentText: {
    color: THEME.muted,
    fontSize: 13,
    fontWeight: '400',
  },
  segmentTextActive: {
    color: THEME.gold,
    fontWeight: '500',
  },

  /* Style statistical chart */
  chartLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: THEME.border,
  },
  chartLabel: {
    color: THEME.muted,
    fontSize: 13,
    fontWeight: '400',
  },
  chartList: {
    marginTop: 2,
  },
  chartRow: {
    position: 'relative',
    minHeight: 68,
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 0,
    gap: 10,
  },
  chartRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: THEME.borderFaint,
  },
  chartRowSelected: {
    backgroundColor: THEME.goldFill,
    marginHorizontal: -PAGE_PAD,
    paddingHorizontal: PAGE_PAD,
  },
  chartRowAccent: {
    position: 'absolute',
    left: 0,
    top: 6,
    bottom: 6,
    width: 3,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
    backgroundColor: THEME.gold,
  },
  chartRowTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  chartLabelWrap: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: 8,
    rowGap: 2,
  },
  chartStyleName: {
    color: THEME.text,
    fontSize: 15.5,
    fontWeight: '600',
    lineHeight: 21,
  },
  chartStyleNameSelected: {
    color: THEME.gold,
  },
  chartMeta: {
    color: THEME.muted,
    fontSize: 13,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
  },
  chartDuration: {
    color: THEME.text,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'right',
    flexShrink: 0,
    fontVariant: ['tabular-nums'],
  },
  chartBarWrap: {
    width: '100%',
    height: 7,
    justifyContent: 'center',
  },
  chartBarFill: {
    height: 7,
    borderRadius: 3.5,
    backgroundColor: THEME.gold,
  },

  /* Filter chips (full-bleed so trailing item peeks) */
  chipScroll: {
    marginHorizontal: -PAGE_PAD,
    marginBottom: 8,
  },
  chipRail: {
    paddingHorizontal: PAGE_PAD,
    gap: 8,
    alignItems: 'center',
  },
  chipTouch: {
    minHeight: 44,
    justifyContent: 'center',
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: 'transparent',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: THEME.border,
  },
  chipActive: {
    backgroundColor: THEME.goldFill,
    borderColor: 'transparent',
  },
  chipText: {
    color: THEME.textSoft,
    fontSize: 13.5,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
  },
  chipTextActive: {
    color: THEME.gold,
    fontWeight: '500',
  },

  /* Sort segmented control */
  sortSegmented: {
    flexDirection: 'row',
    backgroundColor: SURFACE_LIFTED,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: THEME.borderFaint,
    borderRadius: 10,
    padding: 3,
    marginBottom: 8,
  },
  sortOption: {
    flex: 1,
    minHeight: 38,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  sortOptionActive: {
    backgroundColor: THEME.goldFill,
  },
  sortOptionText: {
    color: THEME.muted,
    fontSize: 13.5,
    fontWeight: '400',
  },
  sortOptionTextActive: {
    color: THEME.gold,
    fontWeight: '500',
  },

  /* Drink list (no outer card, indented hairlines) */
  listWrap: {
    marginTop: 4,
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: THEME.borderFaint,
    marginLeft: ART_SIZE + ART_GAP,
  },
  drinkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: ART_GAP,
    paddingVertical: 15,
  },
  rowArtBox: {
    width: ART_SIZE,
    height: ART_SIZE,
    borderRadius: 8,
    backgroundColor: ART_FRAME_BG,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: THEME.borderFaint,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rowArtImg: {
    width: ART_SIZE,
    height: ART_SIZE,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: LINE_GAP,
  },
  rowTopLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  rowName: {
    flex: 1,
    color: THEME.text,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
  },
  rowDuration: {
    color: THEME.text,
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 22,
    textAlign: 'right',
    flexShrink: 0,
    fontVariant: ['tabular-nums'],
  },
  rowSub: {
    color: THEME.textSoft,
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
  },
  rowDate: {
    color: THEME.textSoft,
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  rowAux: {
    color: THEME.muted,
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },

  /* States */
  loadingBox: {
    paddingVertical: 64,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: THEME.muted,
    fontSize: 14,
  },
  stateBlock: {
    marginTop: SECTION_GAP,
    backgroundColor: SURFACE_LIFTED,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: THEME.borderFaint,
    borderRadius: RADIUS.lg,
    padding: CARD_PAD,
    gap: 8,
  },
  stateTitle: {
    color: THEME.text,
    fontSize: 16,
    fontWeight: '600',
  },
  stateDesc: {
    color: THEME.muted,
    fontSize: 14,
    lineHeight: 21,
  },
  retryBtn: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: THEME.goldFill,
  },
  retryBtnText: {
    color: THEME.gold,
    fontSize: 14,
    fontWeight: '500',
  },

  /* Bottom Sheets */
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'flex-end',
  },
  sheetBox: {
    backgroundColor: '#141311',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: THEME.border,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 34,
    maxHeight: '72%',
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: THEME.border,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sheetTitle: {
    color: THEME.text,
    fontSize: 18,
    fontWeight: '600',
  },
  sheetScroll: { maxHeight: 340 },
  monthOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 4,
  },
  monthOptionActive: {
    backgroundColor: THEME.goldFill,
  },
  monthOptionText: {
    color: THEME.text,
    fontSize: 16,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  monthOptionTextActive: {
    color: THEME.gold,
    fontWeight: '600',
  },
  monthOptionNote: {
    color: THEME.muted,
    fontSize: 13,
    marginTop: 2,
  },
  infoBody: { gap: 14 },
  infoParagraph: {
    color: THEME.textSoft,
    fontSize: 14,
    lineHeight: 22,
  },
  sheetDoneBtn: {
    marginTop: 22,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: THEME.goldFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetDoneText: {
    color: THEME.gold,
    fontSize: 15,
    fontWeight: '600',
  },
})
