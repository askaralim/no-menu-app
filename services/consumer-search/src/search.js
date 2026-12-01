import { normalize, searchForms } from './normalize.js'
import { broadStyleMatch, findStyleGroup, itemsInStyles, styleLabels } from './styles.js'

function matchRank(queryForms, terms) {
  if (!queryForms.length) return null
  if (queryForms.some(query => terms.includes(query))) return 0
  if (queryForms.some(query => terms.some(term => term.startsWith(query)))) return 1
  if (queryForms.some(query => [...query].length >= 2 && terms.some(term => term.includes(query)))) return 2
  return null
}

function newest(value) {
  const parsed = Date.parse(value ?? '')
  return Number.isFinite(parsed) ? parsed : 0
}

function stableCompare(a, b) {
  return String(a.item_key ?? a.brewery_key ?? a.id).localeCompare(String(b.item_key ?? b.brewery_key ?? b.id))
}

function ranked(rows, queryForms, termsField) {
  return rows.map(row => ({ row, rank: matchRank(queryForms, row[termsField]) }))
    .filter(match => match.rank !== null)
}

function resolveSpecificStyle(data, queryForms) {
  const exactLabels = data.styles.filter(style =>
    [style.name_zh, style.name_en].some(label => searchForms(label).some(form => queryForms.includes(form))),
  )
  const matches = exactLabels.length ? exactLabels.map(row => ({ row })) : ranked(data.styles, queryForms, 'search_terms')
    .filter(match => match.rank === 0)
  if (!matches.length) return null
  return {
    label: matches[0].row.name_zh,
    style_keys: [...new Set(matches.map(match => match.row.style_key))].sort(),
    rank: 0,
  }
}

function groupCriteria(data, group) {
  const available = new Set(data.items.map(item => item.style_key))
  return {
    style_keys: group.style_keys.filter(key => available.has(key)),
    style_label: group.name_zh,
  }
}

function resolveStyle(data, queryForms) {
  const group = broadStyleMatch(queryForms)
  if (group) {
    const criteria = groupCriteria(data, group)
    return { label: criteria.style_label, style_keys: criteria.style_keys, rank: 0 }
  }
  return resolveSpecificStyle(data, queryForms)
}

function combination(data, normalizedQuery) {
  const candidates = []
  for (const brewery of data.breweries) {
    for (const term of brewery.search_terms) {
      if ([...term].length < 2) continue
      const index = normalizedQuery.indexOf(term)
      if (index < 0) continue
      const rest = `${normalizedQuery.slice(0, index)} ${normalizedQuery.slice(index + term.length)}`
        .replace(/^[\s·・/|+&和与的]+|[\s·・/|+&和与的]+$/g, '')
        .trim()
      if (!rest) continue
      const style = resolveStyle(data, searchForms(rest))
      if (style) candidates.push({ brewery, style, termLength: term.length })
    }
  }
  candidates.sort((a, b) => b.termLength - a.termLength || b.brewery.product_count - a.brewery.product_count || a.brewery.brewery_key.localeCompare(b.brewery.brewery_key))
  return candidates[0] ?? null
}

function alternateFor(exact, selectedType) {
  const order = ['bar', 'brewery', 'style', 'beer']
  for (const type of order) {
    if (type === selectedType || !exact[type]?.length) continue
    const row = exact[type][0].row
    return {
      intent: type,
      label: row.display_name ?? row.name_zh ?? row.name,
      ...(type === 'bar' ? { slug: row.slug } : {}),
      ...(type === 'brewery' ? { route_key: row.route_key } : {}),
    }
  }
  return null
}

