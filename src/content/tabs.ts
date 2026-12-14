import { $, waitForSelector } from './dom'
import { SEL } from './selectors'

/** Name of the script whose settings window is open. */
export function getDialogTitle(): string | null {
  const title = $(SEL.title)
  const text = title?.innerText
  return text ? text : null
}

/** True while the settings window is on screen. */
export function isDialogOpen(): boolean {
  return !!$(SEL.dialog)
}

/** Makes the Inputs tab the active one. False when the window has no Inputs tab. */
export async function ensureInputsTab(): Promise<boolean> {
  if ($(SEL.inputsTabActive)) return true
  const tab = $(SEL.inputsTab)
  if (!tab) return false
  tab.click()
  return !!(await waitForSelector(SEL.inputsTabActive, 2000))
}
