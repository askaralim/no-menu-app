export function normalize(value) {
  return typeof value === 'string'
    ? value.normalize('NFKC').trim().toLocaleLowerCase('zh-CN').replace(/\s+/g, ' ')
    : ''
}

export function searchForms(value) {
  const normalized = normalize(value)
  if (!normalized) return []
  const compact = normalized.replace(/\s+/g, '')
  return compact === normalized ? [normalized] : [normalized, compact]
}

export function uniqueTerms(values) {
  return [...new Set(values.flatMap(searchForms).filter(Boolean))].sort()
}
