import FontAwesome from '@expo/vector-icons/FontAwesome'
import { useState } from 'react'
import { Modal, Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { AtmosphereImage } from '@/components/taplist/AtmosphereImage'
import { CachedImage } from '@/components/taplist/CachedImage'
import { palette, spacing } from '@/constants/design'
import { tr, useLanguage } from '@/lib/i18n'

export function BeerPoster({ source, placeholder }: { source: string; placeholder?: { uri: string } }) {
  const [open, setOpen] = useState(false)
  const { language } = useLanguage()
  const insets = useSafeAreaInsets()
  const close = () => setOpen(false)

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={tr(language, '查看酒款海报', 'View beer poster')} onPress={() => setOpen(true)}>
        <AtmosphereImage source={source} placeholder={placeholder} ossStyle="nm-detail" aspectRatio={1} overlayOpacity={0.18} scrimOpacity={1} topScrimOpacity={0.58} borderRadius={0} />
      </Pressable>
      {open ? (
        <Modal animationType="fade" onRequestClose={close}>
          <View style={styles.preview}>
            <Pressable accessible={false} onPress={close} style={StyleSheet.absoluteFill}>
              <CachedImage source={source} contentFit="contain" enableLiveTextInteraction={false} style={StyleSheet.absoluteFill} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={tr(language, '关闭海报', 'Close poster')}
              onPress={close}
              style={[styles.close, { top: insets.top + spacing.sm }]}>
              <FontAwesome name="close" size={22} color={palette.text} />
            </Pressable>
          </View>
        </Modal>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  preview: { flex: 1, backgroundColor: palette.black },
  close: { position: 'absolute', right: spacing.md, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.65)' },
})
