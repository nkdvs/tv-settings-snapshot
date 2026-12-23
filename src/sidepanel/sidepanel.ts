import { downloadText, fileBaseName, pickTextFile, toCsv } from '../shared/csv'
import { log, setLogPrefix } from '../content/log'
import { installPreview } from './preview'
import {
  ALL_SCRIPTS,
  DEFAULT_DIALOG_SHORTCUTS_ENABLED,
  DEFAULT_PREFS,
  DIALOG_SHORTCUTS_KEY,
  LEGACY_PREFS_KEY,
  LEGACY_PRESETS_KEY,
  MAX_TAGS,
  PRESETS_KEY,
  PREFS_KEY,
  addPreset,
  appendTags,
  briefNetClass,
  createPreset,
  deletePreset,
  diffSettings,
  exportPackFileName,
  exportPackJson,
  filterAndSortPresets,
  formatCompactMetric,
  formatCompactPercent,
  importPackJson,
  parseQuickPasteResults,
  renamePreset,
  sanitizeDialogShortcuts,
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
import {
  CTA_GITHUB_URL,
  CTA_REFUSAL_TEXT,
  CTA_STAMP_KEY,
  CTA_STARTERS,
  CTA_TELEGRAM_URL,
  buildCtaClipboard,
  buildCtaMailto,
  ctaRefusal,
  type CtaIntent,
} from '../snapshot/cta'
import type {
  Command,
  DiffRow,
  Reply,
  ReplyErrorCode,
  TesterMetricKey,
  TesterMetrics,
  WriteSummary,
} from '../shared/messages'

setLogPrefix('[nkdvs-panel]')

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
  github: byId<HTMLButtonElement>('btn-github'),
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
  filterToggle: byId<HTMLButtonElement>('filter-toggle'),
  filterBody: byId<HTMLDivElement>('filter-body'),
  filterState: byId('filter-state'),
  autoAttach: byId<HTMLInputElement>('auto-attach'),
  showDiff: byId<HTMLInputElement>('show-diff'),
  defaultSort: byId<HTMLSelectElement>('default-sort'),
  dialogShortcuts: byId<HTMLInputElement>('dialog-shortcuts'),
  storageSummary: byId('storage-summary'),
  importPack: byId<HTMLButtonElement>('import-pack'),
  exportAll: byId<HTMLButtonElement>('export-all'),
  clearPresets: byId<HTMLButtonElement>('clear-presets'),
  packFile: byId<HTMLInputElement>('pack-file'),
  ctaCustomize: byId<HTMLButtonElement>('cta-customize'),
  ctaRequest: byId<HTMLButtonElement>('cta-request'),
  ctaFeedback: byId<HTMLButtonElement>('cta-feedback'),
  ctaForm: byId<HTMLDivElement>('cta-form'),
  ctaEmail: byId<HTMLInputElement>('cta-email'),
  ctaSubject: byId<HTMLInputElement>('cta-subject'),
  ctaMessage: byId<HTMLTextAreaElement>('cta-message'),
  ctaTrap: byId<HTMLInputElement>('cta-trap'),
  ctaSendMail: byId<HTMLButtonElement>('cta-send-mail'),
  ctaCopyDraft: byId<HTMLButtonElement>('cta-copy-draft'),
  ctaSendTelegram: byId<HTMLButtonElement>('cta-send-telegram'),
}

/* ---------------------------------------------------------------- customer CTA */

/** The results editor edits every figure the extractor can read. */
const EDITOR_METRICS: ReadonlyArray<readonly [TesterMetricKey, string]> = [
  ['netProfit', 'Total P&L'],
  ['netProfitPct', 'Total P&L %'],
  ['maxDd', 'Max DD %'],
  ['maxDdAmount', 'Max DD amount'],
  ['winRate', 'Win Rate'],
  ['profitFactor', 'Profit Factor'],
  ['trades', 'Total Trades'],
]

interface WellCell {
  readonly key: TesterMetricKey
  readonly label: string
  /** The figure shown when the primary key is missing. */
  readonly fallback?: TesterMetricKey
  readonly tone: 'sign' | 'coral' | 'plain'
  /** The drawdown column shows the magnitude: the header pill already carries the signed percentage. */
  readonly magnitude?: boolean
}

/** The expanded well. The header keeps the two percentages, so they are never repeated here. */
const WELL_CELLS: readonly WellCell[] = [
  { key: 'netProfit', label: 'Net Profit', tone: 'sign' },
  { key: 'maxDdAmount', label: 'Max DD', fallback: 'maxDd', tone: 'coral', magnitude: true },
  { key: 'winRate', label: 'Win Rate', tone: 'plain' },
  { key: 'profitFactor', label: 'Profit Factor', tone: 'plain' },
  { key: 'trades', label: 'Trades', tone: 'plain' },
]

