import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { generateIcons, iconNames } from '../scripts/generate-icons.mjs'

const project = (file: string) => fileURLToPath(new URL('../' + file, import.meta.url))

test('collects public icon names before renaming and skips type-only aliases', () => {
  const names = iconNames(
    'Example.tsx',
    `
    import type { LucideIcon as SymbolType } from 'lucide-react-native'
    import {
      Camera as CameraIcon, type LucideIcon as Glyph, Grid2X2,
    } from 'lucide-react-native'
    export { CalendarDays as DateIcon } from 'lucide-react-native'
    export type { LucideProps } from 'lucide-react-native'
    import { X } from 'another-package'
    // import { Ghost } from 'lucide-react-native'
  `,
  )
  assert.deepEqual(names, ['Camera', 'Grid2X2', 'CalendarDays'])
  assert.throws(() => iconNames('Bad.ts', "import * as icons from 'lucide-react-native'"), /named/)
})

test('shipped icons match app imports and the installed Lucide version and aliases', async () => {
  const actual = readFileSync(project('src/icons.web.ts'), 'utf8').replaceAll('\r\n', '\n')
  assert.ok(
    actual === (await generateIcons()),
    'Run node scripts/generate-icons.mjs to update web icons.',
  )
})

test('Metro selects the icon subset only for web imports from app code', () => {
  const { resolver } = createRequire(import.meta.url)('../metro.config.js')
  const fallback = { type: 'sourceFile', filePath: 'original' }
  const resolve = (origin: string, platform: string, name = 'lucide-react-native') =>
    resolver.resolveRequest(
      { originModulePath: project(origin), resolveRequest: () => fallback },
      name,
      platform,
    )
  for (const file of ['index.ts', 'src/App.tsx', 'src/widgets/Photo.web.tsx']) {
    assert.deepEqual(resolve(file, 'web'), {
      type: 'sourceFile',
      filePath: project('src/icons.web.ts'),
    })
  }
  for (const platform of ['ios', 'android']) assert.equal(resolve('src/App.tsx', platform), fallback)
  assert.equal(resolve('node_modules/lib/index.js', 'web'), fallback)
  assert.equal(resolve('src/App.tsx', 'web', 'lucide-react-native/icons'), fallback)
  assert.equal(resolve('src/App.tsx', 'web', 'react-native'), fallback)
})
