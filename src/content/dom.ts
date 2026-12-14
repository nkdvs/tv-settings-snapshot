import { log } from './log'

export const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

/** Poll interval while waiting for the page to settle. */
const tickMs = 50
/** Ceiling on a dropdown's options becoming readable. */
const OPTION_TIMEOUT_MS = 5000

/** querySelector that reports an invalid selector instead of throwing. */
export function $(selector: string, root: ParentNode = document): HTMLElement | null {
  try {
    return root.querySelector<HTMLElement>(selector)
  } catch (err) {
    log.warn(`Invalid selector "${selector}"`, err)
    return null
  }
}

/** querySelectorAll as an array, with the same tolerance for invalid selectors. */
export function $$(selector: string, root: ParentNode = document): HTMLElement[] {
  try {
    return Array.from(root.querySelectorAll<HTMLElement>(selector))
  } catch (err) {
    log.warn(`Invalid selector "${selector}"`, err)
    return []
  }
}

/**
 * Waits for an element to appear, or with `hidden` for one to disappear.
 * Returns null when that happened, otherwise the element found when the wait ran out.
 */
export async function waitForSelector(
  selector: string,
  timeout = 5000,
  { hidden = false, root = document }: { hidden?: boolean; root?: ParentNode } = {},
): Promise<HTMLElement | null> {
  const started = Date.now()
  for (;;) {
    const element = $(selector, root)
    if (hidden ? !element : !!element) return hidden ? null : element
    if (timeout > 0 && Date.now() - started >= timeout) return element
    await sleep(tickMs)
  }
}

/**
 * Waits until `read` returns the same non-empty text `stable` times running.
 * A signal, not a duration: a page that is still painting answers differently.
 */
export async function waitForValue(
  read: () => string,
  { timeout = 5000, stable = 2 }: { timeout?: number; stable?: number } = {},
): Promise<boolean> {
  const started = Date.now()
  let previous = ''
  let repeats = 0
  for (;;) {
    const key = read()
    if (key && key === previous) repeats += 1
    else repeats = key ? 1 : 0
    previous = key
    if (repeats >= stable) return true
    if (Date.now() - started >= timeout) return false
    await sleep(tickMs)
  }
}

/** Visible text of an element, minus the zero-width spaces TradingView injects. */
export function readText(element: Element | null | undefined): string {
  const text = element instanceof HTMLElement ? element.innerText : element?.textContent ?? ''
  return text.replaceAll('\u200b', '')
}

/** Trimmed, lower-cased, zero-width-free form used for every text comparison. */
export function normalize(value: string): string {
  return value.replaceAll('\u200b', '').trim().toLowerCase()
}

// TradingView inputs are framework-controlled: assigning `.value` is ignored. The native setter
// followed by an input event is what the framework listens for.
const nativeValueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set

export function setInputValue(element: HTMLInputElement, value: string): void {
  if (nativeValueSetter) nativeValueSetter.call(element, value)
  else element.value = value
  element.dispatchEvent(new Event('input', { bubbles: true }))
}

const eventInit: EventInit = { bubbles: true, cancelable: true }
const pointerInit: PointerEventInit = { ...eventInit, isPrimary: true, pointerId: 1 }

/**
 * Full pointer/mouse sequence, dispatched at the element's centre.
 * TradingView's controls read the innermost element under the pointer, so the sequence goes there.
 */
export function pointerClick(element: Element): void {
  const rect = element.getBoundingClientRect()
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  const under = document.elementFromPoint(x, y)
  const target = under && (under === element || element.contains(under)) ? under : element
  const at = { clientX: x, clientY: y, screenX: x, screenY: y }
  const pointer = { ...pointerInit, ...at, pointerType: 'mouse' }
  const mouse = { ...eventInit, ...at }
  target.dispatchEvent(new PointerEvent('pointerover', { ...pointer, buttons: 0 }))
  target.dispatchEvent(new MouseEvent('mouseover', { ...mouse, buttons: 0 }))
  target.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, button: 0, buttons: 1 }))
  target.dispatchEvent(new MouseEvent('mousedown', { ...mouse, button: 0, buttons: 1 }))
  target.dispatchEvent(new PointerEvent('pointerup', { ...pointer, button: 0, buttons: 0 }))
  target.dispatchEvent(new MouseEvent('mouseup', { ...mouse, button: 0, buttons: 0 }))
  target.dispatchEvent(new MouseEvent('click', { ...mouse, button: 0, buttons: 0 }))
}

/** Scrolls a settings row into view so it can be interacted with. */
export function ensureVisible(element: HTMLElement): void {
  try {
    element.scrollIntoView({ block: 'nearest' })
  } catch {
    // Detached between lookup and scroll; the caller's next lookup reports it.
  }
}

/** True when two settings values mean the same thing to TradingView. */
export function isSameValue(current: unknown, wanted: unknown): boolean {
  if (current === null || current === undefined || wanted === null || wanted === undefined) return false
  return normalize(String(current)) === normalize(String(wanted))
}

/** Text of a dropdown option, falling back to its label attributes. */
function optionText(element: HTMLElement): string {
  const text = normalize(element.innerText ?? '')
  if (text) return text
  for (const attribute of ['aria-label', 'data-label', 'data-name']) {
    const value = element.getAttribute(attribute)
    if (value) return normalize(value)
  }
  const dataValue = element.dataset.value ?? element.dataset.label
  return dataValue ? normalize(dataValue) : ''
}

/** Picks the dropdown option whose text matches; a native click is what selects it. */
export async function selectOptionByText(selector: string, wanted: string): Promise<boolean> {
  const target = normalize(wanted)
  if (!target) return false
  const started = Date.now()
  for (;;) {
    for (const option of $$(selector)) {
      const text = optionText(option)
      if (!text || (text !== target && !text.startsWith(target))) continue
      option.click()
      await waitForSelector(selector, 1000, { hidden: true })
      return true
    }
    if (Date.now() - started >= OPTION_TIMEOUT_MS) return false
    await sleep(tickMs)
  }
}
