/**
 * The secondary shortcut inside TradingView's settings dialog: a pair of icon buttons (Export CSV
 * and Import CSV) mounted in a single closed Shadow DOM host in the dialog footer.
 *
 * The shadow root owns its styles, its file input and its download link, so page CSS and React
 * reconciliation never see them. The only node this script adds to the page is the host, inserted
 * beside the Defaults button inside the footer — no TradingView button is moved or replaced, no
 * stylesheet is injected into document.head or document.body, and OK is never pressed.
 */
import { parseCsv, snapshotFileName, toCsv } from '../shared/csv'
import { log } from './log'
import { readSettings } from './read'
import { SEL } from './selectors'
import { ensureInputsTab, getDialogTitle, isDialogOpen } from './tabs'
import { writeSettings } from './write'

/** The attribute and value that identify the one host node this module owns. */
export const DIALOG_HOST_ATTR = 'data-nkdvs-dialog-host'
const HOST_MARK = '1'

/** React can re-render the footer and drop the host; one debounced pass re-attaches it. */
const OBSERVE_DEBOUNCE_MS = 100
/** The inline status badge clears itself after this long. */
const BADGE_CLEAR_MS = 3000

const SVG_NS = 'http://www.w3.org/2000/svg'

/**
 * Shadow styles. Every length is an explicit px value: the host page's root font-size cannot
 * distort the 28×28 px buttons. Gold on obsidian is readable on a dark dialog; the
 * `:host-context(html.theme-light)` block lightens the surface for a light dialog.
 */
const SHADOW_CSS = `
:host {
  display: inline-flex;
  align-items: center;
  position: relative;
  flex: 0 1 auto;
  min-width: 0;
  margin-left: 8px;
  font-family: "Segoe UI", -apple-system, Roboto, Arial, sans-serif;
  font-size: 12px;
  line-height: 12px;
}
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  box-sizing: border-box;
  width: 28px;
  height: 28px;
  padding: 0;
  margin: 0;
  border-radius: 10px;
  border: 1px solid rgba(229, 162, 53, 0.55);
  background: linear-gradient(180deg, #1E2129 0px, #111317 50px);
  color: #F5C451;
  box-shadow: 0px 2px 8px rgba(0, 0, 0, 0.35), inset 0px 1px 0px rgba(255, 224, 130, 0.14);
  cursor: pointer;
  appearance: none;
  -webkit-appearance: none;
  transition: border-color 120ms ease, background 120ms ease, box-shadow 120ms ease, color 120ms ease;
}
.btn + .btn { margin-left: 6px; }
.btn:hover {
  border-color: #F5C451;
  background: linear-gradient(180deg, #2A2416 0px, #191610 50px);
  color: #FDE89B;
  box-shadow: 0px 0px 12px rgba(229, 162, 53, 0.35), inset 0px 1px 0px rgba(255, 224, 130, 0.22);
}
.btn:active { transform: translateY(1px); }
.btn:focus-visible { outline: 2px solid #E5A235; outline-offset: 2px; }
.btn svg { display: block; width: 18px; height: 18px; pointer-events: none; }
.badge {
  display: none;
  flex: 0 1 auto;
  min-width: 0;
  box-sizing: border-box;
  max-width: 150px;
  margin-left: 8px;
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid rgba(52, 211, 153, 0.34);
  background: #101614;
  color: #A7F3D0;
  font-size: 11px;
  line-height: 14px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
  box-shadow: 0px 2px 6px rgba(0, 0, 0, 0.28);
}
.badge.is-visible { display: inline-block; }
.badge.is-error { border-color: rgba(248, 113, 113, 0.5); background: #1A1114; color: #FCA5A5; }
.file { display: none; }
.download { display: none; }
:host-context(html.theme-light) .btn,
:host-context(.theme-light) .btn {
  background: linear-gradient(180deg, #FFFDF9 0px, #F3ECDF 50px);
  color: #9A6508;
  border-color: rgba(183, 122, 18, 0.5);
  box-shadow: 0px 2px 8px rgba(70, 52, 20, 0.18), inset 0px 1px 0px rgba(255, 255, 255, 0.8);
}
:host-context(html.theme-light) .btn:hover,
:host-context(.theme-light) .btn:hover {
  border-color: #B77A12;
  color: #6E4700;
}
:host-context(html.theme-light) .badge,
:host-context(.theme-light) .badge {
  background: #FFFDF9;
  border-color: rgba(15, 138, 95, 0.3);
  color: #0F8A5F;
}
:host-context(html.theme-light) .badge.is-error,
:host-context(.theme-light) .badge.is-error {
  border-color: rgba(179, 38, 30, 0.4);
  color: #B3261E;
}
`

