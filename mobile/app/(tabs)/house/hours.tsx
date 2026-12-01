import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, Screen } from '../../../components/ui'
import { HouseSubheader } from '../../../components/house/HouseSubheader'
import { useAuth } from '../../../lib/authProvider'
import { supabase } from '../../../lib/supabase'
import { THEME } from '../../../lib/theme'
import { changeTime, clockLabel, evening, periodRows, readWeek, weekdays, type PeriodRow, type Slot, type Week } from '../../../lib/weeklyHours'

type Clock = { day: number; index: number; field: 'start' | 'end'; hour: string; minute: string }
const digits = (length: number) => Array.from({ length }, (_, i) => String(i).padStart(2, '0'))
const hours = digits(24), minutes = digits(60)
const overnight = (slot: Slot) => slot.next || slot.end.startsWith('24:00')
const sameSlots = (left: Slot[], right: Slot[]) => JSON.stringify(left) === JSON.stringify(right)

function ClockColumn({ label, options, value, select }: {
  label: string; options: string[]; value: string; select: (value: string) => void
}) {
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null)
  const initial = useRef(value)
  return <View style={s.column}>
    <Text style={s.muted}>{label}</Text>
    <ScrollView style={s.wheel} ref={list} onContentSizeChange={() =>
      list.current?.scrollTo({ y: Math.max(0, Number(initial.current) - 1) * 44, animated: false })}>
      {options.map(option => <Pressable key={option} accessibilityRole="button"
        accessibilityState={{ selected: value === option }} style={[s.option, value === option && s.active]}
        onPress={() => select(option)}><Text style={s.text}>{option}</Text></Pressable>)}
    </ScrollView>
  </View>
}

export default function HoursScreen() {
  const { tenantId, user } = useAuth()
  if (!tenantId || !user) return <Screen><HouseSubheader title="营业时间" /></Screen>
  return <Editor key={user.id + tenantId} tenantId={tenantId} />
}