export function resolveIntent(data, query, { groupKey, styleKey } = {}) {
  const normalizedQuery = normalize(query)
  const queryForms = searchForms(query)
  if (groupKey !== undefined || styleKey !== undefined) {
    const group = findStyleGroup(groupKey)
    const style = styleLabels(styleKey)
    if ((groupKey !== undefined && styleKey !== undefined) || (!group && !style)) return { intent: 'invalid' }
    const criteria = group
      ? groupCriteria(data, group)
      : { style_keys: [styleKey], style_label: style.name_zh }
    return { intent: 'style', query: normalize(criteria.style_label), criteria, alternate: null }
  }
  if (!normalizedQuery || normalizedQuery.length > 80) return { intent: 'invalid', query: normalizedQuery }
  const bar = ranked(data.bars, queryForms, 'search_terms')
  const brewery = ranked(data.breweries, queryForms, 'search_terms')
  const beer = ranked(data.items, queryForms, 'name_terms')
  const style = resolveStyle(data, queryForms)
  const exact = {
    bar: bar.filter(match => match.rank === 0),
    brewery: brewery.filter(match => match.rank === 0),
    style: style?.rank === 0 ? [{ row: { name_zh: style.label } }] : [],
    beer: beer.filter(match => match.rank === 0),
  }
  const intents = broadStyleMatch(queryForms) ? ['style', 'bar', 'brewery', 'beer'] : ['bar', 'brewery', 'style', 'beer']
  for (const intent of intents) {
    if (!exact[intent].length) continue
    const criteria = intent === 'style' ? { style_keys: style.style_keys, style_label: style.label } : null
    return { intent, query: normalizedQuery, criteria, alternate: alternateFor(exact, intent) }
  }
  const combined = combination(data, normalizedQuery)
  if (combined) {
    return {
      intent: 'brewery_style',
      query: normalizedQuery,
      criteria: {
        brewery_key: combined.brewery.brewery_key,
        brewery_name: combined.brewery.name,
        style_keys: combined.style.style_keys,
        style_label: combined.style.label,
      },
      alternate: null,
    }
  }
  if (bar.length) return { intent: 'bar', query: normalizedQuery, criteria: null, alternate: null }
  if (brewery.length) return { intent: 'brewery', query: normalizedQuery, criteria: null, alternate: null }
  if (style) return { intent: 'style', query: normalizedQuery, criteria: { style_keys: style.style_keys, style_label: style.label }, alternate: null }
  return { intent: 'beer', query: normalizedQuery, criteria: null, alternate: null }
}

function page(rows, offset, limit) {
  const results = rows.slice(offset, offset + limit)
  const next = offset + results.length
  return { results, page: { offset, limit, has_more: next < rows.length, next_offset: next < rows.length ? next : null } }
}

function itemDto(item) {
  return {
    key: item.item_key,
    product_id: item.product_id,
    drink_id: item.drink_id,
    name: item.name,
    name_en: item.name_en,
    image_url: item.image_url,
    brewery: item.brewery,
    brewery_en: item.brewery_en,
    brewery_ref: item.brewery_company_id ? {
      id: item.brewery_company_id,
      name: item.brewery,
      name_en: item.brewery_en,
      display_name: item.brewery,
      display_name_en: item.brewery_en,
    } : null,
    beer_style: item.beer_style,
    beer_style_en: item.beer_style_en,
    style_key: item.style_key,
    abv: item.abv === null ? null : Number(item.abv),
    venue_count: item.venue_count,
    last_menu_updated_at: item.last_menu_updated_at,
    venues: item.venues.map(venue => ({ id: venue.id, slug: venue.slug, name: venue.name, display_name_en: venue.name_en })),
  }
}

export function search(data, query, offset = 0, limit = 20, filters) {
  const resolution = resolveIntent(data, query, filters)
  if (resolution.intent === 'invalid') return resolution
  const queryForms = searchForms(query)
  let rows
  if (resolution.intent === 'bar') {
    rows = ranked(data.bars, queryForms, 'search_terms')
      .sort((a, b) => a.rank - b.rank || newest(b.row.last_menu_updated_at) - newest(a.row.last_menu_updated_at) || stableCompare(a.row, b.row))
      .map(({ row }) => row)
  } else if (resolution.intent === 'brewery') {
    rows = ranked(data.breweries, queryForms, 'search_terms')
      .sort((a, b) => a.rank - b.rank || b.row.product_count - a.row.product_count || stableCompare(a.row, b.row))
      .map(({ row }) => row)
  } else if (resolution.intent === 'style' || resolution.intent === 'brewery_style') {
    rows = itemsInStyles(data.items, resolution.criteria.style_keys, resolution.criteria.brewery_key)
      .sort((a, b) => b.venue_count - a.venue_count || newest(b.last_menu_updated_at) - newest(a.last_menu_updated_at) || stableCompare(a, b))
      .map(itemDto)
  } else {
    rows = ranked(data.items, queryForms, 'all_terms')
      .sort((a, b) => a.rank - b.rank || b.row.venue_count - a.row.venue_count || newest(b.row.last_menu_updated_at) - newest(a.row.last_menu_updated_at) || stableCompare(a.row, b.row))
      .map(({ row }) => itemDto(row))
  }
  return { ...resolution, ...page(rows, offset, limit) }
}
