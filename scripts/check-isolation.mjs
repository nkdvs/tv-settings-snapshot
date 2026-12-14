// The published extension must carry no legacy brand or legacy product names, no permanent page
// interface, no auto-submit and no polling panel. Asserted on built bytes, not on intent.
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// Split so this guard does not itself put the legacy names into the tree it checks.
const forbidden = ['rei' + 'syn', 'opti' + 'mizer']

function count(text, needle) {
  return text.toLowerCase().split(needle.toLowerCase()).length - 1
}

function textFilesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return textFilesUnder(full)
    return /\.(ts|mjs|js|json|html|css|md|svg|txt)$/.test(entry.name) ? [full] : []
  })
}

async function bundle(entry) {
  const result = await build({
    entryPoints: [path.join(root, entry)],
    bundle: true,
    format: 'iife',
    target: ['chrome110'],
    platform: 'browser',
    write: false,
    logLevel: 'warning',
  })
  return result.outputFiles[0].text
}

const content = await bundle('src/content/index.ts')
const background = await bundle('src/background.ts')
const panel = await bundle('src/sidepanel/sidepanel.ts')
const staticFiles = {
  manifest: readFileSync(path.join(root, 'src/manifest.json'), 'utf8'),
  html: readFileSync(path.join(root, 'src/sidepanel/sidepanel.html'), 'utf8'),
  css: readFileSync(path.join(root, 'src/sidepanel/sidepanel.css'), 'utf8'),
}

const built = [content, background, panel, staticFiles.manifest, staticFiles.html, staticFiles.css].join('\n')
for (const word of forbidden) {
  assert.equal(count(built, word), 0, `the extension carries "${word}", so a legacy name would ship`)
}

// The source tree has to be clean too: a renamed comment or storage key is still the old name.
for (const file of textFilesUnder(path.join(root, 'src'))) {
  const text = readFileSync(file, 'utf8')
  for (const word of forbidden) {
    assert.equal(count(text, word), 0, `${path.relative(root, file)} carries "${word}"`)
  }
}

// The content script draws nothing: the panel owns downloads and the file chooser.
const mounts = ['document.body.appendChild(', 'document.body.append(', 'document.body.prepend(', 'document.head.appendChild(', 'document.head.append(', 'document.documentElement.appendChild(']
const mounted = mounts.reduce((total, call) => total + count(content, call), 0)
assert.equal(mounted, 0, `the content script mounts ${mounted} nodes onto the page, where it should mount none`)
assert.equal(count(content, 'URL.createObjectURL'), 0, 'the content script creates a download URL, so the panel is not the only surface')
assert.equal(count(content, 'createElement("style")') + count(content, "createElement('style')"), 0, 'the content script creates a stylesheet')
assert.equal(count(content, 'injectStyle'), 0, 'the content script injects a stylesheet')
assert.equal(count(content, 'attachShadow'), 0, 'the content script attaches a shadow root')

// A snapshot must never press TradingView's OK button.
for (const marker of ['submit-button', 'dialogSubmit', 'clickSubmit', 'applyAndSubmit']) {
  assert.equal(count(content, marker), 0, `the content script carries "${marker}", so an import could submit the dialog`)
}

// The panel draws and nothing else: no timer loops.
for (const marker of ['setInterval(', 'requestAnimationFrame(']) {
  assert.equal(count(panel, marker), 0, `the side panel carries ${marker}, so it polls instead of reacting`)
}

// The worker has one job, applied on start and on install.
assert.ok(count(background, 'setPanelBehavior(') >= 1, 'the worker never calls setPanelBehavior')
assert.ok(background.includes('onInstalled'), 'the worker does not re-apply the panel behavior after install')

// When a built folder is present, the bytes Chrome would load are checked as well.
const outDir = path.join(root, 'extension')
let scanned = 0
if (existsSync(outDir)) {
  for (const file of textFilesUnder(outDir)) {
    const text = readFileSync(file, 'utf8')
    for (const word of forbidden) assert.equal(count(text, word), 0, `extension/${path.relative(outDir, file)} carries "${word}"`)
    scanned += 1
  }
}

const kb = text => `${Math.round(text.length / 1024)} kb`
console.log(`Isolation: 0 legacy names, ${mounted} transient mounts, no auto-submit, no panel polling; ${scanned} built files scanned (content ${kb(content)}, worker ${kb(background)}, panel ${kb(panel)})`)