type PromptKind = 'diff' | 'edit'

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
let dialogShortcutsEnabled = DEFAULT_DIALOG_SHORTCUTS_ENABLED
/** At most one inline prompt card is open across the whole list. */
let activePrompt: { presetId: string; kind: PromptKind } | null = null
let promptBanner = ''
let toastTimer: number | undefined
let clearTimer: number | undefined
let clearArmed = false
let tagDraft: string[] = []
let filtersOpen = false
let ctaIntent: CtaIntent | null = null
let ctaOpenedAt = 0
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

const TAG_PLACEHOLDER = '4H, Guarded, Gold'

function renderTagInput(): void {
  el.tagChips.querySelectorAll('.chip').forEach(chip => chip.remove())
  el.tagChips.insertAdjacentHTML(
    'afterbegin',
    tagDraft.map((tag, index) => `<span class="chip ${tagColorClass(index)}">${esc(tag)}<button class="chip-x" type="button" data-tag-index="${index}" title="Remove ${esc(tag)}" aria-label="Remove ${esc(tag)}">×</button></span>`).join(''),
  )
  const full = tagDraft.length >= MAX_TAGS
  el.tagChips.classList.toggle('is-full', full)
  el.tagInput.disabled = full
  el.tagInput.placeholder = full ? `Max ${MAX_TAGS} tags` : TAG_PLACEHOLDER
}

