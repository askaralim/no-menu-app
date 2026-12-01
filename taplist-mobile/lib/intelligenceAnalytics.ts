import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Session } from '@supabase/supabase-js'
import Constants from 'expo-constants'
import { randomUUID } from 'expo-crypto'
import { useSyncExternalStore } from 'react'
import { AppState, Platform } from 'react-native'

import { INTELLIGENCE_ENABLED, IntelligenceError, intelligenceRequest } from '@/lib/intelligenceHttp'
import { getTaplistSupabase } from '@/lib/supabase'

const STORAGE = '@taplist/intelligence_outbox_v1'
const MAX_AGE = 7 * 86400_000
const IDLE = 30 * 60_000
type Payload = Record<string, unknown>
type Event = Payload & { event_id: string; occurred_at: string }
type Operation = {
  owner: string
  payload: { operation_id: string; action: 'link' | 'unlink'; installation_id: string; session_id: string; session_started_at: string; occurred_at: string }
}
export type AnalyticsContext = { installation_id: string; session_id: string; session_started_at: string }
type State = { ready: boolean; owner: string | null; revision: number; analytics: AnalyticsContext | null }
let state: State = { ready: false, owner: null, revision: 0, analytics: null }
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const useIntelligenceContext = () => useSyncExternalStore(subscribe, () => state, () => state)
export const intelligenceContext = () => state
type VisitLanguage = 'zh' | 'en'
let visitLanguage: VisitLanguage | null = null
const visitKeys = new Set<string>()
let consent = false
let installation: string | null = null
let authSession: Session | null = null
let events: Event[] = []
let operations: Operation[] = []
let started = false
let initializing: Promise<void> | null = null
let lastActivity = 0
let saving = Promise.resolve()
let flushing = false
let linking = false
let flushTimer: ReturnType<typeof setTimeout> | null = null
let flushDue = 0
let retryAt = 0
let identityRetryAt = 0
let failures = 0
let consentEpoch = 0
const seen = new Set<string>()

function publish(update: Partial<State>) {
  state = { ...state, ...update }
  listeners.forEach((listener) => listener())
}

// Coalesce active browsing into short batches; never reset the deadline on
// every new event. The 15s interval below is only a recovery fallback.
function scheduleFlush(delay = 3000) {
  if (!consent || AppState.currentState !== 'active') return
  const due = Date.now() + delay
  if (flushTimer !== null && flushDue <= due) return
  if (flushTimer !== null) clearTimeout(flushTimer)
  flushDue = due
  flushTimer = setTimeout(() => {
    flushTimer = null
    void flushIntelligenceEvents()
  }, Math.max(0, delay))
}

function persist() {
  const value = consent && installation ? JSON.stringify({ installation, events, operations }) : null
  saving = saving.catch(() => {}).then(async () => {
    if (value) await AsyncStorage.setItem(STORAGE, value)
    else await AsyncStorage.removeItem(STORAGE)
  }).catch(() => {})
}

function newSession() {
  const analytics = consent && installation ? {
    installation_id: installation, session_id: randomUUID(), session_started_at: new Date().toISOString(),
  } : null
  lastActivity = Date.now()
  visitKeys.clear()
  seen.clear()
  pendingNavigation = []
  publish({ analytics, revision: state.revision + 1 })
  if (analytics && state.owner) {
    operations.push({ owner: state.owner, payload: {
      operation_id: randomUUID(), action: 'link', ...analytics, occurred_at: analytics.session_started_at,
    } })
    persist()
    void flushIntelligenceEvents()
  }
}

