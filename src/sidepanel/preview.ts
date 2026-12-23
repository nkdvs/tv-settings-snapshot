/**
 * Preview harness state and window wiring for `tests/harness/fake-sidepanel.html`.
 *
 * This module is only reachable when the compile-time `__NKDVS_PREVIEW__` define is `true`
 * (`npm run build:verify`). Production builds define it as `false`, so esbuild's dead-code
 * elimination drops the harness and the `window.__nkdvsPreview` global from the release bundle.
 */
import type { CtaIntent } from '../snapshot/cta'
import type { Preset, Prefs } from '../snapshot/presets'
import type { DiffRow, TesterMetrics, WriteSummary } from '../shared/messages'

export type PreviewView = 'import' | 'presets' | 'settings'
export type PreviewToastKind = 'ok' | 'warn' | 'error'

export interface PreviewState {
  view?: PreviewView
  chartTab?: boolean
  presets?: Preset[]
  prefs?: Partial<Prefs>
  dialogShortcuts?: boolean
  toast?: string
  toastKind?: PreviewToastKind
  lastImport?: WriteSummary
  expanded?: string[]
  cta?: CtaIntent
  results?: { presetId?: string | null; banner?: string; metrics?: TesterMetrics; notes?: string }
  diff?: { presetId?: string | null; rows?: DiffRow[] }
}

declare global {
  interface Window {
    __nkdvsPreview?: {
      render: (patch: PreviewState) => void
      show: (view: PreviewView) => void
    }
  }
}

/** Callbacks the panel gives the harness so it can drive the real UI state without duplicating it. */
export interface PreviewHost {
  clearPrompts(): void
  resetCta(): void
  updatePrefs(patch: Partial<Prefs>): void
  setDialogShortcuts(enabled: boolean): void
  setPresets(presets: Preset[]): void
  setChartTab(chartTab: boolean): void
  setExpanded(ids: readonly string[]): void
  applyPrefs(): void
  syncSettingsControls(): void
  renderAll(): void
  show(view: PreviewView): void
  showImportDiff(summary: WriteSummary): void
  openResults(
    presetId: string | null | undefined,
    banner: string | undefined,
    metrics: TesterMetrics | undefined,
    notes: string | undefined,
  ): void
  previewDiff(presetId: string | null, rows: readonly DiffRow[]): void
  chooseCta(intent: CtaIntent): void
  showToast(message: string, kind: PreviewToastKind): void
}

export function applyPreview(host: PreviewHost, patch: PreviewState): void {
  host.clearPrompts()
  host.resetCta()
  if (patch.prefs) host.updatePrefs(patch.prefs)
  if (patch.dialogShortcuts !== undefined) host.setDialogShortcuts(patch.dialogShortcuts)
  if (patch.presets) host.setPresets(patch.presets)
  if (patch.chartTab !== undefined) host.setChartTab(patch.chartTab)
  host.setExpanded(patch.expanded ?? [])
  host.applyPrefs()
  host.syncSettingsControls()
  host.renderAll()
  if (patch.view) host.show(patch.view)
  if (patch.lastImport) host.showImportDiff(patch.lastImport)
  if (patch.results) {
    host.openResults(patch.results.presetId, patch.results.banner, patch.results.metrics, patch.results.notes)
  }
  if (patch.diff) host.previewDiff(patch.diff.presetId ?? null, patch.diff.rows ?? [])
  if (patch.cta) host.chooseCta(patch.cta)
  if (patch.toast) host.showToast(patch.toast, patch.toastKind ?? 'ok')
}

export function installPreview(host: PreviewHost): void {
  window.__nkdvsPreview = { render: patch => applyPreview(host, patch), show: view => host.show(view) }
}
