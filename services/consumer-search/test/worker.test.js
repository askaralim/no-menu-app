import assert from 'node:assert/strict'
import test from 'node:test'

import { prepareExport } from '../src/worker.js'

const now = Date.parse('2026-11-22T08:00:30Z')
const raw = {
  schema_version: 1,
  scope: 'search',
  complete: true,
  export_id: '11111111-1111-4111-8111-111111111111',
  source_as_of: '2026-11-22T08:00:00Z',
  counts: { cities: 1, bars: 1, items: 1 },
  cities: [{ city_code: 'shanghai', source_city: 'Shanghai', display_name: '上海', display_name_en: 'Shanghai', timezone: 'Asia/Shanghai' }],
  bars: [{ city_code: 'shanghai', id: '22222222-2222-4222-8222-222222222222', slug: 'bar', name: 'Bar', display_name: '酒吧', display_name_en: 'Bar', active_item_count: 1, aliases: ['BAR'] }],
  items: [{
    city_code: 'shanghai', key: 'product:33333333-3333-4333-8333-333333333333',
    product_id: '33333333-3333-4333-8333-333333333333', drink_id: null,
    name: '雾', name_en: 'Fog', aliases: ['迷雾'], image_url: null,
    brewery: '邪恶双子', brewery_en: 'Evil Twin', brewery_key: 'company:44444444-4444-4444-8444-444444444444',
    brewery_route_key: '44444444-4444-4444-8444-444444444444', brewery_company_id: '44444444-4444-4444-8444-444444444444',
    brewery_logo_url: null, brewery_aliases: ['Evil Twin'], beer_style: '浑浊IPA', beer_style_en: 'Hazy IPA', style_key: 'ipa.hazy', abv: 6,
    venue_count: 1, last_menu_updated_at: '2026-11-22T07:00:00Z',
    venues: [{ id: '22222222-2222-4222-8222-222222222222', slug: 'bar', name: '酒吧', name_en: 'Bar' }],
  }],
}

test('prepares normalized current search rows and supply counts', () => {
  const prepared = prepareExport(raw, now)
  assert.equal(prepared.items.length, 1)
  assert.equal(prepared.breweries[0].product_count, 1)
  assert.equal(prepared.styles[0].name_zh, '浑浊IPA')
  assert.ok(prepared.items[0].all_terms.includes('eviltwin'))
  assert.ok(prepared.bars[0].search_terms.includes('bar'))
})

test('rejects incomplete and stale source exports', () => {
  assert.throws(() => prepareExport({ ...raw, complete: false }, now), /Invalid envelope/)
  assert.throws(() => prepareExport({ ...raw, source_as_of: '2026-11-22T07:40:00Z' }, now), /Stale source/)
})

test('rejects venue-count mismatches instead of publishing a partial snapshot', () => {
  const broken = structuredClone(raw)
  broken.items[0].venue_count = 2
  assert.throws(() => prepareExport(broken, now), /Invalid item venues/)
})
