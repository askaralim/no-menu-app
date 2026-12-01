import { forwardRef, useImperativeHandle, useRef } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import ViewShot, { type ViewShotRef } from 'react-native-view-shot'

import { CachedImage } from '@/components/taplist/CachedImage'
import { palette, spacing, typography } from '@/constants/design'
import { tr, useLanguage } from '@/lib/i18n'
import type { MyDrinkInsights } from '@/lib/types'

export type ShareableTonightImageHandle = { capture: () => Promise<string | undefined> }

export const ShareableTonightImage = forwardRef<
  ShareableTonightImageHandle,
  { tonight: MyDrinkInsights['tonight']; username: string }
>(function ShareableTonightImage({ tonight, username }, ref) {
  const shotRef = useRef<ViewShotRef>(null)
  const { language, localized } = useLanguage()
  const drinks = tonight.drinks.slice(0, 9)
  const columns = drinks.length === 1 ? 1 : drinks.length <= 4 ? 2 : 3
  const itemWidth = columns === 1 ? 230 : drinks.length === 2 ? 166 : columns === 2 ? 150 : 106
  const artSize = columns === 1 ? 220 : drinks.length === 2 ? 154 : columns === 2 ? 124 : 84
  useImperativeHandle(ref, () => ({ capture: async () => (await shotRef.current?.capture?.()) ?? undefined }))

  return (
    <ViewShot ref={shotRef} options={{ format: 'png', quality: 1, width: 1080, height: 1440 }}>
      <View collapsable={false} style={styles.card}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72} style={styles.title}>
          <Text style={styles.headerDate}>{formatDate(tonight.business_day_start)}</Text>
          <Text style={styles.headerSeparator}> · </Text>
          <Text style={styles.headerUsername}>{username}</Text>
          <Text style={styles.headerCopy}> {tr(language, '今晚的', "tonight's")} </Text>
          <Text style={styles.headerCount}>{tonight.drink_count}</Text>
          <Text style={styles.headerCopy}> {language === 'zh' ? '款 ' : ''}</Text>
          <Text style={styles.headerTap}>TAP</Text>
        </Text>
        <View style={styles.headerRule} />
        {tonight.drink_count > drinks.length ? <Text style={styles.recentLabel}>{tr(language, `最近 ${drinks.length} 款`, `Latest ${drinks.length}`)}</Text> : null}
        <View style={[styles.grid, columns < 3 && styles.gridCentered, drinks.length <= 2 && styles.gridSpacious]}>
          {drinks.map((drink) => (
            <View key={drink.light_id} style={[styles.item, { width: itemWidth }]}>
              <View style={[styles.artSlot, { width: artSize, height: artSize }]}>
                {drink.image_url ? (
                  <CachedImage source={drink.image_url} ossStyle="nm-card" style={styles.art} />
                ) : null}
              </View>
              <Text numberOfLines={1} style={styles.name}>
                {[localized(drink.brewery, drink.brewery_en), localized(drink.name, drink.name_en)].filter(Boolean).join(' · ')}
              </Text>
              <Text numberOfLines={1} style={styles.venue}>{drink.bar_names.join(' · ') || tr(language, '未知酒吧', 'Unknown bar')}</Text>
            </View>
          ))}
        </View>
        <View style={styles.footer}>
          <Text style={styles.brand}>NO MENU · {formatDate(new Date().toISOString())}</Text>
        </View>
      </View>
    </ViewShot>
  )
})

function formatDate(value: string) {
  const date = new Date(value)
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`
}

const styles = StyleSheet.create({
  card: { width: 390, height: 520, overflow: 'hidden', backgroundColor: palette.background, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 20 },
  title: { color: palette.text, fontSize: 20, lineHeight: 34 },
  headerDate: { ...typography.label, color: palette.faint, fontSize: 14, letterSpacing: 0.7 },
  headerSeparator: { ...typography.body, color: palette.faint, fontSize: 17 },
  headerUsername: { ...typography.title, color: palette.amber, fontSize: 20 },
  headerCopy: { ...typography.body, color: palette.muted, fontSize: 17 },
  headerCount: { ...typography.display, color: palette.text, fontSize: 26 },
  headerTap: { ...typography.display, color: palette.text, fontSize: 24, letterSpacing: 1 },
  headerRule: { height: 1, backgroundColor: palette.line, marginTop: spacing.sm },
  recentLabel: { ...typography.micro, color: palette.faint, fontSize: 9, lineHeight: 12, marginTop: spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.sm, rowGap: spacing.sm, marginTop: spacing.sm },
  gridCentered: { justifyContent: 'center' },
  gridSpacious: { flex: 1, alignItems: 'center', marginTop: 0 },
  item: { alignItems: 'center' },
  artSlot: { alignItems: 'center', justifyContent: 'flex-end' },
  art: { width: '100%', height: '100%', borderRadius: 7 },
  name: { ...typography.caption, color: palette.text, textAlign: 'center', marginTop: spacing.xxs, fontSize: 11, lineHeight: 15 },
  venue: { ...typography.caption, color: palette.muted, textAlign: 'center', fontSize: 10, lineHeight: 14, fontWeight: '500' },
  footer: { minHeight: 28, marginTop: 'auto', paddingTop: spacing.xs, borderTopWidth: 1, borderTopColor: palette.line, flexDirection: 'row', alignItems: 'flex-end' },
  brand: { ...typography.label, color: palette.text, fontSize: 10 },
})
