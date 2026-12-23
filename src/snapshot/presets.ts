import type { Setting } from '../shared/types'
import { parseMetricValue } from '../shared/metric-value'
import type { DiffRow, TesterMetricKey, TesterMetrics, TesterSource } from '../shared/messages'
import {
  MAX_DD_ALIASES,
  PASTE_WIN_RATE_ALIASES,
  PNL_ALIASES,
  PROFIT_FACTOR_ALIASES,
  TRADES_ALIASES,
} from '../shared/metric-aliases'

export const PRESETS_KEY = 'nkdvs:presets'
export const PREFS_KEY = 'nkdvs:prefs'
/** Keys written under the previous brand; read once so saved presets survive the rename. */
export const LEGACY_PRESETS_KEY = 'nk618:presets'
export const LEGACY_PREFS_KEY = 'nk618:prefs'
/** Top-level chrome.storage.local preference: the Export / Import shortcut inside the settings dialog. */
export const DIALOG_SHORTCUTS_KEY = 'dialogShortcutsEnabled'
export const DEFAULT_DIALOG_SHORTCUTS_ENABLED = true
export const SCHEMA_VERSION = 1
export const ALL_SCRIPTS = 'All Scripts'

export type SortOrder = 'pinned-newest' | 'newest' | 'oldest' | 'name' | 'script'

export interface PresetResults {
  source: TesterSource
  capturedAt: number
  metrics: TesterMetrics
}

export interface Preset {
  id: string
  name: string
  scriptTitle: string
  tags: string[]
  notes: string
  pinned: boolean
  createdAt: number
  updatedAt: number
  settings: Setting[]
  results?: PresetResults
}

export interface PresetStore {
  schema: 1
  presets: Preset[]
}

export interface Prefs {
  // `theme` and `compactCards` are still read, sanitised and applied to the document, but have had
  // no UI toggle since 8f53cce removed the Appearance settings. Unset installs keep the defaults.
  theme: 'dark' | 'light'
  compactCards: boolean
  autoAttachResults: boolean
  showDiffSummary: boolean
  defaultSort: SortOrder
}

export const DEFAULT_PREFS: Prefs = {
  theme: 'dark',
  compactCards: false,
  autoAttachResults: false,
  showDiffSummary: true,
  defaultSort: 'pinned-newest',
}

/** A preset takes at most this many tags, in the chip input and in its own data. */
export const MAX_TAGS = 3
const NAME_LIMIT = 80
export const TAG_COLORS = 6

/**
 * A tag keeps its colour by position (`index % 6`) everywhere it is rendered, so the chip input and
 * every preset row agree without storing a colour with the preset.
 */
export function tagColorClass(index: number): string {
  return `tag-c${((index % TAG_COLORS) + TAG_COLORS) % TAG_COLORS}`
}

export interface TagAddResult {
  tags: string[]
  added: number
  /** True when a label was dropped because the list already held MAX_TAGS entries. */
  full: boolean
}

/** Adds one or more comma-separated labels, ignoring blanks and case-insensitive duplicates. */
export function appendTags(list: readonly string[], raw: string): TagAddResult {
  const tags = [...list]
  let added = 0
  let full = false
  for (const piece of String(raw).split(',')) {
    const text = piece.trim()
    if (!text) continue
    if (tags.some(tag => tag.toLowerCase() === text.toLowerCase())) continue
    if (tags.length >= MAX_TAGS) {
      full = true
      continue
    }
    tags.push(text)
    added += 1
  }
  return { tags, added, full }
}

export function sanitizePrefs(value: unknown): Prefs {
  const source = typeof value === 'object' && value !== null ? (value as Partial<Prefs>) : {}
  return {
    theme: source.theme === 'light' ? 'light' : 'dark',
    compactCards: source.compactCards === true,
    autoAttachResults: source.autoAttachResults === true,
    showDiffSummary: source.showDiffSummary !== false,
    defaultSort: isSortOrder(source.defaultSort) ? source.defaultSort : DEFAULT_PREFS.defaultSort,
  }
}

function isSortOrder(value: unknown): value is SortOrder {
  return value === 'pinned-newest' || value === 'newest' || value === 'oldest' || value === 'name' || value === 'script'
}

