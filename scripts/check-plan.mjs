// Contract test for pairing repeated titles. The mapping is pure, so it is checked directly.
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const workspace = await mkdtemp(path.join(tmpdir(), 'nk618-plan-'))

try {
  const outfile = path.join(workspace, 'plan.mjs')
  await build({ entryPoints: [path.join(root, 'src/content/plan.ts')], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'warning' })
  const { planRows } = await import(pathToFileURL(outfile).href)

  const plan = planRows(
    [
      { label: 'Length', value: 10 },
      { label: 'Source', value: 'close' },
      { label: 'Length', value: 20 },
      { label: 'Missing', value: 1 },
    ],
    ['Length', 'Length', 'Source'],
  )
  assert.deepEqual(plan.map(row => row.occurrence), [0, 0, 1, null], 'the Nth file row lands on the Nth dialog row')

  const reordered = planRows([{ label: 'Source', value: 'close' }], ['Length', 'Source'])
  assert.equal(reordered[0].occurrence, 0, 'a title with one dialog row is independent of other titles')

  const overflow = planRows([{ label: 'Length', value: 1 }, { label: 'Length', value: 2 }], ['Length'])
  assert.deepEqual(overflow.map(row => row.occurrence), [0, null], 'a second occurrence with no row is reported, not silently merged')

  console.log('Plan mapping: occurrence order, single titles and overflow all hold')
} finally {
  await rm(workspace, { recursive: true, force: true })
}
