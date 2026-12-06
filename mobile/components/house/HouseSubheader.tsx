import { View, Text, TouchableOpacity, StyleSheet } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { THEME, SPACING } from '../../lib/theme'

export function HouseSubheader({
  title,
  context,
  compact,
}: {
  title: string
  context?: string
  compact?: boolean
}) {
  const router = useRouter()
  const isCompact = Boolean(compact || context)
  return (
    <View style={styles.row}>
      <TouchableOpacity
        onPress={() => router.back()}
        style={styles.back}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="返回"
      >
        <Ionicons name="chevron-back" size={22} color={THEME.gold} />
      </TouchableOpacity>
      <Text style={[styles.title, isCompact && styles.compactTitle]} numberOfLines={1}>
        {title}
      </Text>
      {context ? (
        <Text style={styles.context} numberOfLines={1}>
          {context}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  back: { paddingVertical: 4, marginLeft: -4 },
  title: { flex: 1, color: THEME.gold, fontSize: 28, fontWeight: '800' },
  compactTitle: { color: THEME.text, fontSize: 18, fontWeight: '600' },
  context: {
    color: THEME.muted,
    fontSize: 13,
    fontWeight: '400',
    maxWidth: '50%',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
})
