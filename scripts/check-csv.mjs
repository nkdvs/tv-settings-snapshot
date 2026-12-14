// Contract test for the snapshot file format. The codec has no DOM dependency and is what makes a
// file portable, so it is checked directly rather than through a browser.
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const workspace = await mkdtemp(path.join(tmpdir(), 'nk618-csv-'))

try {
  const outfile = path.join(workspace, 'csv.mjs')
  await build({ entryPoints: [path.join(root, 'src/content/csv.ts')], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'warning' })
  const { parseCsv, snapshotFileName, toCsv } = await import(pathToFileURL(outfile).href)

  const original = [
    { label: 'Length', value: 20 },
    { label: 'Factor', value: 2.5 },
    { label: 'Source', value: 'close' },
    { label: 'Use high/low', value: true },
    { label: 'Session', value: false },
    { label: 'Label with, comma', value: 'a,b' },
    { label: 'Quoted "text"', value: 'say "hi"' },
    { label: 'NumericText', value: '2' },
    { label: 'Empty', value: '' },
  ]

  const csv = toCsv(original)
  assert.equal(csv.split('\n')[0], 'Name,Value', 'the header stays the documented pair')
  assert.ok(!csv.includes('__indicatorName'), 'the legacy name row is never written')
  assert.deepEqual(parseCsv(csv), original, 'every setting survives the round trip in order')

  const valueOf = label => parseCsv(csv).find(setting => setting.label === label).value
  assert.equal(typeof valueOf('Length'), 'number')
  assert.equal(typeof valueOf('Factor'), 'number')
  assert.equal(typeof valueOf('Use high/low'), 'boolean')
  assert.equal(typeof valueOf('NumericText'), 'string')

  const repeated = [
    { label: 'Length', value: 10 },
    { label: 'Source', value: 'close' },
    { label: 'Length', value: 20 },
  ]
  assert.deepEqual(parseCsv(toCsv(repeated)), repeated, 'repeated titles keep their order')

  assert.deepEqual(parseCsv('Name,Value\n"Length",50\n"Use EMA",true\n'), [
    { label: 'Length', value: 50 },
    { label: 'Use EMA', value: true },
  ])
  assert.deepEqual(parseCsv('Name,Value\n"__indicatorName","EMA Cross"\n"Length",50\n'), [{ label: 'Length', value: 50 }])

  assert.throws(() => parseCsv('Foo,Bar\n1,2\n'), /Name.*Value/)
  assert.throws(() => parseCsv('Name,Value\n'), /no settings rows/)
  assert.equal(snapshotFileName('EMA/Cross: 20'), 'EMA-Cross- 20.csv')
  assert.equal(snapshotFileName('   '), 'settings.csv')

  console.log('CSV codec: header, types, repeats, legacy row and refusals all hold')
} finally {
  await rm(workspace, { recursive: true, force: true })
}
