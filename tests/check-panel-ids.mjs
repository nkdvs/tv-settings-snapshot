// A surface whose script and markup disagree about ids throws while loading, and every control in it
// goes dead. This checks both directions and refuses duplicate ids.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const script = readFileSync(path.join(root, 'src/sidepanel/sidepanel.ts'), 'utf8')
const markup = readFileSync(path.join(root, 'src/sidepanel/sidepanel.html'), 'utf8')

function requiredIds(source) {
  const ids = new Set()
  for (const match of source.matchAll(/(?:byId(?:<[^>]*>)?|getElementById)\(\s*'([^']+)'\s*\)/g)) ids.add(match[1])
  return [...ids]
}

function declaredIds(html) {
  // Inline SVG paint ids (gradients, filters) are referenced inside the svg itself, not by the panel.
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
  return [...body.matchAll(/\bid="([^"]+)"/g)].map(match => match[1])
}

const required = requiredIds(script)
const declared = declaredIds(markup)
assert.ok(required.length > 20, 'the panel script asks for too few ids for this check to mean anything')

const missing = required.filter(id => !declared.includes(id))
assert.deepEqual(missing, [], `the script asks for ids the markup does not have, so the panel would throw while loading:\n  ${missing.join('\n  ')}`)

const duplicates = declared.filter((id, index) => declared.indexOf(id) !== index)
assert.deepEqual([...new Set(duplicates)], [], `the markup declares the same id twice, and getElementById returns the first match:\n  ${[...new Set(duplicates)].join('\n  ')}`)

const unused = [...new Set(declared)].filter(id => !required.includes(id))
assert.deepEqual(unused, [], `the markup declares ids nothing reads, which is how a live-looking but dead control survives:\n  ${unused.join('\n  ')}`)

// Every row action the panel renders must have a branch that handles it.
const declaredActions = [...new Set([...script.matchAll(/data-act="([a-z-]+)"/g)].map(match => match[1]))]
const handledActions = new Set([...script.matchAll(/act === '([a-z-]+)'/g)].map(match => match[1]))
assert.ok(declaredActions.length > 5, 'the panel declares too few row actions for this check to mean anything')
const deadActions = declaredActions.filter(action => !handledActions.has(action))
assert.deepEqual(deadActions, [], `the panel renders row actions nothing handles, so those buttons are dead:\n  ${deadActions.join('\n  ')}`)

console.log(`Panel ids: ${required.length} required, ${declared.length} declared, no duplicates and nothing unused; ${declaredActions.length} row actions all handled`)
