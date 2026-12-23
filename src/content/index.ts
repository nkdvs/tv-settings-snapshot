import { parseCsv, snapshotFileName, toCsv } from '../shared/csv'
import { normalize } from './dom'
import { InterfaceDriftError, log, setLogPrefix, UserFixableError } from './log'
import { readSettings } from './read'
import { ensureInputsTab, getDialogTitle, isDialogOpen } from './tabs'
import { SEL } from './selectors'
import { captureTesterSummary } from './tester-summary'
import { writeSettings } from './write'
import { startDialogShortcuts, stopDialogShortcuts } from './dialog-shortcuts'
import {
  DIALOG_SHORTCUTS_KEY,
  DEFAULT_DIALOG_SHORTCUTS_ENABLED,
  changedRows,
  diffSettings,
  sanitizeDialogShortcuts,
} from '../snapshot/presets'
import type { Command, DialogStatus, Reply, ReplyErrorCode, WriteSummary } from '../shared/messages'

setLogPrefix('[nkdvs-snapshot]')

/** Passive state for the panel: what window is open and how many addressable rows it shows. */
function dialogStatus(): DialogStatus {
  const dialog = document.querySelector<HTMLElement>(SEL.dialog)
  if (!dialog) return { dialogOpen: false, scriptTitle: null, inputCount: 0, colorCount: 0 }
  return {
    dialogOpen: true,
    scriptTitle: getDialogTitle(),
    inputCount: readSettings().length,
    colorCount: dialog.querySelectorAll(SEL.colorPicker).length,
  }
}

function requireDialog(): void {
  if (!isDialogOpen()) throw new UserFixableError('Open a settings window first.', 'no-dialog')
}

async function requireInputs(): Promise<void> {
  if (!(await ensureInputsTab())) throw new UserFixableError('This window has no Inputs tab.', 'no-inputs')
}

/**
 * Writes settings and reports what the write did to the window. The window is left open and
 * unsaved: the user reviews the values and clicks OK on the chart.
 */
async function applySettings(settings: ReturnType<typeof parseCsv>): Promise<WriteSummary> {
  const before = readSettings()
  const result = await writeSettings(settings)
  const diff = diffSettings(before, settings)
  const changed = changedRows(diff).length
  return { applied: result.applied, total: settings.length, missing: result.missing, changed, unchanged: diff.length - changed, diff }
}

async function exportCsv(): Promise<Reply> {
  requireDialog()
  const scriptTitle = getDialogTitle()
  if (!scriptTitle) throw new UserFixableError('Open a settings window first.', 'no-dialog')
  await requireInputs()
  const settings = readSettings()
  if (!settings.length) throw new UserFixableError('No settings were found to export.', 'no-inputs')
  return { ok: true, csv: toCsv(settings), name: snapshotFileName(scriptTitle), count: settings.length }
}

async function importCsv(csv: string): Promise<Reply> {
  requireDialog()
  await requireInputs()
  const settings = parseCsv(csv)
  return { ok: true, ...(await applySettings(settings)) }
}

async function readForPreset(attachResults: boolean): Promise<Reply> {
  requireDialog()
  await requireInputs()
  const settings = readSettings()
  if (!settings.length) throw new UserFixableError('This window has no settings to save yet.', 'no-inputs')
  return { ok: true, status: dialogStatus(), settings, tester: attachResults ? await captureTesterSummary() : null }
}

async function applyPreset(settings: ReturnType<typeof parseCsv>, scriptTitle: string, force: boolean): Promise<Reply> {
  requireDialog()
  await requireInputs()
  const currentTitle = getDialogTitle()
  if (!force && scriptTitle && currentTitle && normalize(scriptTitle) !== normalize(currentTitle)) {
    return {
      ok: false,
      error: `This preset was saved for "${scriptTitle}" but "${currentTitle}" is open.`,
      code: 'title-mismatch',
      needsConfirm: true,
      currentTitle,
    }
  }
  return { ok: true, ...(await applySettings(settings)) }
}

