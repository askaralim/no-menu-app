// A drink or category edited in one tab can also change the other tab's list.
type CatalogTab = 'taplist' | 'menu'
const revisions = new Map<string, number>()
const listeners = new Set<() => void>()

export function catalogRevision(tenantId: string | null | undefined, writer: CatalogTab) {
  return revisions.get(writer + ':' + tenantId) ?? 0
}

export function markCatalogChanged(tenantId: string | null | undefined, writer: CatalogTab) {
  if (!tenantId) return
  revisions.set(writer + ':' + tenantId, catalogRevision(tenantId, writer) + 1)
  for (const notify of listeners) notify()
}

export function subscribeCatalog(notify: () => void) {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}
