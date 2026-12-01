import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { discoverStyleGroups, QUERY_GROUPS, STYLE_CATALOG } from '../src/styles.js'

test('the bundled E1 family projection covers every localized style key', () => {
  const { style_families: families } = JSON.parse(readFileSync(new URL('../data/style-families.json', import.meta.url), 'utf8'))
  assert.deepEqual(Object.keys(families).sort(), [...Object.keys(STYLE_CATALOG), 'unknown'].sort())
  for (const [key, family] of Object.entries(families)) {
    assert.ok(typeof family === 'string' && family.trim(), `Missing E1 family for ${key}`)
  }
})

test('style groups contain only known and unique style keys', t => {
  const catalog = Object.keys(STYLE_CATALOG)
  for (const group of QUERY_GROUPS) {
    assert.ok(group.style_keys.length > 0, group.group_key)
    assert.equal(new Set(group.style_keys).size, group.style_keys.length, group.group_key)
    for (const key of group.style_keys) {
      assert.ok(Object.hasOwn(STYLE_CATALOG, key), `${group.group_key}: unknown key ${key}`)
    }
  }
  const shownGroups = new Set(discoverStyleGroups(catalog.map(key => ({ item_key: key, style_key: key })))
    .map(group => group.group_key))
  const covered = new Set(QUERY_GROUPS.filter(group => shownGroups.has(group.group_key)).flatMap(group => group.style_keys))
  t.diagnostic(`Catalog keys without a discovery group: ${catalog.filter(key => !covered.has(key)).sort().join(', ')}`)
})

test('normalized style labels and aliases belong to exactly one query group', () => {
  const owners = new Map()
  for (const group of QUERY_GROUPS) {
    for (const term of group.terms) {
      assert.ok(!owners.has(term), `${term}: ${owners.get(term)} and ${group.group_key}`)
      owners.set(term, group.group_key)
    }
  }
})
