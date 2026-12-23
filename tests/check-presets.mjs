// Behavioural test for the preset engine: schema, CRUD, occurrence-aware diffs, filtering, the pack
// format and quick-paste extraction. Two mutation probes prove the assertions can fail.
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sourcePath = path.join(root, 'src/snapshot/presets.ts')
const source = (await readFile(sourcePath, 'utf8')).replaceAll('\r\n', '\n')
const workspaces = []

async function bundleSource(contents, label) {
  const dir = await mkdtemp(path.join(tmpdir(), `nkdvs-${label}-`))
  workspaces.push(dir)
  const result = await build({
    stdin: { contents, resolveDir: path.join(root, 'src/snapshot'), sourcefile: 'presets.ts', loader: 'ts' },
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    logLevel: 'warning',
  })
  const outfile = path.join(dir, 'presets.mjs')
  await writeFile(outfile, result.outputFiles[0].text)
  return import(pathToFileURL(outfile).href)
}

const lib = await bundleSource(source, 'presets')

const base = [
  { label: 'Slow MA Length', value: 20 },
  { label: 'Length', value: 10 },
  { label: 'Length', value: 20 },
  { label: 'Source', value: 'close' },
  { label: 'Use EMA', value: true },
]

// Schema and preferences.
assert.deepEqual(lib.sanitizePrefs(undefined).theme, 'dark')
assert.equal(lib.sanitizePrefs({ theme: 'light', compactCards: true, defaultSort: 'name' }).theme, 'light')
assert.equal(lib.sanitizePrefs({ theme: 'neon', defaultSort: 'bogus' }).theme, 'dark')
assert.equal(lib.DEFAULT_PREFS.autoAttachResults, false)
assert.equal(lib.PRESETS_KEY, 'nkdvs:presets')
assert.equal(lib.PREFS_KEY, 'nkdvs:prefs')
assert.equal(lib.LEGACY_PRESETS_KEY, 'nk618:presets', 'the previous brand key is read once for migration')
assert.equal(lib.LEGACY_PREFS_KEY, 'nk618:prefs')

// The dialog shortcut preference lives top-level in chrome.storage.local and defaults on.
assert.equal(lib.DIALOG_SHORTCUTS_KEY, 'dialogShortcutsEnabled')
assert.equal(lib.DEFAULT_DIALOG_SHORTCUTS_ENABLED, true)
assert.equal(lib.sanitizeDialogShortcuts(undefined), true, 'an unset preference leaves the shortcut enabled')
assert.equal(lib.sanitizeDialogShortcuts(true), true)
assert.equal(lib.sanitizeDialogShortcuts(false), false, 'only an explicit false turns the shortcut off')
assert.equal(lib.sanitizeDialogShortcuts('false'), true)

// Create and mutate.
const alpha = lib.createPreset({ name: ' Alpha ', scriptTitle: 'Investor DCA', settings: base, tags: ['4H', ' 4H ', 'Gold'], notes: '  note  ' }, 1000, 'p-alpha')
assert.equal(alpha.id, 'p-alpha')
assert.equal(alpha.name, 'Alpha')
assert.deepEqual(alpha.tags, ['4H', 'Gold'])
assert.equal(alpha.notes, 'note')
assert.equal(alpha.pinned, false)
assert.equal(alpha.createdAt, 1000)
assert.equal(alpha.settings.length, base.length)
assert.throws(() => lib.createPreset({ name: '  ', scriptTitle: 'x', settings: [] }), /needs a name/)

// Fixed-order tag colours and the chip-input helper share one palette.
assert.equal(lib.TAG_COLORS, 6)
assert.deepEqual(
  [0, 1, 2, 3, 4, 5, 6, 11].map(index => lib.tagColorClass(index)),
  ['tag-c0', 'tag-c1', 'tag-c2', 'tag-c3', 'tag-c4', 'tag-c5', 'tag-c0', 'tag-c5'],
  'a tag colour is decided by position and cycles every six',
)
assert.equal(lib.tagColorClass(-1), 'tag-c5', 'a negative index still lands inside the palette')
assert.deepEqual(lib.appendTags([], '4H'), { tags: ['4H'], added: 1, full: false })
const appended = lib.appendTags(['4H'], ' 4h , Gold ,')
assert.deepEqual(appended.tags, ['4H', 'Gold'], 'a duplicate label is ignored regardless of case')
assert.equal(appended.added, 1)
assert.equal(lib.MAX_TAGS, 3, 'a preset takes three tags at most')
const fullTags = lib.appendTags(['a', 'b', 'c'], 'fourth')
assert.deepEqual(fullTags.tags, ['a', 'b', 'c'], 'a fourth label is refused')
assert.equal(fullTags.added, 0)
assert.equal(fullTags.full, true, 'a dropped label is reported rather than silently lost')
assert.deepEqual(lib.createPreset({ name: 'Capped', scriptTitle: 'x', settings: [], tags: ['a', 'b', 'c', 'd'] }).tags, ['a', 'b', 'c'], 'saving caps the tags too')
const legacyTags = lib.sanitizePresetStore({ presets: [{ id: 'p-many', name: 'Many', settings: [{ label: 'A', value: 1 }], tags: ['a', 'b', 'c', 'd', 'e'] }] })
assert.equal(legacyTags.presets[0].tags.length, 5, 'a preset saved before the cap stays readable')

