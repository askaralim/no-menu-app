export function createSource(config, fetchImpl = fetch) {
  return {
    async exportSearch() {
      if (!config.supabaseUrl || !config.serviceRoleKey) throw Object.assign(new Error('Source not configured'), { code: 'SOURCE_NOT_CONFIGURED' })
      const rpc = config.canonicalBreweries ? 'search_export_snapshot_v1_canonical' : 'search_export_snapshot_v1'
      let response
      try {
        response = await fetchImpl(`${config.supabaseUrl}/rest/v1/rpc/${rpc}`, {
          method: 'POST',
          redirect: 'error',
          headers: {
            apikey: config.serviceRoleKey,
            Authorization: `Bearer ${config.serviceRoleKey}`,
            'Content-Type': 'application/json',
          },
          body: '{}',
          signal: AbortSignal.timeout(30000),
        })
      } catch {
        throw Object.assign(new Error('Source unavailable'), { code: 'SOURCE_UNAVAILABLE' })
      }
      let data
      try { data = await response.json() } catch { throw Object.assign(new Error('Invalid source response'), { code: 'SOURCE_INVALID_RESPONSE' }) }
      if (!response.ok) throw Object.assign(new Error('Source unavailable'), { code: 'SOURCE_UNAVAILABLE', status: response.status })
      return data
    },
  }
}
