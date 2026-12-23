// Builds the NK - Settings Snapshot for TradingView side-panel extension into extension/.
// One entry point per bundle: the chart content script, the service worker and the side panel.
// Pass --preview (npm run build:verify) to enable the preview harness in the panel bundle.
import { build, context } from 'esbuild'
import { cp, mkdir, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'extension')
const brandDir = path.join(root, 'public/brand')
const iconSizes = [16, 32, 48, 128]
// 256 px keeps the 55 px header mark razor sharp on Retina displays.
const brandLogoSize = 256
const watching = process.argv.includes('--watch')
const preview = process.argv.includes('--preview')

// A pixel this dark, connected to the border, is part of the exterior box rather than the mark.
const BLACK_KEY = 28
// Pixels just above the key are feathered once so the metallic edge carries no dark halo.
const FEATHER_KEY = 60
const ICON_TILE = '#0F1115'

// The header mark lives in public/brand/NK-Logo-Web.*. Toolbar icons use the dedicated rounded
// public/brand/app-icon.png when present, falling back to the header mark on a dark tile.
const logoCandidates = ['NK-Logo-Web.png', 'NK-Logo-Web.jpg', 'NK-Logo-Web.webp']

function findLogo() {
  for (const name of logoCandidates) {
    const file = path.join(brandDir, name)
    if (existsSync(file)) return file
  }
  throw new Error(`No brand logo in ${brandDir}. Expected one of: ${logoCandidates.join(', ')}`)
}

/** True when the image already carries real transparency at its corners. */
function cornersTransparent(data, width, height) {
  const corners = [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]]
  return corners.some(([x, y]) => data[(y * width + x) * 4 + 3] < 250)
}

/**
 * Converts the exterior black box of an opaque badge into real alpha.
 *
 * The fill is seeded from the outer edge only, so it clears the box around the mark and never
 * touches dark shading enclosed inside the N or K. One feather pass softens the pixels that sit
 * against the cleared background.
 */
function stripExteriorBlack(data, width, height) {
  const total = width * height
  const cleared = new Uint8Array(total)
  const queue = new Int32Array(total)
  let head = 0
  let tail = 0
  const maxRgb = index => Math.max(data[index * 4], data[index * 4 + 1], data[index * 4 + 2])
  const seed = index => {
    if (cleared[index] || maxRgb(index) > BLACK_KEY) return
    cleared[index] = 1
    queue[tail++] = index
  }
  for (let x = 0; x < width; x++) {
    seed(x)
    seed((height - 1) * width + x)
  }
  for (let y = 0; y < height; y++) {
    seed(y * width)
    seed(y * width + width - 1)
  }
  while (head < tail) {
    const index = queue[head++]
    const x = index % width
    const y = (index - x) / width
    if (x > 0) seed(index - 1)
    if (x < width - 1) seed(index + 1)
    if (y > 0) seed(index - width)
    if (y < height - 1) seed(index + width)
  }
  let removed = 0
  for (let index = 0; index < total; index++) {
    if (!cleared[index]) continue
    data[index * 4 + 3] = 0
    removed += 1
    const x = index % width
    const y = (index - x) / width
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
      const neighbour = ny * width + nx
      if (cleared[neighbour]) continue
      const brightness = maxRgb(neighbour)
      if (brightness > FEATHER_KEY) continue
      const alpha = Math.max(0, Math.min(255, Math.round(((brightness - 24) / 36) * 255)))
      const offset = neighbour * 4 + 3
      if (alpha < data[offset]) data[offset] = alpha
    }
  }
  return removed
}

