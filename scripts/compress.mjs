// Compresses the exported scripts once, as small as Brotli can make them. That
// takes seconds, so the server cannot do it for each visitor and sends these.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync } from 'node:zlib'

const scripts = fileURLToPath(new URL('../dist/_expo/static/', import.meta.url))
let before = 0
let after = 0
for (const name of readdirSync(scripts, { recursive: true })) {
  if (!/\.(js|css)$/.test(name)) continue
  const file = join(scripts, name)
  const source = readFileSync(file)
  const packed = brotliCompressSync(source)
  writeFileSync(file + '.br', packed)
  before += source.length
  after += packed.length
}
if (!before) throw new Error('No exported scripts to compress. Run the web export first.')
console.log(`Compressed scripts from ${before} to ${after} bytes.`)
