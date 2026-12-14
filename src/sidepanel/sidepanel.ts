import { downloadText, fileBaseName, pickTextFile, toCsv } from '../content/csv'
import { log, setLogPrefix } from '../content/log'
import {
  ALL_SCRIPTS,
  DEFAULT_PREFS,
  PRESETS_KEY,
  PREFS_KEY,
  addPreset,
  appendTags,
  createPreset,
  deletePreset,
  diffSettings,
  exportPackJson,
  filterAndSortPresets,
  importPackJson,
  parseQuickPasteResults,
  renamePreset,
  sanitizePresetStore,
  sanitizePrefs,
  scriptNames,
  setPinned,
  tagColorClass,
  updatePreset,
  type Prefs,
  type Preset,
  type PresetResults,
  type SortOrder,
} from '../snapshot/presets'
import type {
  Command,
  DiffRow,
  Reply,
  ReplyErrorCode,
  TesterMetricKey,
  TesterMetrics,
  WriteSummary,
} from '../snapshot/messages'

setLogPrefix('[nk618-panel]')

type ViewName = 'import' | 'presets' | 'settings'
type ToastKind = 'ok' | 'warn' | 'error'

const TOAST_INFO_MS = 3500
const TOAST_WARN_MS = 5000
const CLEAR_CONFIRM_MS = 4000

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id)
  if (!element) throw new Error(`The panel markup has no #${id}.`)
  return element as T
}

const el = {
  shell: byId<HTMLDivElement>('shell'),
  brandLogo: byId<HTMLImageElement>('brand-logo'),
  gear: byId<HTMLButtonElement>('gear'),
  tabImport: byId<HTMLButtonElement>('tab-import'),
  tabPresets: byId<HTMLButtonElement>('tab-presets'),
  presetCountTab: byId('preset-count-tab'),
  viewImport: byId('view-import'),
  viewPresets: byId('view-presets'),
  viewSettings: byId('view-settings'),
  toast: byId('toast'),
  toastText: byId('toast-text'),
  toastClose: byId<HTMLButtonElement>('toast-close'),
  version: byId('version'),
  scriptTitle: byId('script-title'),
  colorNote: byId('color-note'),
  exportCsv: byId<HTMLButtonElement>('export-csv'),
  importCsv: byId<HTMLButtonElement>('import-csv'),
  loadDiff: byId<HTMLDetailsElement>('load-diff'),
  loadDiffSummary: byId('load-diff-summary'),
  loadDiffList: byId('load-diff-list'),
  presetName: byId<HTMLInputElement>('preset-name'),
  tagChips: byId<HTMLDivElement>('tag-chips'),
  tagInput: byId<HTMLInputElement>('tag-input'),
  attach: byId<HTMLInputElement>('attach-results'),
  attachHelp: byId('attach-help'),
  savePreset: byId<HTMLButtonElement>('save-preset'),
  scriptFilter: byId<HTMLSelectElement>('script-filter'),
  presetSearch: byId<HTMLInputElement>('preset-search'),
  sortOrder: byId<HTMLSelectElement>('sort-order'),
  presetCountLabel: byId('preset-count-label'),
  saveCurrent: byId<HTMLButtonElement>('save-current'),
  presetList: byId('preset-list'),
  emptyPresets: byId('empty-presets'),
  resultsEditor: byId('results-editor'),
  resultsTitle: byId('results-title'),
  resultsBanner: byId('results-banner'),
  resultsClose: byId<HTMLButtonElement>('results-close'),
  quickPaste: byId<HTMLTextAreaElement>('quick-paste'),
  extractNumbers: byId<HTMLButtonElement>('extract-numbers'),
  resultsNotes: byId<HTMLTextAreaElement>('results-notes'),
  clearResults: byId<HTMLButtonElement>('clear-results'),
  saveResults: byId<HTMLButtonElement>('save-results'),
  diffView: byId('diff-view'),
  diffTitle: byId('diff-title'),
  diffTarget: byId<HTMLSelectElement>('diff-target'),
  diffList: byId('diff-list'),
  diffEmpty: byId('diff-empty'),
  applyDiff: byId<HTMLButtonElement>('apply-diff'),
  diffClose: byId<HTMLButtonElement>('diff-close'),
  themeSelect: byId<HTMLSelectElement>('theme-select'),
  compactCards: byId<HTMLInputElement>('compact-cards'),
  autoAttach: byId<HTMLInputElement>('auto-attach'),
  showDiff: byId<HTMLInputElement>('show-diff'),
  defaultSort: byId<HTMLSelectElement>('default-sort'),
  storageSummary: byId('storage-summary'),
  importPack: byId<HTMLButtonElement>('import-pack'),
  exportAll: byId<HTMLButtonElement>('export-all'),
  clearPresets: byId<HTMLButtonElement>('clear-presets'),
  editionStatus: byId('edition-status'),
  licenseKey: byId<HTMLInputElement>('license-key'),
  activateLicense: byId<HTMLButtonElement>('activate-license'),
  packFile: byId<HTMLInputElement>('pack-file'),
}

const kpiInputs: Record<TesterMetricKey, HTMLInputElement> = {
  netProfit: byId<HTMLInputElement>('kpi-net-profit'),
  netProfitPct: byId<HTMLInputElement>('kpi-net-profit-pct'),
  maxDd: byId<HTMLInputElement>('kpi-max-dd'),
  winRate: byId<HTMLInputElement>('kpi-win-rate'),
  profitFactor: byId<HTMLInputElement>('kpi-profit-factor'),
  trades: byId<HTMLInputElement>('kpi-trades'),
}

