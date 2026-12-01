import { getTaplistSupabase } from '@/lib/supabase'
import type {
  LightDrinkResult,
  MyDrinkHistoryRow,
  MyDrinkInsights,
  MyDrinkListState,
  MyDrinkState,
  MyDrinkSummary,
} from '@/lib/types'

type HistoryResponse = { ok: true; results: MyDrinkHistoryRow[] }
type HistoryItemResponse = { ok: true; result: MyDrinkHistoryRow | null }
type ListStateResponse = { ok: true; results: MyDrinkListState[] }

export async function getMyDrinkState(drinkId: string) {
  const client = getTaplistSupabase()
  const { data: sessionData } = await client.auth.getSession()
  if (!sessionData.session) {
    return {
      ok: true,
      light_id: null,
      is_lit: false,
      is_current_venue_lit: false,
      first_lit_at: null,
      venue_count: 0,
    } satisfies MyDrinkState
  }
  const { data, error } = await client.rpc('get_my_drink_state', {
    p_drink_id: drinkId,
  })
  if (error) throw error
  return data as MyDrinkState
}

export async function getMyDrinkStates(drinkIds: string[]) {
  if (drinkIds.length === 0) return []
  const client = getTaplistSupabase()
  const { data: sessionData } = await client.auth.getSession()
  if (!sessionData.session) return []
  const { data, error } = await client.rpc('get_my_drink_states', {
    p_drink_ids: [...new Set(drinkIds)].slice(0, 99),
  })
  if (error) throw error
  return ((data as ListStateResponse)?.results ?? []) as MyDrinkListState[]
}

export async function lightMyDrink(drinkId: string) {
  const { data, error } = await getTaplistSupabase().rpc('light_my_drink', {
    p_drink_id: drinkId,
  })
  if (error) throw error
  return data as LightDrinkResult
}

export type DrinkHistoryMonth = { month_key: string; drink_count: number; preview_image_urls?: string[] }

export async function getMyDrinkHistoryMonths() {
  const client = getTaplistSupabase()
  let { data, error } = await client.rpc('get_my_drink_history_months_v2')
  if (error && (error.code === 'PGRST202' || error.code === '42883')) {
    ;({ data, error } = await client.rpc('get_my_drink_history_months'))
  }
  if (error) throw error
  return data as DrinkHistoryMonth[]
}

export async function getMyDrinkHistory(cursor?: string | null, limit = 60) {
  const client = getTaplistSupabase()
  let { data, error } = await client.rpc('get_my_drink_history_i18n', {
    p_cursor: cursor ?? null,
    p_limit: limit,
  })
  if (error && (error.code === 'PGRST202' || error.code === '42883')) {
    ;({ data, error } = await client.rpc('get_my_drink_history', {
      p_cursor: cursor ?? null,
      p_limit: limit,
    }))
  }
  if (error) throw error
  const payload = data as HistoryResponse
  return payload.results ?? []
}

export async function getMyDrinkHistoryItem(lightId: string) {
  const client = getTaplistSupabase()
  let { data, error } = await client.rpc('get_my_drink_history_item_i18n', {
    p_light_id: lightId,
  })
  if (error && (error.code === 'PGRST202' || error.code === '42883')) {
    ;({ data, error } = await client.rpc('get_my_drink_history_item', { p_light_id: lightId }))
  }
  if (error) throw error
  return (data as HistoryItemResponse).result ?? null
}

export async function getMyDrinkSummary() {
  const { data, error } = await getTaplistSupabase().rpc('get_my_drink_summary')
  if (error) throw error
  return data as MyDrinkSummary
}

export async function getMyDrinkInsights(at?: string) {
  const client = getTaplistSupabase()
  const [{ data, error }, history] = await Promise.all([
    client.rpc('get_my_drink_insights', at ? { p_at: at } : undefined),
    getMyDrinkHistory(null, 200),
  ])
  if (error) throw error
  const insights = data as Omit<MyDrinkInsights, 'tonight' | 'month'> & {
    tonight: Omit<MyDrinkInsights['tonight'], 'drinks'> & {
      drinks: Array<Omit<MyDrinkInsights['tonight']['drinks'][number], 'bar_names'>>
    }
    month: Omit<MyDrinkInsights['month'], 'drink_count' | 'drinks'> & {
      drink_count?: number
      activity_bar_count?: number
      activity_drinks?: Array<Omit<MyDrinkInsights['month']['drinks'][number], 'bar_names'>>
      drinks: Array<Omit<MyDrinkInsights['month']['drinks'][number], 'bar_names'>>
    }
  }
  const monthDrinks = insights.month.activity_drinks ?? insights.month.drinks
  const historyByLightId = new Map(history.map((item) => [item.light_id, item]))
  const businessDayStart = new Date(insights.tonight.business_day_start).getTime()
  const monthStart = new Date(insights.month.month_start).getTime()
  const monthEnd = new Date(insights.month.month_end).getTime()

  return {
    ...insights,
    tonight: {
      ...insights.tonight,
      drinks: insights.tonight.drinks.map((drink) => ({
        ...drink,
        name_en: historyByLightId.get(drink.light_id)?.name_en ?? null,
        brewery_en: historyByLightId.get(drink.light_id)?.brewery_en ?? null,
        beer_style_en: historyByLightId.get(drink.light_id)?.beer_style_en ?? null,
        bar_names: [...new Set(
          (historyByLightId.get(drink.light_id)?.venues ?? [])
            .filter((venue) => new Date(venue.first_drank_at).getTime() >= businessDayStart)
            .map((venue) => venue.tenant_name),
        )],
      })),
    },
    month: {
      ...insights.month,
      drink_count: insights.month.drink_count ?? monthDrinks.length,
      bar_count: insights.month.activity_bar_count ?? insights.month.bar_count,
      drinks: monthDrinks.map((drink) => ({
        ...drink,
        name_en: historyByLightId.get(drink.light_id)?.name_en ?? null,
        brewery_en: historyByLightId.get(drink.light_id)?.brewery_en ?? null,
        beer_style_en: historyByLightId.get(drink.light_id)?.beer_style_en ?? null,
        bar_names: [...new Set(
          (historyByLightId.get(drink.light_id)?.venues ?? [])
            .filter((venue) => {
              const drankAt = new Date(venue.first_drank_at).getTime()
              return drankAt >= monthStart && drankAt < monthEnd
            })
            .map((venue) => venue.tenant_name),
        )],
      })),
    },
  } satisfies MyDrinkInsights
}

export async function updateMyDrinkVenueDate(lightId: string, tenantId: string, date: string) {
  const { data, error } = await getTaplistSupabase().rpc('update_my_drink_venue_date', {
    p_light_id: lightId,
    p_tenant_id: tenantId,
    p_first_drank_on: date,
  })
  if (error) throw error
  if (data?.ok !== true) throw new Error(data?.code || 'DATE_UPDATE_FAILED')
}

export async function removeMyDrinkVenue(lightId: string, tenantId: string) {
  const { data, error } = await getTaplistSupabase().rpc('remove_my_drink_venue', {
    p_light_id: lightId,
    p_tenant_id: tenantId,
  })
  if (error) throw error
  return data as { ok: true; remaining_venues: number; is_lit: boolean }
}

export async function unlightMyDrink(lightId: string) {
  const { data, error } = await getTaplistSupabase().rpc('unlight_my_drink', {
    p_light_id: lightId,
  })
  if (error) throw error
  return data as { ok: true }
}
