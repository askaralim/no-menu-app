import { useRef, useState } from 'react'
import { ActivityIndicator, Alert, Image, Modal, PixelRatio, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import ViewShot, { type ViewShotRef } from 'react-native-view-shot'
import { fitCrop, moveCrop, touchPosition, zoomCrop } from '../../lib/logoCrop'
import { THEME } from '../../lib/theme'

type Props = {
  source: { uri: string; ratio: number }
  onCancel: () => void
  onConfirm: (uri: string) => void
}

async function exportWeb(uri: string, crop: ReturnType<typeof fitCrop>, background: string) {
  const image = new window.Image()
  image.src = uri
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法处理门店 Logo')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, 512, 512)
  ctx.drawImage(image, (0.5 + crop.x - crop.width / 2) * 512,
    (0.5 + crop.y - crop.height / 2) * 512, crop.width * 512, crop.height * 512)
  return canvas.toDataURL('image/jpeg', 0.9)
}

export function LogoCropEditor({ source, onCancel, onConfirm }: Props) {
  const { width, height } = useWindowDimensions()
  const side = Math.min(width - 48, height * 0.48, 360)
  const [crop, setCrop] = useState(() => fitCrop(source.ratio))
  const [background, setBackground] = useState('#000000')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const shot = useRef<ViewShotRef>(null)
  const touch = useRef<ReturnType<typeof touchPosition>>(null)
  const pixels = Platform.OS === 'ios' ? 512 / PixelRatio.get() : 512

  async function confirm() {
    if (!ready || busy) return
    setBusy(true)
    try {
      const uri = Platform.OS === 'web' ? await exportWeb(source.uri, crop, background) : await shot.current?.capture()
      if (!uri) throw new Error()
      // iOS ViewShot returns an absolute path without a file URI scheme.
      onConfirm(Platform.OS === 'ios' && uri.startsWith('/') ? 'file://' + uri : uri)
    } catch {
      setBusy(false)
      Alert.alert('Logo 处理失败', '请重试或重新选择图片。')
    }
  }
  function action(label: string, press: () => void, disabled = false, selected = false, iconLabel?: string) {
    return <Pressable accessibilityRole="button" accessibilityLabel={iconLabel || label} accessibilityState={{ selected, disabled: busy || disabled }}
      disabled={busy || disabled} onPress={press} style={[iconLabel ? styles.zoomButton : styles.action, selected && styles.selected]}>
      <Text style={{ fontSize: iconLabel ? 24 : 14, color: busy || disabled ? THEME.faint : iconLabel ? '#fff' : THEME.text }}>{label}</Text>
    </Pressable>
  }
  return <Modal visible transparent animationType="fade" onRequestClose={() => { if (!busy) onCancel() }}>
    <View style={styles.overlay}><View style={styles.panel}>
      <View style={styles.toolbar}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onCancel} style={styles.headerButton}>
          <Text style={styles.hint}>取消</Text>
        </Pressable>
        <Text style={styles.title}>裁剪门店 Logo</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="确认" disabled={!ready || busy} onPress={confirm} style={({ pressed }) => [styles.headerButton, styles.confirmButton, (!ready || busy || pressed) && styles.dimmed]}>
          {busy ? <ActivityIndicator color={THEME.onGold} /> : <Text style={styles.confirmText}>确认</Text>}
        </Pressable>
      </View>
      <Text style={styles.hint}>拖动调整位置，双指缩放。</Text>
      <View style={styles.previewFrame}>
        <View style={{ width: side, height: side, ...(Platform.OS === 'web' && { touchAction: 'none' }) }}
          onStartShouldSetResponderCapture={() => !busy}
          onResponderGrant={e => { touch.current = touchPosition(e.nativeEvent.touches) }}
          onTouchStart={e => { touch.current = touchPosition(e.nativeEvent.touches) }}
          onTouchEnd={e => { touch.current = touchPosition(e.nativeEvent.touches) }}
          onResponderTerminationRequest={() => false}
          onResponderMove={e => {
            if (busy) return
            const current = touchPosition(e.nativeEvent.touches)
            const previous = touch.current
            touch.current = current
            setCrop(value => moveCrop(value, previous, current, side))
          }}
          onResponderRelease={() => { touch.current = null }} onResponderTerminate={() => { touch.current = null }}>
          <ViewShot ref={shot} style={{ width: side, height: side, overflow: 'hidden', backgroundColor: background }}
            options={{ format: 'jpg', quality: 0.9, width: pixels, height: pixels }}>
            <Image source={{ uri: source.uri }} resizeMode="stretch" onLoad={() => setReady(true)}
              onError={() => Alert.alert('Logo 读取失败', '请取消后重新选择图片。')}
              style={{ position: 'absolute', width: crop.width * side, height: crop.height * side,
                left: (0.5 + crop.x - crop.width / 2) * side, top: (0.5 + crop.y - crop.height / 2) * side }} />
          </ViewShot>
        </View>
        <View style={styles.zoomTools}>
          {action('−', () => setCrop(c => zoomCrop(c, 0.8)), crop.zoom <= Math.min(source.ratio, 1 / source.ratio), false, '缩小')}
          {action('+', () => setCrop(c => zoomCrop(c, 1.25)), crop.zoom >= 4, false, '放大')}
        </View>
      </View>
      <View style={styles.toolbar}>
        <View style={styles.row}>
          {action('黑底', () => setBackground('#000000'), false, background === '#000000')}
          {action('白底', () => setBackground('#ffffff'), false, background === '#ffffff')}
        </View>
        {action('居中', () => setCrop(c => fitCrop(c.ratio, c.zoom)))}
      </View>
    </View></View>
  </Modal>
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center' },
  panel: { padding: 16, gap: 12, alignItems: 'center', backgroundColor: THEME.surface, borderRadius: 16 },
  title: { color: THEME.text, fontSize: 18, fontWeight: '600' },
  hint: { color: THEME.muted, fontSize: 13 },
  toolbar: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerButton: { minHeight: 44, minWidth: 60, alignItems: 'center', justifyContent: 'center' },
  confirmButton: { backgroundColor: THEME.gold, borderRadius: 10 },
  confirmText: { color: THEME.onGold, fontWeight: '600' },
  dimmed: { opacity: 0.55 },
  previewFrame: { borderWidth: 1, borderColor: '#666' },
  zoomTools: { position: 'absolute', right: 8, bottom: 8, flexDirection: 'row', borderRadius: 10,
    backgroundColor: 'rgba(28,28,28,0.9)', borderWidth: 1, borderColor: '#777' },
  zoomButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  action: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: THEME.border },
  selected: { borderColor: THEME.gold, backgroundColor: THEME.goldFill },
})