/** The results editor edits every figure the extractor can read. */
const EDITOR_METRICS: ReadonlyArray<readonly [TesterMetricKey, string]> = [
  ['netProfit', 'Total P&L'],
  ['netProfitPct', 'Total P&L %'],
  ['maxDd', 'Max DD %'],
  ['winRate', 'Win Rate'],
  ['profitFactor', 'Profit Factor'],
  ['trades', 'Total Trades'],
]

/** The expanded well: the header keeps the two percentages, so they are never repeated here. */
const WELL_METRICS: ReadonlyArray<readonly [TesterMetricKey, string]> = [
  ['netProfit', 'Total P&L'],
  ['winRate', 'Win Rate'],
  ['profitFactor', 'PF'],
  ['trades', 'Trades'],
]

const live = typeof chrome !== 'undefined' && Boolean(chrome.tabs) && Boolean(chrome.runtime?.id)

/**
 * Today's panel is active-by-default: every action reads the chart on click and warns in place when
 * there is nothing to read. Nothing is polled and nothing is disabled up front.
 */
const MISSING_DIALOG_HINT = "Open an indicator's settings window (⚙) on your TradingView chart first."

let prefs: Prefs = { ...DEFAULT_PREFS }
let presets: Preset[] = []
let chartTab = false
let view: ViewName = 'import'
let lastTab: 'import' | 'presets' = 'import'
let scriptFilter = ALL_SCRIPTS
let searchQuery = ''
let sortOrder: SortOrder = DEFAULT_PREFS.defaultSort
let resultsPresetId: string | null = null
let diffPresetId: string | null = null
let toastTimer: number | undefined
let clearTimer: number | undefined
let clearArmed = false
let tagDraft: string[] = []
const expandedPresets = new Set<string>()

/* ---------------------------------------------------------------- helpers */

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

