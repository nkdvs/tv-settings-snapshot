import { pointerClick, sleep } from './dom'
import { log } from './log'
import { cellsIn, cellsInElement, type MetricCell } from './metrics-reader'
import { SEL } from './selectors'
import type { TesterMetricKey, TesterMetrics, TesterSummary } from '../snapshot/messages'
import { metricsForCell } from './tester-rules'

/** A currency or symbol printed beside an amount, never part of the amount itself. */
const UNIT_TEXT = /^(?:[A-Z]{2,5}|[$€£¥₹])$/

/** Ceiling on a collapsed report opening before the read is refused. */
const TESTER_OPEN_WAIT_MS = 2000
/** Poll interval while waiting for the report. */
const TESTER_POLL_MS = 50
/** A summary needs at least this many metrics to be useful. */
const MINIMUM_METRICS = 2

/**
 * One read-only pass over the Strategy Tester summary. No settings are written, nothing is submitted,
 * and a missing report is a soft result rather than an exception.
 *
 * Tier 1 reads the published metric strips. If fewer than two headline metrics are found, tier 2
 * scans the whole report panel for the same labels. Tier 3 returns a clean failure the caller can
 * show without blocking a preset save.
 */
export async function captureTesterSummary(): Promise<TesterSummary> {
  try {
    if (!(await ensureReportVisible())) return { ok: false, reason: 'no-tester', metrics: {} }
    const primary = readFromStripCells()
    if (count(primary) >= MINIMUM_METRICS) return { ok: true, source: 'tester', metrics: primary }
    const fallback = readFromPanel()
    const merged = mergeMissing(primary, fallback)
    if (count(merged) >= MINIMUM_METRICS) {
      log.info(`tester: the published strips gave ${count(primary)} of the five headline metrics, so the label scan supplied the rest`)
      return { ok: true, source: 'fallback', metrics: merged }
    }
    log.warn(`tester: only ${count(merged)} headline metrics could be read from the report`)
    return { ok: false, reason: 'layout-changed', metrics: merged }
  } catch (err) {
    log.warn('tester: the summary could not be read, so it is being reported as a layout change', err)
    return { ok: false, reason: 'layout-changed', metrics: {} }
  }
}

/** Opens a collapsed report once. A panel that is still hidden is treated as no tester. */
async function ensureReportVisible(): Promise<boolean> {
  if (reportVisible()) return true
  const toggle = document.querySelector<HTMLElement>(SEL.testerToggle)
  if (!toggle) {
    log.warn('tester: this chart has no report toggle')
    return false
  }
  pointerClick(toggle)
  const started = Date.now()
  while (Date.now() - started < TESTER_OPEN_WAIT_MS) {
    if (reportVisible()) return true
    await sleep(TESTER_POLL_MS)
  }
  log.warn(`tester: the report did not become visible within ${TESTER_OPEN_WAIT_MS}ms`)
  return false
}

/** The report has to be on screen; a panel hidden by class is not a report to read. */
function reportVisible(): boolean {
  const panel = document.querySelector<HTMLElement>(SEL.reportPanel)
  if (!panel) return false
  if (panel.closest(`.${SEL.hiddenClass}`)) return false
  return panel.getBoundingClientRect().width > 0
}

function readFromStripCells(): TesterMetrics {
  const metrics: TesterMetrics = {}
  for (const cell of cellsIn('strategy-key-facts')) assign(metrics, cell)
  for (const cell of cellsIn('strategy-report-summary')) assign(metrics, cell)
  return metrics
}

function readFromPanel(): TesterMetrics {
  const panel = document.querySelector(SEL.reportPanel)
  if (!panel) return {}
  const metrics: TesterMetrics = {}
  for (const cell of cellsInElement(panel)) assign(metrics, cell)
  return metrics
}

/** Records what one cell says, keeping the first reading of each figure. */
function assign(metrics: TesterMetrics, cell: MetricCell): void {
  const shown = cell.figures.map(figure => amountText(figure))
  const found = metricsForCell(cell.label, shown)
  for (const key of Object.keys(found) as TesterMetricKey[]) {
    const value = found[key]
    if (value && !metrics[key]) metrics[key] = value
  }
}

/** The amount as the report shows it, with the currency printed beside it when there is one. */
function amountText(figure: HTMLElement): string {
  const own = (figure.textContent ?? '').replace(/\s+/g, ' ').trim()
  const parent = figure.parentElement
  if (!parent) return own
  const beside = (parent.textContent ?? '').replace(/\s+/g, ' ').trim()
  if (!beside.startsWith(own)) return own
  const unit = beside.slice(own.length).trim()
  return unit && UNIT_TEXT.test(unit) ? `${own} ${unit}` : own
}

function mergeMissing(primary: TesterMetrics, fallback: TesterMetrics): TesterMetrics {
  const merged: TesterMetrics = { ...primary }
  for (const key of Object.keys(fallback) as TesterMetricKey[]) {
    if (!merged[key]) merged[key] = fallback[key]
  }
  return merged
}

function count(metrics: TesterMetrics): number {
  return Object.keys(metrics).length
}
