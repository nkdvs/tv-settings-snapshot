// Rules for the customer CTA card: what each button seeds, what the mail form accepts and how a
// draft becomes a mailto link. Kept DOM-free so the guards can test it directly.

export type CtaIntent = 'customize' | 'request' | 'feedback'

export const CTA_INBOX = 'nksoft.inc@gmail.com'
export const CTA_TELEGRAM_URL = 'https://t.me/nkdvs'
export const CTA_GITHUB_URL = 'https://github.com/nkdvs'
export const CTA_STAMP_KEY = 'nkdvs:cta:sent'
/** At most one message a minute, and only after the form has been open a beat. */
export const CTA_COOLDOWN_MS = 60_000
export const CTA_MIN_FILL_MS = 1200
export const CTA_MIN_MESSAGE = 12
export const CTA_LIMITS = { email: 120, subject: 120, message: 2000 } as const

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** Each CTA button only seeds the message box; the user edits the draft before sending it. */
export const CTA_STARTERS: Record<CtaIntent, string> = {
  customize: 'Hi nkdvs,\n\nI would like to customize this extension.\n\n- What I want adjusted (look, colours, branding, defaults):\n- How my workflow runs:\n\nThanks,\n',
  request: 'Hi nkdvs,\n\nI would like to request a new tool.\n\n- What it should do:\n- Where / what it works with:\n- Must-have features:\n\nThanks,\n',
  feedback: 'Hi nkdvs,\n\nHere is my feedback on Settings Snapshot.\n\n- What works well:\n- What I would change:\n- Anything broken:\n\nThanks,\n',
}

export interface CtaDraft {
  email: string
  subject: string
  message: string
}

export interface CtaTiming {
  intent: CtaIntent | null
  trap: string
  openedAt: number
  lastSentAt: number
  now: number
}

export type CtaRefusal =
  | 'intent'
  | 'trap'
  | 'email'
  | 'subject-empty'
  | 'subject-long'
  | 'message-short'
  | 'message-long'
  | 'too-fast'
  | 'cooldown'

export const CTA_REFUSAL_TEXT: Record<CtaRefusal, string> = {
  intent: 'Pick Customize, Request New or Feedback first.',
  trap: '',
  email: 'Enter a valid email so we can reply.',
  'subject-empty': 'Add a short subject first.',
  'subject-long': `Keep the subject under ${CTA_LIMITS.subject} characters.`,
  'message-short': 'Add a little detail so we can help.',
  'message-long': `Keep the message under ${CTA_LIMITS.message} characters.`,
  'too-fast': 'Take a moment to review the draft before sending.',
  cooldown: 'You just sent a message — give it a minute before sending another.',
}

function tidySubject(value: string): string {
  return String(value).replace(/[\r\n]+/g, ' ').trim()
}

/**
 * Why a draft cannot be sent yet, or null when it is ready. These are the client-side spam
 * controls a static extension can enforce: a honeypot, a short dwell, a cooldown and format caps.
 */
export function ctaRefusal(draft: CtaDraft, timing: CtaTiming): CtaRefusal | null {
  if (timing.intent === null) return 'intent'
  if (timing.trap.trim()) return 'trap'
  const email = draft.email.trim()
  const subject = tidySubject(draft.subject)
  const message = draft.message.trim()
  if (!EMAIL_PATTERN.test(email) || email.length > CTA_LIMITS.email) return 'email'
  if (!subject) return 'subject-empty'
  if (subject.length > CTA_LIMITS.subject) return 'subject-long'
  if (message.length < CTA_MIN_MESSAGE) return 'message-short'
  if (message.length > CTA_LIMITS.message) return 'message-long'
  if (timing.now - timing.openedAt < CTA_MIN_FILL_MS) return 'too-fast'
  if (timing.now - timing.lastSentAt < CTA_COOLDOWN_MS) return 'cooldown'
  return null
}

/** A draft as a mailto link to the inbox, with the reply address kept in the body. */
export function buildCtaMailto(draft: CtaDraft): string {
  const body = `${draft.message.trim()}\n\nReply to: ${draft.email.trim()}`
  const subject = tidySubject(draft.subject)
  return `mailto:${CTA_INBOX}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

/** A draft as plain clipboard text, for users without a configured mail client. */
export function buildCtaClipboard(draft: CtaDraft): string {
  const subject = tidySubject(draft.subject)
  const message = draft.message.trim()
  const reply = draft.email.trim()
  const lines = [`To: ${CTA_INBOX}`, `Subject: ${subject}`, '', message]
  if (reply) lines.push('', `Reply to: ${reply}`)
  return lines.join('\n')
}
