// A pause is a guess about the machine; a clue is a fact about the page. Every sleep must be named by
// a constant, and the shared wait helper must be measured by the clock rather than by polls.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(root, 'src')

function filesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name)
    return entry.isDirectory() ? filesUnder(full) : entry.name.endsWith('.ts') ? [full] : []
  })
}

const files = filesUnder(src)
const offenders = []
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  for (const match of text.matchAll(/sleep\(\s*(\d[\d_]*)\s*\)/g)) offenders.push(`${path.relative(root, file)}: sleep(${match[1]})`)
}
assert.deepEqual(offenders, [], `a wait is a bare number rather than a clue from the page:\n  ${offenders.join('\n  ')}`)

const dom = readFileSync(path.join(src, 'content/dom.ts'), 'utf8')
assert.ok(/const started = Date\.now\(\)/.test(dom), 'waitForSelector no longer measures the clock')
assert.ok(!/elapsed \+= tickMs/.test(dom), 'waitForSelector counts polls instead of milliseconds again')
assert.ok(/OPTION_TIMEOUT_MS/.test(dom) && /export async function selectOptionByText/.test(dom), 'dropdown selection no longer polls for a labelled option')

const summary = readFileSync(path.join(src, 'content/tester-summary.ts'), 'utf8')
for (const name of ['TESTER_OPEN_WAIT_MS', 'TESTER_POLL_MS']) assert.ok(summary.includes(name), `the tester summary has no ${name} constant`)

console.log(`Clue-based waits: ${files.length} modules free of bare-number sleeps, clock-based ceilings intact`)
