import { ensureVisible, isSameValue, pointerClick, readText, selectOptionByText, setInputValue } from './dom'
import { planRows } from './plan'
import type { Setting, SnapshotValue } from '../shared/types'
import { collectRows, SEL, type SettingsRow } from './selectors'

/** How many rows were written, and the titles the window had no row left for. */
export interface WriteResult {
  applied: number
  missing: string[]
}

/**
 * Writes settings into the open window, honouring repeated titles.
 * A file row goes to the Nth window row carrying the same title. The window is left open and
 * unsaved so the user reviews the values and confirms with OK.
 */
export async function writeSettings(settings: Setting[]): Promise<WriteResult> {
  const plan = planRows(settings, collectRows().map(row => row.label))
  const missing: string[] = []
  let applied = 0
  for (const { setting, occurrence } of plan) {
    if (occurrence === null) {
      missing.push(setting.label)
      continue
    }
    // Re-resolved for every value: selecting a dropdown option can re-render the list.
    const row = collectRows().filter(candidate => candidate.label === setting.label)[occurrence]
    if (!row) {
      missing.push(setting.label)
      continue
    }
    if (await applyRow(row, setting.value)) applied += 1
    else missing.push(setting.label)
  }
  return { applied, missing }
}

/** Sets one row: a checkbox, a text or date input, or a dropdown option. */
async function applyRow(row: SettingsRow, value: SnapshotValue): Promise<boolean> {
  ensureVisible(row.cell)
  if (row.kind === 'checkbox') {
    const wanted = Boolean(value)
    if (row.checkbox.checked !== wanted) {
      pointerClick(row.checkbox)
      row.checkbox.checked = wanted
    }
    return true
  }
  const text = String(value)
  const input = row.cell.querySelector<HTMLInputElement>('input')
  if (input) {
    if (!isSameValue(input.value, text)) setInputValue(input, text)
    return true
  }
  const dropdown = row.cell.querySelector<HTMLElement>('button[role="combobox"]')
  if (!dropdown) return false
  if (isSameValue(readText(dropdown), text)) return true
  pointerClick(dropdown)
  return selectOptionByText(SEL.listOption, text)
}
