// The metric parser decides whether a displayed figure can be used. It is pure, so it is checked in
// Node with the formats measured on a live chart, including U+2212 negatives and placeholders.
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const workspace = await mkdtemp(path.join(tmpdir(), 'nkdvs-metric-'))

try {
  const outfile = path.join(workspace, 'metric.mjs')
  await build({ entryPoints: [path.join(root, 'src/shared/metric-value.ts')], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'warning' })
  const { parseMetricValue, parseRatio } = await import(pathToFileURL(outfile).href)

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
    ['1.2K%', 1200],
    ['-1.5K', -1500],
    ['2K', 2000],
  ]
  for (const [text, expected] of accepted) assert.equal(parseMetricValue(text), expected, `"${text}" should parse to ${expected}`)

  const refused = ['', '—', '–', '-', 'N/A', '46/95', '37/99', '+1,210.26 USDT', 'about 12', '12 trades']
  for (const text of refused) assert.equal(parseMetricValue(text), null, `"${text}" must not be coerced into a number`)

  // A slash pair is two counts, and the trades total is the count on the right.
  assert.deepEqual(parseRatio('37/99'), { left: '37', right: '99' })
  assert.deepEqual(parseRatio('37 / 99'), { left: '37', right: '99' }, 'spaces around the slash are ignored')
  assert.deepEqual(parseRatio('9/17'), { left: '9', right: '17' })
  for (const text of ['46/95 37.37%', '99', '+142.4%', '—', '']) {
    assert.equal(parseRatio(text), null, `"${text}" is not a ratio on its own`)
  }

  // The cell rules decide a card from its label and its figures, so they are checked without a DOM.
  const rulesOut = path.join(workspace, 'rules.mjs')
  await build({ entryPoints: [path.join(root, 'src/content/tester-rules.ts')], bundle: true, format: 'esm', platform: 'node', outfile: rulesOut, logLevel: 'warning' })
  const rules = await import(pathToFileURL(rulesOut).href)

  assert.deepEqual(rules.metricsForCell('Total P&L', ['+841.53 USD', '+84.15%']), { netProfit: '+841.53 USD', netProfitPct: '+84.15%' })
  assert.deepEqual(rules.metricsForCell('Max equity drawdown', ['\u22121,240.50 USD', '\u221211.2%']), { maxDd: '\u221211.2%', maxDdAmount: '\u22121,240.50 USD' })
  assert.deepEqual(rules.metricsForCell('Profit factor', ['2.14']), { profitFactor: '2.14' })
  assert.deepEqual(rules.metricsForCell('Total trades', ['9/17']), { trades: '17' }, 'a trades card prints the total on the right of the slash')
  assert.deepEqual(rules.metricsForCell('Profitable trades', ['52.94%']), { winRate: '52.94%' }, 'the live win-rate card is labelled Profitable trades')
  assert.deepEqual(rules.metricsForCell('Percent profitable', ['68.4%']), { winRate: '68.4%' })
  assert.deepEqual(rules.metricsForCell('Profitable trades', ['46/95 37.37%']), {}, 'a segment that is not one figure is not a cell figure')
  assert.deepEqual(rules.metricsForCell('Total P&L', ['+142.4%']), { netProfitPct: '+142.4%' }, 'a percentage-only P&L still fills its own field')
  assert.equal(rules.isTradesLabel('Total closed trades'), true)
  assert.equal(rules.isTradesLabel('Win rate'), false)

  console.log(`Metric value: ${accepted.length} formats accepted, ${refused.length} non-figures refused, ratios split, cell rules map eight card shapes`)
} finally {
  await rm(workspace, { recursive: true, force: true })
}