/** The Export icon: an arrow pointing down into a tray. */
const EXPORT_PATHS = ['M12 3v12', 'm7 10 5 5 5-5', 'M4 19h16'] as const
/** The Import icon: an arrow pointing up out of a tray. */
const IMPORT_PATHS = ['M12 15V3', 'm7 8 5-5 5 5', 'M4 19h16'] as const

type BadgeKind = 'ok' | 'error'

interface ShadowUi {
  exportButton: HTMLButtonElement
  importButton: HTMLButtonElement
  fileInput: HTMLInputElement
  downloadLink: HTMLAnchorElement
  badge: HTMLSpanElement
}

let observer: MutationObserver | null = null
let debounceTimer: number | undefined
let badgeTimer: number | undefined

function svgIcon(paths: readonly string[]): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('width', '22')
  svg.setAttribute('height', '22')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '2')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, 'path')
    path.setAttribute('d', d)
    svg.appendChild(path)
  }
  return svg
}

function iconButton(label: string, paths: readonly string[]): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'btn'
  button.title = label
  button.setAttribute('aria-label', label)
  button.appendChild(svgIcon(paths))
  return button
}

function setBadge(ui: ShadowUi, text: string, kind: BadgeKind = 'ok'): void {
  if (badgeTimer !== undefined) window.clearTimeout(badgeTimer)
  ui.badge.textContent = text
  ui.badge.classList.add('is-visible')
  ui.badge.classList.toggle('is-error', kind === 'error')
  badgeTimer = window.setTimeout(() => {
    badgeTimer = undefined
    ui.badge.classList.remove('is-visible', 'is-error')
  }, BADGE_CLEAR_MS)
}

function hideBadge(ui: ShadowUi): void {
  if (badgeTimer !== undefined) window.clearTimeout(badgeTimer)
  badgeTimer = undefined
  ui.badge.classList.remove('is-visible', 'is-error')
}

/** Reads the open dialog and starts the same .csv download the panel produces. */
async function exportFromDialog(ui: ShadowUi, host: HTMLElement): Promise<void> {
  if (!host.isConnected) return
  try {
    const inputsReady = await ensureInputsTab()
    if (!inputsReady) {
      setBadge(ui, 'No Inputs tab', 'error')
      return
    }
    const settings = readSettings()
    if (!settings.length) {
      setBadge(ui, 'No settings found', 'error')
      return
    }
    const name = snapshotFileName(getDialogTitle() ?? 'settings')
    const csv = toCsv(settings)
    ui.downloadLink.setAttribute('download', name)
    ui.downloadLink.setAttribute('href', `data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`)
    ui.downloadLink.click()
    ui.downloadLink.removeAttribute('href')
    ui.downloadLink.removeAttribute('download')
    setBadge(ui, `Exported ${settings.length}`)
  } catch (err) {
    log.warn('dialog-shortcuts: export failed', err)
    setBadge(ui, err instanceof Error ? err.message : 'Export failed', 'error')
  }
}

/** Fills the open dialog from a chosen CSV without pressing OK. */
async function importFromFile(ui: ShadowUi, file: File): Promise<void> {
  try {
    const csv = await file.text()
    const settings = parseCsv(csv)
    if (!isDialogOpen()) {
      setBadge(ui, 'Open settings first', 'error')
      return
    }
    const inputsReady = await ensureInputsTab()
    if (!inputsReady) {
      setBadge(ui, 'No Inputs tab', 'error')
      return
    }
    const result = await writeSettings(settings)
    setBadge(ui, `Filled ${result.applied} · Click OK`)
  } catch (err) {
    log.warn('dialog-shortcuts: import failed', err)
    setBadge(ui, err instanceof Error ? err.message : 'Import failed', 'error')
  }
}

