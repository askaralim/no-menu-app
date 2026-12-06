import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import * as Clipboard from 'expo-clipboard'
import * as Sharing from 'expo-sharing'
import { TAPLIST_THEME as T } from '../../lib/taplistTheme'
import type { TaplistDraft } from '../../lib/taplistOwnerApi'
import { buildMerchantShareTaplistUrl, getMyTenantQr } from '../../lib/tenantQrApi'
import {
  buildTonightShareText,
  defaultTonightShareDrinkIds,
  displayDrinkName,
  posterDate,
  shareableFullTaplistDrinks,
  shareableTonightDrinks,
  TONIGHT_SHARE_MAX_DRINKS,
} from '../../lib/tonightShare'
import {
  TonightSharePoster,
  TonightSharePreview,
  type TonightSharePosterHandle,
} from './TonightSharePoster'
import {
  FullTaplistPoster,
  FullTaplistPreview,
  type FullTaplistLayout,
  type FullTaplistOutput,
  type FullTaplistPosterHandle,
  type FullTaplistTheme,
} from './FullTaplistPoster'
import {
  PhotoLibraryPermissionError,
  saveImageUriToPhotoLibrary,
} from '../../lib/saveImageToPhotoLibrary'

type Props = {
  visible: boolean
  draft: TaplistDraft
  onClose: () => void
}

function isShareCanceled(error: unknown): boolean {
  const message = String((error as { message?: string } | undefined)?.message ?? error ?? '').toLowerCase()
  return (
    message.includes('cancel') ||
    message.includes('dismiss') ||
    message.includes('did not share') ||
    message.includes('sharing cancelled')
  )
}