function esc(value: unknown): string {
  return String(value).replace(/[&<>"']/g, char => ESCAPES[char] ?? char)
}

function display(value: string | number | boolean | null): string {
  if (value === null) return '—'
  return String(value)
}

function relative(ts: number): string {
  const delta = Math.max(0, Date.now() - ts)
  if (delta < 60_000) return 'just now'
  if (delta < 3_600_000) return `${Math.floor(delta / 60_000)}m ago`
  if (delta < 86_400_000) return `${Math.floor(delta / 3_600_000)}h ago`
  return `${Math.floor(delta / 86_400_000)}d ago`
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function showToast(message: string, kind: ToastKind = 'ok'): void {
  el.toastText.textContent = message
  el.toast.classList.toggle('is-warn', kind === 'warn')
  el.toast.classList.toggle('is-error', kind === 'error')
  el.toast.hidden = false
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    el.toast.hidden = true
  }, kind === 'ok' ? TOAST_INFO_MS : TOAST_WARN_MS)
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/* ---------------------------------------------------------------- tags */

function renderTagInput(): void {
  el.tagChips.querySelectorAll('.chip').forEach(chip => chip.remove())
  el.tagChips.insertAdjacentHTML(
    'afterbegin',
    tagDraft.map((tag, index) => `<span class="chip ${tagColorClass(index)}">${esc(tag)}<button class="chip-x" type="button" data-tag-index="${index}" title="Remove ${esc(tag)}" aria-label="Remove ${esc(tag)}">×</button></span>`).join(''),
  )
}

/** Adds one or more comma-separated labels, ignoring blank and case-insensitive duplicates. */
function addTags(raw: string): number {
  const result = appendTags(tagDraft, raw)
  tagDraft = result.tags
  if (result.full) showToast('That preset already holds the maximum number of tags.', 'warn')
  return result.added
}

/** Commits whatever is still sitting in the text box, so nothing typed is lost on save. */
function commitTagText(): void {
  const pending = el.tagInput.value
  if (!pending.trim()) {
    el.tagInput.value = ''
    return
  }
  addTags(pending)
  el.tagInput.value = ''
  renderTagInput()
}

function resetTagInput(): void {
  tagDraft = []
  el.tagInput.value = ''
  renderTagInput()
}

/* ---------------------------------------------------------------- storage */

async function persistPresets(): Promise<void> {
  if (!live) return
  await chrome.storage.local.set({ [PRESETS_KEY]: { schema: 1, presets } })
}

async function persistPrefs(): Promise<void> {
  if (!live) return
  await chrome.storage.local.set({ [PREFS_KEY]: prefs })
}

/* ---------------------------------------------------------------- transport */

async function activeTab(): Promise<chrome.tabs.Tab | null> {
  if (!live) return null
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
  return tab ?? null
}

async function send(command: Command): Promise<Reply> {
  if (!live) return { ok: false, error: MISSING_DIALOG_HINT, code: 'no-dialog' }
  try {
    const tab = await activeTab()
    if (!tab?.id) return { ok: false, error: MISSING_DIALOG_HINT, code: 'no-dialog' }
    return (await chrome.tabs.sendMessage(tab.id, command)) as Reply
  } catch {
    return { ok: false, error: MISSING_DIALOG_HINT, code: 'no-dialog' }
  }
}

/** A failed read is a hint, never a disabled control: the panel stays live and says what to do. */
function reportFailure(reply: { error: string; code?: ReplyErrorCode }): void {
  if (reply.code === 'no-dialog' || reply.code === 'no-inputs') showToast(reply.error, 'warn')
  else showToast(reply.error, 'error')
}

/** One read per completed action, so the inline title reflects the window that was just touched. */
async function syncScriptTitle(): Promise<void> {
  const reply = await send({ kind: 'status' })
  if (!reply.ok || !('status' in reply)) return
  const info = reply.status
  if (info.dialogOpen) el.scriptTitle.textContent = info.scriptTitle ?? 'Untitled script'
  el.colorNote.hidden = info.colorCount === 0
  el.colorNote.textContent = info.colorCount ? `${plural(info.colorCount, 'color picker')} skipped` : ''
}

/* ---------------------------------------------------------------- view */

function setView(next: ViewName): void {
  view = next
  el.viewImport.hidden = next !== 'import'
  el.viewPresets.hidden = next !== 'presets'
  el.viewSettings.hidden = next !== 'settings'
  el.tabImport.classList.toggle('is-active', next === 'import')
  el.tabPresets.classList.toggle('is-active', next === 'presets')
  el.gear.classList.toggle('is-active', next === 'settings')
  if (next === 'presets') renderPresets()
  if (next === 'settings') syncSettingsControls()
}

function applyPrefs(): void {
  document.documentElement.dataset.theme = prefs.theme
  el.shell.dataset.compact = String(prefs.compactCards)
}

function syncSettingsControls(): void {
  el.themeSelect.value = prefs.theme
  el.compactCards.checked = prefs.compactCards
  el.autoAttach.checked = prefs.autoAttachResults
  el.showDiff.checked = prefs.showDiffSummary
  el.defaultSort.value = prefs.defaultSort
  el.sortOrder.value = prefs.defaultSort
  sortOrder = prefs.defaultSort
  el.attach.checked = prefs.autoAttachResults
  updateAttachHelp()
  renderStorage()
}

function updateAttachHelp(): void {
  el.attachHelp.textContent = el.attach.checked
    ? 'Reads headline tester metrics once when saving. Falls back softly to manual entry if the report cannot be read.'
    : 'Saves the dialog settings only. Tester results can be added from the preset card afterwards.'
}

/* ---------------------------------------------------------------- rendering */

function renderAll(): void {
  renderPresets()
  renderStorage()
}

function renderPresets(): void {
  const names = scriptNames(presets)
  const counts = new Map<string, number>()
  for (const preset of presets) counts.set(preset.scriptTitle, (counts.get(preset.scriptTitle) ?? 0) + 1)
  const options = [`<option value="${esc(ALL_SCRIPTS)}">All Scripts (${presets.length})</option>`]
  for (const name of names) options.push(`<option value="${esc(name)}">${esc(name)} (${counts.get(name) ?? 0})</option>`)
  if (scriptFilter !== ALL_SCRIPTS && !names.includes(scriptFilter)) scriptFilter = ALL_SCRIPTS
  el.scriptFilter.innerHTML = options.join('')
  el.scriptFilter.value = scriptFilter

  const visible = filterAndSortPresets(presets, { script: scriptFilter, query: searchQuery, sort: sortOrder })
  el.presetCountTab.textContent = String(presets.length)
  el.presetCountLabel.textContent = `${plural(presets.length, 'preset')} stored locally`
  el.presetList.innerHTML = visible.map(presetCard).join('')
  const none = visible.length === 0
  el.emptyPresets.hidden = !none
  if (none) {
    el.emptyPresets.textContent = presets.length === 0
      ? 'No presets yet. Save the open settings window to start a library.'
      : 'No preset matches this filter.'
  }
}

function briefMetrics(results: PresetResults): string {
  const netPct = results.metrics.netProfitPct
  const maxDd = results.metrics.maxDd
  if (!netPct && !maxDd) return ''
  const parts: string[] = []
  if (netPct) parts.push(`<span class="brief-net">${esc(netPct)}</span>`)
  if (maxDd) parts.push(`<span class="brief-dd">${esc(maxDd)}</span>`)
  return `[ ${parts.join(' / ')} ]`
}

function presetCard(preset: Preset): string {
  const open = expandedPresets.has(preset.id)
  const results = preset.results
  const metrics = results !== undefined && Object.keys(results.metrics).length > 0
  const brief = metrics && results ? briefMetrics(results) : ''
  const tags = preset.tags.map((tag, index) => `<span class="tag ${tagColorClass(index)}">${esc(tag)}</span>`).join('')
  const well = metrics && results
    ? `<div class="metrics">${WELL_METRICS.map(([key, label]) => `<div class="metric"><span class="metric-k">${label}</span><span class="metric-v">${esc(results.metrics[key] ?? '—')}</span></div>`).join('')}</div>
       <div class="results-source"><span>${sourceLabel(results)} · ${relative(results.capturedAt)}</span><span class="source-actions"><button class="icon-btn" type="button" data-act="capture" title="Capture tester results" aria-label="Capture tester results">↻</button><button class="icon-btn" type="button" data-act="edit-results" title="Edit results" aria-label="Edit results">✎</button></span></div>`
    : `<div class="capture-bar"><button class="capture-btn" type="button" data-act="capture">+ Capture tester results</button><button class="capture-btn" type="button" data-act="paste">Enter / Paste</button></div>`
  const notes = preset.notes ? `<p class="preset-notes">${esc(preset.notes)}</p>` : ''
  return `<article class="preset${preset.pinned ? ' is-pinned' : ''}${open ? ' is-open' : ''}" data-id="${esc(preset.id)}">
    <div class="preset-head">
      <button class="star${preset.pinned ? ' is-pinned' : ''}" type="button" data-act="pin" title="${preset.pinned ? 'Unpin' : 'Pin'}" aria-label="${preset.pinned ? 'Unpin' : 'Pin'}">${preset.pinned ? '★' : '☆'}</button>
      <button class="preset-title" type="button" data-act="toggle" aria-expanded="${open}" title="${esc(preset.name)}"><span class="preset-name">${esc(preset.name)}</span></button>
      ${brief ? `<span class="preset-brief" title="Net profit / max drawdown">${brief}</span>` : ''}
      <button class="chev" type="button" data-act="toggle" aria-expanded="${open}" title="${open ? 'Collapse' : 'Expand'} preset details" aria-label="${open ? 'Collapse' : 'Expand'} preset details">${open ? '▾' : '▸'}</button>
      <button class="menu-btn" type="button" data-act="menu" title="More" aria-label="More actions">⋮</button>
    </div>
    <div class="preset-menu" hidden>
      <button class="menu-item" type="button" data-act="rename">Rename</button>
      <button class="menu-item" type="button" data-act="duplicate">Duplicate</button>
      <button class="menu-item" type="button" data-act="export">Export CSV</button>
      <button class="menu-item danger" type="button" data-act="delete">Delete</button>
    </div>
    <div class="preset-strip">
      <span class="pill script-pill">${esc(preset.scriptTitle)}</span>
      ${tags}
      <span class="strip-actions">
        <button class="btn btn-gold btn-xs" type="button" data-act="apply">Apply</button>
        <button class="btn btn-secondary btn-xs" type="button" data-act="diff">Diff</button>
      </span>
    </div>
    <div class="preset-drawer"${open ? '' : ' hidden'}>
      ${well}
      ${notes}
      <span class="preset-time">Saved ${relative(preset.updatedAt)}</span>
    </div>
    <div class="confirm" hidden><p class="confirm-text"></p><div class="btn-row"><button class="btn btn-gold" type="button" data-act="apply-force">Apply anyway</button><button class="btn btn-secondary" type="button" data-act="apply-cancel">Cancel</button></div></div>
    <div class="delete-confirm" hidden><p>Delete “${esc(preset.name)}”? This cannot be undone.</p><div class="btn-row"><button class="btn btn-danger" type="button" data-act="delete-yes">Delete</button><button class="btn btn-secondary" type="button" data-act="delete-no">Cancel</button></div></div>
  </article>`
}

function sourceLabel(results: PresetResults): string {
  if (results.source === 'tester') return 'Tester'
  if (results.source === 'fallback') return 'Tester capture'
  return 'Manual'
}

function renderStorage(): void {
  const bytes = new Blob([JSON.stringify({ schema: 1, presets })]).size
  el.storageSummary.textContent = `${plural(presets.length, 'preset')} · ${formatBytes(bytes)} used (10 MB local quota)`
}

/* ---------------------------------------------------------------- import / export */

function showImportDiff(summary: WriteSummary): void {
  const changed = summary.diff.filter(row => row.changed)
  el.loadDiff.hidden = false
  el.loadDiff.open = false
  el.loadDiffSummary.textContent = `Loaded · ${summary.changed} changed, ${summary.unchanged} unchanged · Show changes`
  el.loadDiffList.innerHTML = changed.length
    ? changed.map(row => `<div class="mini-row"><span>${esc(row.label)}</span><span class="from">${esc(display(row.from))}</span><span class="to">${esc(display(row.to))}</span></div>`).join('')
    : '<div class="mini-row"><span>No values changed.</span><span class="from"></span><span class="to"></span></div>'
}

async function exportSnapshot(): Promise<void> {
  const reply = await send({ kind: 'exportCsv' })
  if (!reply.ok) {
    reportFailure(reply)
    return
  }
  if (!('csv' in reply)) {
    showToast('The export came back empty.', 'error')
    return
  }
  downloadText(reply.name, reply.csv)
  showToast(`Exported ${plural(reply.count, 'setting')} to ${reply.name}.`, 'ok')
  await syncScriptTitle()
}

async function importSnapshot(): Promise<void> {
  let text: string | null = null
  try {
    text = await pickTextFile('.csv,text/csv')
  } catch (err) {
    showToast(errorText(err), 'error')
    return
  }
  if (text === null) return
  const reply = await send({ kind: 'importCsv', csv: text })
  if (!reply.ok) {
    reportFailure(reply)
    return
  }
  if (!('applied' in reply)) {
    showToast('The import came back empty.', 'error')
    return
  }
  const message = reply.missing.length
    ? `Loaded ${reply.applied} of ${reply.total} settings · no row for ${reply.missing.join(', ')}. Click OK on the chart to apply.`
    : `Loaded ${reply.applied} of ${reply.total} settings · click OK on the chart to apply.`
  showToast(message, reply.missing.length ? 'warn' : 'ok')
  if (prefs.showDiffSummary) showImportDiff(reply)
  await syncScriptTitle()
}

/* ---------------------------------------------------------------- presets */

async function savePreset(): Promise<void> {
  commitTagText()
  const name = el.presetName.value.trim()
  if (!name) {
    el.presetName.focus()
    showToast('Give the preset a name first.', 'warn')
    return
  }
  const attach = el.attach.checked
  const reply = await send({ kind: 'readForPreset', attachResults: attach })
  if (!reply.ok) {
    reportFailure(reply)
    return
  }
  if (!('tester' in reply)) {
    showToast('The settings window returned nothing.', 'error')
    return
  }
  let results: PresetResults | undefined
  if (attach) {
    if (reply.tester?.ok && reply.tester.source) {
      results = { source: reply.tester.source, capturedAt: Date.now(), metrics: reply.tester.metrics }
    } else {
      showToast('Tester results were not captured. You can add them on the preset.', 'warn')
    }
  }
  try {
    const preset = createPreset({
      name,
      scriptTitle: reply.status.scriptTitle ?? 'Unknown script',
      settings: reply.settings,
      tags: [...tagDraft],
      results,
    })
    presets = addPreset(presets, preset)
    await persistPresets()
    el.presetName.value = ''
    resetTagInput()
    renderAll()
    showToast(`Saved “${preset.name}”.`, 'ok')
    el.scriptTitle.textContent = reply.status.scriptTitle ?? el.scriptTitle.textContent
  } catch (err) {
    showToast(errorText(err), 'error')
  }
}

function findPreset(id: string | undefined): Preset | undefined {
  return id ? presets.find(preset => preset.id === id) : undefined
}

function closeMenus(): void {
  el.presetList.querySelectorAll<HTMLElement>('.preset-menu').forEach(menu => {
    menu.hidden = true
  })
}

function showMismatch(preset: Preset, currentTitle: string): void {
  const card = el.presetList.querySelector<HTMLElement>(`.preset[data-id="${CSS.escape(preset.id)}"]`)
  const strip = card?.querySelector<HTMLElement>('.confirm')
  const text = strip?.querySelector<HTMLElement>('.confirm-text')
  if (!strip || !text) return
  text.textContent = `This preset was saved for “${preset.scriptTitle}” but “${currentTitle}” is open.`
  strip.hidden = false
}

async function applyPresetToDialog(preset: Preset, force: boolean): Promise<boolean> {
  const reply = await send({ kind: 'applyPreset', settings: preset.settings, scriptTitle: preset.scriptTitle, force })
  if (!reply.ok) {
    if (reply.needsConfirm) showMismatch(preset, reply.currentTitle ?? 'another script')
    else reportFailure(reply)
    return false
  }
  if (!('applied' in reply)) {
    showToast('The settings window returned nothing.', 'error')
    return false
  }
  const message = reply.missing.length
    ? `Filled ${reply.applied} of ${reply.total} settings · no row for ${reply.missing.join(', ')}. Click OK on the chart to apply.`
    : `Filled ${reply.applied} of ${reply.total} settings · click OK on the chart to apply.`
  showToast(message, reply.missing.length ? 'warn' : 'ok')
  if (prefs.showDiffSummary) showImportDiff(reply)
  await syncScriptTitle()
  return true
}

async function captureForPreset(preset: Preset): Promise<void> {
  const reply = await send({ kind: 'captureTester' })
  if (!reply.ok) {
    reportFailure(reply)
    return
  }
  if (!('summary' in reply)) {
    showToast('The tester read came back empty.', 'error')
    return
  }
  const summary = reply.summary
  if (summary.ok && summary.source) {
    presets = updatePreset(presets, preset.id, {
      results: { source: summary.source, capturedAt: Date.now(), metrics: summary.metrics },
    })
    await persistPresets()
    renderPresets()
    showToast('Tester results captured.', 'ok')
    return
  }
  openResultsEditor(preset, `The report could not be read (${summary.reason ?? 'unknown'}). Paste the figures or type them in.`)
  showToast('Tester capture needs manual entry.', 'warn')
}

function openResultsEditor(preset: Preset | null, banner = ''): void {
  resultsPresetId = preset?.id ?? null
  el.resultsTitle.textContent = preset ? `Results · ${preset.name}` : 'Tester results'
  el.resultsBanner.hidden = !banner
  el.resultsBanner.textContent = banner
  for (const [key] of EDITOR_METRICS) kpiInputs[key].value = preset?.results?.metrics[key] ?? ''
  el.resultsNotes.value = preset?.notes ?? ''
  el.quickPaste.value = ''
  el.diffView.hidden = true
  el.resultsEditor.hidden = false
  el.resultsEditor.scrollIntoView({ block: 'nearest' })
}

function closeResultsEditor(): void {
  el.resultsEditor.hidden = true
  resultsPresetId = null
}

async function saveResults(): Promise<void> {
  const preset = findPreset(resultsPresetId ?? undefined)
  if (!preset) {
    showToast('No preset is selected for these results.', 'error')
    return
  }
  const metrics: TesterMetrics = {}
  for (const [key] of EDITOR_METRICS) {
    const value = kpiInputs[key].value.trim()
    if (value) metrics[key] = value
  }
  const results: PresetResults | undefined = Object.keys(metrics).length
    ? { source: preset.results?.source ?? 'manual', capturedAt: Date.now(), metrics }
    : undefined
  presets = updatePreset(presets, preset.id, { results, notes: el.resultsNotes.value.trim() })
  await persistPresets()
  closeResultsEditor()
  renderPresets()
  showToast(results ? 'Tester results saved.' : 'Results cleared.', 'ok')
}

async function clearResults(): Promise<void> {
  const preset = findPreset(resultsPresetId ?? undefined)
  if (!preset) return
  presets = updatePreset(presets, preset.id, { results: undefined })
  await persistPresets()
  closeResultsEditor()
  renderPresets()
  showToast('Results cleared.', 'ok')
}

function extractFromPaste(): void {
  const metrics = parseQuickPasteResults(el.quickPaste.value)
  const found = Object.keys(metrics).length
  if (!found) {
    showToast('No headline figures were found in that text.', 'warn')
    return
  }
  for (const [key] of EDITOR_METRICS) {
    if (metrics[key]) kpiInputs[key].value = metrics[key]
  }
  showToast(`Extracted ${plural(found, 'figure')}.`, 'ok')
}

/* ---------------------------------------------------------------- diff */

async function openDiff(preset: Preset, target?: string): Promise<void> {
  diffPresetId = preset.id
  el.diffTitle.textContent = `Diff · ${preset.name}`
  if (live) {
    const tab = await activeTab().catch(() => null)
    chartTab = Boolean(tab?.id)
  }
  const options: string[] = []
  if (chartTab) options.push('<option value="dialog">Open dialog</option>')
  for (const other of presets) {
    if (other.id !== preset.id) options.push(`<option value="${esc(other.id)}">${esc(other.name)}</option>`)
  }
  el.diffTarget.innerHTML = options.join('')
  if (target && options.some(option => option.includes(`value="${esc(target)}"`))) el.diffTarget.value = target
  else if (chartTab) el.diffTarget.value = 'dialog'
  else if (options.length) el.diffTarget.value = el.diffTarget.options[0]?.value ?? ''
  el.resultsEditor.hidden = true
  el.diffView.hidden = false
  el.diffView.scrollIntoView({ block: 'nearest' })
  void renderDiff()
}

function renderDiffRows(rows: readonly DiffRow[]): void {
  const changed = rows.filter(row => row.changed)
  el.diffList.innerHTML = changed.length
    ? `<table><colgroup><col style="width:42%"><col style="width:29%"><col style="width:29%"></colgroup><thead><tr><th>Setting</th><th>Current</th><th>Preset</th></tr></thead><tbody>${changed.map(row => `<tr><td>${esc(row.label)}${row.occurrence ? ` #${row.occurrence + 1}` : ''}</td><td class="from">${esc(display(row.from))}</td><td class="to">${esc(display(row.to))}</td></tr>`).join('')}</tbody></table>`
    : ''
  el.diffEmpty.hidden = changed.length > 0
  if (!changed.length) el.diffEmpty.textContent = 'No differences.'
  el.applyDiff.disabled = changed.length === 0
  el.applyDiff.textContent = `Apply ${plural(changed.length, 'change')}`
}

/** One status line inside the Diff body, never a dialog and never a disabled control. */
function showDiffStatus(message: string): void {
  el.diffList.innerHTML = ''
  el.diffEmpty.hidden = false
  el.diffEmpty.textContent = message
  el.applyDiff.disabled = true
  el.applyDiff.textContent = 'Apply 0 changes'
}

let diffRequest = 0

async function renderDiff(): Promise<void> {
  const request = ++diffRequest
  const preset = findPreset(diffPresetId ?? undefined)
  if (!preset) return
  const target = el.diffTarget.value
  // Every selection starts clean, so a message from the previous comparison cannot survive it.
  el.diffList.innerHTML = ''
  el.diffEmpty.hidden = true
  el.applyDiff.disabled = true
  el.applyDiff.textContent = 'Apply 0 changes'
  if (!target) {
    showDiffStatus('Choose a preset or the open dialog to compare against.')
    return
  }
  if (target === 'dialog') {
    const reply = await send({ kind: 'readDialogSettings' })
    if (request !== diffRequest) return
    if (!reply.ok || !('settings' in reply)) {
      showDiffStatus(reply.ok ? 'The settings window returned nothing.' : reply.code === 'no-dialog' ? MISSING_DIALOG_HINT : reply.error)
      return
    }
    renderDiffRows(diffSettings(reply.settings, preset.settings))
    return
  }
  const other = findPreset(target)
  if (request !== diffRequest) return
  if (!other) {
    showDiffStatus('That preset is no longer in the library.')
    return
  }
  renderDiffRows(diffSettings(other.settings, preset.settings))
}

async function applyDiff(): Promise<void> {
  const preset = findPreset(diffPresetId ?? undefined)
  if (!preset) return
  const applied = await applyPresetToDialog(preset, false)
  if (applied) {
    el.diffView.hidden = true
    diffPresetId = null
  }
}

/* ---------------------------------------------------------------- pack & settings */

function exportAll(): void {
  downloadText('nk618-presets.json', exportPackJson(presets), 'application/json')
  showToast(`Exported ${plural(presets.length, 'preset')}.`, 'ok')
}

function resetClearButton(): void {
  clearArmed = false
  el.clearPresets.textContent = 'Clear all presets'
  if (clearTimer) {
    clearTimeout(clearTimer)
    clearTimer = undefined
  }
}

async function clearAllPresets(): Promise<void> {
  if (!clearArmed) {
    clearArmed = true
    el.clearPresets.textContent = 'Click again to clear all presets'
    clearTimer = window.setTimeout(resetClearButton, CLEAR_CONFIRM_MS)
    return
  }
  presets = []
  await persistPresets()
  resetClearButton()
  renderAll()
  showToast('All presets cleared.', 'warn')
}

function readSettingsControls(): void {
  prefs = sanitizePrefs({
    ...prefs,
    theme: el.themeSelect.value === 'light' ? 'light' : 'dark',
    compactCards: el.compactCards.checked,
    autoAttachResults: el.autoAttach.checked,
    showDiffSummary: el.showDiff.checked,
    defaultSort: el.defaultSort.value as SortOrder,
  })
  applyPrefs()
  syncSettingsControls()
  void persistPrefs()
  renderPresets()
}

/* ---------------------------------------------------------------- events */

function wire(): void {
  el.brandLogo.addEventListener('error', () => {
    el.brandLogo.hidden = true
  })
  el.gear.addEventListener('click', () => {
    if (view === 'settings') setView(lastTab)
    else {
      lastTab = view === 'presets' ? 'presets' : 'import'
      setView('settings')
    }
  })
  el.tabImport.addEventListener('click', () => {
    lastTab = 'import'
    setView('import')
  })
  el.tabPresets.addEventListener('click', () => {
    lastTab = 'presets'
    setView('presets')
  })
  el.exportCsv.addEventListener('click', () => void exportSnapshot())
  el.importCsv.addEventListener('click', () => void importSnapshot())
  el.savePreset.addEventListener('click', () => void savePreset())
  el.attach.addEventListener('change', updateAttachHelp)
  el.tagChips.addEventListener('click', event => {
    const chip = (event.target as HTMLElement).closest<HTMLElement>('[data-tag-index]')
    if (!chip) {
      el.tagInput.focus()
      return
    }
    const index = Number(chip.dataset.tagIndex)
    if (Number.isInteger(index)) tagDraft.splice(index, 1)
    renderTagInput()
    el.tagInput.focus()
  })
  el.tagInput.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      commitTagText()
      return
    }
    if (event.key === 'Backspace' && el.tagInput.value === '' && tagDraft.length) {
      event.preventDefault()
      tagDraft.pop()
      renderTagInput()
    }
  })
  el.tagInput.addEventListener('input', () => {
    if (el.tagInput.value.includes(',')) commitTagText()
  })
  el.presetSearch.addEventListener('input', () => {
    searchQuery = el.presetSearch.value
    renderPresets()
  })
  el.scriptFilter.addEventListener('change', () => {
    scriptFilter = el.scriptFilter.value
    renderPresets()
  })
  el.sortOrder.addEventListener('change', () => {
    sortOrder = el.sortOrder.value as SortOrder
    renderPresets()
  })
  el.saveCurrent.addEventListener('click', () => {
    setView('import')
    el.presetName.focus()
    showToast('Name the preset, then choose Save preset.', 'ok')
  })
  el.resultsClose.addEventListener('click', closeResultsEditor)
  el.extractNumbers.addEventListener('click', extractFromPaste)
  el.saveResults.addEventListener('click', () => void saveResults())
  el.clearResults.addEventListener('click', () => void clearResults())
  el.diffClose.addEventListener('click', () => {
    diffRequest += 1
    el.diffView.hidden = true
    diffPresetId = null
  })
  el.diffTarget.addEventListener('change', () => void renderDiff())
  el.applyDiff.addEventListener('click', () => void applyDiff())
  el.themeSelect.addEventListener('change', readSettingsControls)
  el.compactCards.addEventListener('change', readSettingsControls)
  el.autoAttach.addEventListener('change', readSettingsControls)
  el.showDiff.addEventListener('change', readSettingsControls)
  el.defaultSort.addEventListener('change', readSettingsControls)
  el.importPack.addEventListener('click', () => el.packFile.click())
  el.packFile.addEventListener('change', () => {
    const file = el.packFile.files?.[0]
    if (!file) return
    void file.text().then(text => {
      try {
        const result = importPackJson(text, presets)
        presets = result.presets
        return persistPresets().then(() => {
          renderAll()
          showToast(`Imported ${plural(result.added, 'preset')}.`, 'ok')
        })
      } catch (err) {
        showToast(errorText(err), 'error')
      }
    }).finally(() => {
      el.packFile.value = ''
    })
  })
  el.exportAll.addEventListener('click', exportAll)
  el.clearPresets.addEventListener('click', () => void clearAllPresets())
  el.activateLicense.addEventListener('click', () => {
    showToast(el.licenseKey.value.trim() ? 'License activation arrives in phase 2.' : 'Enter a license key first.', 'warn')
  })
  el.toastClose.addEventListener('click', () => {
    el.toast.hidden = true
  })
  el.presetList.addEventListener('click', event => {
    const action = (event.target as HTMLElement).closest<HTMLElement>('[data-act]')
    if (!action) return
    const card = action.closest<HTMLElement>('.preset')
    const preset = findPreset(card?.dataset.id)
    if (!card || !preset) return
    const act = action.dataset.act
    closeMenus()
    if (act === 'menu') {
      const menu = card.querySelector<HTMLElement>('.preset-menu')
      if (menu) menu.hidden = !menu.hidden
    } else if (act === 'toggle') {
      if (expandedPresets.has(preset.id)) expandedPresets.delete(preset.id)
      else expandedPresets.add(preset.id)
      renderPresets()
    } else if (act === 'pin') {
      presets = setPinned(presets, preset.id, !preset.pinned)
      void persistPresets()
      renderPresets()
    } else if (act === 'rename') {
      startRename(card, preset)
    } else if (act === 'duplicate') {
      const copy = createPreset({ name: `${preset.name} (copy)`, scriptTitle: preset.scriptTitle, settings: preset.settings, tags: preset.tags, notes: preset.notes, results: preset.results })
      presets = addPreset(presets, copy)
      void persistPresets()
      renderPresets()
      showToast('Preset duplicated.', 'ok')
    } else if (act === 'export') {
      downloadText(`${fileBaseName(preset.name, 'preset')}.csv`, toCsv(preset.settings))
      showToast('CSV exported.', 'ok')
    } else if (act === 'delete') {
      const strip = card.querySelector<HTMLElement>('.delete-confirm')
      if (strip) strip.hidden = false
    } else if (act === 'delete-yes') {
      presets = deletePreset(presets, preset.id)
      expandedPresets.delete(preset.id)
      void persistPresets()
      renderPresets()
      showToast('Preset deleted.', 'ok')
    } else if (act === 'delete-no') {
      const strip = card.querySelector<HTMLElement>('.delete-confirm')
      if (strip) strip.hidden = true
    } else if (act === 'capture') {
      void captureForPreset(preset)
    } else if (act === 'paste') {
      openResultsEditor(preset)
      el.quickPaste.focus()
    } else if (act === 'edit-results') {
      openResultsEditor(preset)
    } else if (act === 'apply') {
      void applyPresetToDialog(preset, false)
    } else if (act === 'apply-force') {
      void applyPresetToDialog(preset, true)
    } else if (act === 'apply-cancel') {
      const strip = card.querySelector<HTMLElement>('.confirm')
      if (strip) strip.hidden = true
    } else if (act === 'diff') {
      void openDiff(preset)
    }
  })
  document.addEventListener('click', event => {
    const target = event.target as HTMLElement
    if (!target.closest('.preset-menu') && !target.closest('[data-act="menu"]')) closeMenus()
  })
}

