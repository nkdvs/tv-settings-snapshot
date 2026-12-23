/**
 * Label aliases for the Strategy Tester headline metrics.
 *
 * Shared by the live report cell rules (`content/tester-rules.ts`) and the quick-paste parser
 * (`snapshot/presets.ts`) so both read the same labels. Alias comparison is done against
 * lower-cased, label-word-normalised text by the callers.
 */

/** Total P&L aliases, used for both its amount and its percentage figure. */
export const PNL_ALIASES = ['total p&l', 'total pnl', 'net profit', 'net p&l', 'net pnl'] as const

/** Max drawdown aliases. */
export const MAX_DD_ALIASES = ['max equity drawdown', 'max drawdown'] as const

/** Win-rate aliases read from report cards. */
export const WIN_RATE_ALIASES = ['percent profitable', 'win rate'] as const

/** Profit factor aliases. */
export const PROFIT_FACTOR_ALIASES = ['profit factor'] as const

/** Trades aliases read from pasted report or ledger text. */
export const TRADES_ALIASES = ['total trades', 'total closed trades', 'profitable trades'] as const

/** Wins-rate aliases accepted by the quick-paste parser (the live card also says "Profitable trades"). */
export const PASTE_WIN_RATE_ALIASES = [...WIN_RATE_ALIASES, 'profitable trades'] as const
