const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const React = require('react')
const { act, create } = require('react-test-renderer')
global.IS_REACT_ACT_ENVIRONMENT = true

function load(file, imports) {
  const source = fs.readFileSync(require.resolve(file), 'utf8')
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText
  const exports = {}
  vm.runInNewContext(code, { exports, URL, require: name => imports[name] ?? {} })
  return exports
}

test('store preview keeps the artwork mounted, gates actions, and yields to an explicit delisting', async () => {
  const tenant = { id: 'a', slug: 'bar-a', name: 'Bar A' }
  const drink = { id: 'beer', name: 'Beer A', image_url: 'https://img.nomenuapp.com/beer.jpg', serving_options: [] }
  const cache = {
    'taplist,tenant,bar-a': { ok: true, tenant },
    'taplist,drinks,a': { ok: true, drinks: [], coming_soon: [drink] },
  }
  const client = { getQueryData: key => cache[key.join(',')] }
  let detail = { isPending: true }
  let slug = 'bar-a'
  const imports = {
    react: React, 'react/jsx-runtime': require('react/jsx-runtime'),
    'react-native': { ...Object.fromEntries(['ActivityIndicator','Pressable','ScrollView','Text','View'].map(k => [k,k])), StyleSheet: { create: x => x } },
    'expo-router': { useLocalSearchParams: () => ({ slug, drinkId: drink.id }) },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0 }) },
    '@tanstack/react-query': { useQueryClient: () => client, useQuery: ({ queryKey }) => queryKey[0] === 'taplist' ? detail : {} },
    '@expo/vector-icons/FontAwesome': { default: 'Icon' },
    '@/constants/design': { palette: {}, typography: {}, spacing: {} },
    '@/lib/types': load('../lib/types.ts', {}),
    '@/lib/ossImageUrl': load('../lib/ossImageUrl.ts', {}),
    '@/lib/useIntelligenceDetail': { useIntelligenceDetail() {} },
    '@/lib/useTaplistSupabaseReady': { useTaplistSupabaseReady: () => true },
    '@/lib/i18n': { useLanguage: () => ({ language: 'zh', localized: x => x }), tr: (_, zh) => zh },
    '@/lib/formatTaplist': { displayServingOptions: x => x, formatPrimaryBrewery: () => '' },
  }
  for (const name of ['AtmosphereImage','BackButton','RefreshNotice','BeerRoadmapSection','DrinkRecordSuccessSheet','ShareImagePreviewModal','ShareableBeerImage']) {
    imports['@/components/taplist/' + name] = { [name]: name }
  }
  imports['@/components/taplist/DrinkLightSection'] = {
    useDrinkLightController: () => ({}), DrinkLightAction: 'DrinkLightAction', DrinkLightFeedback: 'DrinkLightFeedback',
  }
  const Screen = load('../app/bar/[slug]/beer/[drinkId].tsx', imports).default
  let tree
  const render = () => act(() => {
    const element = React.createElement(Screen)
    if (tree) tree.update(element)
    else tree = create(element)
  })
  await render()
  const hero = tree.root.findByType('AtmosphereImage')
  assert.match(hero.props.placeholder.uri, /nm-thumb/)
  assert.match(JSON.stringify(tree.toJSON()), /Beer A/)
  assert.equal(tree.root.findAllByType('DrinkLightAction').length, 0)
  assert.equal(tree.root.findAllByType('ShareableBeerImage').length, 0)
  detail = { isError: true }
  await render()
  assert.equal(tree.root.findByType('AtmosphereImage'), hero)
  assert.ok(tree.root.findByType('RefreshNotice'))
  detail = { data: { ok: true, tenant, drink } }
  await render()
  assert.equal(tree.root.findByType('AtmosphereImage'), hero)
  assert.ok(tree.root.findByType('DrinkLightAction'))
  assert.ok(tree.root.findByType('ShareableBeerImage'))
  detail = { data: { ok: false, code: 'not_found' } }
  await render()
  assert.match(JSON.stringify(tree.toJSON()), /找不到这款酒/)
  assert.equal(tree.root.findAllByType('AtmosphereImage').length, 0)
  slug = 'bar-b'
  detail = { isPending: true }
  await render()
  assert.match(JSON.stringify(tree.toJSON()), /正在加载酒款/)
  assert.equal(tree.root.findAllByType('AtmosphereImage').length, 0)
  await act(() => tree.unmount())
})
