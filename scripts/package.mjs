// Packages the built extension/ folder as a Chrome Web Store / GitHub Release zip.
// Zero dependencies and cross-platform: uses `zip` on Unix/macOS and PowerShell Compress-Archive
// on Windows. Refuses to package a verify/preview build or an unbuilt tree.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { mkdir, rm } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'extension')
const manifestPath = path.join(outDir, 'manifest.json')
const panelPath = path.join(outDir, 'sidepanel', 'sidepanel.js')

function fail(message) {
  console.error(`package: ${message}`)
  process.exit(1)
}

if (!existsSync(manifestPath)) fail('extension/manifest.json is missing. Run `npm run build` first.')
if (!existsSync(panelPath)) fail('extension/sidepanel/sidepanel.js is missing. Run `npm run build` first.')

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const version = manifest.version
if (!version) fail('extension/manifest.json has no version.')

const panel = readFileSync(panelPath, 'utf8')
if (panel.includes('__nkdvsPreview')) {
  fail(
    'extension/ was built with the verify/preview harness (`npm run build:verify`). ' +
      'Run `npm run build` to produce the production bundle, then package again.',
  )
}

const distDir = path.join(root, 'dist')
const zipName = `nkdvs-tv-settings-snapshot-v${version}.zip`
const zipPath = path.join(distDir, zipName)
await mkdir(distDir, { recursive: true })
await rm(zipPath, { force: true })

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options })
  if (result.error) {
    if (result.error.code === 'ENOENT') return 'missing'
    throw result.error
  }
  if (result.status !== 0) return 'failed'
  return 'ok'
}

let status = 'missing'
if (process.platform === 'win32') {
  const quote = value => `'${value.replace(/'/g, "''")}'`
  const script = `Compress-Archive -Path ${quote(path.join(outDir, '*'))} -DestinationPath ${quote(zipPath)} -Force`
  const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script]
  for (const shell of ['powershell.exe', 'pwsh.exe']) {
    status = run(shell, args)
    if (status !== 'missing') break
  }
  if (status === 'missing') {
    fail('PowerShell (powershell.exe or pwsh.exe) was not found, so Compress-Archive is unavailable.')
  }
  if (status !== 'ok') fail('PowerShell Compress-Archive failed to create the zip.')
} else {
  status = run('zip', ['-r', '-q', zipPath, '.'], { cwd: outDir })
  if (status === 'missing') {
    fail('`zip` was not found on PATH. Install zip (for example `apt-get install zip`) and run again.')
  }
  if (status !== 'ok') fail('`zip` failed to create the archive.')
}

if (!existsSync(zipPath)) fail(`expected archive was not created at ${zipPath}`)
const size = statSync(zipPath).size
console.log(`package: wrote dist/${zipName} (${(size / 1024).toFixed(1)} KB, manifest.json at zip root)`)
