import * as ImageManipulator from 'expo-image-manipulator'
import { Image, Platform } from 'react-native'
import { File } from 'expo-file-system'
import { supabase } from './supabase'

export const TAPLIST_MEDIA_BUCKET = 'taplist-media'

/** Original image accepted from the picker / recognition service. */
export const TAPLIST_IMAGE_SOURCE_MAX_BYTES = 5 * 1024 * 1024

/** Compressed image persisted to media storage (bucket allows 3MiB). */
export const TAPLIST_IMAGE_MAX_BYTES = 2 * 1024 * 1024

const UPLOAD_TIMEOUT_MS = 30_000
const MEDIA_API_BASE_URL = (process.env.EXPO_PUBLIC_MEDIA_API_BASE_URL || 'https://nomenuapp.com')
  .replace(/\/+$/, '')
const COMPRESS_MAX_DIMENSION = 1200
const COMPRESS_QUALITY = 0.75

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp'])

export type LocalImageAsset = {
  uri: string
  mimeType?: string | null
  fileName?: string | null
  fileSize?: number | null
}

function createUploadId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

function extensionForMime(mime: string): string {
  if (mime === 'image/png') return 'png'
  if (mime === 'image/webp') return 'webp'
  return 'jpg'
}

function normalizeMime(mime: string | null | undefined, fileName?: string | null): string {
  const raw = (mime || '').toLowerCase().trim()
  if (ALLOWED_MIME.has(raw)) return raw
  if (raw === 'image/jpg') return 'image/jpeg'

  const lower = (fileName || '').toLowerCase()
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'

  // ImagePicker with quality usually yields JPEG; default when type is missing.
  return 'image/jpeg'
}

export function assertImageAsset(
  asset: LocalImageAsset,
  maxBytes = TAPLIST_IMAGE_SOURCE_MAX_BYTES,
): string {
  const mime = normalizeMime(asset.mimeType, asset.fileName)
  if (!ALLOWED_MIME.has(mime)) {
    throw new Error('仅支持 JPEG、PNG、WebP 图片')
  }
  if (asset.fileSize != null && asset.fileSize > maxBytes) {
    throw new Error(
      `图片不能超过 ${Math.round(maxBytes / 1024 / 1024)}MB，请换一张或压缩后再传`,
    )
  }
  return mime
}

/** Map storage/network failures to short Chinese copy for owners. */
export function translateImageUploadError(raw: unknown): string {
  const message = String(
    (raw as { message?: unknown })?.message ?? raw ?? '',
  ).trim()
  const lower = message.toLowerCase()

  if (
    !message ||
    lower.includes('network request failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('network error') ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('the internet connection appears to be offline') ||
    lower.includes('nsurlerrordomain') ||
    lower.includes('fetch failed')
  ) {
    return '网络较慢或中断，图片没传上去。请稍后再试，或换个网络环境后重新选择图片。'
  }

  if (lower.includes('payload too large') || lower.includes('entity too large') || lower.includes('413')) {
    return `图片不能超过 ${Math.round(TAPLIST_IMAGE_MAX_BYTES / 1024 / 1024)}MB，请换一张或压缩后再传`
  }

  // Already localized (assertImageAsset / our throws)
  if (/[\u4e00-\u9fff]/.test(message)) return message

  return '图片上传失败，请稍后再试。'
}

async function compressImage(uri: string): Promise<{ uri: string; width: number; height: number }> {
  const sourceWidth = await new Promise<number>((resolve, reject) => {
    Image.getSize(uri, (width) => resolve(width), reject)
  })
  const actions: ImageManipulator.Action[] =
    sourceWidth > COMPRESS_MAX_DIMENSION
      ? [{ resize: { width: COMPRESS_MAX_DIMENSION } }]
      : []
  const result = await ImageManipulator.manipulateAsync(
    uri,
    actions,
    { compress: COMPRESS_QUALITY, format: ImageManipulator.SaveFormat.JPEG },
  )
  return result
}

async function readAssetBytes(uri: string): Promise<ArrayBuffer> {
  const res = await fetch(uri)
  if (!res.ok) throw new Error('无法读取所选图片')
  return res.arrayBuffer()
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out')), ms)
    promise.then(
      (v) => { clearTimeout(timer); resolve(v) },
      (e) => { clearTimeout(timer); reject(e) },
    )
  })
}

