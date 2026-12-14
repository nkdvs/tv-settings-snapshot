// Builds the NK618 Settings Snapshot side-panel extension into extension/.
// One entry point per bundle: the chart content script, the service worker and the side panel.
import { build, context } from 'esbuild'
import { cp, mkdir, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.join(root, 'extension')
const brandDir = path.join(root, 'public/brand')
const iconSizes = [16, 32, 48, 128]
const brandLogoSize = 128
const watching = process.argv.includes('--watch')

// The user drops the real mark into public/brand/ when it is ready. Until then the bundled
// placeholder keeps the header and the toolbar icon crisp.
const logoCandidates = ['NK-Logo-Web.png', 'NK-Logo-Web.jpg', 'NK-Logo-Web.webp', 'nk-placeholder.svg']

function findLogo() {
  for (const name of logoCandidates) {
    const file = path.join(brandDir, name)
    if (existsSync(file)) return file
  }
  throw new Error(`No brand logo in ${brandDir}. Expected one of: ${logoCandidates.join(', ')}`)
}

async function renderBrand(logoFile) {
  let sharp = null
  try {
    sharp = (await import('sharp')).default
  } catch {
    sharp = null
  }
  if (!sharp) throw new Error('sharp is required to render extension/brand/nk-logo.png and the toolbar icons. Run npm install.')
  const background = { r: 0, g: 0, b: 0, alpha: 0 }
  await mkdir(path.join(outDir, 'brand'), { recursive: true })
  await mkdir(path.join(outDir, 'icons'), { recursive: true })
  await sharp(logoFile).resize(brandLogoSize, brandLogoSize, { fit: 'contain', background }).png().toFile(path.join(outDir, 'brand', 'nk-logo.png'))
  for (const size of iconSizes) {
    await sharp(logoFile).resize(size, size, { fit: 'contain', background }).png().toFile(path.join(outDir, 'icons', `icon${size}.png`))
  }
  return logoFile
}

async function copyStatic() {
  await mkdir(path.join(outDir, 'sidepanel'), { recursive: true })
  await cp(path.join(root, 'src/manifest.json'), path.join(outDir, 'manifest.json'))
  await cp(path.join(root, 'src/sidepanel/sidepanel.html'), path.join(outDir, 'sidepanel/sidepanel.html'))
  await cp(path.join(root, 'src/sidepanel/sidepanel.css'), path.join(outDir, 'sidepanel/sidepanel.css'))
}

const buildOptions = {
  entryPoints: [
    { in: path.join(root, 'src/content/index.ts'), out: 'content' },
    { in: path.join(root, 'src/background.ts'), out: 'background' },
    { in: path.join(root, 'src/sidepanel/sidepanel.ts'), out: 'sidepanel/sidepanel' },
  ],
  outdir: outDir,
  bundle: true,
  format: 'iife',
  target: ['chrome110'],
  platform: 'browser',
  logLevel: 'info',
}

await rm(outDir, { recursive: true, force: true })
await copyStatic()
const logo = await renderBrand(findLogo())
console.log(`Brand mark: ${path.relative(root, logo)} -> extension/brand/nk-logo.png`)

if (watching) {
  const ctx = await context(buildOptions)
  await ctx.watch()
  console.log('Watching src/. Reload the extension and the chart page after a rebuild.')
} else {
  await build(buildOptions)
  console.log('Built extension/. Load that folder in Chrome via Load unpacked.')
}
