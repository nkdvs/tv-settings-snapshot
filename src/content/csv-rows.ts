/**
 * The CSV quoting rules shared by every file this extension reads or writes.
 * A cell keeps its raw text and whether it was quoted; converting it belongs to the caller.
 */
export interface CsvCell {
  /** The cell's text, with escaped quotes unescaped and surrounding space trimmed. */
  text: string
  /** True when the cell arrived wrapped in quotes, which marks it as text rather than a literal. */
  quoted: boolean
}

/** Splits CSV text into rows of cells. Blank lines are dropped. */
export function parseCsvRows(text: string): CsvCell[][] {
  return text.split(/\r\n|\r|\n/).filter(line => line.length > 0).map(parseCsvLine)
}

/** Splits one CSV line into cells, keeping quoted fields whole even when they contain a comma. */
export function parseCsvLine(line: string): CsvCell[] {
  const cells: CsvCell[] = []
  let index = 0
  for (;;) {
    while (index < line.length && (line[index] === ' ' || line[index] === '\t')) index++
    if (line[index] === '"') {
      index++
      let text = ''
      while (index < line.length) {
        const char = line[index]
        if (char === '\\' && line[index + 1] === '"') {
          text += '"'
          index += 2
          continue
        }
        if (char === '"') {
          index++
          break
        }
        text += char
        index++
      }
      while (index < line.length && line[index] !== ',') index++
      cells.push({ text, quoted: true })
    } else {
      const start = index
      while (index < line.length && line[index] !== ',') index++
      cells.push({ text: line.slice(start, index).trim(), quoted: false })
    }
    if (line[index] === ',') {
      index++
      continue
    }
    break
  }
  return cells
}
