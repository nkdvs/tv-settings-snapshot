/**
 * What one Strategy Tester card contributes, decided from its label and its figures alone.
 *
 * Kept free of the DOM so the mapping can be unit-tested: the reader supplies the figures already
 * formatted the way the report shows them (currency included), and this module says which of the
 * headline metrics they are.
 */
import { figureKind, labelWords, parseMetricValue, parseRatio } from '../shared/metric-value'
import type { TesterMetricKey, TesterMetrics } from '../shared/messages'
import {
  MAX_DD_ALIASES,
  PNL_ALIASES,
  PROFIT_FACTOR_ALIASES,
  WIN_RATE_ALIASES,
} from '../shared/metric-aliases'

/** A metric a label can name directly. The amounts beside a percentage come with their label. */
type LabelKey = Exclude<TesterMetricKey, 'netProfitPct' | 'maxDdAmount' | 'trades'>

/** Canonical aliases, compared against a cell's words rather than its markup. */
const ALIASES: Record<LabelKey, readonly string[]> = {
  netProfit: PNL_ALIASES,
  maxDd: MAX_DD_ALIASES,
  winRate: WIN_RATE_ALIASES,
  profitFactor: PROFIT_FACTOR_ALIASES,
}

/** Metrics whose percentage figure is the one worth showing when a cell prints two. */
const PREFER_PERCENT = new Set<LabelKey>(['maxDd', 'winRate'])

/**
 * A trades card prints a ratio ("9/17"), a count, or — as the live win-rate card does — a
 * percentage. The label is the only thing that tells these cards apart from the rest.
 */
export function isTradesLabel(label: string): boolean {
  return /\btrades\b/.test(label.toLowerCase())
}

/** Which headline metric a cell's label names, if any. */
export function keyForLabel(label: string): LabelKey | null {
  const words = labelWords(label)
  for (const key of Object.keys(ALIASES) as LabelKey[]) {
    if (ALIASES[key].includes(words)) return key
  }
  return null
}

/** An amount or a count: anything with a digit that is not a percentage. */
function isAmount(text: string): boolean {
  return !text.includes('%') && /\d/.test(text)
}

/** The figure to show for a single-figure metric. */
function figureText(texts: readonly string[], key: LabelKey): string | undefined {
  if (!texts.length) return undefined
  if (PREFER_PERCENT.has(key)) {
    const percent = texts.find(text => text.includes('%'))
    if (percent) return percent
  }
  return texts[0]
}

/**
 * The figures one report card contributes. A trades card yields its total (or its win percentage
 * when that is what it prints), a P&L or drawdown card yields both its amount and its percentage,
 * and the rest yield one figure.
 */
export function metricsForCell(label: string, figures: readonly string[]): TesterMetrics {
  const shown = figures.map(text => String(text).trim())
  const texts = shown.filter(text => text && parseMetricValue(text) !== null)
  const metrics: TesterMetrics = {}
  if (isTradesLabel(label)) {
    const ratio = shown.map(parseRatio).find(Boolean)
    if (ratio) metrics.trades = ratio.right
    else {
      const count = texts.find(text => figureKind(text) === 'count')
      if (count) metrics.trades = count
    }
    // The live win-rate card is labelled "Profitable trades" and prints only a percentage.
    const percent = texts.find(text => text.includes('%'))
    if (percent) metrics.winRate = percent
    return metrics
  }
  const key = keyForLabel(label)
  if (!key) return metrics
  if (key === 'netProfit') {
    const amount = shown.find(isAmount)
    if (amount) metrics.netProfit = amount
    const percent = texts.find(text => text.includes('%'))
    if (percent) metrics.netProfitPct = percent
    return metrics
  }
  if (key === 'maxDd') {
    const percent = texts.find(text => text.includes('%'))
    if (percent) metrics.maxDd = percent
    const amount = shown.find(isAmount)
    if (amount) metrics.maxDdAmount = amount
    return metrics
  }
  const figure = figureText(texts, key)
  if (figure) metrics[key] = figure
  return metrics
}
