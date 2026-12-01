'use client'

import { useCallback, useEffect, useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { breweryReadRpc, supabase } from '@/lib/supabaseClient'
import type { CategoryWithDrinks, Drink, Settings } from '@/lib/types'
import CategorySection from '@/components/menu/CategorySection'

type RpcErrorPayload = { ok: false; code: 'not_found' | 'suspended'; name?: string }

type DisplayLanguage = 'zh' | 'en'
const DISPLAY_LANGUAGE_KEY = 'nomenu.display.language'

type RpcOkPayload = {
  ok: true
  tenant: { id: string; name: string; name_en?: string | null }
  settings: Settings | null
  categories: Array<{
    id: string
    name: string
    sort_order: number
    enabled: boolean
    created_at: string
    drinks: Drink[]
  }>
}

type DisplayRpcPayload = RpcErrorPayload | RpcOkPayload

function isOkPayload(p: DisplayRpcPayload): p is RpcOkPayload {
  return p.ok === true
}

function localized(language: DisplayLanguage, primary?: string | null, english?: string | null): string {
  if (language === 'en' && english?.trim()) return english.trim()
  return (primary || '').trim()
}

function DisplayLanguageToggle({
  language,
  onChange,
}: {
  language: DisplayLanguage
  onChange: (language: DisplayLanguage) => void
}) {
  return (
    <div className="display-lang" role="group" aria-label={language === 'en' ? 'Language' : '语言'}>
      <button
        type="button"
        aria-pressed={language === 'zh'}
        className={language === 'zh' ? 'is-active' : ''}
        onClick={() => onChange('zh')}
      >
        中文
      </button>
      <button
        type="button"
        aria-pressed={language === 'en'}
        className={language === 'en' ? 'is-active' : ''}
        onClick={() => onChange('en')}
      >
        EN
      </button>
    </div>
  )
}

function DisplayPageContent() {
  const searchParams = useSearchParams()
  const slug = searchParams.get('slug')

  const [categories, setCategories] = useState<CategoryWithDrinks[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [tenantName, setTenantName] = useState<string>('No Menu')
  const [tenantNameEn, setTenantNameEn] = useState<string | null>(null)
  const [language, setLanguage] = useState<DisplayLanguage>('zh')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const stored = window.localStorage.getItem(DISPLAY_LANGUAGE_KEY)
    if (stored === 'zh' || stored === 'en') setLanguage(stored)
  }, [])

  const chooseLanguage = useCallback((next: DisplayLanguage) => {
    setLanguage(next)
    window.localStorage.setItem(DISPLAY_LANGUAGE_KEY, next)
  }, [])

  const loadPayload = useCallback(async (quiet = false) => {
    const rawSlug = slug?.trim() ? slug.trim() : null
    if (!quiet) setLoading(true)
    try {
      const { data, error } = await supabase.rpc(breweryReadRpc('get_public_display_payload'), {
        p_slug: rawSlug,
      })
      if (error) throw error

      const payload = data as DisplayRpcPayload

      if (!isOkPayload(payload)) {
        if (payload.code === 'suspended') {
          setTenantName('此酒吧已暂停服务')
        } else {
          setTenantName('酒吧未找到')
        }
        setTenantNameEn(null)
        setCategories([])
        setSettings(null)
        return
      }

      setTenantName(payload.tenant.name)
      setTenantNameEn(payload.tenant.name_en ?? null)

      const sortedData: CategoryWithDrinks[] = (payload.categories || [])
        .map((category) => ({
          id: category.id,
          name: category.name,
          sort_order: category.sort_order,
          enabled: category.enabled,
          created_at: category.created_at,
          drinks: (category.drinks || [])
            .filter((drink) => drink.enabled === true)
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((drink) => ({
              id: drink.id,
              brand_name: drink.brand_name ?? null,
              brand_name_en: drink.brand_name_en ?? null,
              name: drink.name,
              name_en: drink.name_en ?? null,
              beer_style: drink.beer_style ?? null,
              beer_style_en: drink.beer_style_en ?? null,
              origin_region: drink.origin_region ?? null,
              origin_region_en: drink.origin_region_en ?? null,
              image_url: drink.image_url ?? null,
              volume_ml: drink.volume_ml ?? null,
              price: drink.price,
              price_unit: drink.price_unit,
              price_bottle: drink.price_bottle,
              price_unit_bottle: drink.price_unit_bottle,
              sort_order: drink.sort_order,
              enabled: drink.enabled,
              created_at: drink.created_at,
              category_id: category.id,
              drink_serving_options: (drink.drink_serving_options ?? [])
                .filter((s) => s.is_active !== false)
                .map((s) => ({
                  id: s.id,
                  label: s.label ?? null,
                  volume_ml: s.volume_ml ?? null,
                  price: Number(s.price),
                  serving_type: s.serving_type ?? null,
                  is_default: s.is_default,
                  is_active: s.is_active !== false,
                })),
            })),
        }))
        .filter((category) => category.drinks.length > 0)

      setCategories(sortedData)
      setSettings(payload.settings as Settings | null)
    } catch (e) {
      console.error('Error loading display payload:', e)
      setTenantName('加载失败')
      setTenantNameEn(null)
      setCategories([])
      setSettings(null)
    } finally {
      if (!quiet) setLoading(false)
    }
  }, [slug])

  useEffect(() => {
    loadPayload(false)
  }, [loadPayload])

  useEffect(() => {
    if (settings) {
      document.body.className = ''
      document.body.classList.add(`theme-${settings.theme}`)
    }
  }, [settings])

  useEffect(() => {
    if (!settings?.auto_refresh) return
    const interval = setInterval(() => {
      loadPayload(true)
    }, (settings.refresh_interval || 3600) * 1000)

    return () => clearInterval(interval)
  }, [settings?.auto_refresh, settings?.refresh_interval, loadPayload])

  useEffect(() => {
    const checkIfScrollingNeeded = (): boolean => {
      const documentHeight = Math.max(
        document.body.scrollHeight,
        document.body.offsetHeight,
        document.documentElement.clientHeight,
        document.documentElement.scrollHeight,
        document.documentElement.offsetHeight
      )
      const viewportHeight = window.innerHeight
      return documentHeight > viewportHeight
    }

    if (!checkIfScrollingNeeded()) {
      return
    }

    let direction: 'down' | 'up' = 'down'
    let isPaused = false
    let pauseTimeout: ReturnType<typeof setTimeout> | null = null

    const scrollStep = 1
    const scrollInterval = 80
    const bottomPause = 6000
    const topPause = 3000

    const getScrollTop = (): number => {
      return window.scrollY || window.pageYOffset || 0
    }

    const getScrollBottom = (): number => {
      const documentHeight = Math.max(
        document.body.scrollHeight,
        document.body.offsetHeight,
        document.documentElement.clientHeight,
        document.documentElement.scrollHeight,
        document.documentElement.offsetHeight
      )
      const viewportHeight = window.innerHeight
      return documentHeight - viewportHeight
    }

    const isAtTop = (): boolean => {
      return getScrollTop() <= 0
    }

    const isAtBottom = (): boolean => {
      const scrollTop = getScrollTop()
      const scrollBottom = getScrollBottom()
      return scrollTop >= scrollBottom - 1
    }

    const scroll = (): void => {
      if (isPaused) return

      if (!checkIfScrollingNeeded()) return

      if (direction === 'down') {
        window.scrollBy(0, scrollStep)

        if (isAtBottom()) {
          isPaused = true
          if (pauseTimeout) clearTimeout(pauseTimeout)
          pauseTimeout = setTimeout(() => {
            isPaused = false
            direction = 'up'
            pauseTimeout = null
          }, bottomPause)
        }
      } else {
        window.scrollBy(0, -scrollStep)

        if (isAtTop()) {
          isPaused = true
          if (pauseTimeout) clearTimeout(pauseTimeout)
          pauseTimeout = setTimeout(() => {
            isPaused = false
            direction = 'down'
            pauseTimeout = null
          }, topPause)
        }
      }
    }

    window.scrollTo(0, 0)
    const intervalId = setInterval(scroll, scrollInterval)

    return () => {
      clearInterval(intervalId)
      if (pauseTimeout) clearTimeout(pauseTimeout)
    }
  }, [categories, loading])

  const headerName = localized(language, tenantName, tenantNameEn) || tenantName
  const headerIsLatin = /[A-Za-z]/.test(headerName) && !/[\u3400-\u9fff]/.test(headerName)
  const boardClass = language === 'en' ? 'display-board lang-en' : 'display-board'

  if (loading) {
    return (
      <div className={boardClass}>
        <DisplayLanguageToggle language={language} onChange={chooseLanguage} />
        <header className="brand-header">
          <div className={`brand-name${headerIsLatin ? ' is-latin' : ''}`}>{headerName}</div>
          <div className="brand-sub">COCKTAIL · WHISKY · BEER</div>
        </header>
        <main className="menu-grid">
          <div style={{
            textAlign: 'center',
            padding: '8rem 1rem',
            color: 'inherit',
            opacity: 0.6,
            gridColumn: '1 / -1'
          }}>
            <p style={{ fontSize: '18px', fontWeight: 400 }}>{language === 'en' ? 'Loading...' : '加载中...'}</p>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className={boardClass}>
      <DisplayLanguageToggle language={language} onChange={chooseLanguage} />
      <header className="brand-header">
        <div className={`brand-name${headerIsLatin ? ' is-latin' : ''}`}>{headerName}</div>
        <div className="brand-sub">COCKTAIL · WHISKY · BEER</div>
      </header>
      <main className="menu-grid">
        {categories.length === 0 ? (
          <div style={{
            textAlign: 'center',
            padding: '8rem 1rem',
            color: 'inherit',
            opacity: 0.5,
            gridColumn: '1 / -1'
          }}>
            <p style={{ fontSize: '18px', fontWeight: 400 }}>{language === 'en' ? 'No drinks on the board' : '暂无酒单数据'}</p>
          </div>
        ) : (
          categories.map((category) => (
            <CategorySection
              key={category.id}
              name={category.name}
              drinks={category.drinks}
              language={language}
            />
          ))
        )}
      </main>
    </div>
  )
}

export default function DisplayPage() {
  return (
    <Suspense fallback={
      <>
        <header className="brand-header">
          <div className="brand-name">加载中...</div>
        </header>
      </>
    }>
      <DisplayPageContent />
    </Suspense>
  )
}
