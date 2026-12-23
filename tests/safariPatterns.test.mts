import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'

// Safari before 16.4 rejects a script with a pattern that looks behind, and the
// page stays blank. The build doesn't rewrite these patterns.
test('no pattern looks behind, so older iPhones can load the app', () => {
  const folder = new URL('../src/', import.meta.url)
  const found = readdirSync(folder).filter((name) =>
    /\(\?<[=!]/.test(readFileSync(new URL(name, folder), 'utf8')),
  )
  assert.deepEqual(found, [])
})