export default function TonightShareSheet({ visible, draft, onClose }: Props) {
  const posterRef = useRef<TonightSharePosterHandle>(null)
  const fullPosterRef = useRef<FullTaplistPosterHandle>(null)
  const available = useMemo(() => shareableTonightDrinks(draft), [draft])
  const fullAvailable = useMemo(() => shareableFullTaplistDrinks(draft), [draft])
  const [exportKind, setExportKind] = useState<'new' | 'full'>('full')
  const [posterTheme, setPosterTheme] = useState<FullTaplistTheme>('dark')
  const [fullLayout, setFullLayout] = useState<FullTaplistLayout>('double')
  const [fullOutput, setFullOutput] = useState<FullTaplistOutput>('long')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [sharing, setSharing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [posterReady, setPosterReady] = useState(false)
  const [generatedDate, setGeneratedDate] = useState(() => posterDate())
  const [webQrImageUrl, setWebQrImageUrl] = useState<string | null>(null)
  const [miniProgramCodeUrl, setMiniProgramCodeUrl] = useState<string | null>(null)
  const [qrKind, setQrKind] = useState<'none' | 'web' | 'mini'>('web')
  const [qrLoading, setQrLoading] = useState(false)
  const [qrLoadFailed, setQrLoadFailed] = useState(false)

  useEffect(() => {
    if (!visible) return
    setSelectedIds(defaultTonightShareDrinkIds(available))
    setExportKind('full')
    setPosterTheme('dark')
    setFullLayout('double')
    setFullOutput('long')
    setQrKind('web')
    setGeneratedDate(posterDate())
    setPosterReady(false)
    setSharing(false)
    setSaving(false)
  }, [available, visible])

  useEffect(() => {
    if (!visible) return
    let active = true
    setWebQrImageUrl(null)
    setMiniProgramCodeUrl(null)
    setQrLoadFailed(false)
    setQrLoading(true)
    void getMyTenantQr(draft.tenant.id)
      .then((qr) => {
        if (!active) return
        const webUrl = qr?.image_url || null
        const miniUrl = qr?.mini_program_code_url || null
        setWebQrImageUrl(webUrl)
        setMiniProgramCodeUrl(miniUrl)
        if (webUrl) void Image.prefetch(webUrl)
        if (miniUrl) void Image.prefetch(miniUrl)
      })
      .catch(() => {
        if (!active) return
        setQrLoadFailed(true)
        setWebQrImageUrl(null)
        setMiniProgramCodeUrl(null)
      })
      .finally(() => {
        if (active) setQrLoading(false)
      })
    return () => {
      active = false
    }
  }, [draft.tenant.id, visible])

  const includeQr = qrKind !== 'none'
  const qrImageUrl = { none: null, web: webQrImageUrl, mini: miniProgramCodeUrl }[qrKind]

  useEffect(() => {
    setQrLoadFailed(false)
  }, [qrImageUrl])

  const selected = useMemo(
    () => available.filter((drink) => selectedIds.includes(drink.id)),
    [available, selectedIds],
  )
  const exportDrinks = exportKind === 'full' ? fullAvailable : selected

  useEffect(() => {
    if (!exportDrinks.length) setPosterReady(false)
  }, [exportDrinks.length])

  const showPrices = (draft.tenant.public_price_mode ?? 'hide') === 'show'
  const barName = draft.tenant.display_name || draft.tenant.name
  const taplistUrl =
    draft.tenant.is_public_visible && draft.tenant.slug.trim()
      ? buildMerchantShareTaplistUrl(draft.tenant.slug)
      : null
  const shareText = useMemo(
    () => buildTonightShareText(barName, selected, showPrices, taplistUrl),
    [barName, selected, showPrices, taplistUrl],
  )
  const exportShareText = exportKind === 'full'
    ? [barName, '完整酒单', taplistUrl].filter(Boolean).join('\n')
    : shareText
  const missingArtwork = selected.filter((drink) => !drink.image_url?.trim()).length
  const hasNew = available.some((drink) => drink.public_status === 'new')

  const captureImages = async () => {
    if (exportKind === 'full') return (await fullPosterRef.current?.captureAll()) ?? []
    const uri = await posterRef.current?.capture()
    return uri ? [uri] : []
  }

  const toggle = (drinkId: string) => {
    setSelectedIds((current) => {
      if (current.includes(drinkId)) return current.filter((id) => id !== drinkId)
      if (current.length >= TONIGHT_SHARE_MAX_DRINKS) {
        Alert.alert('最多选择 5 款', '如需分享更多酒款，请分成两张图片。')
        return current
      }
      return [...current, drinkId]
    })
  }

  const handleShare = async () => {
    if (!exportDrinks.length || sharing || saving || !posterReady) return
    setSharing(true)
    try {
      const shareAvailable = await Sharing.isAvailableAsync()
      if (!shareAvailable) throw new Error('当前设备不支持分享图片')
      const uris = await captureImages()
      if (!uris.length) throw new Error('生成分享图片失败')
      await Clipboard.setStringAsync(exportShareText)
      setSharing(false)
      for (const uri of uris) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          UTI: 'public.png',
          dialogTitle: exportKind === 'full' ? '分享完整酒单' : '分享今晚上新',
        })
      }
    } catch (error: any) {
      if (!isShareCanceled(error)) {
        Alert.alert('分享失败', error?.message || '请稍后重试')
      }
    } finally {
      setSharing(false)
    }
  }

  const handleSave = async () => {
    if (!exportDrinks.length || saving || sharing || !posterReady) return
    setSaving(true)
    try {
      const uris = await captureImages()
      if (!uris.length) throw new Error('生成分享图片失败')
      await Clipboard.setStringAsync(exportShareText)
      for (const uri of uris) await saveImageUriToPhotoLibrary(uri)
      Alert.alert(
        '已下载',
        exportKind === 'full'
          ? `${uris.length} 张完整酒单图片已保存到相册，酒单文案已复制`
          : taplistUrl
            ? '上新图片已保存到相册，群文案（含酒单链接）已复制'
            : '上新图片已保存到相册，群文案已复制',
      )
    } catch (error: any) {
      if (error instanceof PhotoLibraryPermissionError) {
        Alert.alert('无法下载', '请在系统设置中允许 No Menu Tonight 添加照片')
      } else {
        Alert.alert('下载失败', error?.message || '请稍后重试')
      }
    } finally {
      setSaving(false)
    }
  }

  const actionsBusy = sharing || saving || (includeQr && qrLoading) || !posterReady || !exportDrinks.length

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>酒单图片</Text>
          <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityLabel="关闭">
            <Ionicons name="close" size={27} color={T.text} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.selectionContent}>
          <View style={styles.kindTabs}>
            <Choice label="今晚上新" selected={exportKind === 'new'} onPress={() => setExportKind('new')} />
            <Choice label="完整酒单" selected={exportKind === 'full'} onPress={() => setExportKind('full')} />
          </View>

          <View style={styles.qrOptions}>
            <Text style={styles.settingLabel}>二维码</Text>
            <View style={[styles.settingChoices, styles.qrChoices]}>
              <Choice label="不加入二维码" wide selected={!includeQr} onPress={() => setQrKind('none')} />
              <Choice label="网页码" selected={qrKind === 'web'} onPress={() => setQrKind('web')} />
              {miniProgramCodeUrl ? (
                <Choice label="小程序码" selected={qrKind === 'mini'} onPress={() => setQrKind('mini')} />
              ) : null}
            </View>
            <Text style={styles.settingNote}>
              {!includeQr ? '仅导出酒单图片。' : qrKind === 'mini' && miniProgramCodeUrl
                ? '微信扫码直接进入小程序；适合微信群、朋友圈和微信内传播。'
                : '任何扫码工具都能打开网页酒单；适合通用分享和线下物料。'}
            </Text>
          </View>

          {exportKind === 'full' ? (
            <View style={styles.fullOptions}>
              <SettingRow label="底色">
                <Choice label="黑色" selected={posterTheme === 'dark'} onPress={() => setPosterTheme('dark')} />
                <Choice label="白色" selected={posterTheme === 'light'} onPress={() => setPosterTheme('light')} />
              </SettingRow>
              <SettingRow label="版式" wide>
                <Choice label="单栏" selected={fullLayout === 'single'} onPress={() => setFullLayout('single')} />
                <Choice label="双栏" selected={fullLayout === 'double'} onPress={() => setFullLayout('double')} />
                <Choice label="横版 4:3" selected={fullLayout === 'landscape'} onPress={() => setFullLayout('landscape')} />
              </SettingRow>
              {fullLayout === 'landscape' ? (
                <SettingRow label="分页" last plain>
                  <Text style={styles.settingNote}>单页最多 16 款，超出自动均分</Text>
                </SettingRow>
              ) : (
                <SettingRow label="分页" last>
                  <Choice label="不分页" selected={fullOutput === 'long'} onPress={() => setFullOutput('long')} />
                  <Choice label="分页" selected={fullOutput === 'pages'} onPress={() => setFullOutput('pages')} />
                </SettingRow>
              )}
              <Text style={styles.fullSummary}>当前完整酒单共 {fullAvailable.length} 款</Text>
            </View>
          ) : (
            <View>
              <View style={styles.themeOnlyPanel}>
                <SettingRow label="底色" last>
                  <Choice label="黑色" selected={posterTheme === 'dark'} onPress={() => setPosterTheme('dark')} />
                  <Choice label="白色" selected={posterTheme === 'light'} onPress={() => setPosterTheme('light')} />
                </SettingRow>
              </View>
              <Text style={styles.help}>
                {hasNew
                  ? '默认选择标记为“上新”的酒款，也可以手动调整。'
                  : '当前没有上新标记，已默认选择在枪酒款，也可以手动调整。'}
              </Text>
              <Text style={styles.count}>已选择 {selected.length}/{TONIGHT_SHARE_MAX_DRINKS}</Text>
              {missingArtwork ? (
                <Text style={styles.missingHint}>有 {missingArtwork} 款没有酒标，分享图将使用默认图。</Text>
              ) : null}
              {available.length ? available.map((drink) => {
                const checked = selectedIds.includes(drink.id)
                return (
                  <TouchableOpacity
                    key={drink.id}
                    style={[styles.option, checked && styles.optionSelected]}
                    onPress={() => toggle(drink.id)}
                    activeOpacity={0.75}
                  >
                    <View style={[styles.check, checked && styles.checkSelected]}>
                      {checked ? <Ionicons name="checkmark" size={16} color="#1A1206" /> : null}
                    </View>
                    <View style={styles.optionCopy}>
                      <Text style={styles.optionName} numberOfLines={1}>
                        #{drink.public_sort_order} {displayDrinkName(drink)}
                      </Text>
                      <Text style={styles.optionMeta} numberOfLines={1}>
                        {drink.profile.brewery || drink.brand_name || '未知酒厂'}
                        {drink.profile.beer_style ? ` · ${drink.profile.beer_style}` : ''}
                      </Text>
                    </View>
                  </TouchableOpacity>
                )
              }) : (
                <View style={styles.empty}>
                  <Text style={styles.emptyText}>当前没有可分享的在枪酒款</Text>
                </View>
              )}
            </View>
          )}

          {exportDrinks.length ? (
            <View style={styles.previewWrap}>
              {exportKind === 'full' ? (
                <FullTaplistPreview
                  barName={barName}
                  drinks={fullAvailable}
                  showPrices={showPrices}
                  theme={posterTheme}
                  layout={fullLayout}
                  output={fullOutput}
                  qrImageUrl={qrImageUrl}
                  generatedDate={generatedDate}
                />
              ) : (
                <TonightSharePreview
                  barName={barName}
                  drinks={selected}
                  showPrices={showPrices}
                  theme={posterTheme}
                  qrImageUrl={qrImageUrl}
                  generatedDate={generatedDate}
                />
              )}
            </View>
          ) : null}

          <Text style={styles.previewHint}>
            {includeQr && qrLoading
              ? '正在加载门店二维码…'
              : includeQr && qrLoadFailed
                ? '门店二维码加载失败，本次图片将不显示二维码。'
                : includeQr && !qrImageUrl
                  ? `${qrKind === 'mini' ? '小程序码' : '网页二维码'}尚未开通，本次图片将不显示二维码。`
                  : exportKind === 'full'
                    ? fullLayout === 'landscape'
                      ? '横版酒单将保存为 4:3 高清 PNG，超出一页时自动均分。'
                      : '完整酒单将保存为高清 PNG。'
                    : taplistUrl
                      ? '图片将保存为高清 PNG，配套群文案和酒单链接会在分享或下载时复制。'
                      : '图片将保存为高清 PNG，配套群文案会在分享或下载时复制。'}
          </Text>
        </ScrollView>

        {/* Offscreen high-resolution capture surface (mounted outside ScrollView for crisp 1:1 native rasterization) */}
        {visible && exportDrinks.length ? (
          exportKind === 'full' ? (
            <FullTaplistPoster
              ref={fullPosterRef}
              barName={barName}
              drinks={fullAvailable}
              showPrices={showPrices}
              theme={posterTheme}
              layout={fullLayout}
              output={fullOutput}
              qrImageUrl={qrImageUrl}
              generatedDate={generatedDate}
              onReadyChange={setPosterReady}
              onQrLoadError={() => setQrLoadFailed(true)}
            />
          ) : (
            <TonightSharePoster
              ref={posterRef}
              barName={barName}
              drinks={selected}
              showPrices={showPrices}
              theme={posterTheme}
              qrImageUrl={qrImageUrl}
              generatedDate={generatedDate}
              onReadyChange={setPosterReady}
              onQrLoadError={() => setQrLoadFailed(true)}
            />
          )
        ) : null}

        <View style={styles.previewActions}>
          <TouchableOpacity
            style={[styles.secondaryButton, styles.downloadButton, actionsBusy && styles.buttonDisabled]}
            disabled={actionsBusy}
            onPress={() => void handleSave()}
          >
            {saving || (exportDrinks.length > 0 && !posterReady) ? (
              <ActivityIndicator size="small" color={T.gold} />
            ) : (
              <Text style={styles.downloadButtonText}>
                {exportKind === 'full' && (fullLayout === 'landscape' || fullOutput === 'pages') ? '保存全部' : '下载图片'}
              </Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.primaryButton, styles.shareButton, actionsBusy && styles.buttonDisabled]}
            disabled={actionsBusy}
            onPress={() => void handleShare()}
          >
            {sharing || (exportDrinks.length > 0 && !posterReady) ? (
              <ActivityIndicator color="#1A1206" />
            ) : (
              <Text style={styles.primaryButtonText}>分享图片</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  )
}