function acceptAuth(session: Session | null) {
  const owner = session?.user.id || null
  const previous = authSession
  authSession = session
  if (owner !== state.owner) {
    const context = state.analytics
    // Close the old interval with the old account's token only. Never reuse an
    // operation under the next account. Session rotation also bounds producers.
    if (context && previous && consent) {
      const operation: Operation = { owner: previous.user.id, payload: {
        operation_id: randomUUID(), action: 'unlink', ...context, occurred_at: new Date().toISOString(),
      } }
      operations.push(operation)
      void intelligenceRequest('/api/analytics/v1/identity-operations', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${previous.access_token}` },
        body: JSON.stringify(operation.payload),
      }).then(() => {
        operations = operations.filter((item) => item !== operation)
        persist()
      }).catch(() => {})
    }
    identityRetryAt = 0
    state = { ...state, owner }
    newSession()
  }
  publish({ ready: true })
}

export async function initializeIntelligence(enabled: boolean) {
  if (initializing) return initializing
  initializing = (async () => {
    if (!INTELLIGENCE_ENABLED) { publish({ ready: true }); return }
    await setIntelligenceConsent(enabled)
    if (started) return
    started = true
    getTaplistSupabase().auth.onAuthStateChange((_event, session) => {
      // Do not call Supabase again inside its auth callback.
      setTimeout(() => acceptAuth(session), 0)
    })
    AppState.addEventListener('change', (status) => {
      if (status === 'active') { touchIntelligenceSession(); recordConsumerOpen(); recordConsumerVisit(); void flushIntelligenceEvents() }
      else {
        if (status === 'background') foregroundRecorded = false
        if (flushTimer !== null) clearTimeout(flushTimer)
        flushTimer = null
        persist()
        // Best effort only: iOS may suspend immediately; disk remains the fallback.
        void flushIntelligenceEvents()
      }
    })
    setInterval(() => {
      if (AppState.currentState === 'active') { recordConsumerVisit(); void flushIntelligenceEvents() }
    }, 15_000)
    // Resume a persisted outbox on cold start, not at the next interval tick.
    void flushIntelligenceEvents()
  })().catch(() => { publish({ ready: true }) })
  return initializing
}

export async function setIntelligenceConsent(enabled: boolean) {
  const epoch = ++consentEpoch
  consent = enabled && INTELLIGENCE_ENABLED
  if (!consent) {
    installation = null
    events = []
    operations = []
    retryAt = 0
    identityRetryAt = 0
    failures = 0
    if (flushTimer !== null) clearTimeout(flushTimer)
    flushTimer = null
    newSession()
    persist()
    return
  }
  if (!installation) {
    try {
      const stored = JSON.parse(await AsyncStorage.getItem(STORAGE) || 'null')
      if (epoch !== consentEpoch) return
      if (stored && isUUID(stored.installation)) {
        installation = stored.installation
        events = Array.isArray(stored.events) ? stored.events.filter((event: Event) => isUUID(event.event_id) && Date.parse(event.occurred_at) > Date.now() - MAX_AGE).slice(-200) : []
        operations = Array.isArray(stored.operations) ? stored.operations.filter((op: Operation) => op.payload?.installation_id === installation && Date.parse(op.payload.occurred_at) > Date.now() - MAX_AGE).slice(-200) : []
      }
    } catch { /* Corrupt or unavailable storage must not affect browsing. */ }
    if (epoch !== consentEpoch) return
    installation ||= randomUUID()
  }
  newSession()
  persist()
}

export function touchIntelligenceSession() {
  try {
    if (consent && Date.now() - lastActivity > IDLE) newSession()
    lastActivity = Date.now()
  } catch { /* Optional session creation cannot break a business callback. */ }
  return state.analytics
}

function enqueue(payload: Payload, context: AnalyticsContext | null | undefined = undefined): boolean {
  try {
  if (context === undefined) context = touchIntelligenceSession()
  if (!consent || !context || context.session_id !== state.analytics?.session_id) return false
  const event: Event = {
    environment: __DEV__ ? 'develop' : 'release', ...payload, event_id: randomUUID(), schema_version: 1, occurred_at: new Date().toISOString(),
    session_id: context.session_id, session_started_at: context.session_started_at,
  }
  // Every producer below has bounded identifiers, never user-entered text.
  if (JSON.stringify(event).length > 2000) return false
  events = [...events.filter((item) => Date.parse(item.occurred_at) > Date.now() - MAX_AGE), event].slice(-200)
  persist()
  if (events.length >= 20) scheduleFlush(0)
  else scheduleFlush()
  return true
  } catch { return false }
}

// One event per session and Beijing day, including a visible app spanning midnight.
export function recordConsumerVisit() {
  if (!consent || AppState.currentState !== 'active' || !state.analytics || !visitLanguage) return false
  const day = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
  const key = `${state.analytics.session_id}:${day}:${visitLanguage}`
  if (visitKeys.has(key)) return false
  if (!enqueue({ event_name: 'consumer_visit', environment: __DEV__ ? 'develop' : 'release', language: visitLanguage }, state.analytics)) return false
  visitKeys.add(key)
  return true
}

export function setIntelligenceLanguage(language: VisitLanguage) {
  visitLanguage = language
}

// Identity and raw delivery have independent locks/backoff. A slow or failed
// identity call must not delay raw events; attribution is reconciled server-side.
export async function flushIntelligenceEvents() {
  await Promise.all([flushIdentityOperations(), flushRawEvents()])
}

async function flushIdentityOperations() {
  const session = authSession
  if (!consent || !installation || linking || !session?.expires_at
    || session.expires_at * 1000 <= Date.now() || Date.now() < identityRetryAt) return
  linking = true
  const epoch = consentEpoch
  try {
    operations = operations.filter((op) => Date.parse(op.payload.occurred_at) > Date.now() - MAX_AGE).slice(-200)
    for (const operation of operations.filter((op) => op.owner === session.user.id)) {
      if (epoch !== consentEpoch || authSession?.user.id !== session.user.id) return
      try {
        await intelligenceRequest('/api/analytics/v1/identity-operations', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify(operation.payload),
        })
        if (epoch !== consentEpoch) return
        operations = operations.filter((item) => item !== operation)
        identityRetryAt = 0
      } catch (error) {
        if (epoch !== consentEpoch) return
        if (error instanceof IntelligenceError && [400, 403, 409, 422].includes(error.status)) {
          operations = operations.filter((item) => item !== operation)
        } else {
          identityRetryAt = Date.now() + Math.max(30_000, error instanceof IntelligenceError ? error.retryAfter : 0)
          break
        }
      }
      persist()
    }
  } finally {
    linking = false
    persist()
    if (operations.some((op) => op.owner === authSession?.user.id)) scheduleFlush(Math.max(3000, identityRetryAt - Date.now()))
  }
}

async function flushRawEvents() {
  if (!consent || !installation || flushing || Date.now() < retryAt) return
  flushing = true
  const epoch = consentEpoch
  try {
    events = events.filter((event) => Date.parse(event.occurred_at) > Date.now() - MAX_AGE)
    // Drain a bounded queue sequentially without waiting another 15s per batch.
    for (let sent = 0; sent < 10 && events.length; sent++) {
      if (epoch !== consentEpoch) return
      const batch = events.slice(0, 20)
      const result = await intelligenceRequest<{
        accepted: string[]; duplicates: string[]; rejected: { event_id: string | null; event_index: number; retryable: boolean }[]
      }>('/api/analytics/v1/events/batch', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ batch_id: randomUUID(), installation_id: installation,
          client: { application: 'taplist', platform: Platform.OS, app_version: Constants.expoConfig?.version || 'unknown' }, events: batch }),
      })
      if (epoch !== consentEpoch) return
      const removed = new Set([...(result.accepted || []), ...(result.duplicates || [])])
      for (const rejection of result.rejected || []) {
        const id = rejection.event_id || batch[rejection.event_index]?.event_id
        if (!rejection.retryable && id) removed.add(id)
      }
      events = events.filter((event) => !removed.has(event.event_id))
      failures = 0
      retryAt = 0
      persist() // Save acknowledgements after every batch, including before suspension.
      if (batch.some((event) => !removed.has(event.event_id))) {
        // A partial retryable response must not spin or drop original event IDs.
        retryAt = Date.now() + 3000
        break
      }
    }
  } catch (error) {
    if (epoch !== consentEpoch) return
    failures++
    retryAt = Date.now() + Math.max(Math.min(300_000, 2 ** Math.min(failures, 8) * 1_000), error instanceof IntelligenceError ? error.retryAfter : 0)
  } finally {
    flushing = false
    persist()
    if (events.length) scheduleFlush(Math.max(1000, retryAt - Date.now()))
  }
}

export function isUUID(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

let cityDirectory = new Map<string, string>()
let foregroundRecorded = false
export function recordConsumerOpen() {
  try {
    if (foregroundRecorded || !consent || !state.analytics || AppState.currentState !== 'active') return
    if (enqueue({ event_name: 'consumer_open' })) foregroundRecorded = true
  } catch { /* Analytics cannot affect navigation. */ }
}
export function recordConsumerAction(action: 'search_completed' | 'tap_succeeded' | 'follow_succeeded', fields: Payload = {}) {
  try {
    const properties: Payload = { event_name: 'consumer_action', action }
    if (isUUID(fields.tenant_id)) properties.tenant_id = fields.tenant_id
    for (const key of ['created_drink','created_venue']) if (typeof fields[key] === 'boolean') properties[key] = fields[key]
    enqueue(properties)
  } catch { /* Never propagate into a successful business mutation. */ }
}
let selectedCity: string | null = null
export function setIntelligenceCities(cities: { source_city: string; city_code: string }[]) {
  cityDirectory = new Map(cities.map((city) => [city.source_city, city.city_code]))
}
export function setIntelligenceCity(city: string | null) { selectedCity = city }
const cityCode = (city: unknown) => typeof city === 'string' ? cityDirectory.get(city) || null : null

export function recordCityChanged(fromCity: unknown, toCity: unknown) {
  const to = cityCode(toCity)
  if (to && fromCity !== toCity) enqueue({ event_name: 'city_changed', source: 'city_picker', selected_city_code: to,
    from_city_code: cityCode(fromCity), to_city_code: to })
}

type Navigation = { name: string; ids: Record<string, string>; source: string; at: number }
let pendingNavigation: Navigation[] = []
const validIds = (properties: Payload) => Object.fromEntries(Object.entries(properties).filter(([, value]) => isUUID(value))) as Record<string, string>

type SearchContext = { city: string; city_code?: string; requestId?: string }
type SearchStage = 'discovery' | 'query' | 'pagination'
type SearchIntent = 'bar' | 'beer' | 'brewery' | 'style' | 'brewery_style'

function searchContextFields(search: SearchContext) {
  const code = search.city_code
  return {
    selected_city_code: code && code.length <= 64 && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(code) ? code : cityCode(search.city),
    ...(isUUID(search.requestId) ? { search_id: search.requestId } : {}),
  }
}

export function recordSearchCompleted(
  context: SearchContext, filter: 'text' | 'style' | 'brewery', count: number, intent?: SearchIntent,
) {
  enqueue({ event_name: 'consumer_action', action: 'search_completed', search: {
    ...searchContextFields(context), source: filter === 'brewery' ? 'brewery_directory' : 'search',
    filter_type: filter, result_count: count, ...(intent ? { intent } : {}),
  } })
}

export function recordSearchFailure(city: string, stage: SearchStage) {
  enqueue({ event_name: 'search_failed', source: 'search', selected_city_code: cityCode(city), stage })
}

export function recordSearchResultOpened(
  type: 'beer' | 'bar' | 'brewery',
  position: number | undefined,
  context: SearchContext,
  properties: Payload = {},
  source: 'search_result' | 'search_alternate' | 'brewery_directory' = 'search_result',
) {
  const alternate = source === 'search_alternate'
  if (alternate ? position !== undefined || type === 'beer' : position == null || !Number.isInteger(position) || position < 1) return
  const ids = type === 'bar' ? validIds({ tenant_id: properties.tenant_id })
    : type === 'brewery' ? validIds({ company_id: properties.company_id })
    : validIds({ product_id: properties.product_id, source_drink_id: properties.source_drink_id })
  if ((!alternate && type === 'bar' && !ids.tenant_id) || (type === 'beer' && !ids.product_id && !ids.source_drink_id)) return
  const queued = enqueue({
    event_name: 'search_result_opened', source, ...searchContextFields(context),
    result: { type, ...ids }, ...(position === undefined ? {} : { display_position: position }),
  })
  if (queued && !alternate && (type === 'bar' || type === 'beer')) rememberNavigation(type === 'bar' ? 'bar_opened' : 'beer_opened', ids, source)
}

function rememberNavigation(name: string, ids: Record<string, string>, source: string) {
  const at = Date.now()
  pendingNavigation = [...pendingNavigation.filter(nav => at - nav.at < 30_000), { name, ids, source, at }].slice(-10)
}

// Existing PostHog click sites supply navigation context. Detail pages emit the
// first-party opened event only after the resource actually loads.
export function observeIntelligenceClick(name: string, properties: Payload) {
  if (!consent) return
  touchIntelligenceSession()
  if (name === 'drink_light_succeeded') { recordConsumerAction('tap_succeeded', properties); return }
  const source = typeof properties.source === 'string' ? properties.source : 'direct'
  const ids = validIds({ tenant_id: properties.tenant_id, product_id: properties.product_id,
    source_drink_id: properties.drink_id, activity_id: properties.event_id })
  if (['beer_opened', 'bar_opened', 'event_opened'].includes(name)) {
    rememberNavigation(name === 'event_opened' ? 'activity_opened' : name, ids, source)
  } else if (name === 'apple_maps_opened' && isUUID(properties.destination_tenant_id || properties.tenant_id)) {
    enqueue({ event_name: 'map_navigation_clicked', source, selected_city_code: cityCode(selectedCity),
      tenant_id: properties.destination_tenant_id || properties.tenant_id, provider: 'apple_maps' })
  } else if (name === 'city_changed') {
    recordCityChanged(properties.from_city, properties.to_city)
  }
}

export function recordDetailOpened(name: 'beer_opened' | 'bar_opened' | 'activity_opened', properties: Payload, source = 'direct') {
  if (!consent) return
  touchIntelligenceSession()
  const ids = validIds(properties)
  if (name === 'beer_opened' ? !ids.product_id && !ids.source_drink_id : name === 'bar_opened' ? !ids.tenant_id : !ids.activity_id) return
  const match = [...pendingNavigation].reverse().find((nav) => nav.name === name && Date.now() - nav.at < 30_000 && (
    name === 'bar_opened' ? nav.ids.tenant_id === ids.tenant_id : name === 'activity_opened' ? nav.ids.activity_id === ids.activity_id
      : (ids.source_drink_id && nav.ids.source_drink_id === ids.source_drink_id) || (ids.product_id && nav.ids.product_id === ids.product_id)
  ))
  if (match) pendingNavigation = pendingNavigation.filter((nav) => nav !== match)
  enqueue({ event_name: name, ...ids, source: match?.source || source, selected_city_code: cityCode(selectedCity) })
}

export function recordFeedEvent(name: 'feed_shown' | 'feed_item_impression' | 'feed_item_opened',
  instance: string, context: AnalyticsContext | null, itemId?: string, position?: number, duration?: number) {
  touchIntelligenceSession()
  if (!context || context.session_id !== state.analytics?.session_id) return
  const dedup = `${instance}:${name}:${itemId || ''}`
  if (name !== 'feed_item_opened' && seen.has(dedup)) return
  const queued = enqueue({ event_name: name,
    feed: { feed_instance_id: instance, ...(itemId ? { item_id: itemId, display_position: position } : {}) },
    ...(name === 'feed_item_impression' ? { properties: { visible_duration_ms: Math.max(750, Math.floor(duration || 750)), visibility_threshold: 0.5 } } : {}),
  }, context)
  if (queued && name !== 'feed_item_opened') seen.add(dedup)
}
