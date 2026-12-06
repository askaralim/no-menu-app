const assert = require('node:assert/strict')
const fs = require('node:fs')
const test = require('node:test')
const vm = require('node:vm')
const ts = require('typescript')

const { outputText } = ts.transpileModule(fs.readFileSync(require.resolve('../lib/taplistMedia.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
})
const uri = 'file:///tmp/cropped-logo.jpg'

function uploadWith(bytes) {
  const requests = []
  const modules = {
    'expo-image-manipulator': {},
    'expo-file-system': { File: class {
      constructor(fileUri) { assert.equal(fileUri, uri) }
      async arrayBuffer() { return bytes.buffer }
    } },
    'react-native': { Platform: { OS: 'ios' } },
    './supabase': { supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'test' } } }) } } },
  }
  const exports = {}
  vm.runInNewContext(outputText, {
    exports, require: name => modules[name], process, clearTimeout, setTimeout,
    fetch: async (url, options) => {
      requests.push({ url, options })
      if (options.method === 'POST') return { ok: true, json: async () => ({ uploadUrl: 'signed', cdnUrl: 'cdn' }) }
      assert.equal(options.method, 'PUT')
      assert.equal(options.body, bytes.buffer)
      return { ok: true }
    },
  })
  return { result: exports.uploadTenantLogo('tenant-id', uri), requests }
}

test('native logo upload reads the captured file and sends those bytes', async () => {
  const { result, requests } = uploadWith(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0))
  assert.equal(await result, 'cdn')
  assert.equal(requests.length, 2)
})

test('HTML or an empty file cannot reach logo upload signing', async () => {
  for (const bytes of [new Uint8Array(0), new TextEncoder().encode('<!doctype html>')]) {
    const { result, requests } = uploadWith(bytes)
    await assert.rejects(result, /JPEG/)
    assert.equal(requests.length, 0)
  }
})
