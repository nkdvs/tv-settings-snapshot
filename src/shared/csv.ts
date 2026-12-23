import { parseCsvRows, type CsvCell } from './csv-rows'
import { UserFixableError } from '../content/log'
import type { Setting, SnapshotValue } from './types'

const NAME_COLUMN = 'name'
const VALUE_COLUMN = 'value'
/** Written by older tools. Skipped on read, never required. */
const LEGACY_NAME_ROW = '__indicatorName'

/**
 * Serialises settings as the two-column snapshot layout: a header, then one row per input in dialog
 * order. Text is quoted while numbers and booleans are bare.
 */
export function toCsv(settings: Setting[]): string {
  const lines = ['Name,Value']
  for (const { label, value } of settings) {
    lines.push(`${JSON.stringify(label)},${typeof value === 'string' ? JSON.stringify(value) : String(value)}`)
  }
  return `${lines.join('\n')}\n`
}

/** Reads a snapshot file, rejecting anything that is not one. */
export function parseCsv(text: string): Setting[] {
  const rows = parseCsvRows(text)
  if (!rows.length) throw new UserFixableError('That file has no settings rows.')
  const header = rows[0].map(cell => cell.text.toLowerCase())
  const nameIndex = header.indexOf(NAME_COLUMN)
  const valueIndex = header.indexOf(VALUE_COLUMN)
  if (nameIndex === -1 || valueIndex === -1) {
    throw new UserFixableError('That file needs "Name" and "Value" columns.')
  }
  const settings: Setting[] = []
  for (const row of rows.slice(1)) {
    const label = row[nameIndex]?.text ?? ''
    if (!label || label === LEGACY_NAME_ROW) continue
    settings.push({ label, value: valueOf(row[valueIndex]) })
  }
  if (!settings.length) throw new UserFixableError('That file has no settings rows.')
  return settings
}

/** A quoted cell stays text; a bare one becomes a boolean or a number, the way the writer emitted it. */
function valueOf(cell: CsvCell | undefined): SnapshotValue {
  if (!cell) return ''
  return cell.quoted ? cell.text : coerce(cell.text)
}

/** A filename safe on every platform, derived from whatever the file is about. */
export function snapshotFileName(name: string): string {
  return `${fileBaseName(name, 'settings')}.csv`
}

/** A name with the characters no filesystem accepts replaced. */
export function fileBaseName(name: string, fallback: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '-').trim() || fallback
}

/** Downloads text as a file. Used for CSV snapshots and preset packs. */
export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Opens the file picker; resolves with the file text, or null when cancelled. */
export function pickTextFile(accept = '.csv,text/csv'): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    let settled = false
    const finish = (settle: () => void): void => {
      if (settled) return
      settled = true
      input.remove()
      settle()
    }
    input.addEventListener('cancel', () => finish(() => resolve(null)))
    input.addEventListener('change', () => {
      const file = input.files?.[0]
      if (!file) {
        finish(() => resolve(null))
        return
      }
      file.text().then(
        text => finish(() => resolve(text)),
        err => finish(() => reject(err instanceof Error ? err : new Error(String(err)))),
      )
    })
    document.body.appendChild(input)
    input.click()
  })
}

function coerce(text: string): SnapshotValue {
  if (text === '') return ''
  if (/^(true|false)$/i.test(text)) return text.toLowerCase() === 'true'
  if (/^[+-]?\d+$/.test(text)) return Number.parseInt(text, 10)
  if (/^[+-]?\d*\.\d*$/.test(text)) return Number.parseFloat(text)
  return text.replaceAll('\\"', '"')
}
