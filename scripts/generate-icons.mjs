// Generates the PWA icons from the real logo (git-ignored brand/) or from the placeholder.
// The output is git-ignored too, so the real brand never reaches the public repo.
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = fileURLToPath(new URL('..', import.meta.url))
const background = '#FFFBF7'
const outDir = `${root}apps/web/public/icons`

const brandLogo = ['svg', 'png'].map((ext) => `${root}brand/logo.${ext}`).find(existsSync)
const source = brandLogo ?? `${root}docs/assets/placeholder-logo.svg`
// Maskable icons may be cropped to a circle, so the real logo gets a margin. The placeholder has its own.
const scale = brandLogo ? 0.72 : 1

await mkdir(outDir, { recursive: true })
for (const [name, size] of [
  ['apple-touch-icon', 180],
  ['icon-192', 192],
  ['icon-512', 512],
]) {
  const inner = Math.round(size * scale)
  const logo = await sharp(source)
    .resize(inner, inner, { fit: 'contain', background: '#0000' })
    .png()
    .toBuffer()
  await sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: logo }])
    .flatten({ background })
    .png()
    .toFile(`${outDir}/${name}.png`)
}
console.log(`Icons generated from ${brandLogo ? 'brand/' : 'the placeholder'}`)