async function uploadTaplistImageFromAsset(
  path: string,
  asset: LocalImageAsset,
  preparedJpeg = false,
): Promise<string> {
  try {
    assertImageAsset(asset)

    const uri = preparedJpeg ? asset.uri : (await compressImage(asset.uri)).uri
    const bytes = preparedJpeg && Platform.OS !== 'web'
      ? await new File(uri).arrayBuffer()
      : await readAssetBytes(uri)
    if (preparedJpeg) {
      const header = new Uint8Array(bytes, 0, Math.min(3, bytes.byteLength))
      if (header[0] !== 0xff || header[1] !== 0xd8 || header[2] !== 0xff) {
        throw new Error('裁剪文件不是有效的 JPEG，请重新选择 Logo')
      }
    }
    if (bytes.byteLength > TAPLIST_IMAGE_MAX_BYTES) {
      throw new Error(
        `图片不能超过 ${Math.round(TAPLIST_IMAGE_MAX_BYTES / 1024 / 1024)}MB，请换一张或压缩后再传`,
      )
    }

    const uploadPath = path.replace(/\.[^.]+$/, '.jpg')
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
    if (sessionError) throw sessionError
    const accessToken = sessionData.session?.access_token
    if (!accessToken) throw new Error('登录已过期，请重新登录')

    const signingResponse = await withTimeout(fetch(`${MEDIA_API_BASE_URL}/api/media/upload-url`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        tenantId: uploadPath.split('/')[2],
        objectPath: uploadPath,
        contentType: 'image/jpeg',
        contentLength: bytes.byteLength,
      }),
    }), UPLOAD_TIMEOUT_MS)
    const signingBody = await signingResponse.json().catch(() => null) as {
      uploadUrl?: string
      cdnUrl?: string
      requiredHeaders?: Record<string, string>
      message?: string
    } | null
    if (!signingResponse.ok || !signingBody?.uploadUrl || !signingBody.cdnUrl) {
      throw new Error(signingBody?.message || '无法生成图片上传地址')
    }

    const uploadResponse = await withTimeout(fetch(signingBody.uploadUrl, {
      method: 'PUT',
      headers: signingBody.requiredHeaders || { 'Content-Type': 'image/jpeg' },
      body: bytes,
    }), UPLOAD_TIMEOUT_MS)
    if (!uploadResponse.ok) throw new Error('图片上传失败')
    return signingBody.cdnUrl
  } catch (e) {
    throw new Error(translateImageUploadError(e))
  }
}

/**
 * Upload a local gallery image to taplist-media and return its public URL.
 * Path: prod/tenants/{tenantId}/drinks/{drinkId}/{uploadId}.jpg
 */
export async function uploadDrinkImageFromAsset(
  tenantId: string,
  drinkId: string,
  asset: LocalImageAsset,
): Promise<string> {
  const mime = assertImageAsset(asset)
  const ext = extensionForMime(mime)
  const path = `prod/tenants/${tenantId}/drinks/${drinkId}/${createUploadId()}.${ext}`
  return uploadTaplistImageFromAsset(path, asset)
}

export function uploadTenantLogo(tenantId: string, squareJpegUri: string): Promise<string> {
  return uploadTaplistImageFromAsset(
    `prod/tenants/${tenantId}/logos/${createUploadId()}.jpg`,
    { uri: squareJpegUri, mimeType: 'image/jpeg' },
    true,
  )
}

/** Path: prod/tenants/{tenantId}/covers/{uploadId}.jpg */
export async function uploadTenantCoverImageFromAsset(
  tenantId: string,
  asset: LocalImageAsset,
): Promise<string> {
  const mime = assertImageAsset(asset)
  const ext = extensionForMime(mime)
  const path = `prod/tenants/${tenantId}/covers/${createUploadId()}.${ext}`
  return uploadTaplistImageFromAsset(path, asset)
}

/**
 * Path: prod/events/{tenantId}/{eventId}/{uploadId}.jpg
 */
export async function uploadEventImageFromAsset(
  tenantId: string,
  eventId: string,
  asset: LocalImageAsset,
): Promise<string> {
  const mime = assertImageAsset(asset)
  const ext = extensionForMime(mime)
  const path = `prod/events/${tenantId}/${eventId}/${createUploadId()}.${ext}`
  return uploadTaplistImageFromAsset(path, asset)
}