/** Adds one or more comma-separated labels, ignoring blank and case-insensitive duplicates. */
function addTags(raw: string): number {
  const result = appendTags(tagDraft, raw)
  tagDraft = result.tags
  if (result.full) showToast(`A preset holds up to ${MAX_TAGS} tags.`, 'warn')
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

// `theme` and `compactCards` have no UI toggle since 8f53cce removed the Appearance settings;
// the CSS still honours both attributes if a stored preference or preview supplies them.
function applyPrefs(): void {
  document.documentElement.dataset.theme = prefs.theme
  el.shell.dataset.compact = String(prefs.compactCards)
}

function syncSettingsControls(): void {
  el.autoAttach.checked = prefs.autoAttachResults
  el.showDiff.checked = prefs.showDiffSummary
  el.defaultSort.value = prefs.defaultSort
  el.dialogShortcuts.checked = dialogShortcutsEnabled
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
  renderFilterState()
  el.presetList.innerHTML = visible.map(presetCard).join('')
  const none = visible.length === 0
  el.emptyPresets.hidden = !none
  if (none) {
    el.emptyPresets.textContent = presets.length === 0
      ? 'No presets yet. Save the open settings window to start a library.'
      : 'No preset matches this filter.'
  }
}

/** The filter card says how much is narrowed away without opening it. */
function renderFilterState(): void {
  const active = (scriptFilter !== ALL_SCRIPTS ? 1 : 0) + (searchQuery.trim() ? 1 : 0) + (sortOrder !== prefs.defaultSort ? 1 : 0)
  el.filterState.hidden = active === 0
  el.filterState.textContent = active === 1 ? '1 filter' : `${active} filters`
}

function setFiltersOpen(open: boolean): void {
  filtersOpen = open
  el.filterBody.hidden = !open
  el.filterToggle.setAttribute('aria-expanded', String(open))
}

function briefMetrics(results: PresetResults): string {
  const net = results.metrics.netProfitPct ?? results.metrics.netProfit
  const maxDd = results.metrics.maxDd
  const parts: string[] = []
  if (net) parts.push(`<span class="brief-net ${briefNetClass(net)}">${esc(formatCompactPercent(net))}</span>`)
  if (maxDd) parts.push(`<span class="brief-dd">${esc(formatCompactPercent(maxDd, true))}</span>`)
  return parts.join('<span class="brief-sep" aria-hidden="true">|</span>')
}

function briefTitle(results: PresetResults): string {
  const net = results.metrics.netProfitPct ?? results.metrics.netProfit
  return `Net %: ${net ?? '—'}\nMax DD %: ${results.metrics.maxDd ?? '—'}`
}

/** One metric column. The visible figure is compact; the tooltip keeps the exact report text. */
function metricWell(results: PresetResults): string {
  const cells = WELL_CELLS.map(cell => {
    const raw = results.metrics[cell.key] ?? (cell.fallback ? results.metrics[cell.fallback] : undefined) ?? ''
    const compact = formatCompactMetric(raw)
    const shown = cell.magnitude ? compact.replace(/^[-−]/, '') : compact
    const negative = /^[-−]/.test(raw)
    const tone = cell.tone === 'plain' ? '' : cell.tone === 'coral' || negative ? ' is-neg' : ' is-pos'
    return `<div class="metric"><span class="metric-k">${cell.label}</span><span class="metric-v${tone}"${raw ? ` title="${esc(raw)}"` : ''}>${esc(shown)}</span></div>`
  })
  return `<div class="metrics">${cells.join('')}</div>`
}

function diffPrompt(preset: Preset): string {
  const options: string[] = []
  if (chartTab) options.push('<option value="dialog">Open dialog</option>')
  for (const other of presets) {
    if (other.id !== preset.id) options.push(`<option value="${esc(other.id)}">${esc(other.name)}</option>`)
  }
  return `<section class="preset-prompt" data-prompt="diff">
      <div class="prompt-head">
        <h3 class="prompt-title">Diff · ${esc(preset.name)}</h3>
        <button class="icon-btn" type="button" data-act="prompt-close" title="Close" aria-label="Close diff">×</button>
      </div>
      <label class="field field-inline"><span>Compare against</span>
        <select class="prompt-diff-target">${options.join('')}</select>
      </label>
      <div class="prompt-diff-list diff-table"></div>
      <p class="prompt-diff-empty empty" hidden>No differences.</p>
      <button class="btn btn-gold btn-block" type="button" data-act="apply-diff" disabled>Apply 0 changes</button>
    </section>`
}

function editPrompt(preset: Preset): string {
  const fields = EDITOR_METRICS.map(([key, label]) => {
    const value = preset.results?.metrics[key] ?? ''
    return `<label class="field">${label}<input type="text" data-kpi="${key}" value="${esc(value)}" /></label>`
  }).join('')
  return `<section class="preset-prompt" data-prompt="edit">
      <div class="prompt-head">
        <h3 class="prompt-title">Results · ${esc(preset.name)}</h3>
        <button class="icon-btn" type="button" data-act="prompt-close" title="Close" aria-label="Close results editor">×</button>
      </div>
      <p class="banner prompt-banner"${promptBanner ? '' : ' hidden'}>${esc(promptBanner)}</p>
      <label class="field">Quick paste
        <textarea class="prompt-paste" rows="4" placeholder="Paste Strategy Tester or ledger text here"></textarea>
      </label>
      <button class="btn btn-secondary btn-small" type="button" data-act="extract-numbers">Extract numbers</button>
      <div class="kpi-grid">${fields}</div>
      <label class="field">Notes / Custom KPIs
        <textarea class="prompt-notes" rows="3" placeholder="Anything worth remembering about these figures">${esc(preset.notes)}</textarea>
      </label>
      <div class="btn-row">
        <button class="btn btn-secondary" type="button" data-act="clear-results">Clear results</button>
        <button class="btn btn-gold" type="button" data-act="save-results">Save results</button>
      </div>
    </section>`
}

function presetCard(preset: Preset): string {
  const open = expandedPresets.has(preset.id)
  const diffOpen = activePrompt?.presetId === preset.id && activePrompt.kind === 'diff'
  const editOpen = activePrompt?.presetId === preset.id && activePrompt.kind === 'edit'
  const results = preset.results
  const metrics = results !== undefined && Object.keys(results.metrics).length > 0
  const brief = metrics && results ? briefMetrics(results) : ''
  const briefTip = metrics && results ? briefTitle(results) : ''
  const tags = preset.tags.map((tag, index) => `<span class="tag ${tagColorClass(index)}">${esc(tag)}</span>`).join('')
  const well = metrics && results
    ? `${metricWell(results)}
       <div class="results-source"><span>${sourceLabel(results)} · ${relative(results.capturedAt)}</span><span class="source-actions"><button class="icon-btn btn-prompt" type="button" data-act="capture" title="Capture tester results" aria-label="Capture tester results">↻</button><button class="icon-btn btn-prompt${editOpen ? ' is-active' : ''}" type="button" data-act="edit-results" title="Edit results" aria-label="Edit results">✎</button></span></div>`
    : `<div class="capture-bar"><button class="capture-btn" type="button" data-act="capture">+ Capture tester results</button><button class="capture-btn btn-prompt${editOpen ? ' is-active' : ''}" type="button" data-act="paste">Enter / Paste</button></div>`
  const notes = preset.notes ? `<p class="preset-notes">${esc(preset.notes)}</p>` : ''
  const prompt = activePrompt?.presetId === preset.id ? (activePrompt.kind === 'diff' ? diffPrompt(preset) : editPrompt(preset)) : ''
  return `<article class="preset${preset.pinned ? ' is-pinned' : ''}${open ? ' is-open' : ''}" data-id="${esc(preset.id)}">
    <div class="preset-head">
      <button class="star${preset.pinned ? ' is-pinned' : ''}" type="button" data-act="pin" title="${preset.pinned ? 'Unpin' : 'Pin'}" aria-label="${preset.pinned ? 'Unpin' : 'Pin'}">${preset.pinned ? '★' : '☆'}</button>
      <button class="preset-title" type="button" data-act="toggle" aria-expanded="${open}" title="${esc(preset.name)}"><span class="preset-name">${esc(preset.name)}</span></button>
      ${brief ? `<span class="preset-brief" title="${esc(briefTip)}">${brief}</span>` : ''}
      <button class="chev" type="button" data-act="toggle" aria-expanded="${open}" title="${open ? 'Collapse' : 'Expand'} preset details" aria-label="${open ? 'Collapse' : 'Expand'} preset details"><svg class="chev-icon" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" focusable="false"><path d="M5 3l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg></button>
      <button class="menu-btn" type="button" data-act="menu" title="More" aria-label="More actions">⋮</button>
    </div>
    <div class="preset-menu" hidden>
      <button class="menu-item" type="button" data-act="rename">Rename</button>
      <button class="menu-item" type="button" data-act="duplicate">Duplicate</button>
      <button class="menu-item" type="button" data-act="export">Export CSV</button>
      <button class="menu-item danger" type="button" data-act="delete">Delete</button>
    </div>
    <div class="preset-strip">
      <div class="strip-tags">
        <span class="pill script-pill">${esc(preset.scriptTitle)}</span>
        ${tags}
      </div>
      <span class="strip-actions">
        <button class="btn btn-gold btn-xs" type="button" data-act="apply">Apply</button>
        <button class="btn btn-secondary btn-xs btn-prompt${diffOpen ? ' is-active' : ''}" type="button" data-act="diff">Diff</button>
      </span>
    </div>
    <div class="preset-drawer"${open ? '' : ' hidden'}>
      ${well}
      ${notes}
      <span class="preset-time">Saved ${relative(preset.updatedAt)}</span>
    </div>
    <div class="confirm" hidden><p class="confirm-text"></p><div class="btn-row"><button class="btn btn-gold" type="button" data-act="apply-force">Apply anyway</button><button class="btn btn-secondary" type="button" data-act="apply-cancel">Cancel</button></div></div>
    <div class="delete-confirm" hidden><p>Delete “${esc(preset.name)}”? This cannot be undone.</p><div class="btn-row"><button class="btn btn-danger" type="button" data-act="delete-yes">Delete</button><button class="btn btn-secondary" type="button" data-act="delete-no">Cancel</button></div></div>
    ${prompt}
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
  const probe = await send({ kind: 'status' })
  if (!probe.ok) {
    reportFailure(probe)
    return
  }
  if (!('status' in probe) || !probe.status.dialogOpen) {
    showToast(MISSING_DIALOG_HINT, 'warn')
    return
  }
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
  el.presetList.querySelectorAll<HTMLElement>('.preset.has-open-menu').forEach(card => {
    card.classList.remove('has-open-menu')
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
  openPrompt(preset, 'edit', `The report could not be read (${summary.reason ?? 'unknown'}). Paste the figures or type them in.`)
  showToast('Tester capture needs manual entry.', 'warn')
}

/* ---------------------------------------------------------------- inline prompts */

function promptCard(kind?: PromptKind): HTMLElement | null {
  const selector = kind ? `.preset-prompt[data-prompt="${kind}"]` : '.preset-prompt'
  return el.presetList.querySelector<HTMLElement>(selector)
}

function promptField<T extends HTMLElement>(root: HTMLElement, selector: string): T | null {
  return root.querySelector<T>(selector)
}

function setPrompt(kind: PromptKind, preset: Preset, banner = ''): void {
  activePrompt = { presetId: preset.id, kind }
  promptBanner = banner
  renderPresets()
}

/** One prompt at a time: the same trigger closes it, any other trigger replaces it. */
async function togglePrompt(preset: Preset, kind: PromptKind): Promise<void> {
  if (activePrompt?.presetId === preset.id && activePrompt.kind === kind) {
    activePrompt = null
    promptBanner = ''
    renderPresets()
    return
  }
  if (kind === 'diff' && live) {
    const tab = await activeTab().catch(() => null)
    chartTab = Boolean(tab?.id)
  }
  activePrompt = { presetId: preset.id, kind }
  promptBanner = ''
  renderPresets()
  if (kind === 'diff') void renderDiff()
  else promptCard('edit')?.querySelector<HTMLTextAreaElement>('.prompt-paste')?.focus()
}

function openPrompt(preset: Preset, kind: PromptKind, banner = ''): void {
  setPrompt(kind, preset, banner)
  if (kind === 'edit') promptCard('edit')?.querySelector<HTMLTextAreaElement>('.prompt-paste')?.focus()
}

function closePrompt(): void {
  activePrompt = null
  promptBanner = ''
  diffRequestSeq += 1
  renderPresets()
}

async function saveResults(): Promise<void> {
  const preset = findPreset(activePrompt?.presetId)
  const card = promptCard('edit')
  if (!preset || !card) {
    showToast('No preset is selected for these results.', 'error')
    return
  }
  const metrics: TesterMetrics = {}
  for (const [key] of EDITOR_METRICS) {
    const value = promptField<HTMLInputElement>(card, `[data-kpi="${key}"]`)?.value.trim() ?? ''
    if (value) metrics[key] = value
  }
  const notes = promptField<HTMLTextAreaElement>(card, '.prompt-notes')?.value.trim() ?? ''
  const results: PresetResults | undefined = Object.keys(metrics).length
    ? { source: preset.results?.source ?? 'manual', capturedAt: Date.now(), metrics }
    : undefined
  presets = updatePreset(presets, preset.id, { results, notes })
  await persistPresets()
  activePrompt = null
  promptBanner = ''
  renderPresets()
  showToast(results ? 'Tester results saved.' : 'Results cleared.', 'ok')
}

async function clearResults(): Promise<void> {
  const preset = findPreset(activePrompt?.presetId)
  if (!preset) return
  presets = updatePreset(presets, preset.id, { results: undefined })
  await persistPresets()
  activePrompt = null
  promptBanner = ''
  renderPresets()
  showToast('Results cleared.', 'ok')
}

function extractFromPaste(): void {
  const card = promptCard('edit')
  if (!card) return
  const metrics = parseQuickPasteResults(promptField<HTMLTextAreaElement>(card, '.prompt-paste')?.value ?? '')
  const found = Object.keys(metrics).length
  if (!found) {
    showToast('No headline figures were found in that text.', 'warn')
    return
  }
  for (const [key] of EDITOR_METRICS) {
    const input = promptField<HTMLInputElement>(card, `[data-kpi="${key}"]`)
    if (input && metrics[key]) input.value = metrics[key]
  }
  showToast(`Extracted ${plural(found, 'figure')}.`, 'ok')
}

/* ---------------------------------------------------------------- diff */

function renderDiffRows(rows: readonly DiffRow[]): void {
  const card = promptCard('diff')
  if (!card) return
  const list = promptField<HTMLElement>(card, '.prompt-diff-list')
  const empty = promptField<HTMLElement>(card, '.prompt-diff-empty')
  const apply = promptField<HTMLButtonElement>(card, '[data-act="apply-diff"]')
  const changed = rows.filter(row => row.changed)
  if (list) {
    list.innerHTML = changed.length
      ? `<table><colgroup><col style="width:42%"><col style="width:29%"><col style="width:29%"></colgroup><thead><tr><th>Setting</th><th>Current</th><th>Preset</th></tr></thead><tbody>${changed.map(row => `<tr><td>${esc(row.label)}${row.occurrence ? ` #${row.occurrence + 1}` : ''}</td><td class="from">${esc(display(row.from))}</td><td class="to">${esc(display(row.to))}</td></tr>`).join('')}</tbody></table>`
      : ''
  }
  if (empty) {
    empty.hidden = changed.length > 0
    if (!changed.length) empty.textContent = 'No differences.'
  }
  if (apply) {
    apply.disabled = changed.length === 0
    apply.textContent = `Apply ${plural(changed.length, 'change')}`
  }
}

/** One status line inside the Diff card, never a dialog and never a disabled control. */
function showDiffStatus(message: string): void {
  const card = promptCard('diff')
  if (!card) return
  const list = promptField<HTMLElement>(card, '.prompt-diff-list')
  const empty = promptField<HTMLElement>(card, '.prompt-diff-empty')
  const apply = promptField<HTMLButtonElement>(card, '[data-act="apply-diff"]')
  if (list) list.innerHTML = ''
  if (empty) {
    empty.hidden = false
    empty.textContent = message
  }
  if (apply) {
    apply.disabled = true
    apply.textContent = 'Apply 0 changes'
  }
}

/** Monotonic, so a reply for a comparison the user already left can never paint over the new one. */
let diffRequestSeq = 0

async function renderDiff(): Promise<void> {
  const card = promptCard('diff')
  const preset = findPreset(activePrompt?.presetId)
  if (!card || !preset) return
  const request = ++diffRequestSeq
  const target = promptField<HTMLSelectElement>(card, '.prompt-diff-target')?.value ?? ''
  // Every selection starts clean, so a message from the previous comparison cannot survive it.
  const list = promptField<HTMLElement>(card, '.prompt-diff-list')
  const empty = promptField<HTMLElement>(card, '.prompt-diff-empty')
  const apply = promptField<HTMLButtonElement>(card, '[data-act="apply-diff"]')
  if (list) list.innerHTML = ''
  if (empty) empty.hidden = true
  if (apply) {
    apply.disabled = true
    apply.textContent = 'Apply 0 changes'
  }
  if (!target) {
    showDiffStatus('Choose a preset or the open dialog to compare against.')
    return
  }
  if (target === 'dialog') {
    const reply = await send({ kind: 'readDialogSettings' })
    if (request !== diffRequestSeq) return
    if (!reply.ok || !('settings' in reply)) {
      showDiffStatus(reply.ok ? 'The settings window returned nothing.' : reply.code === 'no-dialog' ? MISSING_DIALOG_HINT : reply.error)
      return
    }
    renderDiffRows(diffSettings(reply.settings, preset.settings))
    return
  }
  const other = findPreset(target)
  if (request !== diffRequestSeq) return
  if (!other) {
    showDiffStatus('That preset is no longer in the library.')
    return
  }
  renderDiffRows(diffSettings(other.settings, preset.settings))
}

async function applyDiff(): Promise<void> {
  const preset = findPreset(activePrompt?.presetId)
  if (!preset) return
  const applied = await applyPresetToDialog(preset, false)
  if (applied) closePrompt()
}

/* ---------------------------------------------------------------- pack & settings */

function exportAll(): void {
  downloadText(exportPackFileName(), exportPackJson(presets), 'application/json')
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
    autoAttachResults: el.autoAttach.checked,
    showDiffSummary: el.showDiff.checked,
    defaultSort: el.defaultSort.value as SortOrder,
  })
  applyPrefs()
  syncSettingsControls()
  void persistPrefs()
  renderPresets()
}

