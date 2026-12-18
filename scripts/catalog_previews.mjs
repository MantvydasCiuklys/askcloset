// Regenerate the shared WebP renditions after changing a sample cutout.
// Requires ImageMagick 7 with WebP support. Keep the originals for detail views.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const sizes = {
  cherry: 600,
  bomber: 360,
  olive: 360,
  boots: 360,
  jeans: 800,
  sneakers: 405,
  glasses: 205,
  blackbag: 370,
  knit: 600,
  pants: 800,
  loafers: 405,
  tote: 370,
  hoops: 205,
  satin: 800,
  heels: 405,
  redbag: 370,
}
mkdirSync('public/catalog', { recursive: true })
for (const [id, size] of Object.entries(sizes)) {
  const section = existsSync(`assets/items/${id}.webp`) ? 'items' : 'shopping'
  execFileSync('magick', [
    `assets/${section}/${id}.webp`,
    '-resize',
    `${size}x${size}>`,
    '-quality',
    '84',
    '-define',
    'webp:method=6',
    '-strip',
    `public/catalog/${id}.webp`,
  ])
}

const mark = JSON.parse(readFileSync('assets/brand/logo.json', 'utf8'))
const { width, height, hanger, lettering, shine } = mark
writeFileSync(
  'public/askcloset.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <title>AskCloset</title>
  <path d="${hanger}" stroke="#7244B3" stroke-width="7.3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <path d="${shine}" fill="#9667DF"/>
  <path d="${lettering}" fill="#281F31"/>
</svg>
`,
)
