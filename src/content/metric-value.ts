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
  if (!/^[+-]?\d+(?:[.,]\d+)*%?$/.test(compact)) return null
  const cleaned = compact.replace('%', '')
  const lastComma = cleaned.lastIndexOf(',')
  const lastDot = cleaned.lastIndexOf('.')
  let normalised = cleaned
  if (lastComma >= 0 && lastDot >= 0) {
    normalised = lastComma > lastDot ? cleaned.replace(/\./g, '').replace(',', '.') : cleaned.replace(/,/g, '')
  } else if (lastComma >= 0) {
    const trailing = cleaned.length - lastComma - 1
    normalised = trailing === 1 || trailing === 2 ? cleaned.replace(',', '.') : cleaned.replace(/,/g, '')
  }
  const value = Number.parseFloat(normalised)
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
