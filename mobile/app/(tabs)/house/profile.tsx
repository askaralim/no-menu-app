import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  View,
  Text,
  StyleSheet,
  Alert,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Platform,
} from 'react-native'
import { LogoCropEditor } from '../../../components/house/LogoCropEditor'
import * as ImagePicker from 'expo-image-picker'
import { useRouter } from 'expo-router'
import { useAuth } from '../../../lib/authProvider'
import { THEME, SPACING, RADIUS } from '../../../lib/theme'
import { Screen, SectionLabel, Card, Button, Field } from '../../../components/ui'
import { HouseSubheader } from '../../../components/house/HouseSubheader'
import {
  getBarTagCatalog,
  groupTagsByCategory,
  loadTenantStorefront,
  saveTenantStorefront,
  type BarTagDefinition,
} from '../../../lib/tenantStorefrontApi'
import {
  TAPLIST_IMAGE_SOURCE_MAX_BYTES,
  translateImageUploadError,
  uploadTenantCoverImageFromAsset,
  uploadTenantLogo,
  type LocalImageAsset,
} from '../../../lib/taplistMedia'

export default function HouseProfileScreen() {
  const { tenantId, user } = useAuth()
  if (!tenantId || !user) return <Screen><HouseSubheader title="基本信息" /></Screen>
  return <ProfileForm key={user.id + tenantId} tenantId={tenantId} />
}

