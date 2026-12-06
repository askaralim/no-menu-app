const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')

function loadModule(path, rpc) {
  const code = ts.transpileModule(fs.readFileSync(require.resolve(path), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const exports = {}
  vm.runInNewContext(code, { exports, process: { env: {} }, require: name => {
    assert.equal(name, './supabase')
    return { supabase: { rpc } }
  } })
  return exports
}

test('酒头数量请求挂起时酒单仍能返回', async () => {
  let finishCount
  const payload = { ok: true, tenant: { id: 'A' }, drinks: [] }
  const api = loadModule('../lib/taplistOwnerApi.ts', (name, params) => {
    assert.equal(params.p_tenant_id, 'A')
    if (name === 'get_pos_taplist_payload') return Promise.resolve({ data: payload })
    assert.equal(name, 'get_tenant_tap_slot_count')
    return new Promise(resolve => { finishCount = resolve })
  })
  const count = api.getTenantTapSlotCount('A')
  assert.equal(await api.loadOwnerTaplist('A'), payload)
  finishCount({ data: { ok: true, tap_slot_count: 9 } })
  assert.equal(await count, 9)
})

test('读取失败或返回无效数量时不会得到可保存的默认值', async () => {
  let result
  const api = loadModule('../lib/taplistOwnerApi.ts', async () => result)
  for (result of [
    { data: null, error: { message: 'offline' } },
    { data: { ok: false, tap_slot_count: 8 } },
    ...[null, 0, 1.5, 100, '8'].map(value => ({ data: { ok: true, tap_slot_count: value } })),
  ]) await assert.rejects(api.getTenantTapSlotCount('A'), /酒头数量读取失败/)
})

test('跨页刷新按门店和修改来源区分，取消订阅后不再通知', () => {
  const api = loadModule('../lib/catalogChanges.ts')
  let notifications = 0
  const unsubscribe = api.subscribeCatalog(() => notifications++)
  api.markCatalogChanged('A', 'menu')
  assert.equal(api.catalogRevision('A', 'menu'), 1)
  assert.equal(api.catalogRevision('A', 'taplist'), 0)
  assert.equal(api.catalogRevision('B', 'menu'), 0)
  unsubscribe()
  api.markCatalogChanged('A', 'menu')
  assert.equal(notifications, 1)
  assert.equal(api.catalogRevision('A', 'menu'), 2)
})
