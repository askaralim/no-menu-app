import { readFileSync } from 'node:fs'

import { uniqueTerms } from './normalize.js'

const artifact = JSON.parse(readFileSync(new URL('../data/style-localization-v1.2.json', import.meta.url), 'utf8'))
if (artifact.version !== 'style-localization-v1.2' || artifact.artifact_status !== 'frozen_offline') {
  throw new Error('Unexpected style localization artifact')
}

export const STYLE_CATALOG = Object.freeze(artifact.style_keys)

const families = JSON.parse(readFileSync(new URL('../data/style-families.json', import.meta.url), 'utf8'))
if (families.model_version !== `rules-v2-e1:${artifact.sources.e1_bundle_sha256}`) {
  throw new Error('Search style families and localization use different Taxonomy E1 assets')
}
const familyEntries = Object.entries(families.style_families)
const familyKeys = (...names) => familyEntries.filter(([, family]) => names.includes(family)).map(([key]) => key)
const stoutPorter = familyKeys('Stout / Porter')

// Groups use the pinned E1 families with explicit search-only overlaps and exclusions.
const DISPLAY_GROUPS = [
  ['ipa', 'IPA', 'IPA', familyKeys('IPA'), ['印度淡色艾尔']],
  ['sour', '酸啤', 'Sour', [...familyKeys('Sour'), 'ipa.sour', 'wild.gueuze', 'wild.lambic'], ['酸', '酸艾尔']],
  ['lager', '拉格', 'Lager', familyKeys('Lager', 'Pilsner', 'Bock').filter(key => key !== 'bock.weizen')],
  ['stout_porter', '世涛与波特', 'Stout & Porter', stoutPorter],
  ['wheat', '小麦啤酒', 'Wheat Beer', [...familyKeys('Wheat'),
    'sour.berliner_weisse', 'sour.wheat', 'bock.weizen'], ['小麦', 'Wheat']],
  ['cider', '西打', 'Cider', familyKeys('Cider'), ['苹果酒']],
  ['pale_ale', '淡色与金色艾尔', 'Pale & Golden Ale', familyKeys('Pale Ale')],
  ['saison', '赛松 / 农舍', 'Saison / Farmhouse', familyKeys('Saison / Farmhouse'), ['农舍']],
  ['belgian', '比利时艾尔', 'Belgian Ale', familyKeys('Belgian Ale')],
  ['english', '英式苦啤与淡味艾尔', 'English Bitter & Mild', familyKeys('Bitter / English Ale')],
  ['amber_red_brown', '琥珀／红／棕色艾尔', 'Amber, Red & Brown Ale', familyKeys('Amber / Red / Brown Ale'), ['琥珀、红与棕色艾尔']],
  ['strong_ale', '烈性艾尔', 'Strong Ale', familyKeys('Strong Ale / Barleywine')],
  ['wild', '野菌与兰比克', 'Wild Ale & Lambic', familyKeys('Wild / Lambic')],
  ['kolsch', '科隆啤酒', 'Kölsch', familyKeys('Kölsch')],
  ['mead', '蜂蜜酒', 'Mead', familyKeys('Mead')],
  ['hard_seltzer', '硬苏打', 'Hard Seltzer', familyKeys('Hard Seltzer')],
  ['kombucha', '康普茶', 'Kombucha', familyKeys('Kombucha')],
  ['sake', '清酒', 'Sake', familyKeys('Sake')],
]

export const QUERY_GROUPS = [
  ...DISPLAY_GROUPS,
  ['stout', '世涛', 'Stout', stoutPorter.filter(key => key.startsWith('stout.'))],
  ['porter', '波特', 'Porter', stoutPorter.filter(key => key.startsWith('porter.'))],
  ['smoothie', '果泥', 'Smoothie Sour', ['sour.smoothie'], ['思慕雪酸啤']],
].map(([group_key, name_zh, name_en, keys, aliases = []]) => ({
  group_key, name_zh, name_en, style_keys: [...keys].sort(),
  terms: uniqueTerms([name_zh, name_en, ...aliases]),
}))

export const DISCOVERY_GROUPS = QUERY_GROUPS.slice(0, DISPLAY_GROUPS.length)

export function findStyleGroup(groupKey) {
  return QUERY_GROUPS.find(group => group.group_key === groupKey)
}

export function broadStyleMatch(queryForms) {
  return QUERY_GROUPS.find(group => queryForms.some(query => group.terms.includes(query)))
}

// Both callers use one city's export: public, eligible listings already grouped
// by item identity, with venue_count and venues covering all eligible venues.
export function itemsInStyles(items, styleKeys, breweryKey) {
  const keys = new Set(styleKeys)
  const rows = new Map()
  for (const item of items) {
    if (!keys.has(item.style_key) || (breweryKey && item.brewery_key !== breweryKey)) continue
    if (!rows.has(item.item_key)) rows.set(item.item_key, item)
  }
  return [...rows.values()]
}

export function discoverStyleGroups(items) {
  return DISCOVERY_GROUPS
    .map(({ group_key, name_zh, name_en, style_keys }) => ({
      group_key, name_zh, name_en, product_count: itemsInStyles(items, style_keys).length,
    }))
    .filter(group => group.product_count > 0)
    .sort((a, b) => b.product_count - a.product_count || a.group_key.localeCompare(b.group_key))
}

export function styleLabels(styleKey) {
  const item = Object.hasOwn(STYLE_CATALOG, styleKey) ? STYLE_CATALOG[styleKey] : null
  return item ? { name_zh: item.zh, name_en: item.en } : null
}
