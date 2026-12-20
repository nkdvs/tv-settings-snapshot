/**
 * TradingView DOM anchors.
 *
 * These are facts about the page's `data-name` attributes and hashed class prefixes, not markup
 * from another project. A TradingView build can rename any of them, so this file is the one place
 * to edit when an anchor stops matching.
 */
import { $$, readText } from './dom'

export const SEL = {
  /** Host element of every TradingView modal, the settings window included. */
  dialogRoot: '#overlap-manager-root',
  /** The settings window itself. */
  dialog: 'div[data-name="indicator-properties-dialog"]',
  /** Dialog title, which is the script's own name. */
  title: '#overlap-manager-root div[data-name="indicator-properties-dialog"] [class^="container"] div[class^="title"]',
  /** The "Inputs" tab button inside the window. */
  inputsTab: '#overlap-manager-root div[data-name="indicator-properties-dialog"] [class^="tab"] button#inputs',
  /** The "Inputs" tab while it is the active one. */
  inputsTabActive: '#overlap-manager-root div[data-name="indicator-properties-dialog"] [class^="tab"] button#inputs[class*="selected"]',
  /** One row of the Inputs tab; the class prefix tells which kind of row it is. */
  cell: 'div[data-name="indicator-properties-dialog"] div[class^="content-"] div[class^="cell-"]',
  /** Options rendered while a dropdown is open. */
  listOption: 'div[role="listbox"] [role="option"]',
  /** A date or time input, told apart from a number by this wrapper. */
  dateTimeInput: '[data-qa-id="date-picker-wrapper"]',
  /** A colour swatch. Addressable by neither the reader nor the writer. */
  colorPicker: 'button[data-name="color-select"]',
  /** The footer band of the settings window, where Defaults, Cancel and Ok live. */
  dialogFooter: 'div[data-name="indicator-properties-dialog"] div[class^="footer-"]',
  /** The Defaults button in that footer; the dialog-shortcut host is inserted right beside it. */
  dialogPropertyActions: 'button#property-actions',
  /** The Strategy Tester's bottom panel. Everything the report reader looks for is inside it. */
  reportPanel: '#bottom-area .bottom-widgetbar-content.backtesting',
  /** One control opens and closes the Strategy Tester, so only its state may decide a click. */
  testerToggle: '[data-qa-id="backtesting"]',
  /** TradingView hides the tester's panel with this class rather than unmounting it. */
  hiddenClass: 'js-hidden',
  /** The key-stats strip, the published hook the report reader trusts. */
  testerKeyFacts: '[data-qa-id="strategy-key-facts"]',
} as const

/** The strips a tester figure can be read from. */
export const METRIC_SCOPES = ['strategy-key-facts', 'strategy-report-summary'] as const

/** The same list as one selector. */
export const METRIC_SCOPE_SELECTOR = METRIC_SCOPES.map(qa => `[data-qa-id="${qa}"]`).join(', ')

/** Class prefixes inside a metric cell. Used only as a hint; the reader parses the figure text. */
export const METRIC = {
  value: 'value-',
  change: 'change-',
} as const

/** A selectable number in a metric cell: the value, or a second figure beside it. */
export const METRIC_NUMBER = `span[class^="${METRIC.value}"], span[class^="${METRIC.change}"]`

/** The same numbers, each alternative scoped to its cell so the list cannot match elsewhere. */
export const METRIC_NUMBER_IN_CELL = `${SEL.testerKeyFacts} span[class^="${METRIC.value}"], ${SEL.testerKeyFacts} span[class^="${METRIC.change}"]`

/** Row class markers inside the Inputs tab. */
export const CELL = {
  /** A centring marker that date rows carry alongside `first-`. */
  span: 'topCenter-',
  /** Label row: the input or dropdown follows in the next cell. */
  label: 'first-',
  /** Boolean row: the checkbox lives in this cell. */
  checkbox: 'fill-',
  /** Section heading between rows. */
  heading: 'titleWrap-',
} as const

/** A settings row we can both read and write. */
export type SettingsRow =
  | { kind: 'value'; label: string; cell: HTMLElement }
  | { kind: 'checkbox'; label: string; cell: HTMLElement; checkbox: HTMLInputElement }

/**
 * Walks the Inputs tab and returns every addressable row, in document order.
 * Reading and writing share this traversal so a repeated title cannot be read from one row and
 * written into another.
 */
export function collectRows(): SettingsRow[] {
  const rows: SettingsRow[] = []
  const cells = $$(SEL.cell)
  for (let i = 0; i < cells.length; i++) {
    const className = cells[i].getAttribute('class') ?? ''
    const isLabel = className.includes(CELL.label)
    if (className.includes(CELL.span) && !isLabel) {
      // Tested after `first-`: a date row carries both prefixes and its value is in the next cell.
      i++
      continue
    }
    if (isLabel) {
      const label = readText(cells[i])
      const valueCell = cells[++i]
      if (label && valueCell && isSettable(valueCell)) rows.push({ kind: 'value', label, cell: valueCell })
      continue
    }
    if (className.includes(CELL.checkbox)) {
      const label = readText(cells[i])
      const checkbox = cells[i].querySelector<HTMLInputElement>('input[type="checkbox"]')
      if (label && checkbox) rows.push({ kind: 'checkbox', label, cell: cells[i], checkbox })
    }
  }
  return rows
}

/**
 * Only rows holding something we can set are addressable: a text or date input, or a dropdown.
 * A colour swatch is a button with no role and no readable value, so it is excluded here and
 * reported as skipped rather than snapshotted.
 */
function isSettable(valueCell: HTMLElement): boolean {
  return !!(valueCell.querySelector('input') || valueCell.querySelector('button[role="combobox"]'))
}
