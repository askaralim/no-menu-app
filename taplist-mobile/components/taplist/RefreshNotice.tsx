import { Pressable, StyleSheet, Text } from 'react-native'

import { palette, spacing } from '@/constants/design'
import { tr, useLanguage } from '@/lib/i18n'

export function RefreshNotice({ message, onRetry, busy }: {
  message: string
  onRetry: () => void
  busy: boolean
}) {
  const { language } = useLanguage()
  return (
    <Pressable accessibilityRole="button" disabled={busy} onPress={onRetry} style={styles.notice}>
      <Text style={styles.message}>{message} · {busy
        ? tr(language, '重试中…', 'Retrying…')
        : tr(language, '重试', 'Retry')}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  notice: { paddingVertical: spacing.sm, minHeight: 44, justifyContent: 'center' },
  message: { color: palette.muted },
})