function startRename(card: HTMLElement, preset: Preset): void {
  const name = card.querySelector<HTMLElement>('.preset-name')
  if (!name) return
  const input = document.createElement('input')
  input.className = 'rename-input'
  input.maxLength = 80
  input.value = preset.name
  let done = false
  const finish = (commit: boolean): void => {
    if (done) return
    done = true
    if (commit) {
      const value = input.value.trim()
      if (value) {
        presets = renamePreset(presets, preset.id, value)
        void persistPresets()
        showToast('Preset renamed.', 'ok')
      }
    }
    renderPresets()
  }
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault()
      finish(true)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      finish(false)
    }
  })
  input.addEventListener('blur', () => finish(false))
  name.replaceWith(input)
  input.focus()
  input.select()
}

/* ---------------------------------------------------------------- preview harness */

interface PreviewState {
  view?: ViewName
  chartTab?: boolean
  presets?: Preset[]
  prefs?: Partial<Prefs>
  toast?: string
  toastKind?: ToastKind
  lastImport?: WriteSummary
  expanded?: string[]
  results?: { presetId?: string | null; banner?: string; metrics?: TesterMetrics; notes?: string }
  diff?: { presetId?: string | null; rows?: DiffRow[] }
}

declare global {
  interface Window {
    __nk618Preview?: {
      render: (patch: PreviewState) => void
      show: (view: ViewName) => void
    }
  }
}