function Editor({ tenantId }: { tenantId: string }) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const mounted = useRef(false)
  const busy = useRef(false)
  const original = useRef<PeriodRow[]>([])
  const [week, setWeek] = useState<Week | null>(null)
  const [uniform, setUniform] = useState(true)
  const [expanded, setExpanded] = useState(-1)
  const [clock, setClock] = useState<Clock | null>(null)
  const [merge, setMerge] = useState<{ source: number; changed: string[] } | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [conflict, setConflict] = useState(false)

  const load = useCallback(async () => {
    setWeek(null)
    setError('')
    setConflict(false)
    try {
      const { data, error } = await supabase.rpc('mini_store_hours', { p_tenant_id: tenantId })
      if (error || !Array.isArray(data)) throw new Error(error?.message || '营业时间读取失败')
      if (!mounted.current) return
      const days = data.length ? readWeek(data) : weekdays.map(() => [evening()])
      original.current = data
      setUniform(days.every(day => sameSlots(day, days[0])))
      setExpanded(-1)
      setWeek(days)
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : '营业时间读取失败')
    }
  }, [tenantId])

  useEffect(() => {
    mounted.current = true
    void load()
    return () => { mounted.current = false }
  }, [load])

  function edit(day: number, slots: Slot[]) {
    setWeek(current => current?.map((value, i) => uniform || day === i ? slots : value) ?? null)
    setError('')
  }

  function switchMode(next: boolean) {
    if (!week || next === uniform) return
    if (next) {
      const source = Math.max(0, week.findIndex(slots => slots.length > 0))
      const changed = weekdays.filter((_, i) => !sameSlots(week[source], week[i]))
      if (changed.length) return setMerge({ source, changed })
    }
    setExpanded(-1)
    setUniform(next)
  }

  async function save() {
    if (!week || busy.current || conflict) return
    busy.current = true
    setSaving(true)
    setError('')
    try {
      const rows = periodRows(week)
      if (JSON.stringify(week) !== JSON.stringify(readWeek(original.current))) {
        const { error } = await supabase.rpc('mini_store_hours', {
          p_tenant_id: tenantId, p_periods: rows, p_expected: original.current,
        })
        if (error) throw new Error(error.message)
      }
      if (mounted.current) router.back()
    } catch (e) {
      if (!mounted.current) return
      const message = e instanceof Error ? e.message : '保存失败，请重试'
      const stale = message.includes('SCHEDULE_CHANGED')
      setConflict(stale)
      setError(stale ? '营业时间已被其他人修改，请重新读取后再编辑。' : message)
    } finally {
      busy.current = false
      if (mounted.current) setSaving(false)
    }
  }

  return <Screen>
    <HouseSubheader title="营业时间" />
    {!week && !error && <ActivityIndicator color={THEME.gold} />}
    {week && <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }} pointerEvents={saving || conflict ? 'none' : 'auto'}>
      <View style={s.segments}>{['每天相同', '按星期设置'].map((label, i) =>
        <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: uniform === (i === 0) }}
          style={[s.segment, uniform === (i === 0) && s.active]} onPress={() => switchMode(i === 0)}>
          <Text style={s.text}>{label}</Text>
        </Pressable>)}</View>
      <View style={s.list}>{(uniform ? week.slice(0, 1) : week).map((slots, day) => (
        <View key={day} style={s.day}>
          {uniform ? <Text style={s.title}>周一至周日</Text> :
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded === day }} style={s.row}
              onPress={() => setExpanded(expanded === day ? -1 : day)}>
              <Text style={s.text}>{weekdays[day]}</Text>
              <Text style={s.summary}>{slots.length ? slots.map(slot =>
                clockLabel(slot.start) + ' – ' + (overnight(slot) ? '次日 ' : '') + clockLabel(slot.end)).join('\n') : '休息'}</Text>
              <Text style={s.muted}>{expanded === day ? '⌃' : '⌄'}</Text>
            </Pressable>}
          {(uniform || expanded === day) && <>
            {!slots.length && uniform && <Text style={s.muted}>暂无营业时段</Text>}
            {slots.map((slot, index) => <View key={index}>
              <View style={s.times}>{(['start', 'end'] as const).map(field => (
                <Pressable key={field} accessibilityRole="button" style={s.time} onPress={() => {
                  const [hour, minute] = clockLabel(slot[field]).split(':')
                  setClock({ day, index, field, hour, minute })
                }}>
                  <Text style={s.muted}>{field === 'start' ? '开门' : overnight(slot) ? '打烊 · 次日' : '打烊'}</Text>
                  <Text style={s.digits}>{clockLabel(slot[field])}</Text>
                </Pressable>))}</View>
              {slots.length > 1 && <Text style={s.remove} onPress={() => edit(day, slots.filter((_, i) => i !== index))}>移除此时段</Text>}
            </View>)}
            <View style={s.row}>
              <Text style={s.link} onPress={() => edit(day, [...slots, slots.length ? { start:'12:00:00', end:'14:00:00', next:false } : evening()])}>＋ 添加时段</Text>
              {slots.length === 1 && <Text style={s.remove} onPress={() => edit(day, [])}>{uniform ? '清除时段' : '设为休息'}</Text>}
            </View>
          </>}
        </View>))}</View>
    </ScrollView>}
    {!!error && <Text style={s.error}>{error}</Text>}
    {(week || error) ? <Button style={{ marginBottom: insets.bottom ? 4 : 0 }}
      label={conflict || !week ? '重新读取营业时间' : '保存营业时间'} loading={saving}
      onPress={conflict || !week ? load : save} /> : null}
    <Modal visible={!!clock || !!merge} transparent animationType="fade" onRequestClose={() => { setClock(null); setMerge(null) }}>
      <View style={s.scrim}><View style={[s.sheet, { paddingBottom: Math.max(18, insets.bottom) }]}>
        {clock && week && <>
          <Text style={s.title}>{clock.field === 'start' ? '开门时间' : '打烊时间'}　{clock.hour}:{clock.minute}</Text>
          <View style={s.columns}>
            <ClockColumn label="小时" options={hours} value={clock.hour} select={hour => setClock({ ...clock, hour })} />
            <ClockColumn label="分钟" options={minutes} value={clock.minute} select={minute => setClock({ ...clock, minute })} />
          </View>
          <Button label="确定" onPress={() => {
            edit(clock.day, week[clock.day].map((slot, i) => i === clock.index
              ? changeTime(slot, clock.field, clock.hour + ':' + clock.minute) : slot))
            setClock(null)
          }} />
        </>}
        {merge && week && <>
          <Text style={s.title}>统一每天的营业时间？</Text>
          <Text style={s.text}>将使用{weekdays[merge.source]}的时段覆盖{merge.changed.join('、')}，保存后生效。</Text>
          <Button label="统一" onPress={() => {
            setWeek(week.map(() => week[merge.source])); setUniform(true); setMerge(null); setError('')
          }} />
        </>}
        <Button label="取消" variant="secondary" onPress={() => { setClock(null); setMerge(null) }} />
      </View></View>
    </Modal>
  </Screen>
}

const s = StyleSheet.create({
  segments: { flexDirection:'row', backgroundColor:THEME.card, borderRadius:12, padding:3, marginVertical:12 },
  segment:{ flex:1, alignItems:'center', paddingVertical:12, borderRadius:9 },
  active:{ backgroundColor:THEME.surfaceMuted, borderColor:THEME.goldBorder, borderWidth:1 },
  list:{ backgroundColor:THEME.card, borderRadius:14, paddingHorizontal:14 },
  day:{ borderBottomColor:THEME.borderFaint, borderBottomWidth:StyleSheet.hairlineWidth },
  row:{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', minHeight:48, gap:10 },
  summary:{ flex:1, textAlign:'right', color:THEME.text, lineHeight:21 },
  title:{ color:THEME.text, fontSize:17, fontWeight:'600', marginVertical:12 },
  text:{ color:THEME.text, fontSize:15 }, muted:{ color:THEME.muted, fontSize:13 },
  times:{ flexDirection:'row', gap:8, marginBottom:6 },
  time:{ flex:1, padding:12, borderRadius:10, backgroundColor:THEME.surfaceMuted },
  digits:{ color:THEME.text, fontSize:25, fontWeight:'600', fontVariant:['tabular-nums'] },
  link:{ color:THEME.gold, paddingVertical:12 }, remove:{ color:THEME.muted, textAlign:'right', paddingVertical:12 },
  error:{ color:THEME.danger, marginVertical:10 },
  scrim:{ flex:1, justifyContent:'flex-end', backgroundColor:'rgba(0,0,0,0.6)' },
  sheet:{ padding:20, gap:10, backgroundColor:THEME.card, borderTopLeftRadius:20, borderTopRightRadius:20 },
  columns:{ flexDirection:'row', gap:12 }, column:{ flex:1 }, wheel:{ height:150 },
  option:{ height:44, justifyContent:'center', alignItems:'center', borderRadius:8 },
})