async function persistDialogShortcuts(): Promise<void> {
  if (!live) return
  try {
    await chrome.storage.local.set({ [DIALOG_SHORTCUTS_KEY]: dialogShortcutsEnabled })
  } catch (err) {
    log.warn('panel: the dialog shortcut preference could not be saved', err)
  }
}

/** Persists the Settings toggle; the content script reacts to the storage change live. */
function readDialogShortcutsControl(): void {
  dialogShortcutsEnabled = sanitizeDialogShortcuts(el.dialogShortcuts.checked)
  syncSettingsControls()
  void persistDialogShortcuts()
}

/* ---------------------------------------------------------------- events */

/** Opens an external target without navigating the panel itself. */
function openExternal(url: string): void {
  const link = document.createElement('a')
  link.href = url
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.click()
  link.remove()
}

/** The GitHub button opens the nkdvs profile without navigating the panel. */
function openGitHub(): void {
  openExternal(CTA_GITHUB_URL)
}

function ctaButtons(): ReadonlyArray<readonly [HTMLButtonElement, CtaIntent]> {
  return [[el.ctaCustomize, 'customize'], [el.ctaRequest, 'request'], [el.ctaFeedback, 'feedback']]
}

/**
 * A CTA click opens the mailing form and seeds the kick-start draft in the message box; clicking
 * the active button again collapses the form. The user edits the draft and decides what gets sent.
 */
