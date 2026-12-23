// One logger for the content script, the service worker and the panel. Each entry point names itself.
let prefix = '[nkdvs-snapshot]'

export function setLogPrefix(name: string): void {
  prefix = name
}

export const log = {
  debug: (...args: unknown[]): void => console.debug(prefix, ...args),
  info: (...args: unknown[]): void => console.info(prefix, ...args),
  warn: (...args: unknown[]): void => console.warn(prefix, ...args),
  error: (...args: unknown[]): void => console.error(prefix, ...args),
}

export type FixableCode = 'no-dialog' | 'no-inputs' | 'bad-file' | 'title-mismatch' | 'drift'

/** An expected obstacle the user can clear: no settings window, no Inputs tab, a wrong file. */
export class UserFixableError extends Error {
  readonly code?: FixableCode

  constructor(message: string, code?: FixableCode) {
    super(message)
    this.name = this.constructor.name
    this.code = code
  }
}

/** A TradingView anchor we depend on is missing: the page UI most likely changed. */
export class InterfaceDriftError extends Error {
  constructor(message: string) {
    super(message)
    this.name = this.constructor.name
  }
}
