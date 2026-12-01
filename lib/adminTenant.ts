import type { SupabaseClient } from '@supabase/supabase-js'

export const PLATFORM_SLUG = '__platform__'

type UserRoleRow = { role: string; tenant_id: string }

/**
 * Resolve tenant for POS admin pages (categories, drinks, settings, orders).
 * Prefers owner, then staff. Ignores super_admin (concierge uses platform / taplist).
 */
export async function resolvePosAdminTenantId(
  supabase: SupabaseClient
): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: roles, error } = await supabase
    .from('user_roles')
    .select('role, tenant_id')
    .eq('user_id', user.id)

  if (error) {
    console.error('resolvePosAdminTenantId:', error)
    return null
  }

  const list = (roles ?? []) as UserRoleRow[]
  const owner = list.find((r) => r.role === 'owner')
  if (owner?.tenant_id) return owner.tenant_id

  const staff = list.find((r) => r.role === 'staff')
  if (staff?.tenant_id) return staff.tenant_id

  return null
}

/** Reuse the tenant-authorized product links for the two merchant catalog lists. */
export async function merchantBreweryNames(supabase: SupabaseClient, tenantId: string): Promise<Map<string, string>> {
  const { data, error } = await supabase.rpc('get_owner_taplist_payload_canonical', { p_tenant_id: tenantId })
  if (error) throw error
  if (!data?.ok) throw new Error('读取门店酒厂名称失败')
  const names = new Map<string, string>()
  for (const drink of data.drinks) {
    if (drink.company_canonical_name) names.set(drink.id, drink.company_canonical_name)
  }
  return names
}