/** The dialog shortcut stays on unless the user explicitly switched it off. */
export function sanitizeDialogShortcuts(value: unknown): boolean {
  return value !== false
}

export function newPresetId(now = Date.now()): string {
  return `p_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

export interface NewPresetInput {
  name: string
  scriptTitle: string
  settings: Setting[]
  tags?: string[]
  notes?: string
  results?: PresetResults
}

export function createPreset(input: NewPresetInput, now = Date.now(), id = newPresetId(now)): Preset {
  const name = input.name.trim().slice(0, NAME_LIMIT)
  if (!name) throw new Error('A preset needs a name.')
  return {
    id,
    name,
    scriptTitle: input.scriptTitle.trim() || 'Unknown script',
    tags: cleanTags(input.tags ?? [], MAX_TAGS),
    notes: (input.notes ?? '').trim(),
    pinned: false,
    createdAt: now,
    updatedAt: now,
    settings: input.settings.map(cleanSetting),
    ...(input.results ? { results: cleanResults(input.results) } : {}),
  }
}

function cleanSetting(setting: Setting): Setting {
  return { label: String(setting.label), value: setting.value }
}

/** Tags arrive from chips or packs; both are normalised the same way a typed label is. */
function cleanTags(tags: string[], limit = Number.POSITIVE_INFINITY): string[] {
  const seen = new Set<string>()
  const clean: string[] = []
  for (const tag of tags) {
    for (const piece of String(tag).split(',')) {
      const text = piece.trim()
      if (!text || clean.length >= limit) continue
      const key = text.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      clean.push(text)
    }
  }
  return clean
}

/**
 * A figure for a narrow metric column: anything above 999 becomes thousands with one decimal, a
 * currency suffix is dropped, a leading plus is not shown and a minus is kept.
 */
export function formatCompactMetric(raw: string): string {
  const text = String(raw).trim()
  if (!text) return '—'
  const plain = text.replace(/^\+/, '').replace(/\s+[A-Za-z]{2,5}$/, '')
  const value = parseMetricValue(plain)
  if (value === null) return plain
  const magnitude = Math.abs(value)
  if (magnitude <= 999) return plain
  // Round the thousands rather than the ratio: 12450 is 12.5K, not 12.4K.
  const thousands = Math.round(magnitude / 100) / 10
  return `${value < 0 ? '-' : ''}${thousands.toFixed(1)}K`
}

/** CSS class suffix for a net-return figure in the compact preset header capsule. */
export function briefNetClass(raw: string | undefined): 'is-neg' | 'is-pos' | 'is-neutral' {
  const value = raw ? parseMetricValue(raw) : null
  if (value === null || value === 0) return 'is-neutral'
  return value < 0 ? 'is-neg' : 'is-pos'
}

/**
 * A percentage for the header capsule: thousands compacted, the sign and the percent sign kept.
 * `stripSign` is for Max Drawdown, which is displayed as a magnitude and coloured separately, so
 * both signed and unsigned saved strings render without a leading minus.
 */
export function formatCompactPercent(raw: string, stripSign = false): string {
  const text = String(raw).trim()
  if (!text) return '—'
  const rawSign = /^[-−]/.test(text) ? text[0] : /^\+/.test(text) ? '+' : ''
  const body = text.replace(/^[+\-−]/, '').trim()
  const sign = stripSign ? '' : rawSign === '-' || rawSign === '−' ? rawSign : '+'
  const value = parseMetricValue(text)
  if (value === null) return `${sign}${body}`
  const magnitude = Math.abs(value)
  if (magnitude <= 999) return `${sign}${body}`
  const thousands = Math.round(magnitude / 100) / 10
  const percent = text.includes('%') ? '%' : ''
  return `${sign}${thousands.toFixed(1)}K${percent}`
}

function cleanResults(results: PresetResults): PresetResults {
  return { source: results.source, capturedAt: results.capturedAt, metrics: normalizeMetrics(results.metrics) }
}

/**
 * Keeps only readable figures, and repairs a preset written before Total P&L was split: a
 * percentage left in `netProfit` becomes `netProfitPct`, so nothing is lost on reload.
 */
function normalizeMetrics(metrics: TesterMetrics): TesterMetrics {
  const clean: TesterMetrics = {}
  for (const [key, value] of Object.entries(metrics)) {
    if (typeof value === 'string' && value.trim()) clean[key as TesterMetricKey] = value.trim()
  }
  if (clean.netProfit?.includes('%') && !clean.netProfitPct) {
    clean.netProfitPct = clean.netProfit
    delete clean.netProfit
  }
  return clean
}

export function addPreset(list: Preset[], preset: Preset): Preset[] {
  return [...list.filter(item => item.id !== preset.id), preset]
}

export function updatePreset(list: Preset[], id: string, patch: Partial<Preset>, now = Date.now()): Preset[] {
  return list.map(item => (item.id === id ? { ...item, ...patch, id, updatedAt: now } : item))
}

export function renamePreset(list: Preset[], id: string, name: string, now = Date.now()): Preset[] {
  const clean = name.trim().slice(0, NAME_LIMIT)
  if (!clean) throw new Error('A preset needs a name.')
  return updatePreset(list, id, { name: clean }, now)
}

export function setPinned(list: Preset[], id: string, pinned: boolean, now = Date.now()): Preset[] {
  return updatePreset(list, id, { pinned }, now)
}

export function deletePreset(list: Preset[], id: string): Preset[] {
  return list.filter(item => item.id !== id)
}

/**
 * Pairs two settings lists by title occurrence, which is how a snapshot is applied. A row changed
 * when the value differs, when it exists on one side only, or when it is a new occurrence.
 */
export function diffSettings(from: readonly Setting[], to: readonly Setting[]): DiffRow[] {
  const titles: string[] = []
  for (const setting of [...from, ...to]) if (!titles.includes(setting.label)) titles.push(setting.label)
  const fromBuckets = bucketByTitle(from)
  const toBuckets = bucketByTitle(to)
  const rows: DiffRow[] = []
  for (const title of titles) {
    const before = fromBuckets.get(title) ?? []
    const after = toBuckets.get(title) ?? []
    const count = Math.max(before.length, after.length)
    for (let occurrence = 0; occurrence < count; occurrence++) {
      const fromValue = before[occurrence]?.value ?? null
      const toValue = after[occurrence]?.value ?? null
      rows.push({ label: title, occurrence, from: fromValue, to: toValue, changed: toValue !== null && !sameValue(fromValue, toValue) })
    }
  }
  return rows
}

function bucketByTitle(settings: readonly Setting[]): Map<string, Setting[]> {
  const buckets = new Map<string, Setting[]>()
  for (const setting of settings) {
    const list = buckets.get(setting.label)
    if (list) list.push(setting)
    else buckets.set(setting.label, [setting])
  }
  return buckets
}

function sameValue(first: unknown, second: unknown): boolean {
  if (first === null || second === null || first === undefined || second === undefined) return first === second
  return String(first).trim().toLowerCase() === String(second).trim().toLowerCase()
}

export function changedRows(rows: readonly DiffRow[]): DiffRow[] {
  return rows.filter(row => row.changed)
}

export interface PresetFilter {
  script?: string
  query?: string
  sort?: SortOrder
}

export function filterAndSortPresets(presets: readonly Preset[], filter: PresetFilter = {}): Preset[] {
  const script = filter.script && filter.script !== ALL_SCRIPTS ? filter.script : null
  const query = (filter.query ?? '').trim().toLowerCase()
  const matched = presets.filter(preset => {
    if (script && preset.scriptTitle !== script) return false
    if (!query) return true
    const haystack = [preset.name, preset.scriptTitle, preset.notes, preset.tags.join(' ')].join(' ').toLowerCase()
    return haystack.includes(query)
  })
  return matched.sort(comparator(filter.sort ?? DEFAULT_PREFS.defaultSort))
}

function comparator(sort: SortOrder): (a: Preset, b: Preset) => number {
  switch (sort) {
    case 'newest':
      return (a, b) => b.updatedAt - a.updatedAt
    case 'oldest':
      return (a, b) => a.updatedAt - b.updatedAt
    case 'name':
      return (a, b) => a.name.localeCompare(b.name)
    case 'script':
      return (a, b) => a.scriptTitle.localeCompare(b.scriptTitle) || a.name.localeCompare(b.name)
    case 'pinned-newest':
    default:
      return (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt
  }
}

export function scriptNames(presets: readonly Preset[]): string[] {
  return [...new Set(presets.map(preset => preset.scriptTitle))].sort((a, b) => a.localeCompare(b))
}

export function exportPackJson(presets: readonly Preset[], now = Date.now()): string {
  return JSON.stringify({ schema: SCHEMA_VERSION, exportedAt: new Date(now).toISOString(), presets }, null, 2)
}

/** A date-stamped backup filename, using the local calendar date. */
export function exportPackFileName(now = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `preset-backup-${year}-${month}-${day}.json`
}

export function sanitizePresetStore(value: unknown): PresetStore {
  const source = typeof value === 'object' && value !== null ? (value as { presets?: unknown }) : {}
  const list = Array.isArray(source.presets) ? source.presets : []
  const presets: Preset[] = []
  for (const entry of list) {
    try {
      const preset = readPreset(entry)
      if (preset.id && !presets.some(known => known.id === preset.id)) presets.push(preset)
    } catch {
      // A damaged row is dropped rather than making the whole library unreadable.
    }
  }
  return { schema: SCHEMA_VERSION, presets }
}

export interface ImportPackResult {
  presets: Preset[]
  added: number
  collisions: number
}

/** Validates a pack and merges it, giving any colliding id a fresh one rather than replacing. */
export function importPackJson(text: string, existing: readonly Preset[], idFactory: () => string = newPresetId): ImportPackResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('That file is not valid JSON.')
  }
  const source = Array.isArray(parsed) ? parsed : (parsed as { presets?: unknown })?.presets
  if (!Array.isArray(source)) throw new Error('That file is not a preset pack.')
  const schema = (parsed as { schema?: unknown })?.schema
  if (schema !== undefined && schema !== SCHEMA_VERSION) throw new Error(`That pack uses schema ${String(schema)}; this version reads schema ${SCHEMA_VERSION}.`)
  const taken = new Set(existing.map(preset => preset.id))
  const added: Preset[] = []
  let collisions = 0
  for (const entry of source) {
    const preset = readPreset(entry)
    let id = preset.id
    if (!id || taken.has(id)) {
      id = idFactory()
      while (taken.has(id)) id = idFactory()
      collisions += 1
    }
    taken.add(id)
    added.push({ ...preset, id })
  }
  return { presets: [...existing, ...added], added: added.length, collisions }
}

function readPreset(value: unknown): Preset {
  if (typeof value !== 'object' || value === null) throw new Error('A preset in that pack is not an object.')
  const source = value as Record<string, unknown>
  if (typeof source.name !== 'string' || !source.name.trim()) throw new Error('A preset in that pack has no name.')
  if (!Array.isArray(source.settings)) throw new Error(`Preset "${source.name}" has no settings list.`)
  const settings = source.settings.map(setting => readSetting(setting, source.name as string))
  const now = Date.now()
  const results = source.results === undefined ? undefined : readResults(source.results, source.name)
  return {
    id: typeof source.id === 'string' ? source.id : '',
    name: source.name.trim().slice(0, NAME_LIMIT),
    scriptTitle: typeof source.scriptTitle === 'string' && source.scriptTitle.trim() ? source.scriptTitle.trim() : 'Unknown script',
    // A preset saved before the cap stays readable; the chip input never adds a fourth label.
    tags: Array.isArray(source.tags) ? cleanTags(source.tags.filter(tag => typeof tag === 'string') as string[]) : [],
    notes: typeof source.notes === 'string' ? source.notes : '',
    pinned: source.pinned === true,
    createdAt: typeof source.createdAt === 'number' ? source.createdAt : now,
    updatedAt: typeof source.updatedAt === 'number' ? source.updatedAt : now,
    settings,
    ...(results ? { results } : {}),
  }
}

function readSetting(value: unknown, presetName: string): Setting {
  if (typeof value !== 'object' || value === null) throw new Error(`Preset "${presetName}" has a malformed setting.`)
  const source = value as Record<string, unknown>
  if (typeof source.label !== 'string' || !source.label) throw new Error(`Preset "${presetName}" has a setting with no name.`)
  const kind = typeof source.value
  if (kind !== 'string' && kind !== 'number' && kind !== 'boolean') throw new Error(`Preset "${presetName}" has a setting with no value.`)
  return { label: source.label, value: source.value as string | number | boolean }
}

function readResults(value: unknown, presetName: unknown): PresetResults {
  if (typeof value !== 'object' || value === null) throw new Error(`Preset "${String(presetName)}" has malformed results.`)
  const source = value as Record<string, unknown>
  const raw: TesterMetrics = {}
  if (typeof source.metrics === 'object' && source.metrics !== null) {
    for (const [key, figure] of Object.entries(source.metrics)) if (typeof figure === 'string' && figure.trim()) raw[key as TesterMetricKey] = figure.trim()
  }
  const origin = source.source === 'tester' || source.source === 'fallback' || source.source === 'manual' ? source.source : 'manual'
  return { source: origin, capturedAt: typeof source.capturedAt === 'number' ? source.capturedAt : Date.now(), metrics: normalizeMetrics(raw) }
}

/**
 * Reads the headline KPIs out of pasted report or ledger text. A token beside a slash is a ratio,
 * not a metric; percentages win when a segment prints both. Total P&L is two fields: the amount and
 * the percentage, and a `37/99` trade pair contributes its total, not the ratio.
 */
export function parseQuickPasteResults(text: string): TesterMetrics {
  const metrics: TesterMetrics = {}
  const lines = String(text).split(/\r?\n|\t|\|/)
  for (const key of Object.keys(ALIASES) as PasteKey[]) {
    for (const line of lines) {
      if (metrics[key]) break
      for (const alias of ALIASES[key]) {
        const at = line.toLowerCase().indexOf(alias)
        if (at === -1) continue
        const figure = figureFor(key, line.slice(at + alias.length))
        if (figure) metrics[key] = figure
        if (metrics[key]) break
      }
    }
  }
  return metrics
}

/** A label can name these directly. The amounts beside a percentage are read with their label. */
type PasteKey = Exclude<TesterMetricKey, 'maxDdAmount'>

const ALIASES: Record<PasteKey, readonly string[]> = {
  netProfit: PNL_ALIASES,
  netProfitPct: PNL_ALIASES,
  maxDd: MAX_DD_ALIASES,
  winRate: PASTE_WIN_RATE_ALIASES,
  profitFactor: PROFIT_FACTOR_ALIASES,
  trades: TRADES_ALIASES,
}

/** A slash pair inside a segment, as in "Profitable trades 46/95". */
const RATIO = /(\d[\d.,]*)\s*\/\s*(\d[\d.,]*)/

/** Each metric reads its own kind of figure: an amount, a percentage, a total or a count. */
function figureFor(key: TesterMetricKey, segment: string): string | null {
  if (key === 'netProfit') return figureTokens(segment).find(token => !token.includes('%')) ?? null
  if (key === 'netProfitPct') return figureTokens(segment).find(token => token.includes('%')) ?? null
  if (key === 'trades') {
    const ratio = RATIO.exec(segment)
    if (ratio) return ratio[2]
    return firstFigure(segment)
  }
  return firstFigure(segment)
}

function figureTokens(segment: string): string[] {
  const pattern = /[+\-\u2212\u2013\u2014]?\d[\d.,]*%?/g
  const tokens: string[] = []
  for (const match of segment.matchAll(pattern)) {
    const token = match[0]
    const index = match.index ?? 0
    const before = segment.slice(0, index).trimEnd()
    const after = segment.slice(index + token.length).trimStart()
    if (after.startsWith('/') || before.endsWith('/')) continue
    if (parseMetricValue(token) === null) continue
    tokens.push(token)
  }
  return tokens
}

function firstFigure(segment: string): string | null {
  const tokens = figureTokens(segment)
  return tokens.find(token => token.includes('%')) ?? tokens[0] ?? null
}
