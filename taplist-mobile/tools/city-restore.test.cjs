const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const React = require('react')
const { act, create } = require('react-test-renderer')
global.IS_REACT_ACT_ENVIRONMENT = true

const code = ts.transpileModule(fs.readFileSync(require.resolve('../lib/taplistCity.tsx'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
}).outputText

async function mountCity(name) {
  let finish, fail, current, tree
  const pending = new Promise((resolve, reject) => { finish = resolve; fail = reject })
  const mocks = {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { StyleSheet: { create: s => s }, ActivityIndicator: 'spinner', View: 'view' },
    '@/constants/design': { palette: {} },
    '@/constants/taplist': { DEFAULT_TAPLIST_CITY: 'Shanghai', DEFAULT_TAPLIST_CITY_LABEL: '上海' },
    '@/lib/useTaplistSupabaseReady': { useTaplistSupabaseReady: () => true },
    '@/lib/api/taplist': { fetchPublicCities: () => pending },
    '@react-native-async-storage/async-storage': { default: {
      multiGet: async keys => [[keys[0], name], [keys[1], null]], multiSet: async () => {},
    } },
  }
  const api = {}
  vm.runInNewContext(code, { exports: api, require: key => mocks[key] })
  function Observe() { current = api.useTaplistCity(); return null }
  await act(async () => { tree = create(React.createElement(api.TaplistCityProvider, null, React.createElement(Observe))) })
  return { city: () => current?.selectedCity.city, finish, fail, close: () => act(() => tree.unmount()) }
}

test('legacy saved city is available before catalog and survives network failure', async () => {
  const app = await mountCity('Beijing')
  assert.equal(app.city(), 'Beijing')
  await act(async () => app.fail(new Error('offline')))
  assert.equal(app.city(), 'Beijing')
  await app.close()
})

test('missing city switches only after catalog confirmation; first install waits for catalog', async () => {
  for (const saved of ['Beijing', null]) {
    const app = await mountCity(saved)
    assert.equal(app.city(), saved ?? undefined)
    await act(async () => app.finish([{ city: 'Shanghai', label: '上海', sort_order: 1 }]))
    assert.equal(app.city(), 'Shanghai')
    await app.close()
  }
})