async function readDialogSettings(): Promise<Reply> {
  requireDialog()
  await requireInputs()
  return { ok: true, scriptTitle: getDialogTitle() ?? 'Unknown script', settings: readSettings(), colorCount: dialogStatus().colorCount }
}

async function handle(command: Command, fallbackCode: ReplyErrorCode): Promise<Reply> {
  try {
    switch (command.kind) {
      case 'status':
        return { ok: true, status: dialogStatus() }
      case 'exportCsv':
        return await exportCsv()
      case 'importCsv':
        return await importCsv(command.csv)
      case 'readForPreset':
        return await readForPreset(command.attachResults)
      case 'applyPreset':
        return await applyPreset(command.settings, command.scriptTitle, command.force === true)
      case 'captureTester':
        return { ok: true, summary: await captureTesterSummary() }
      case 'readDialogSettings':
        return await readDialogSettings()
      default:
        return { ok: false, error: 'Unknown command.' }
    }
  } catch (err) {
    return failure(err, fallbackCode)
  }
}

function failure(err: unknown, fallbackCode: ReplyErrorCode): Reply {
  if (err instanceof InterfaceDriftError) {
    log.warn('content: an anchor this extension needs is missing', err)
    return { ok: false, error: err.message, code: 'drift' }
  }
  if (err instanceof UserFixableError) return { ok: false, error: err.message, code: err.code ?? fallbackCode }
  const message = err instanceof Error ? err.message : String(err)
  log.error('content: the command failed', err)
  return { ok: false, error: message }
}

/** The fallback code labels failures that did not name their own kind. */
function fallbackFor(kind: Command['kind']): ReplyErrorCode {
  if (kind === 'importCsv') return 'bad-file'
  if (kind === 'applyPreset') return 'title-mismatch'
  return 'no-dialog'
}

/* ---------------------------------------------------------------- dialog shortcuts */

/** Bumped whenever the stored preference arrives, so an older read cannot overwrite a newer toggle. */
let shortcutPreferenceSeq = 0

function applyDialogShortcuts(enabled: boolean): void {
  try {
    if (enabled) startDialogShortcuts()
    else stopDialogShortcuts()
  } catch (err) {
    log.warn('content: the dialog shortcut could not be applied', err)
  }
}

/** Reads the preference on startup and mirrors it whenever the panel changes the stored value. */
function initDialogShortcuts(): void {
  const storage = typeof chrome !== 'undefined' ? chrome.storage : undefined
  const seq = ++shortcutPreferenceSeq
  void (async () => {
    let enabled = DEFAULT_DIALOG_SHORTCUTS_ENABLED
    try {
      const stored = await storage?.local?.get(DIALOG_SHORTCUTS_KEY)
      enabled = sanitizeDialogShortcuts(stored?.[DIALOG_SHORTCUTS_KEY])
    } catch (err) {
      log.warn('content: the dialog shortcut preference could not be read, so its default applies', err)
    }
    if (seq !== shortcutPreferenceSeq) return
    applyDialogShortcuts(enabled)
  })()
  try {
    storage?.onChanged?.addListener((changes, areaName) => {
      if (areaName !== 'local') return
      const change = changes[DIALOG_SHORTCUTS_KEY]
      if (!change) return
      shortcutPreferenceSeq += 1
      applyDialogShortcuts(sanitizeDialogShortcuts(change.newValue))
    })
  } catch (err) {
    log.warn('content: chrome.storage.onChanged is unavailable, so the shortcut toggle will not live-update', err)
  }
}

declare global {
  interface Window {
    /** Set once the content script is live, so a re-injection cannot double up. */
    __nkdvsSnapshotLoaded?: boolean
  }
}

if (!window.__nkdvsSnapshotLoaded) {
  window.__nkdvsSnapshotLoaded = true
  initDialogShortcuts()
  if (!chrome.runtime?.onMessage) {
    log.warn('content: chrome.runtime.onMessage is unavailable, so the panel cannot reach this page')
  } else {
    chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
      const command = message as Command
      void handle(command, fallbackFor(command?.kind)).then(sendResponse)
      return true
    })
  }
}
