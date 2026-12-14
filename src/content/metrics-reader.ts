import { parseMetricValue, parseRatio } from './metric-value'
import { METRIC_SCOPES } from './selectors'

/** A figure and the label it belongs to. */
export interface MetricCell {
  element: Element
  label: string
  figures: HTMLElement[]
}

/** A cell prints a figure and at most one beside it. More than this inside a subtree means the walk went too high. */
const MAX_FIGURES_IN_CELL = 2
/** Longer than any figure the report prints: a sentence that starts with a number is not one. */
const MAX_FIGURE_LENGTH = 24
/** A unit beside a figure — a currency code, a symbol, a multiplier. Never part of a label. */
const UNIT = /^(?:[A-Z]{2,5}|[%$€£¥₹]|[×x]|[KMB]|bn|tn|pts?)$/
/** A label is words. A token carrying a digit is a figure, accepted by the parser or not. */
const isWord = (token: string): boolean => !UNIT.test(token) && !/\d/.test(token)

/**
 * Whether a piece of text is a figure the report can print: a single number, or the slash pair the
 * trades cell shows ("37/99"). A ratio still marks a cell as one that holds figures.
 */
export function isFigureText(text: string): boolean {
  return parseMetricValue(text) !== null || parseRatio(text) !== null
}

/**
 * The elements in `root` whose own text is a figure, in document order.
 * The parser is the test, so a figure is whatever a number looks like rather than whatever class
 * someone put on it.
 */
export function figuresIn(root: Element): HTMLElement[] {
  const found: HTMLElement[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = (node.nodeValue ?? '').trim()
    if (!text || text.length > MAX_FIGURE_LENGTH || !/\d/.test(text)) continue
    if (!isFigureText(text)) continue
    const element = node.parentElement
    if (element && !found.includes(element)) found.push(element)
  }
  return found
}

/** What a subtree says that is not one of its figures — the metric's label. */
export function labelFrom(root: Element, figures: readonly HTMLElement[]): string {
  let text = root.textContent ?? ''
  for (const figure of figures) text = text.replace(figure.textContent ?? '', ' ')
  return text.split(/\s+/).filter(token => token && isWord(token)).join(' ')
}

/** Labels are compared by their words, so a unit or an extra space is not a different metric. */
export function labelKey(label: string): string {
  return label.split(/\s+/).filter(token => token && isWord(token)).join(' ').toLowerCase()
}

/**
 * The cell a figure belongs to: the lowest ancestor holding the figure and a label, and no more
 * figures than a cell can show.
 */
export function cellOf(figure: HTMLElement, scope: Element, figures: readonly HTMLElement[]): MetricCell | null {
  for (let node: Element | null = figure; node && node !== scope.parentElement; node = node.parentElement) {
    const inside = figures.filter(other => node?.contains(other))
    if (!inside.length || inside.length > MAX_FIGURES_IN_CELL) continue
    const label = labelFrom(node, inside)
    if (label) return { element: node, label, figures: inside }
  }
  return null
}

/** Every metric cell inside one subtree, in document order. */
export function cellsInElement(scope: Element): MetricCell[] {
  const cells: MetricCell[] = []
  const figures = figuresIn(scope)
  for (const figure of figures) {
    const cell = cellOf(figure, scope, figures)
    if (cell && !cells.some(known => known.element === cell.element)) cells.push(cell)
  }
  return cells
}

/** Every metric cell in every mounted copy of a strip, in document order. */
export function cellsIn(scope: string): MetricCell[] {
  const cells: MetricCell[] = []
  for (const root of document.querySelectorAll(`[data-qa-id="${scope}"]`)) {
    for (const cell of cellsInElement(root)) {
      if (!cells.some(known => known.element === cell.element)) cells.push(cell)
    }
  }
  return cells
}

/** All cells offered by the strips this extension reads. */
export function stripCells(): MetricCell[] {
  return METRIC_SCOPES.flatMap(scope => cellsIn(scope))
}