function Choice({ label, selected, onPress, wide }: { label: string; selected: boolean; onPress: () => void; wide?: boolean }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.choice, wide && styles.choiceWide, selected && styles.choiceSelected]}
      onPress={onPress}
    >
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.choiceText, selected && styles.choiceTextSelected]}>
        {label}
      </Text>
    </TouchableOpacity>
  )
}

function SettingRow({
  label,
  last = false,
  wide = false,
  plain = false,
  children,
}: {
  label: string
  last?: boolean
  wide?: boolean
  plain?: boolean
  children: ReactNode
}) {
  return (
    <View style={[styles.settingRow, last && styles.settingRowLast]}>
      <Text style={styles.settingLabel}>{label}</Text>
      <View style={[styles.settingChoices, wide && styles.settingChoicesWide, plain && styles.settingChoicesPlain]}>
        {children}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.background },
  header: {
    paddingTop: 54,
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.borderFaint,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { color: T.text, fontSize: 24, fontWeight: '800' },
  selectionContent: { padding: 20, paddingBottom: 130 },
  kindTabs: {
    flexDirection: 'row',
    gap: 3,
    marginBottom: 20,
    padding: 3,
    borderRadius: 11,
    backgroundColor: T.surfaceSolid,
    borderWidth: 1,
    borderColor: T.borderFaint,
  },
  qrOptions: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.borderFaint,
    backgroundColor: T.surfaceSolid,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
    marginBottom: 18,
  },
  qrChoices: { width: '100%' },
  fullOptions: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.borderFaint,
    backgroundColor: T.surfaceSolid,
    paddingHorizontal: 14,
    marginBottom: 22,
  },
  themeOnlyPanel: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.borderFaint,
    backgroundColor: T.surfaceSolid,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  settingRow: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: T.borderFaint,
  },
  settingRowLast: { borderBottomWidth: 0 },
  settingLabel: { color: T.textSoft, fontSize: 14, fontWeight: '700' },
  settingChoices: { width: 152, flexDirection: 'row', borderRadius: 10, backgroundColor: T.background, padding: 3 },
  settingChoicesWide: { width: 232 },
  settingChoicesPlain: { width: 'auto', backgroundColor: 'transparent', padding: 0 },
  settingNote: { color: T.muted, fontSize: 12, lineHeight: 17 },
  choice: {
    minHeight: 36,
    flex: 1,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  choiceSelected: { borderColor: T.goldBorder, backgroundColor: T.goldFill },
  choiceWide: { flex: 1.65 },
  choiceText: { color: T.muted, fontSize: 13, fontWeight: '700' },
  choiceTextSelected: { color: T.gold },
  fullSummary: { color: T.muted, fontSize: 13, paddingTop: 12, paddingBottom: 14 },
  help: { color: T.muted, fontSize: 14, lineHeight: 20 },
  count: { color: T.goldSoft, fontSize: 13, fontWeight: '700', marginTop: 18, marginBottom: 8 },
  missingHint: { color: T.muted, fontSize: 13, lineHeight: 18, marginBottom: 8 },
  option: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.border,
    paddingVertical: 12,
  },
  optionSelected: { backgroundColor: T.goldFill },
  check: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  checkSelected: { backgroundColor: T.gold, borderColor: T.gold },
  optionCopy: { flex: 1, minWidth: 0 },
  optionName: { color: T.text, fontSize: 16, fontWeight: '700' },
  optionMeta: { color: T.muted, fontSize: 13, marginTop: 5 },
  empty: { paddingVertical: 64, alignItems: 'center' },
  emptyText: { color: T.faint, fontSize: 14 },
  previewWrap: { alignItems: 'center', marginTop: 18 },
  previewHint: { color: T.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', paddingHorizontal: 28, marginTop: 12 },
  previewActions: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 20,
    paddingBottom: 34,
    backgroundColor: T.background,
    borderTopWidth: 1,
    borderTopColor: T.borderFaint,
    flexDirection: 'row',
    gap: 10,
  },
  primaryButton: {
    minHeight: 50,
    borderRadius: 12,
    backgroundColor: T.gold,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  primaryButtonText: { color: '#1A1206', fontSize: 16, fontWeight: '800' },
  buttonDisabled: { opacity: 0.45 },
  secondaryButton: {
    minHeight: 50,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  downloadButton: { borderColor: T.goldBorder },
  downloadButtonText: { color: T.gold, fontSize: 14, fontWeight: '700' },
  shareButton: { flex: 1 },
})
