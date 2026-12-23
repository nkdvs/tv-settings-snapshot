// Behavioural test for the customer CTA rules: what each button seeds, what the mail form refuses
// (including honeypot, dwell, cooldown and length caps) and how a draft becomes a mailto link.
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const workspace = await mkdtemp(path.join(tmpdir(), 'nkdvs-cta-'))

try {
  const outfile = path.join(workspace, 'cta.mjs')
  await build({ entryPoints: [path.join(root, 'src/snapshot/cta.ts')], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'warning' })
  const cta = await import(pathToFileURL(outfile).href)

  assert.equal(cta.CTA_INBOX, 'nksoft.inc@gmail.com')
  assert.equal(cta.CTA_TELEGRAM_URL, 'https://t.me/nkdvs')
  assert.equal(cta.CTA_GITHUB_URL, 'https://github.com/nkdvs')
  assert.equal(cta.CTA_STAMP_KEY, 'nkdvs:cta:sent')

  // A CTA click only seeds the message box; each intent gets its own draft.
  const draftFor = intent => cta.CTA_STARTERS[intent]
  assert.match(draftFor('customize'), /customize/i)
  assert.match(draftFor('request'), /request a new tool/i)
  assert.match(draftFor('feedback'), /feedback/i)
  assert.equal(new Set(['customize', 'request', 'feedback'].map(draftFor)).size, 3, 'every button writes a distinct starter')
  for (const intent of ['customize', 'request', 'feedback']) {
    assert.ok(draftFor(intent).startsWith('Hi nkdvs,'), `${intent} greets the team`)
    assert.ok(draftFor(intent).length >= cta.CTA_MIN_MESSAGE && draftFor(intent).length <= cta.CTA_LIMITS.message)
  }

  const ready = { email: 'trader@example.com', subject: 'Customize request', message: 'Please make the header gold and the tags compact.' }
  const timing = { intent: 'customize', trap: '', openedAt: 1000, lastSentAt: 0, now: 120_000 }
  assert.equal(cta.ctaRefusal(ready, timing), null, 'a complete draft is ready to send')
  assert.equal(cta.ctaRefusal(ready, { ...timing, intent: null }), 'intent')
  assert.equal(cta.ctaRefusal(ready, { ...timing, trap: 'https://spam.example' }), 'trap', 'a filled honeypot is refused first')
  for (const email of ['', 'trader', 'a@b', 'a@b.c', 'a b@example.com', `${'a'.repeat(120)}@example.com`]) {
    assert.equal(cta.ctaRefusal({ ...ready, email }, timing), 'email', `"${email}" is not a usable reply address`)
  }
  assert.equal(cta.ctaRefusal({ ...ready, subject: '   ' }, timing), 'subject-empty')
  assert.equal(cta.ctaRefusal({ ...ready, subject: 'x'.repeat(cta.CTA_LIMITS.subject + 1) }, timing), 'subject-long')
  assert.equal(cta.ctaRefusal({ ...ready, message: 'too short' }, timing), 'message-short')
  assert.equal(cta.ctaRefusal({ ...ready, message: 'x'.repeat(cta.CTA_LIMITS.message + 1) }, timing), 'message-long')

  // Dwell and cooldown boundaries.
  assert.equal(cta.ctaRefusal(ready, { ...timing, openedAt: timing.now - 500 }), 'too-fast')
  assert.equal(cta.ctaRefusal(ready, { ...timing, openedAt: timing.now - cta.CTA_MIN_FILL_MS }), null)
  assert.equal(cta.ctaRefusal(ready, { ...timing, lastSentAt: timing.now - 30_000 }), 'cooldown')
  assert.equal(cta.ctaRefusal(ready, { ...timing, lastSentAt: timing.now - cta.CTA_COOLDOWN_MS }), null)

  // Every refusal a person can see has wording; the honeypot's refusal stays silent.
  for (const key of Object.keys(cta.CTA_REFUSAL_TEXT)) {
    if (key === 'trap') assert.equal(cta.CTA_REFUSAL_TEXT[key], '')
    else assert.ok(cta.CTA_REFUSAL_TEXT[key].length > 0, `refusal ${key} has no wording`)
  }

  const mailto = cta.buildCtaMailto({ email: 'trader@example.com', subject: 'Customize\nnow', message: 'Hello\nthere' })
  assert.ok(mailto.startsWith('mailto:nksoft.inc@gmail.com?subject='))
  const [subjectPart, bodyPart] = mailto.split('&body=')
  assert.equal(decodeURIComponent(subjectPart.replace('mailto:nksoft.inc@gmail.com?subject=', '')), 'Customize now', 'a newline in the subject is flattened')
  const body = decodeURIComponent(bodyPart)
  assert.ok(body.startsWith('Hello\nthere'), 'the message is the body')
  assert.ok(body.endsWith('Reply to: trader@example.com'), 'the reply address travels with the draft')

  // Clipboard fallback carries the recipient, flattened subject, message and reply address.
  const clipboard = cta.buildCtaClipboard({ email: 'trader@example.com', subject: ' Customize\nnow ', message: 'Hello\nthere' })
  assert.ok(clipboard.startsWith('To: nksoft.inc@gmail.com\nSubject: Customize now\n\nHello\nthere'), 'clipboard text names recipient, subject and body')
  assert.ok(clipboard.endsWith('Reply to: trader@example.com'), 'clipboard text keeps the reply address')
  assert.equal(cta.buildCtaClipboard({ email: '', subject: 'Hi', message: 'Hello' }), 'To: nksoft.inc@gmail.com\nSubject: Hi\n\nHello', 'an empty reply address adds no Reply to line')

  console.log('CTA rules: three starters, honeypot/dwell/cooldown/length refusals, mailto draft and clipboard fallback all hold')
} finally {
  await rm(workspace, { recursive: true, force: true })
}
