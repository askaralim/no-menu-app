import FontAwesome from '@expo/vector-icons/FontAwesome'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { palette, spacing, typography } from '@/constants/design'
import { tr, useLanguage } from '@/lib/i18n'

export function CityPickerTrigger({ label, onPress }: { label: string; onPress?: () => void }) {
  const { language } = useLanguage()
  const text = <Text style={styles.label} numberOfLines={1}>{label}</Text>
  if (!onPress) return <View style={styles.button}>{text}</View>

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tr(language, '选择城市', 'Select city')}
      accessibilityValue={{ text: label }}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      {text}
      <FontAwesome name="angle-down" size={16} color={palette.tungsten} style={styles.chevron} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: { alignSelf: 'flex-start', flexShrink: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderRadius: 8 },
  label: { ...typography.title, color: palette.tungsten, fontSize: 15, lineHeight: 20, flexShrink: 1, includeFontPadding: false },
  chevron: { lineHeight: 20, includeFontPadding: false },
  pressed: { opacity: 0.72 },
})