let list = lib.addPreset([], alpha)
assert.equal(list.length, 1)
list = lib.renamePreset(list, 'p-alpha', 'Alpha 2', 2000)
assert.equal(list[0].name, 'Alpha 2')
assert.equal(list[0].createdAt, 1000)
assert.equal(list[0].updatedAt, 2000)
list = lib.setPinned(list, 'p-alpha', true, 3000)
assert.equal(list[0].pinned, true)
list = lib.updatePreset(list, 'p-alpha', { notes: 'changed' }, 4000)
assert.equal(list[0].notes, 'changed')
assert.equal(list[0].updatedAt, 4000)
assert.equal(lib.deletePreset(list, 'p-alpha').length, 0)

// Occurrence-aware diff.
const target = [
  { label: 'Slow MA Length', value: 25 },
  { label: 'Length', value: 10 },
  { label: 'Length', value: 20 },
  { label: 'Source', value: 'open' },
  { label: 'Use EMA', value: true },
]
const rows = lib.diffSettings(base, target)
const byLabel = label => rows.filter(row => row.label === label)
assert.equal(byLabel('Slow MA Length')[0].changed, true)
assert.equal(byLabel('Source')[0].changed, true)
assert.equal(byLabel('Use EMA')[0].changed, false)
assert.deepEqual(byLabel('Length').map(row => row.changed), [false, false], 'repeats compare by occurrence')
const swapped = lib.diffSettings(
  [{ label: 'Length', value: 10 }, { label: 'Length', value: 20 }],
  [{ label: 'Length', value: 20 }, { label: 'Length', value: 10 }],
)
assert.deepEqual(swapped.map(row => row.changed), [true, true], 'a reordered pair is two changed occurrences')
assert.equal(lib.diffSettings(base, base).filter(row => row.changed).length, 0)
assert.equal(lib.changedRows(rows).length, 2)
const missing = lib.diffSettings([{ label: 'A', value: 1 }], [])
assert.equal(missing[0].changed, false, 'a row the target does not propose is left as it is')

// Filtering and all five sort orders.
const older = lib.createPreset({ name: 'Gamma', scriptTitle: 'Investor DCA', settings: base }, 100, 'p-g')
const newer = lib.createPreset({ name: 'Beta', scriptTitle: 'Momentum', settings: base }, 500, 'p-b')
const pinned = lib.createPreset({ name: 'Alpha', scriptTitle: 'Investor DCA', settings: base, tags: ['gold'] }, 300, 'p-a')
pinned.pinned = true
const library = [older, newer, pinned]
assert.deepEqual(lib.filterAndSortPresets(library, { sort: 'pinned-newest' }).map(p => p.name), ['Alpha', 'Beta', 'Gamma'])
assert.deepEqual(lib.filterAndSortPresets(library, { sort: 'newest' }).map(p => p.name), ['Beta', 'Alpha', 'Gamma'])
assert.deepEqual(lib.filterAndSortPresets(library, { sort: 'oldest' }).map(p => p.name), ['Gamma', 'Alpha', 'Beta'])
assert.deepEqual(lib.filterAndSortPresets(library, { sort: 'name' }).map(p => p.name), ['Alpha', 'Beta', 'Gamma'])
assert.deepEqual(lib.filterAndSortPresets(library, { sort: 'script' }).map(p => p.name), ['Alpha', 'Gamma', 'Beta'])
assert.equal(lib.filterAndSortPresets(library, { script: 'Investor DCA' }).length, 2)
assert.equal(lib.filterAndSortPresets(library, { script: lib.ALL_SCRIPTS }).length, 3)
assert.deepEqual(lib.filterAndSortPresets(library, { query: 'gol' }).map(p => p.name), ['Alpha'])
assert.deepEqual(lib.scriptNames(library), ['Investor DCA', 'Momentum'])