function previewDiff(presetId: string | null, rows: DiffRow[]): void {
  diffRequest += 1
  diffPresetId = presetId
  el.diffTitle.textContent = presetId ? `Diff · ${findPreset(presetId)?.name ?? 'Preset'}` : 'Diff'
  el.diffTarget.innerHTML = '<option value="dialog">Open dialog</option>'
  el.resultsEditor.hidden = true
  el.diffView.hidden = false
  renderDiffRows(rows)
}

function applyPreview(patch: PreviewState): void {
  el.resultsEditor.hidden = true
  el.diffView.hidden = true
  resultsPresetId = null
  diffPresetId = null
  if (patch.prefs) prefs = sanitizePrefs({ ...prefs, ...patch.prefs })
  if (patch.presets) presets = patch.presets
  if (patch.chartTab !== undefined) chartTab = patch.chartTab
  expandedPresets.clear()
  for (const id of patch.expanded ?? []) expandedPresets.add(id)
  applyPrefs()
  syncSettingsControls()
  renderAll()
  if (patch.view) setView(patch.view)
  if (patch.lastImport) showImportDiff(patch.lastImport)
  if (patch.results) {
    const preset = findPreset(patch.results.presetId ?? undefined) ?? null
    openResultsEditor(preset, patch.results.banner ?? '')
    if (patch.results.metrics) for (const [key] of EDITOR_METRICS) kpiInputs[key].value = patch.results.metrics[key] ?? ''
    if (patch.results.notes !== undefined) el.resultsNotes.value = patch.results.notes
  }
  if (patch.diff) previewDiff(patch.diff.presetId ?? null, patch.diff.rows ?? [])
  if (patch.toast) showToast(patch.toast, patch.toastKind ?? 'ok')
}

/* ---------------------------------------------------------------- boot */

function renderVersion(): void {
  if (live) el.version.textContent = `v${chrome.runtime.getManifest().version}`
  else el.version.textContent = 'v1.0'
}

wire()
renderVersion()
renderTagInput()
applyPrefs()
syncSettingsControls()
renderAll()
setView('import')
el.editionStatus.textContent = 'Phase 1 · unlimited presets on this device.'

if (live) {
  void (async () => {
    try {
      const stored = await chrome.storage.local.get([PREFS_KEY, PRESETS_KEY])
      prefs = sanitizePrefs(stored[PREFS_KEY])
      presets = sanitizePresetStore(stored[PRESETS_KEY]).presets
    } catch (err) {
      log.warn('panel: local storage could not be read', err)
    }
    applyPrefs()
    syncSettingsControls()
    renderAll()
  })()
} else {
  window.__nk618Preview = { render: applyPreview, show: setView }
}
