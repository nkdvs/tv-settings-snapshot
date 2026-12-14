import { readText } from './dom'
import { collectRows, SEL } from './selectors'

/** A value exactly as the settings window presents it. */
export type SnapshotValue = string | number | boolean

/** One settings row: the title TradingView shows, and the value beside it. */
export interface Setting {
  label: string
  value: SnapshotValue
}

/** How the window presents a setting. */
export type SettingKind = 'number' | 'boolean' | 'choice' | 'date' | 'text'

/** A setting as the open window shows it, with the kind its own control declares. */
export interface LiveSetting extends Setting {
  kind: SettingKind
}

/**
 * Reads the settings currently shown in the open window, in the order they appear.
 * Order and repeated titles are both kept: a title can occur more than once and those rows are
 * separate settings. Read-only by design — nothing here changes a value.
 */
export function readSettings(): LiveSetting[] {
  const settings: LiveSetting[] = []
  for (const row of collectRows()) {
    const described = describeRow(row)
    if (described) settings.push({ label: row.label, ...described })
  }
  return settings
}

/** One row's value and kind, or null when the row holds nothing we can read. */
function describeRow(row: ReturnType<typeof collectRows>[number]): { value: SnapshotValue; kind: SettingKind } | null {
  if (row.kind === 'checkbox') return { value: row.checkbox.checked, kind: 'boolean' }
  return readValueCell(row.cell)
}

/** Value and kind of the cell that follows a label cell: an input, a date box, or a dropdown. */
function readValueCell(valueCell: HTMLElement): { value: SnapshotValue; kind: SettingKind } | null {
  const input = valueCell.querySelector<HTMLInputElement>('input')
  if (input) return { value: parseInputValue(input), kind: inputKind(valueCell, input) }
  const dropdown = valueCell.querySelector<HTMLElement>('button[role="combobox"]')
  if (dropdown) {
    const text = readText(dropdown).trim()
    return text ? { value: text, kind: 'choice' } : null
  }
  return null
}

/** A date box is an ordinary text input, so its picker wrapper is what tells it apart. */
function inputKind(valueCell: HTMLElement, input: HTMLInputElement): SettingKind {
  if (valueCell.querySelector(SEL.dateTimeInput)) return 'date'
  const raw = input.value.trim()
  if (raw === '') return 'text'
  return input.getAttribute('inputmode') === 'numeric' || !Number.isNaN(Number(raw)) ? 'number' : 'text'
}

/** Numbers stay numbers so the CSV needs no quoting for them. */
function parseInputValue(input: HTMLInputElement): SnapshotValue {
  const raw = input.value
  if (raw.trim() === '') return raw
  const isNumeric = input.getAttribute('inputmode') === 'numeric' || !Number.isNaN(Number(raw))
  if (!isNumeric) return raw
  const numeric = Number(raw)
  return Number.isNaN(numeric) ? raw : numeric
}
