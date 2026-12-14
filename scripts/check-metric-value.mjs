// The metric parser decides whether a displayed figure can be used. It is pure, so it is checked in
// Node with the formats measured on a live chart, including U+2212 negatives and placeholders.
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const workspace = await mkdtemp(path.join(tmpdir(), 'nk618-metric-'))

try {
  const outfile = path.join(workspace, 'metric.mjs')
  await build({ entryPoints: [path.join(root, 'src/content/metric-value.ts')], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'warning' })
  const { parseMetricValue } = await import(pathToFileURL(outfile).href)

  const accepted = [
    ['+142.4%', 142.4],
    ['-11.2%', -11.2],
    ['\u221221.71%', -21.71],
    ['\u201321.71%', -21.71],
    ['\u201421.71%', -21.71],
    ['\uFF0D21.71%', -21.71],
    ['2.14', 2.14],
    ['1,234', 1234],
    ['1,234.56', 1234.56],
    ['1.234,56', 1234.56],
    ['0,5', 0.5],
    ['-0.00', 0],
  ]
  for (const [text, expected] of accepted) assert.equal(parseMetricValue(text), expected, `"${text}" should parse to ${expected}`)

  const refused = ['', '—', '–', '-', 'N/A', '46/95', '37/99', '+1,210.26 USDT', 'about 12', '12 trades']
  for (const text of refused) assert.equal(parseMetricValue(text), null, `"${text}" must not be coerced into a number`)

  console.log(`Metric value: ${accepted.length} formats accepted, ${refused.length} non-figures refused`)
} finally {
  await rm(workspace, { recursive: true, force: true })
}
