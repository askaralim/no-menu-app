import { useCallback, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { Card, SectionLabel } from '../ui'
import { supabase } from '../../lib/supabase'
import { THEME } from '../../lib/theme'

type Metrics = Partial<Record<'visits' | 'follows' | 'taps' | 'qr' | 'miniQr' | 'webQr', number>>
const visible = (n?: number): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 5

export function MerchantMetricsCard({ tenantId }: { tenantId: string }) {
  const [metrics, setMetrics] = useState<Metrics>({})
  useFocusEffect(useCallback(() => {
    let active = true
    async function load() {
      try {
        const { data, error } = await supabase.rpc('merchant_store_metrics', { p_tenant_id: tenantId })
        if (active) setMetrics(error ? {} : data ?? {})
      } catch {
        if (active) setMetrics({})
      }
    }
    void load()
    return () => { active = false }
  }, [tenantId]))

  const { visits, follows, taps, qr, miniQr, webQr } = metrics
  if (![visits, follows, taps, qr].some(visible)) return null
  return <>
    <SectionLabel>浏览数据</SectionLabel>
    <Card style={s.card}>
      {visible(visits) && <View>
        <View style={s.header}><Text style={s.label}>店铺浏览次数</Text><Text style={s.note}>数据记录从  2026.11.22  开始</Text></View>
        <Text style={s.hero}>{visits}<Text style={s.unit}> 次</Text></Text>
      </View>}
      {(visible(follows) || visible(taps)) && <View style={s.row}>
        {visible(follows) && <View style={s.column}><Text style={s.label}>关注人数</Text><Text style={s.value}>{follows}<Text style={s.unit}> 人</Text></Text></View>}
        {visible(taps) && <View style={[s.column, visible(follows) && s.divided]}><Text style={s.label}>累计 TAP</Text><Text style={s.value}>{taps}<Text style={s.unit}> 条</Text></Text></View>}
      </View>}
      {visible(qr) && <View style={s.qr}>
        <Text style={s.label}>门店码访问</Text>
        <View style={s.breakdown}>
          <Text style={s.value}>{qr}<Text style={s.unit}> 次</Text></Text>
          {visible(miniQr) && <Text style={s.note}>小程序码 {miniQr} 次</Text>}
          {visible(webQr) && <Text style={s.note}>网页码 {webQr} 次</Text>}
        </View>
      </View>}
    </Card>
  </>
}

const s = StyleSheet.create({
  card: { padding: 16, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: 4 },
  label: { color: THEME.textSoft, fontSize: 13, fontWeight: '600' },
  note: { color: THEME.muted, fontSize: 12 },
  hero: { color: THEME.text, fontSize: 24, fontWeight: '700', marginTop: 4 },
  value: { color: THEME.text, fontSize: 17, fontWeight: '700' },
  unit: { color: THEME.muted, fontSize: 11, fontWeight: '500' },
  row: { flexDirection: 'row' },
  column: { flex: 1, gap: 4 },
  divided: { borderLeftWidth: 1, borderColor: THEME.border, paddingLeft: 16 },
  qr: { borderTopWidth: 1, borderColor: THEME.border, paddingTop: 12, gap: 8 },
  breakdown: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
})
