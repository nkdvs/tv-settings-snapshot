/**
 * Parsing a number out of a TradingView figure.
 *
 * Kept free of any DOM reference so it can be unit-tested in Node. TradingView formats numbers per
 * locale, so when both separators appear the last one is the decimal point. A lone comma with one
 * or two trailing digits is a decimal; with three it is ambiguous ("1,234") and read as thousands.
 *
 * A value is accepted only when the displayed text is a single number. Several cells show a second
 * figure that is not one ("46/95"), and dropping the slash would turn that into 4695.
 */
export function parseMetricValue(text: string): number | null {
  // TradingView renders a negative figure with U+2212 MINUS SIGN, not the ASCII hyphen.
  const compact = text.replace(/\s/g, '').replace(/[\u2212\u2013\u2014\uFF0D]/g, '-')
  const match = /^([+-]?\d+(?:[.,]\d+)*)([KMBT])?%?$/i.exec(compact)
  if (!match) return null
  const cleaned = match[1]
  const lastComma = cleaned.lastIndexOf(',')
  const lastDot = cleaned.lastIndexOf('.')
  let normalised = cleaned
  if (lastComma >= 0 && lastDot >= 0) {
    normalised = lastComma > lastDot ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned.replace(/,/g, '')
  } else if (lastComma >= 0) {
    const trailing = cleaned.length - lastComma - 1
    normalised = trailing === 1 || trailing === 2 ? cleaned.replace(',', '.') : cleaned.replace(/,/g, '')
  }
  const suffix = (match[2] ?? '').toUpperCase()
  const scale = suffix === 'K' ? 1e3 : suffix === 'M' ? 1e6 : suffix === 'B' ? 1e9 : suffix === 'T' ? 1e12 : 1
  const value = Number.parseFloat(normalised) * scale
  return Number.isFinite(value) ? value + 0 : null
}

/**
 * A slash-delimited pair of counts, the way the trades cell prints it ("37/99").
 *
 * The value parser refuses a ratio on purpose: it is two counts, not one number, and the total
 * trades is the count on the right of the slash.
 */
export function parseRatio(text: string): { left: string; right: string } | null {
  const compact = text.replace(/\s/g, '').replace(/[\u2212\u2013\u2014\uFF0D]/g, '-')
  const match = /^(\d[\d.,]*)\/(\d[\d.,]*)$/.exec(compact)
  return match ? { left: match[1], right: match[2] } : null
}

/** What a report figure is, as the report shapes it. */
export type FigureKind = 'ratio' | 'percent' | 'count' | 'decimal' | 'other'

export function figureKind(text: string): FigureKind {
  const clean = String(text).trim()
  if (parseRatio(clean)) return 'ratio'
  if (parseMetricValue(clean) === null) return 'other'
  if (clean.includes('%')) return 'percent'
  return /[.,]/.test(clean) ? 'decimal' : 'count'
}

/** A unit beside a figure — a currency code, a symbol, a multiplier. Never part of a label. */
const UNIT_TOKEN = /^(?:[A-Z]{2,5}|[%$€£¥₹]|[×x]|[KMB]|bn|tn|pts?)$/

/** A word of a label: not a unit and not a figure. */
export function isLabelWord(token: string): boolean {
  return Boolean(token) && !UNIT_TOKEN.test(token) && !/\d/.test(token)
}

/** The words of a label, lowercased, with units and figures dropped. */
export function labelWords(label: string): string {
  return String(label).split(/\s+/).filter(isLabelWord).join(' ').toLowerCase()
}
