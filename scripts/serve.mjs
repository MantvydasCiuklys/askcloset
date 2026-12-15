import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { spawn, execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import EmbeddedPostgres from 'embedded-postgres'

const dotnet =
  [homedir() + '/.local/dotnet/dotnet', homedir() + '/.dotnet/dotnet'].find(existsSync) ?? 'dotnet'
const env = { ...process.env, ASPNETCORE_URLS: 'http://0.0.0.0:' + (process.env.PORT || 3000) }
const binary = 'server/bin/Release/net10.0/Forma.dll'
if (!existsSync('dist/index.html'))
  execFileSync('npx', ['expo', 'export', '--platform', 'web'], { stdio: 'inherit' })
if (!existsSync(binary)) execFileSync(dotnet, ['build', 'server', '-c', 'Release'], { stdio: 'inherit' })
if (!env.FORMA_DB) {
  mkdirSync('data', { recursive: true, mode: 0o700 })
  if (!existsSync('data/password'))
    writeFileSync('data/password', randomBytes(32).toString('hex'), { mode: 0o600 })
  const password = readFileSync('data/password', 'utf8')
  const databaseDir = resolve('data/pg')
  const port = Number(process.env.PGPORT || 55321)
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
  await pg.start()
  env.FORMA_DB = 'Host=127.0.0.1;Port=' + port + ';Username=forma;Database=postgres;Password=' + password
}
const api = spawn(dotnet, [binary], { env, stdio: 'inherit' })
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => api.kill(signal))
api.on('exit', (code) => process.exit(code ?? 0))