/** A dark rounded tile so the mark stays visible on a light toolbar as well as a dark one. */
function iconTile(size) {
  const radius = Math.round(size * 0.22)
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="${ICON_TILE}"/></svg>`,
  )
}

async function loadSharp() {
  let sharp = null
  try {
    sharp = (await import('sharp')).default
  } catch {
    sharp = null
  }
  if (!sharp) throw new Error('sharp is required to render extension/brand/nk-logo.png and the toolbar icons. Run npm install.')
  return sharp
}

/** Generates the transparent 256 px header mark from the plain NK logo. */
async function renderHeaderLogo(logoFile) {
  const sharp = await loadSharp()
  const background = { r: 0, g: 0, b: 0, alpha: 0 }
  await mkdir(path.join(outDir, 'brand'), { recursive: true })

  const { data, info } = await sharp(logoFile)
    .resize(brandLogoSize, brandLogoSize, { fit: 'contain', background })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const extracted = !cornersTransparent(data, info.width, info.height) && stripExteriorBlack(data, info.width, info.height) > 0
  const markPng = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer()
  await writeFile(path.join(outDir, 'brand', 'nk-logo.png'), markPng)
  return { file: logoFile, extracted, markPng }
}

/**
 * Generates the toolbar icons. The rounded glossy app-icon.png already has its own obsidian frame
 * and gold border, so it is trimmed of any empty outer transparent margin and resized straight to
 * each size with a transparent background — never wrapped in a second tile or alpha-stripped.
 * Without app-icon.png, the header mark falls back to the old 80% mark on a dark rounded tile.
 */
async function renderToolbarIcons(markPng) {
  const sharp = await loadSharp()
  const background = { r: 0, g: 0, b: 0, alpha: 0 }
  await mkdir(path.join(outDir, 'icons'), { recursive: true })
  const appIcon = path.join(brandDir, 'app-icon.png')

  if (existsSync(appIcon)) {
    const trimmed = await sharp(appIcon).trim({ threshold: 1 }).png().toBuffer()
    for (const size of iconSizes) {
      await sharp(trimmed)
        .resize(size, size, { fit: 'contain', background })
        .png()
        .toFile(path.join(outDir, 'icons', `icon${size}.png`))
    }
    return { source: appIcon, fromAppIcon: true }
  }

  for (const size of iconSizes) {
    const inner = Math.round(size * 0.8)
    const mark = await sharp(markPng).resize(inner, inner, { fit: 'contain', background }).png().toBuffer()
    await sharp(iconTile(size))
      .composite([{ input: mark, gravity: 'center' }])
      .png()
      .toFile(path.join(outDir, 'icons', `icon${size}.png`))
  }
  return { source: null, fromAppIcon: false }
}

async function copyStatic() {
  await mkdir(path.join(outDir, 'sidepanel'), { recursive: true })
  await mkdir(path.join(outDir, 'brand'), { recursive: true })
  await cp(path.join(root, 'src/manifest.json'), path.join(outDir, 'manifest.json'))
  await cp(path.join(root, 'src/sidepanel/sidepanel.html'), path.join(outDir, 'sidepanel/sidepanel.html'))
  await cp(path.join(root, 'src/sidepanel/sidepanel.css'), path.join(outDir, 'sidepanel/sidepanel.css'))
  const headerArt = path.join(brandDir, 'header-bg-glow.webp')
  if (!existsSync(headerArt)) throw new Error(`No header art in ${brandDir}. Expected header-bg-glow.webp.`)
  await cp(headerArt, path.join(outDir, 'brand/header-bg-glow.webp'))
  console.log(`Header art: public/brand/header-bg-glow.webp -> extension/brand/header-bg-glow.webp`)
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
  // define + syntax minification lets esbuild fold `__NKDVS_PREVIEW__` and drop the preview harness.
  define: { __NKDVS_PREVIEW__: preview ? 'true' : 'false' },
  minifySyntax: true,
  logLevel: 'info',
}

await rm(outDir, { recursive: true, force: true })
await copyStatic()
const brand = await renderHeaderLogo(findLogo())
console.log(`Brand source: ${path.relative(root, brand.file)}`)
console.log(`Brand mark: extension/brand/nk-logo.png (${brandLogoSize}x${brandLogoSize}, ${brand.extracted ? 'exterior black box cleared to alpha' : 'source alpha kept'})`)
const icons = await renderToolbarIcons(brand.markPng)
console.log(`Toolbar icons: ${iconSizes.map(size => `extension/icons/icon${size}.png`).join(', ')}`)
console.log(
  icons.fromAppIcon
    ? `Toolbar icons source: ${path.relative(root, icons.source)} (trimmed transparent margin, resized straight with transparent background)`
    : `Toolbar icons source: ${path.basename(brand.file)} (no public/brand/app-icon.png; mark on a ${ICON_TILE} rounded tile)`,
)

if (watching) {
  const ctx = await context(buildOptions)
  await ctx.watch()
  console.log(
    preview
      ? 'Watching src/ with the preview harness enabled for tests/harness/. Do not package this build.'
      : 'Watching src/. Reload the extension and the chart page after a rebuild.',
  )
} else {
  await build(buildOptions)
  console.log(
    preview
      ? 'Built extension/ with the preview harness for tests/harness/ (not for release or packaging).'
      : 'Built extension/. Load that folder in Chrome via Load unpacked.',
  )
}