function chooseCta(intent: CtaIntent): void {
  if (ctaIntent === intent && !el.ctaForm.hidden) {
    closeCta()
    return
  }
  ctaIntent = intent
  if (el.ctaForm.hidden) {
    el.ctaForm.hidden = false
    ctaOpenedAt = Date.now()
  }
  for (const [button, value] of ctaButtons()) {
    button.classList.toggle('is-active', value === intent)
    button.setAttribute('aria-expanded', 'true')
  }
  el.ctaMessage.value = CTA_STARTERS[intent]
  el.ctaMessage.focus()
  el.ctaMessage.setSelectionRange(el.ctaMessage.value.length, el.ctaMessage.value.length)
}

function closeCta(): void {
  ctaIntent = null
  el.ctaForm.hidden = true
  for (const [button] of ctaButtons()) {
    button.classList.remove('is-active')
    button.setAttribute('aria-expanded', 'false')
  }
}

/** The last send time, used for the cooldown. Storage being unavailable simply disables it. */
function readCtaStamp(): number {
  try {
    return Number(window.localStorage.getItem(CTA_STAMP_KEY) ?? 0) || 0
  } catch {
    return 0
  }
}

function writeCtaStamp(value: number): void {
  try {
    window.localStorage.setItem(CTA_STAMP_KEY, String(value))
  } catch {
    // The cooldown is best effort when local storage is unavailable.
  }
}