// Pack round trip, collision handling and validation.
const pack = lib.exportPackJson(library, 1000)
assert.equal(lib.exportPackFileName(new Date(2026, 11, 21)), 'preset-backup-2026-12-21.json', 'the backup file is named with the local date')
const decoded = JSON.parse(pack)
assert.equal(decoded.schema, 1)
assert.equal(decoded.presets.length, 3)
const fresh = lib.importPackJson(pack, [])
assert.deepEqual(fresh.presets.map(p => p.id), library.map(p => p.id))
assert.deepEqual(fresh.presets[0].settings, library[0].settings)
let counter = 0
const merged = lib.importPackJson(pack, [pinned], () => `fresh-${++counter}`)
assert.equal(merged.presets.length, 4)
assert.equal(merged.collisions, 1)
assert.equal(merged.presets.filter(p => p.name === 'Alpha').length, 2)
assert.equal(merged.presets[0].id, 'p-a', 'the existing preset is not replaced')
assert.ok(merged.presets.some(p => p.id === 'fresh-1'))
assert.throws(() => lib.importPackJson('not json', []), /valid JSON/)
assert.throws(() => lib.importPackJson(JSON.stringify({ schema: 2, presets: [] }), []), /schema 2/)
assert.throws(() => lib.importPackJson(JSON.stringify({ presets: [{ name: 'x' }] }), []), /settings list/)
assert.throws(() => lib.importPackJson(JSON.stringify({ presets: [{ name: 'x', settings: [{ label: 'A', value: {} }] }] }), []), /no value/)
assert.equal(lib.importPackJson(JSON.stringify([library[0]]), []).added, 1, 'a bare array is accepted')

// Quick paste extraction: Total P&L is an amount and a percentage, and a trade pair contributes its total.
const pasted = [
  'Total P&L  +841.53 USD  +84.15%',
  'Max Drawdown  \u221211.2%',
  'Percent Profitable  68.4%',
  'Profit Factor  2.14',
  'Profitable trades  9/17',
].join('\n')
const pastedMetrics = lib.parseQuickPasteResults(pasted)
assert.deepEqual(Object.keys(pastedMetrics).sort(), ['maxDd', 'netProfit', 'netProfitPct', 'profitFactor', 'trades', 'winRate'])
assert.equal(pastedMetrics.netProfit, '+841.53', 'the amount is stored without its currency or a percent sign')
assert.equal(pastedMetrics.netProfitPct, '+84.15%', 'the percentage beside the amount is its own field')
assert.equal(pastedMetrics.maxDd, '\u221211.2%')
assert.equal(pastedMetrics.trades, '17', 'a 9/17 pair reports the total on the right of the slash')
assert.equal(lib.parseQuickPasteResults('Percent Profitable 46/95').winRate, undefined, 'a ratio is not a win rate')
assert.equal(lib.parseQuickPasteResults('Profitable trades 46/95 37.37%').winRate, '37.37%', 'a percentage beside a ratio wins')
assert.equal(lib.parseQuickPasteResults('Profitable trades 46/95 37.37%').trades, '95', 'the ratio still supplies the total trades')
assert.equal(lib.parseQuickPasteResults('Total trades: 99').trades, '99', 'a plain count still works')
assert.equal(lib.parseQuickPasteResults('Net Profit  +142.4%').netProfitPct, '+142.4%', 'a percentage-only P&L line fills the percentage field')
assert.equal(lib.parseQuickPasteResults('Net Profit  +142.4%').netProfit, undefined, 'and leaves the amount empty rather than duplicating it')
assert.equal(lib.parseQuickPasteResults('Net Profit —').netProfit, undefined, 'a placeholder is not a figure')

// Compact display: thousands keep one decimal, currency suffixes and a leading plus are dropped.
assert.equal(lib.formatCompactMetric('999'), '999')
assert.equal(lib.formatCompactMetric('1000'), '1.0K')
assert.equal(lib.formatCompactMetric('2500'), '2.5K')
assert.equal(lib.formatCompactMetric('-12450'), '-12.5K')
assert.equal(lib.formatCompactMetric('217126.13 USD'), '217.1K')
assert.equal(lib.formatCompactMetric('53.33%'), '53.33%', 'a percentage is never scaled')
assert.equal(lib.formatCompactMetric('2.794'), '2.794')
assert.equal(lib.formatCompactMetric('+841.53'), '841.53', 'a leading plus is not shown')
assert.equal(lib.formatCompactMetric(''), '—')
assert.equal(lib.formatCompactMetric('1,240.50 USD'), '1.2K', 'thousands separators are read, not trusted as text')

