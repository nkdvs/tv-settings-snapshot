import { pointerClick, sleep } from './dom'
import { log } from './log'
import { cellsIn, cellsInElement, labelKey, type MetricCell } from './metrics-reader'
import { SEL } from './selectors'
import type { TesterMetricKey, TesterMetrics, TesterSummary } from '../snapshot/messages'
import { parseMetricValue } from './metric-value'

/** Canonical aliases, compared against a cell's words rather than its markup. */
const ALIASES: Record<TesterMetricKey, readonly string[]> = {
  netProfit: ['net profit', 'net p&l', 'total p&l'],
  maxDd: ['max equity drawdown', 'max drawdown'],
  winRate: ['percent profitable', 'win rate', 'profitable trades'],
  profitFactor: ['profit factor'],
  trades: ['total trades', 'total closed trades'],
}

/** Metrics whose percentage figure is the one worth showing when a cell prints two. */
const PREFER_PERCENT = new Set<TesterMetricKey>(['netProfit', 'maxDd', 'winRate'])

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

/** Records a cell's figure against the first alias it matches, keeping the first reading. */
function assign(metrics: TesterMetrics, cell: MetricCell): void {
  const key = keyForLabel(cell.label)
  if (!key || metrics[key]) return
  const figure = figureText(cell, key)
  if (figure) metrics[key] = figure
}

/** Which headline metric a cell's label names, if any. */
export function keyForLabel(label: string): TesterMetricKey | null {
  const words = labelKey(label)
  for (const key of Object.keys(ALIASES) as TesterMetricKey[]) {
    if (ALIASES[key].includes(words)) return key
  }
  return null
}

/** The figure to show: a percentage when the metric has one, otherwise its first parsed number. */
function figureText(cell: MetricCell, key: TesterMetricKey): string | undefined {
  const texts = cell.figures.map(figure => (figure.textContent ?? '').trim()).filter(text => parseMetricValue(text) !== null)
  if (!texts.length) return undefined
  if (PREFER_PERCENT.has(key)) {
    const percent = texts.find(text => text.includes('%'))
    if (percent) return percent
  }
  return texts[0]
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
