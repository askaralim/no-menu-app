import assert from 'node:assert/strict'
import test from 'node:test'

import { resolveIntent, search } from '../src/search.js'
import { discovery } from '../src/repository.js'

const data = {
  city: { city_code: 'shanghai' },
  bars: [
    { id: 'bar-1', slug: 'beervibe', display_name: 'BEERVIBE', search_terms: ['beervibe', '啤酒氛围'], active_item_count: 8, last_menu_updated_at: '2026-11-22T01:00:00Z' },
    { id: 'bar-2', slug: 'shan-que', display_name: '山雀', search_terms: ['山雀'], active_item_count: 4, last_menu_updated_at: '2026-11-21T01:00:00Z' },
  ],
  breweries: [
    { brewery_key: 'evil', route_key: 'evil', name: '邪恶双子', product_count: 3, search_terms: ['邪恶双子', 'evil twin'] },
    { brewery_key: 'shan-que', route_key: 'shan-que', name: '山雀', product_count: 2, search_terms: ['山雀'] },
  ],
  styles: [
    { style_key: 'ipa.hazy', name_zh: '浑浊IPA', name_en: 'Hazy IPA', product_count: 2, search_terms: ['浑浊ipa', 'hazy ipa', 'hazyipa'] },
    { style_key: 'sour.fruited', name_zh: '水果酸艾尔', name_en: 'Fruited Sour', product_count: 2, search_terms: ['水果酸艾尔', 'fruited sour', 'fruitedsour'] },
    { style_key: 'sour.gose', name_zh: '古斯', name_en: 'Gose', product_count: 1, search_terms: ['古斯', 'gose'] },
  ],
  items: [
    { item_key: 'product:1', name: '双子果园', name_en: 'Twin Orchard', name_terms: ['双子果园', 'twin orchard', 'twinorchard'], all_terms: ['双子果园', 'twin orchard', 'twinorchard', '邪恶双子', '水果酸艾尔'], brewery_key: 'evil', style_key: 'sour.fruited', venue_count: 2, last_menu_updated_at: '2026-11-22T02:00:00Z', venues: [], product_id: '1', drink_id: null, abv: 5 },
    { item_key: 'product:2', name: '浑浊实验', name_en: null, name_terms: ['浑浊实验'], all_terms: ['浑浊实验', '山雀', '浑浊ipa'], brewery_key: 'shan-que', style_key: 'ipa.hazy', venue_count: 1, last_menu_updated_at: '2026-11-20T02:00:00Z', venues: [], product_id: '2', drink_id: null, abv: 6 },
  ],
}

test('exact and substring bar queries return bars', () => {
  assert.equal(resolveIntent(data, 'BEERVIBE').intent, 'bar')
  assert.equal(resolveIntent(data, '酒氛').intent, 'bar')
})

test('real cross-type exact collision keeps one type and exposes an alternate', () => {
  const result = resolveIntent(data, '山雀')
  assert.equal(result.intent, 'bar')
  assert.deepEqual(result.alternate, { intent: 'brewery', label: '山雀', route_key: 'shan-que' })
})

test('brewery, style and beer names resolve to one result type', () => {
  assert.equal(resolveIntent(data, '邪恶双子').intent, 'brewery')
  assert.equal(resolveIntent(data, '浑浊 IPA').intent, 'style')
  assert.equal(resolveIntent(data, '双子果园').intent, 'beer')
})

test('broad style terms map only to the approved style-key set available in the city', () => {
  const result = resolveIntent(data, '酸啤')
  assert.equal(result.intent, 'style')
  assert.deepEqual(result.criteria.style_keys, ['sour.fruited'])
})

test('brewery plus style requires both filters', () => {
  const result = search({
    ...data,
    items: [
      ...data.items,
      { ...data.items[0], item_key: 'product:another-sour', brewery_key: 'other' },
      { ...data.items[1], item_key: 'product:another-ipa', brewery_key: 'evil' },
    ],
  }, '邪恶双子的酸')
  assert.equal(result.intent, 'brewery_style')
  assert.equal(result.results.length, 1)
  assert.equal(result.results[0].key, 'product:1')
})

test('discovery counts, group clicks and bilingual text queries agree on all paginated style results', () => {
  const extraKeys = ['ipa.generic', 'ipa.west_coast', 'ipa.sour', 'lager.generic', 'pilsner.german', 'wild.generic']
  const extraItems = extraKeys.map((style_key, index) => ({
    ...data.items[1], item_key: `product:${index + 3}`, style_key,
  }))
  const expanded = {
    ...data,
    bars: [...data.bars, { ...data.bars[0], search_terms: ['ipa'] }],
    styles: [
      ...data.styles,
      { style_key: 'ipa.generic', name_zh: 'IPA（未细分）', name_en: 'IPA', search_terms: ['ipa'] },
      { style_key: 'ipa.west_coast', name_zh: '西海岸IPA', name_en: 'West Coast IPA', search_terms: ['浑浊ipa', 'ipa'] },
    ],
    items: [...data.items, ...extraItems, extraItems[0]],
  }
  const { style_groups: groups } = discovery(expanded)
  assert.deepEqual(groups.map(group => [group.group_key, group.product_count]), [
    ['ipa', 4], ['lager', 2], ['sour', 2], ['wild', 1],
  ])
  for (const group of groups) {
    const first = search(expanded, undefined, 0, 1, { groupKey: group.group_key })
    const rest = first.page.has_more ? search(expanded, undefined, first.page.next_offset, 20, { groupKey: group.group_key }).results : []
    const clicked = [...first.results, ...rest].map(result => result.key)
    assert.equal(clicked.length, group.product_count)
    for (const name of [group.name_zh, group.name_en]) {
      const typed = search(expanded, name)
      assert.equal(typed.intent, 'style')
      assert.deepEqual(typed.results.map(result => result.key), clicked)
    }
  }
  assert.deepEqual(search(expanded, '浑浊 IPA').criteria.style_keys, ['ipa.hazy'])
  assert.deepEqual(search(expanded, undefined, 0, 20, { styleKey: 'ipa.generic' }).results.map(item => item.key), ['product:3'])
})

test('style results sort by venue availability before recency', () => {
  const expanded = { ...data, items: [
    ...data.items,
    { ...data.items[1], item_key: 'product:3', name: '更新更近', name_terms: ['更新更近'], all_terms: ['更新更近'], brewery_key: 'other', style_key: 'ipa.hazy', venue_count: 3, last_menu_updated_at: '2026-11-19T02:00:00Z' },
  ] }
  const result = search(expanded, '浑浊 IPA')
  assert.deepEqual(result.results.map(item => item.key), ['product:3', 'product:2'])
})