// The header capsule compacts percentages; a drawdown display strips its sign and stays red.
assert.equal(lib.formatCompactPercent('+26,079.50%'), '+26.1K%')
assert.equal(lib.formatCompactPercent('+23,032.22%'), '+23.0K%')
assert.equal(lib.formatCompactPercent('+52.71%'), '+52.71%', 'a percentage under a thousand stays exact')
assert.equal(lib.formatCompactPercent('-1245.4%'), '-1.2K%')
assert.equal(lib.formatCompactPercent('25.92%', true), '25.92%', 'an unsigned drawdown stays unsigned')
assert.equal(lib.formatCompactPercent('-25.92%', true), '25.92%', 'an ASCII-signed drawdown displays as a magnitude')
assert.equal(lib.formatCompactPercent('\u221225.92%', true), '25.92%', 'a Unicode-minus drawdown displays as a magnitude')
assert.equal(lib.formatCompactPercent('\u22121245.4%', true), '1.2K%', 'a compacted drawdown keeps no minus sign')
assert.equal(lib.formatCompactPercent(''), '—')
assert.equal(lib.briefNetClass('-9.35%'), 'is-neg', 'an ASCII negative net return is red')
assert.equal(lib.briefNetClass('\u22129.35%'), 'is-neg', 'a Unicode-minus negative net return is red')
assert.equal(lib.briefNetClass('-1.2K%'), 'is-neg', 'a K-suffixed negative net return is red')
assert.equal(lib.briefNetClass('+9.35%'), 'is-pos', 'a positive net return is green')
assert.equal(lib.briefNetClass('0.00%'), 'is-neutral', 'a zero net return is neutral')
assert.equal(lib.briefNetClass('N/A'), 'is-neutral', 'an unparseable net return is neutral')

// The drawdown keeps its percentage for the pill and its amount for the widened well column.
const drawdown = lib.createPreset({
  name: 'Drawdown',
  scriptTitle: 'x',
  settings: [{ label: 'A', value: 1 }],
  results: { source: 'tester', capturedAt: 1, metrics: { maxDd: '\u221211.96%', maxDdAmount: '\u22121,000.00 USD', netProfit: '-12450' } },
})
assert.equal(drawdown.results.metrics.maxDd, '\u221211.96%')
assert.equal(drawdown.results.metrics.maxDdAmount, '\u22121,000.00 USD', 'the drawdown amount survives normalisation')
assert.equal(lib.formatCompactMetric(drawdown.results.metrics.maxDdAmount), '-1.0K')
assert.equal(lib.importPackJson(lib.exportPackJson([drawdown]), []).presets[0].results.metrics.maxDdAmount, '\u22121,000.00 USD', 'a pack round trip keeps the amount')

// A preset saved before the split keeps its percentage instead of losing it.
const legacy = lib.sanitizePresetStore({
  schema: 1,
  presets: [{ id: 'p-legacy', name: 'Legacy', settings: [{ label: 'A', value: 1 }], results: { source: 'tester', capturedAt: 1, metrics: { netProfit: '+142.4%', maxDd: '-11.2%' } } }],
})
assert.equal(legacy.presets[0].results.metrics.netProfit, undefined, 'a percent sign in netProfit is migrated away')
assert.equal(legacy.presets[0].results.metrics.netProfitPct, '+142.4%', 'the migrated percentage lands in netProfitPct')
assert.equal(legacy.presets[0].results.metrics.maxDd, '-11.2%', 'other figures are left alone')
const split = lib.createPreset({
  name: 'Split',
  scriptTitle: 'x',
  settings: [{ label: 'A', value: 1 }],
  results: { source: 'tester', capturedAt: 1, metrics: { netProfit: '+841.53 USD', netProfitPct: '+84.15%' } },
})
assert.equal(split.results.metrics.netProfit, '+841.53 USD', 'an amount and a percentage survive side by side')

// Mutation probe 1: make every diff row unchanged. The real assertion above must catch it.
const diffMutation = source.replace('changed: toValue !== null && !sameValue(fromValue, toValue)', 'changed: false')
assert.notEqual(diffMutation, source, 'probe 1 could not find the diff expression')
const mutatedDiff = await bundleSource(diffMutation, 'mutated-diff')
const mutatedRows = mutatedDiff.diffSettings(base, target)
assert.equal(mutatedRows.filter(row => row.changed).length, 0, 'probe 1 was not caught by the diff assertion')

// Mutation probe 2: drop every quick-paste result. The real assertion above must catch it.
const pasteMutation = source.replace(
  '  return metrics\n}\n\n/** A label can name these directly.',
  '  return {}\n}\n\n/** A label can name these directly.',
)
assert.notEqual(pasteMutation, source, 'probe 2 could not find the quick-paste return')
const mutatedPaste = await bundleSource(pasteMutation, 'mutated-paste')
assert.deepEqual(mutatedPaste.parseQuickPasteResults(pasted), {}, 'probe 2 was not caught by the extraction assertion')

console.log('Presets: schema, CRUD, tag palette, occurrence diff, five sorts, pack merge, quick paste and two mutation probes hold')
for (const dir of workspaces) await rm(dir, { recursive: true, force: true })
