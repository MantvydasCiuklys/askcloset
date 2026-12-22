// Runs every check that needs no browser: npm run verify [name...]
// The database, builds and ports are separate from a running local app.
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, globSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { constants, homedir, setPriority } from 'node:os'
import { join, resolve } from 'node:path'
import EmbeddedPostgres from 'embedded-postgres'
import { python } from './local.mjs'

const node = process.execPath
const dotnet =
  [homedir() + '/.local/dotnet/dotnet', homedir() + '/.dotnet/dotnet'].find(existsSync) ?? 'dotnet'
const output = resolve('data/checks')
const formatted = ['src/**/*.{ts,tsx}', 'tests/*.mts', 'scripts/*.mjs', 'index.ts', 'metro.config.js']

class Skipped extends Error {}

function run(command, args, env = process.env) {
  return new Promise((done, fail) => {
    const child = spawn(command, args, { env, stdio: ['ignore', 'pipe', 'pipe'] })
    let log = ''
    for (const stream of [child.stdout, child.stderr])
      stream.setEncoding('utf8').on('data', (text) => (log += text))
    child.on('error', fail)
    child.on('close', (code) =>
      code === 0 ? done(log) : fail(new Error(log.trim() || `Exit code ${code}`)),
    )
  })
}

function freePort() {
  return new Promise((done, fail) => {
    const server = createServer()
    server.on('error', fail)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => done(port))
    })
  })
}

// ClerkTests insists on this disposable database and never reads FORMA_DB.
async function withDatabase(use) {
  const folder = mkdtempSync(join(output, 'pg-'))
  const password = randomBytes(32).toString('hex')
  const port = await freePort()
  const pg = new EmbeddedPostgres({
    databaseDir: join(folder, 'data'),
    user: 'askcloset_test',
    password,
    port,
    persistent: false,
    authMethod: 'scram-sha-256',
    initdbFlags: ['--locale=C', '--encoding=UTF8'],
    postgresFlags: ['-h', '127.0.0.1'],
    onLog: () => {},
  })
  try {
    await pg.initialise()
    await pg.start()
    await pg.createDatabase('askcloset_tests')
    return await use({ ...process.env, PGPASSWORD: password, PGPORT: String(port) })
  } finally {
    await pg.stop().catch(() => {})
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}

async function server() {
  await run(dotnet, [
    'build',
    'tests/ClerkTests',
    '-c',
    'Release',
    '-warnaserror',
    '--artifacts-path',
    output,
  ])
  const forma = join(output, 'bin/Forma/release/Forma.dll')
  // Wait for both, so a failure never leaves the other one running.
  const results = await Promise.allSettled([
    withDatabase((env) => run(dotnet, [join(output, 'bin/ClerkTests/release/ClerkTests.dll')], env)),
    run(node, ['--test', 'tests/private-railway.mjs'], { ...process.env, FORMA_DLL: forma }),
  ])
  const failed = results.filter((result) => result.status === 'rejected')
  if (failed.length) throw new Error(failed.map((result) => result.reason.message).join('\n'))
}

function vision() {
  if (!existsSync(python())) throw new Skipped('no .venv, see README.md')
  return run(python(), ['-m', 'unittest', 'discover', '-s', 'tests', '-p', '*_test.py'])
}

const checks = {
  types: () => run(node, ['node_modules/typescript/bin/tsc', '--noEmit']),
  format: () =>
    run(node, [
      'node_modules/prettier/bin/prettier.cjs',
      '--check',
      '--end-of-line',
      'auto',
      ...formatted,
    ]),
  unit: () => run(node, ['--experimental-strip-types', '--test', ...globSync('tests/*.test.mts')]),
  server,
  vision,
}

const wanted = process.argv.slice(2)
const unknown = wanted.filter((name) => !Object.hasOwn(checks, name))
if (unknown.length)
  throw new Error(`Unknown check ${unknown.join(', ')}. Use ${Object.keys(checks).join(', ')}.`)
mkdirSync(output, { recursive: true })
// Keep the computer responsive. The checks started below inherit this.
setPriority(constants.priority.PRIORITY_BELOW_NORMAL)

const outcomes = await Promise.all(
  Object.entries(checks)
    .filter(([name]) => !wanted.length || wanted.includes(name))
    .map(async ([name, check]) => {
      const start = Date.now()
      const report = (state, detail = '') =>
        process.stdout.write(
          `${state} ${name} ${((Date.now() - start) / 1000).toFixed(1)} s ${detail}\n`,
        )
      try {
        await check()
        report('ok  ')
        return true
      } catch (error) {
        const skipped = error instanceof Skipped
        report(skipped ? 'skip' : 'FAIL', skipped ? error.message : '\n' + error.message)
        return skipped
      }
    }),
)
process.exitCode = outcomes.every(Boolean) ? 0 : 1
