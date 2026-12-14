// Message shapes shared by the content script and the side panel. This module imports nothing, so
// the panel bundle never pulls page code in by importing it.

/**
 * The figures the Strategy Tester report prints. Total P&L and Max Drawdown are each two facts —
 * the amount and the percentage — so the header pill and the expanded well never repeat one another.
 */
export type TesterMetricKey = 'netProfit' | 'netProfitPct' | 'maxDd' | 'maxDdAmount' | 'winRate' | 'profitFactor' | 'trades'

/** Display text exactly as the report showed it, keyed by the five headline metrics. */
export type TesterMetrics = Partial<Record<TesterMetricKey, string>>

export type TesterSource = 'tester' | 'fallback' | 'manual'

export interface TesterSummary {
  ok: boolean
  reason?: 'no-tester' | 'layout-changed'
  source?: Exclude<TesterSource, 'manual'>
  metrics: TesterMetrics
}

export interface DialogStatus {
  dialogOpen: boolean
  scriptTitle: string | null
  inputCount: number
  colorCount: number
}

export interface SettingRow {
  label: string
  value: string | number | boolean
}

export interface DiffRow {
  label: string
  occurrence: number
  from: string | number | boolean | null
  to: string | number | boolean | null
  changed: boolean
}

export interface WriteSummary {
  applied: number
  total: number
  missing: string[]
  changed: number
  unchanged: number
  diff: DiffRow[]
}

export type Command =
  | { kind: 'status' }
  | { kind: 'exportCsv' }
  | { kind: 'importCsv'; csv: string }
  | { kind: 'readForPreset'; attachResults: boolean }
  | { kind: 'applyPreset'; settings: SettingRow[]; scriptTitle: string; force?: boolean }
  | { kind: 'captureTester' }
  | { kind: 'readDialogSettings' }

export type ReplyErrorCode = 'no-dialog' | 'no-inputs' | 'drift' | 'bad-file' | 'title-mismatch'

export type Reply =
  | { ok: true; status: DialogStatus }
  | { ok: true; csv: string; name: string; count: number }
  | ({ ok: true } & WriteSummary)
  | { ok: true; status: DialogStatus; settings: SettingRow[]; tester: TesterSummary | null }
  | { ok: true; scriptTitle: string; settings: SettingRow[]; colorCount: number }
  | { ok: true; summary: TesterSummary }
  | { ok: false; error: string; code?: ReplyErrorCode; needsConfirm?: boolean; currentTitle?: string }