function ProfileForm({ tenantId }: { tenantId: string }) {
  const router = useRouter()
  const { refreshMembership } = useAuth()
  const mounted = useRef(true)
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [district, setDistrict] = useState('')
  const [address, setAddress] = useState('')
  const [description, setDescription] = useState('')
  const [catalog, setCatalog] = useState<BarTagDefinition[]>([])
  const [selectedKeys, setSelectedKeys] = useState<string[]>([])
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(null)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [failedLogoUri, setFailedLogoUri] = useState<string | null>(null)
  const [pendingLogo, setPendingLogo] = useState<string | null>(null)
  const previewLogo = pendingLogo || logoUrl
  const [logoSource, setLogoSource] = useState<{ uri: string; ratio: number } | null>(null)
  const [pendingCover, setPendingCover] = useState<LocalImageAsset | null>(null)

  const load = useCallback(async () => {
    setLoadError('')
    setLoading(true)
    try {
      const [store, tags] = await Promise.all([
        loadTenantStorefront(tenantId),
        getBarTagCatalog(),
      ])
      if (!mounted.current) return
      setDisplayName(store.display_name || '')
      setDistrict(store.district || '')
      setAddress(store.address || '')
      setDescription(store.description || '')
      setCoverImageUrl(store.cover_image_url)
      setPendingCover(null)
      setLogoUrl(store.logo_url)
      setPendingLogo(null)
      setSelectedKeys(store.tag_keys)
      setCatalog(tags)
    } catch (e: any) {
      if (mounted.current) setLoadError(e?.message || '门店资料读取失败')
    } finally {
      if (mounted.current) setLoading(false)
    }
  }, [tenantId])

  useEffect(() => {
    mounted.current = true
    void load()
    return () => { mounted.current = false }
  }, [load])

  const grouped = useMemo(() => groupTagsByCategory(catalog), [catalog])

  const toggleTag = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    )
  }

  const handleSave = async () => {
    if (!tenantId || saving) return
    setSaving(true)
    try {
      const uploadedLogoUrl = pendingLogo ? await uploadTenantLogo(tenantId, pendingLogo) : undefined
      const uploadedCoverUrl = pendingCover
        ? await uploadTenantCoverImageFromAsset(tenantId, pendingCover)
        : undefined
      if (!mounted.current) return
      await saveTenantStorefront(tenantId, {
        display_name: displayName,
        district,
        address,
        description,
        tag_keys: selectedKeys,
        cover_image_url: uploadedCoverUrl,
        logo_url: uploadedLogoUrl,
      })
      if (!mounted.current) return
      if (uploadedLogoUrl) {
        setLogoUrl(uploadedLogoUrl)
        setPendingLogo(null)
      }
      await refreshMembership()
      if (!mounted.current) return
      Alert.alert('已保存', '门店资料已更新', [
        {
          text: '好的',
          onPress: () => router.dismissTo('/(tabs)/house'),
        },
      ])
    } catch (e: any) {
      if (mounted.current) Alert.alert('保存失败', e?.message || '请重试')
    } finally {
      if (mounted.current) setSaving(false)
    }
  }

  const ensurePhotoLibraryPermission = async (): Promise<boolean> => {
    if (Platform.OS === 'web') return true
    const current = await ImagePicker.getMediaLibraryPermissionsAsync()
    if (current.granted) return true
    if (!current.canAskAgain) {
      Alert.alert('需要相册权限', '请在系统设置中允许访问相册，以便上传门店图片。')
      return false
    }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      Alert.alert('需要相册权限', '请在系统设置中允许访问相册。')
      return false
    }
    return true
  }

  const pickImage = async (kind: 'cover' | 'logo') => {
    if (saving || !(await ensurePhotoLibraryPermission())) return
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: kind === 'logo' ? 1 : 0.8,
        exif: false,
      })
      if (result.canceled || !result.assets?.[0]) return
      const asset = result.assets[0]
      if (asset.fileSize != null && asset.fileSize > TAPLIST_IMAGE_SOURCE_MAX_BYTES) {
        Alert.alert('图片过大', '原图不能超过 5MB，请换一张或压缩后再传。')
        return
      }
      if (kind === 'logo') {
        const size = asset.width > 0 && asset.height > 0 ? asset : await Image.getSize(asset.uri)
        if (!(size.width > 0 && size.height > 0)) throw new Error('无法读取 Logo 尺寸')
        setLogoSource({ uri: asset.uri, ratio: size.width / size.height })
        return
      }
      setPendingCover({
        uri: asset.uri,
        mimeType: asset.mimeType,
        fileName: asset.fileName,
        fileSize: asset.fileSize,
      })
    } catch (error) {
      Alert.alert('图片选择失败', translateImageUploadError(error))
    }
  }

  if (loading) {
    return (
      <Screen>
        <HouseSubheader title="基本信息" />
        <ActivityIndicator color={THEME.gold} style={{ marginTop: 40 }} />
      </Screen>
    )
  }

  if (loadError) return (
    <Screen><HouseSubheader title="基本信息" /><Text style={styles.hint}>{loadError}</Text>
      <Button label="重新读取" onPress={load} />
    </Screen>
  )

  return (
    <Screen scroll keyboard>
      <HouseSubheader title="基本信息" />
      <Card>
        <Field label="展示名" value={displayName} onChangeText={setDisplayName} placeholder="顾客看到的店名" />
        <Field label="区域商圈" value={district} onChangeText={setDistrict} placeholder="如 静安 / 武康路" />
        <Field label="地址" value={address} onChangeText={setAddress} placeholder="详细地址" />
        <SectionLabel>营业时间</SectionLabel>
        <Button label="每周营业安排" variant="secondary" icon="time-outline" disabled={saving}
          onPress={() => router.push('/(tabs)/house/hours')} />
        <Field
          label="简介"
          value={description}
          onChangeText={setDescription}
          placeholder="一句话介绍门店"
          multiline
          style={{ marginTop: SPACING.md, marginBottom: 0 }}
        />
      </Card>

      <SectionLabel>门店 Logo</SectionLabel>
      <Card>
        <Text style={styles.hint}>可选，原图最多 5MB。选择图片后可调整方形裁剪范围和底色。</Text>
        {previewLogo && (previewLogo === failedLogoUri ? (
          <Text style={styles.logoError}>Logo 加载失败，请重新打开页面或更换图片。</Text>
        ) : (
          <Image key={previewLogo} source={{ uri: previewLogo }} style={styles.logoPreview} resizeMode="contain"
            onError={() => setFailedLogoUri(previewLogo)} />
        ))}
        {pendingLogo ? <Text style={styles.pendingHint}>保存门店资料后生效</Text> : null}
        <Button label={pendingLogo || logoUrl ? '更换 Logo' : '选择 Logo'} variant="secondary"
          disabled={saving} onPress={() => void pickImage('logo')} />
      </Card>

      {logoSource && <LogoCropEditor source={logoSource} onCancel={() => setLogoSource(null)}
        onConfirm={uri => { setPendingLogo(uri); setLogoSource(null) }} />}

      <SectionLabel>门店图片</SectionLabel>
      <Card>
        <Text style={styles.hint}>
          建议上传横图，优先使用 4:3（如 1600 × 1200）。首页会按接近 16:9 裁切，请把门头或主体放在画面中央，并在上下预留空间。
        </Text>
        {pendingCover?.uri || coverImageUrl ? (
          <Image
            source={{ uri: pendingCover?.uri || coverImageUrl || '' }}
            style={styles.coverPreview}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.coverPlaceholder}>
            <Text style={styles.coverPlaceholderText}>尚未上传门店图片</Text>
          </View>
        )}
        <Button
          label={pendingCover || coverImageUrl ? '更换图片' : '从相册选择'}
          variant="secondary"
          icon="image-outline"
          disabled={saving}
          onPress={() => void pickImage('cover')}
          style={{ marginTop: SPACING.md }}
        />
        {pendingCover ? <Text style={styles.pendingHint}>新图片将在保存门店资料时上传。</Text> : null}
      </Card>

      {catalog.length > 0 ? (
        <>
          <SectionLabel>标签</SectionLabel>
          <Card>
            <Text style={styles.hint}>建议选择 3–6 个最能代表门店的标签；标签定义由后台维护。</Text>
            {Object.keys(grouped).map((cat) => (
              <View key={cat} style={{ marginTop: SPACING.md }}>
                <Text style={styles.catLabel}>{cat}</Text>
                <View style={styles.tagRow}>
                  {grouped[cat].map((t) => {
                    const on = selectedKeys.includes(t.key)
                    return (
                      <TouchableOpacity
                        key={t.key}
                        onPress={() => toggleTag(t.key)}
                        style={[styles.tagChip, on && styles.tagChipOn]}
                      >
                        <Text style={[styles.tagText, on && styles.tagTextOn]}>{t.label_zh}</Text>
                      </TouchableOpacity>
                    )
                  })}
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <Button
        label="保存"
        icon="checkmark-outline"
        onPress={() => void handleSave()}
        loading={saving}
        style={{ marginTop: SPACING.lg }}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  hint: { color: THEME.muted, fontSize: 13, lineHeight: 19, marginBottom: SPACING.sm },
  catLabel: { color: THEME.faint, fontSize: 12, marginBottom: SPACING.sm },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  tagChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  tagChipOn: { backgroundColor: THEME.goldFill, borderColor: THEME.goldBorder },
  tagText: { color: THEME.muted, fontSize: 13 },
  tagTextOn: { color: THEME.gold, fontWeight: '600' },
  logoPreview: { alignSelf: 'center', width: 180, height: 180, marginVertical: SPACING.sm },
  logoError: { color: THEME.muted, textAlign: 'center', marginVertical: SPACING.sm },
  coverPreview: { width: '100%', aspectRatio: 4 / 3, borderRadius: RADIUS.md },
  coverPlaceholder: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: RADIUS.md,
    backgroundColor: THEME.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverPlaceholderText: { color: THEME.faint, fontSize: 13 },
  pendingHint: { color: THEME.gold, fontSize: 12, marginTop: SPACING.sm },
})