/**
 * The mail handoff. The draft, the honeypot, the dwell and the cooldown are judged by the shared
 * rules module; this only routes a ready draft to the mail client and reports why one is not ready.
 */
function sendCtaMail(): void {
  const now = Date.now()
  const draft = { email: el.ctaEmail.value, subject: el.ctaSubject.value, message: el.ctaMessage.value }
  const refusal = ctaRefusal(draft, { intent: ctaIntent, trap: el.ctaTrap.value, openedAt: ctaOpenedAt, lastSentAt: readCtaStamp(), now })
  // A filled honeypot means a bot: the attempt is dropped without telling it anything.
  if (refusal === 'trap') return
  if (refusal) {
    if (refusal === 'email') el.ctaEmail.focus()
    else if (refusal === 'subject-empty' || refusal === 'subject-long') el.ctaSubject.focus()
    else if (refusal === 'message-short' || refusal === 'message-long') el.ctaMessage.focus()
    showToast(CTA_REFUSAL_TEXT[refusal], 'warn')
    return
  }
  openExternal(buildCtaMailto(draft))
  writeCtaStamp(now)
  showToast('Opening your mail app — review the draft, then send.', 'ok')
}

function sendCtaTelegram(): void {
  openExternal(CTA_TELEGRAM_URL)
  showToast('Opening Telegram — chat with @nkdvs.', 'ok')
}

