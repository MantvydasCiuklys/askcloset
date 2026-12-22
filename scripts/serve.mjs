import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { spawn, execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import EmbeddedPostgres from 'embedded-postgres'
import { bindAddress, python, sourcesNewerThan } from './local.mjs'

const dotnet =
  [homedir() + '/.local/dotnet/dotnet', homedir() + '/.dotnet/dotnet'].find(existsSync) ?? 'dotnet'
const local = process.argv.includes('--clerk-local') || process.env.CLERK_ENVIRONMENT === 'development'
const env = { ...process.env, ASPNETCORE_URLS: bindAddress(process.env) }
env.FORMA_PYTHON ??= python()
if (local) {
  const origin = URL.parse(env.CLERK_ALLOWED_ORIGINS)
  if (
    env.CLERK_ENVIRONMENT !== 'development' ||
    !origin ||
    origin.origin !== env.CLERK_ALLOWED_ORIGINS ||
    origin.protocol !== 'http:' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)
  )
    throw new Error('Use CLERK_ENVIRONMENT=development and an exact HTTP loopback origin.')
  env.ASPNETCORE_URLS = origin.origin
  env.DOTNET_ENVIRONMENT = 'Development'
  // Never activate an inherited database or photo store during a local rehearsal.
  delete env.FORMA_DB
  delete env.AZURE_STORAGE_CONNECTION_STRING
}
const binary = 'server/bin/Release/net10.0/Forma.dll'
// Rebuild instead of silently serving an app that is older than its source.
if (
  sourcesNewerThan('dist/index.html', [
    'src',
    'public',
    'assets',
    'index.ts',
    'app.json',
    'metro.config.js',
    'package-lock.json',
  ])
)
  execFileSync(process.execPath, ['node_modules/expo/bin/cli', 'export', '--platform', 'web'], {
    stdio: 'inherit',
  })
if (sourcesNewerThan(binary, ['server']))
  execFileSync(dotnet, ['build', 'server', '-c', 'Release'], { stdio: 'inherit' })
if (!env.FORMA_DB) {
  const data = local ? 'data/clerk-development' : 'data'
  mkdirSync(data, { recursive: true, mode: 0o700 })
  const passwordFile = resolve(data, 'password')
  if (!existsSync(passwordFile))
    writeFileSync(passwordFile, randomBytes(32).toString('hex'), { mode: 0o600 })
  const password = readFileSync(passwordFile, 'utf8')
  const databaseDir = resolve(data, 'pg')
  const port = Number(process.env.PGPORT || (local ? 25498 : 55321))
  const pg = new EmbeddedPostgres({
    databaseDir,
    password,
    port,
    user: 'forma',
    persistent: true,
    authMethod: 'scram-sha-256',
    initdbFlags: ['--locale=C', '--encoding=UTF8'],
    postgresFlags: ['-h', '127.0.0.1'],
    onLog: () => {},
  })
  if (!existsSync(databaseDir + '/PG_VERSION')) await pg.initialise()
  await pg.start().catch(() => {
    throw new Error(
      `Could not start the embedded PostgreSQL cluster on 127.0.0.1:${port}. Check PGPORT and local port reservations.`,
    )
  })
  env.FORMA_DB = 'Host=127.0.0.1;Port=' + port + ';Username=forma;Database=postgres;Password=' + password
}
const api = spawn(dotnet, [binary], { env, stdio: 'inherit' })
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => api.kill(signal))
api.on('exit', (code) => process.exit(code ?? 0))