function buildShadow(shadow: ShadowRoot, host: HTMLElement): ShadowUi {
  const style = document.createElement('style')
  style.textContent = SHADOW_CSS
  shadow.appendChild(style)

  const exportButton = iconButton('Export CSV', EXPORT_PATHS)
  const importButton = iconButton('Import CSV', IMPORT_PATHS)
  const fileInput = document.createElement('input')
  fileInput.type = 'file'
  fileInput.accept = '.csv,text/csv'
  fileInput.className = 'file'
  fileInput.setAttribute('aria-label', 'Import CSV')
  const downloadLink = document.createElement('a')
  downloadLink.className = 'download'
  downloadLink.setAttribute('aria-hidden', 'true')
  const badge = document.createElement('span')
  badge.className = 'badge'
  badge.setAttribute('role', 'status')
  badge.setAttribute('aria-live', 'polite')

  shadow.append(exportButton, importButton, fileInput, downloadLink, badge)
  const ui: ShadowUi = { exportButton, importButton, fileInput, downloadLink, badge }

  exportButton.addEventListener('click', () => void exportFromDialog(ui, host))
  importButton.addEventListener('click', () => {
    hideBadge(ui)
    fileInput.value = ''
    fileInput.click()
  })
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0]
    fileInput.value = ''
    if (file) void importFromFile(ui, file)
  })
  return ui
}

/**
 * Mounts the host into the open dialog's footer, immediately to the right of the Defaults button.
 * Returns silently when the dialog already has a host or the footer is unrecognized.
 */
function mount(dialog: HTMLElement): void {
  if (dialog.querySelector(`[${DIALOG_HOST_ATTR}="${HOST_MARK}"]`)) return
  const footer = dialog.querySelector<HTMLElement>(SEL.dialogFooter)
  if (!footer) return
  const defaults = footer.querySelector<HTMLElement>(SEL.dialogPropertyActions)
  if (!defaults) return
  const host = document.createElement('div')
  host.setAttribute(DIALOG_HOST_ATTR, HOST_MARK)
  let shadow: ShadowRoot
  try {
    shadow = host.attachShadow({ mode: 'closed' })
  } catch {
    return
  }
  buildShadow(shadow, host)
  defaults.insertAdjacentElement('afterend', host)
}

function syncMount(): void {
  try {
    const dialog = document.querySelector<HTMLElement>(SEL.dialog)
    if (!dialog) return
    mount(dialog)
  } catch (err) {
    // An unrecognized footer is ignored: the side panel must keep working regardless.
    log.debug('dialog-shortcuts: footer layout unrecognized, staying quiet', err)
  }
}

function scheduleMount(): void {
  if (debounceTimer !== undefined) window.clearTimeout(debounceTimer)
  debounceTimer = window.setTimeout(() => {
    debounceTimer = undefined
    syncMount()
  }, OBSERVE_DEBOUNCE_MS)
}

/** Starts observing for the dialog and mounts immediately if one is already open. */
export function startDialogShortcuts(): void {
  if (observer) return
  try {
    const root = document.querySelector<HTMLElement>(SEL.dialogRoot) ?? document.documentElement
    if (!root) return
    observer = new MutationObserver(scheduleMount)
    observer.observe(root, { childList: true, subtree: true })
    syncMount()
  } catch (err) {
    log.warn('dialog-shortcuts: observer could not start', err)
  }
}

/** Disconnects the observer and removes every host, leaving zero trace on the page. */
export function stopDialogShortcuts(): void {
  try {
    observer?.disconnect()
  } catch {
    // Already disconnected; nothing else to clear.
  }
  observer = null
  if (debounceTimer !== undefined) {
    window.clearTimeout(debounceTimer)
    debounceTimer = undefined
  }
  if (badgeTimer !== undefined) {
    window.clearTimeout(badgeTimer)
    badgeTimer = undefined
  }
  for (const host of Array.from(document.querySelectorAll(`[${DIALOG_HOST_ATTR}="${HOST_MARK}"]`))) {
    host.remove()
  }
}

/** True while the dialog observer is active. */
export function isDialogShortcutsRunning(): boolean {
  return observer !== null
}
