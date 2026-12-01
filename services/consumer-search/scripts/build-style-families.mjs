// Run from the repository checkout to regenerate data/style-families.json.
import { readFileSync } from 'node:fs'

import { loadE1Bundle } from '../../consumer-intelligence/src/e1/bundle.js'

const source = 'services/consumer-intelligence/test/e1/fixtures/joint-bundle.json'
const bundle = JSON.parse(readFileSync(new URL('../../../' + source, import.meta.url), 'utf8'))
const localization = JSON.parse(readFileSync(new URL('../data/style-localization-v1.2.json', import.meta.url), 'utf8'))
if (bundle.sha256 !== localization.sources.e1_bundle_sha256) {
  throw new Error('Taxonomy E1 bundle does not match the search localization asset')
}
loadE1Bundle(bundle, 'local-offline')

const style_families = Object.fromEntries(Object.entries(bundle.payload.vocabulary)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([key, { family }]) => [key, family]))
process.stdout.write(JSON.stringify({
  source,
  taxonomy_version: bundle.payload.taxonomy,
  model_version: bundle.model_version,
  style_families,
}, null, 2) + '\n')