async function copyCtaDraft(): Promise<void> {
  const draft = { email: el.ctaEmail.value, subject: el.ctaSubject.value, message: el.ctaMessage.value }
  try {
    if (!navigator.clipboard?.writeText) throw new Error('The Clipboard API is unavailable.')
    await navigator.clipboard.writeText(buildCtaClipboard(draft))
    showToast('Copied to clipboard', 'ok')
  } catch (err) {
    log.warn('panel: the CTA draft could not be copied', err)
    showToast('Could not copy automatically — select the draft and copy it manually.', 'warn')
  }
}

function wire(): void {
  el.brandLogo.addEventListener('error', () => {
    el.brandLogo.hidden = true
  })
  el.github.addEventListener('click', openGitHub)
  el.ctaCustomize.addEventListener('click', () => chooseCta('customize'))
  el.ctaRequest.addEventListener('click', () => chooseCta('request'))
  el.ctaFeedback.addEventListener('click', () => chooseCta('feedback'))
  el.ctaSendMail.addEventListener('click', sendCtaMail)
  el.ctaCopyDraft.addEventListener('click', () => void copyCtaDraft())
  el.ctaSendTelegram.addEventListener('click', sendCtaTelegram)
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
      if (!el.tagInput.disabled) el.tagInput.focus()
      return
    }
    const index = Number(chip.dataset.tagIndex)
    if (Number.isInteger(index)) tagDraft.splice(index, 1)
    renderTagInput()
    if (!el.tagInput.disabled) el.tagInput.focus()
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
  el.filterToggle.addEventListener('click', () => setFiltersOpen(!filtersOpen))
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
  el.autoAttach.addEventListener('change', readSettingsControls)
  el.showDiff.addEventListener('change', readSettingsControls)
  el.defaultSort.addEventListener('change', readSettingsControls)
  el.dialogShortcuts.addEventListener('change', readDialogShortcutsControl)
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
      if (menu) {
        menu.hidden = !menu.hidden
        card.classList.toggle('has-open-menu', !menu.hidden)
      }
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
      if (activePrompt?.presetId === preset.id) activePrompt = null
      void persistPresets()
      renderPresets()
      showToast('Preset deleted.', 'ok')
    } else if (act === 'delete-no') {
      const strip = card.querySelector<HTMLElement>('.delete-confirm')
      if (strip) strip.hidden = true
    } else if (act === 'capture') {
      void captureForPreset(preset)
    } else if (act === 'paste' || act === 'edit-results') {
      void togglePrompt(preset, 'edit')
    } else if (act === 'apply') {
      void applyPresetToDialog(preset, false)
    } else if (act === 'apply-force') {
      void applyPresetToDialog(preset, true)
    } else if (act === 'apply-cancel') {
      const strip = card.querySelector<HTMLElement>('.confirm')
      if (strip) strip.hidden = true
    } else if (act === 'diff') {
      void togglePrompt(preset, 'diff')
    } else if (act === 'prompt-close') {
      closePrompt()
    } else if (act === 'extract-numbers') {
      extractFromPaste()
    } else if (act === 'save-results') {
      void saveResults()
    } else if (act === 'clear-results') {
      void clearResults()
    } else if (act === 'apply-diff') {
      void applyDiff()
    }
  })
  el.presetList.addEventListener('change', event => {
    const target = event.target as HTMLElement
    if (target.closest('.prompt-diff-target')) void renderDiff()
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

/* ---------------------------------------------------------------- boot */

function renderVersion(): void {
  if (live) el.version.textContent = `v${chrome.runtime.getManifest().version}`
  else el.version.textContent = 'v1.0'
}

wire()
renderVersion()
renderTagInput()
setFiltersOpen(false)
applyPrefs()
syncSettingsControls()
renderAll()
setView('import')

if (live) {
  void (async () => {
    try {
      const stored = await chrome.storage.local.get([PREFS_KEY, PRESETS_KEY, LEGACY_PREFS_KEY, LEGACY_PRESETS_KEY, DIALOG_SHORTCUTS_KEY])
      const legacyPrefs = stored[LEGACY_PREFS_KEY]
      const legacyPresets = stored[LEGACY_PRESETS_KEY]
      prefs = sanitizePrefs(stored[PREFS_KEY] ?? legacyPrefs)
      presets = sanitizePresetStore(stored[PRESETS_KEY] ?? legacyPresets).presets
      dialogShortcutsEnabled = sanitizeDialogShortcuts(stored[DIALOG_SHORTCUTS_KEY])
      // Presets and prefs saved under the old brand's keys move to the new namespace once.
      if (stored[PRESETS_KEY] === undefined && legacyPresets !== undefined) {
        await chrome.storage.local.set({ [PRESETS_KEY]: { schema: 1, presets } })
      }
      if (stored[PREFS_KEY] === undefined && legacyPrefs !== undefined) {
        await chrome.storage.local.set({ [PREFS_KEY]: prefs })
      }
      if (legacyPresets !== undefined || legacyPrefs !== undefined) {
        await chrome.storage.local.remove([LEGACY_PRESETS_KEY, LEGACY_PREFS_KEY])
      }
    } catch (err) {
      log.warn('panel: local storage could not be read', err)
    }
    applyPrefs()
    syncSettingsControls()
    renderAll()
  })()
} else {
  if (__NKDVS_PREVIEW__) installPreview({
    clearPrompts: () => {
      activePrompt = null
      promptBanner = ''
    },
    resetCta: () => {
      closeCta()
      el.ctaEmail.value = ''
      el.ctaSubject.value = ''
      el.ctaMessage.value = ''
      el.ctaTrap.value = ''
    },
    updatePrefs: patch => {
      prefs = sanitizePrefs({ ...prefs, ...patch })
    },
    setDialogShortcuts: enabled => {
      dialogShortcutsEnabled = sanitizeDialogShortcuts(enabled)
    },
    setPresets: next => {
      presets = next
    },
    setChartTab: value => {
      chartTab = value
    },
    setExpanded: ids => {
      expandedPresets.clear()
      for (const id of ids) expandedPresets.add(id)
    },
    applyPrefs,
    syncSettingsControls,
    renderAll,
    show: setView,
    showImportDiff,
    openResults: (presetId, banner, metrics, notes) => {
      const preset = findPreset(presetId ?? undefined) ?? null
      if (!preset) return
      activePrompt = { presetId: preset.id, kind: 'edit' }
      promptBanner = banner ?? ''
      renderPresets()
      const card = promptCard('edit')
      if (card && metrics) {
        for (const [key] of EDITOR_METRICS) {
          const field = promptField<HTMLInputElement>(card, `[data-kpi="${key}"]`)
          if (field) field.value = metrics[key] ?? ''
        }
      }
      const notesField = card ? promptField<HTMLTextAreaElement>(card, '.prompt-notes') : null
      if (notesField && notes !== undefined) notesField.value = notes
    },
    previewDiff: (presetId, rows) => {
      diffRequestSeq += 1
      activePrompt = presetId ? { presetId, kind: 'diff' } : null
      promptBanner = ''
      renderPresets()
      if (activePrompt) renderDiffRows(rows)
    },
    chooseCta,
    showToast,
  })
}
