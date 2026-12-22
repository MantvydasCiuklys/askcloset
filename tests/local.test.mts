import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bindAddress, python, sourcesNewerThan } from '../scripts/local.mjs'

test('a local start is reachable from this computer only unless asked otherwise', () => {
  assert.equal(bindAddress({}), 'http://127.0.0.1:3000')
  assert.equal(bindAddress({ PORT: '4000', FORMA_HOST: '0.0.0.0' }), 'http://0.0.0.0:4000')
})

test('finds the virtual environment on Windows and elsewhere', () => {
  assert.match(python('app', 'win32'), /app[\\/]\.venv[\\/]Scripts[\\/]python\.exe$/)
  assert.match(python('app', 'linux'), /app[\\/]\.venv[\\/]bin[\\/]python$/)
})

test('rebuilds when a source is newer than the output, ignoring build folders', () => {
  const root = mkdtempSync(join(tmpdir(), 'askcloset-'))
  const path = (...parts: string[]) => join(root, ...parts)
  const write = (file: string, seconds: number) => {
    writeFileSync(file, '')
    utimesSync(file, seconds, seconds)
  }
  try {
    mkdirSync(path('src', 'deep'), { recursive: true })
    mkdirSync(path('src', 'bin'))
    write(path('src', 'deep', 'a.ts'), 100)
    write(path('src', 'bin', 'made.dll'), 900)
    assert.equal(sourcesNewerThan(path('out'), [path('src')]), true)
    write(path('out'), 200)
    assert.equal(sourcesNewerThan(path('out'), [path('src'), path('absent')]), false)
    write(path('src', 'deep', 'a.ts'), 300)
    assert.equal(sourcesNewerThan(path('out'), [path('src')]), true)
  } finally {
    rmSync(root, { recursive: true })
  }
})
