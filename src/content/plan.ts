import type { Setting } from './read'

/** Where one snapshot row belongs: the Nth dialog row carrying the same title. */
export interface PlannedRow {
  setting: Setting
  /** 0-based occurrence among the dialog rows sharing this title, or null if none is left. */
  occurrence: number | null
}

/**
 * Maps each snapshot row onto the dialog row it belongs to.
 *
 * Titles are not unique, so a title is matched by occurrence: the first file row lands on the first
 * dialog row with that title, the second on the second, and so on.
 */
export function planRows(settings: Setting[], dialogTitles: string[]): PlannedRow[] {
  const available = countTitles(dialogTitles)
  const taken = new Map<string, number>()
  return settings.map(setting => {
    const occurrence = taken.get(setting.label) ?? 0
    taken.set(setting.label, occurrence + 1)
    const exists = occurrence < (available.get(setting.label) ?? 0)
    return { setting, occurrence: exists ? occurrence : null }
  })
}

function countTitles(titles: string[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const title of titles) counts.set(title, (counts.get(title) ?? 0) + 1)
  return counts
}
