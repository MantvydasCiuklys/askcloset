import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

// Run after dotnet build server -c Release. Never inherit provider or database settings.
const dll =
  process.env.FORMA_DLL ??
  fileURLToPath(new URL('../server/bin/Release/net10.0/Forma.dll', import.meta.url))
const args = [dll, '--urls', 'http://127.0.0.1:0']
const env = {
  PATH: process.env.PATH,
  SystemRoot: process.env.SystemRoot,
  CLERK_ENVIRONMENT: 'production',
}

test('private production starts without Clerk or storage and exposes only GET /healthz', async (t) => {
  const server = spawn('dotnet', args, {
    env: { ...env, RAILWAY_PRIVATE_MODE: 'true' },
    stdio: ['ignore', 'pipe', 'inherit'],
    timeout: 15000,
  })
  const exited = once(server, 'exit')
  t.after(async () => {
    server.kill()
    await exited
  })
  for await (const line of createInterface({ input: server.stdout })) {
    const url = line.match(/Now listening on: (http:\/\/127\.0\.0\.1:\d+)/)?.[1]
    if (!url) continue
    for (const [method, path] of [
      ['GET', '/healthz'], ['GET', '/'], ['GET', '/index.html'], ['GET', '/api/auth/config'],
      ['POST', '/api/scan'], ['GET', '/healthz/'], ['POST', '/healthz'], ['HEAD', '/healthz'],
    ]) {
      const response = await fetch(url + path, { method })
      assert.equal(response.headers.get('cache-control'), 'no-store')
      if (method === 'GET' && path === '/healthz') {
        assert.equal(response.status, 200)
        assert.deepEqual(await response.json(), { status: 'private' })
      } else {
        assert.equal(response.status, 503)
        assert.equal(await response.text(), '')
      }
    }
    return
  }
  assert.fail('Server did not start')
})

test('invalid flags fail and normal production still requires live credentials', () => {
  for (const [settings, expected] of [
    [{ RAILWAY_PRIVATE_MODE: 'yes' }, /RAILWAY_PRIVATE_MODE must be true or false/],
    [{ RAILWAY_PRIVATE_MODE: 'true', CLERK_ENVIRONMENT: 'test' }, /requires CLERK_ENVIRONMENT=production/],
    [{ RAILWAY_PRIVATE_MODE: 'false' }, /Set CLERK_ALLOWED_ORIGINS/],
    [{}, /Set CLERK_ALLOWED_ORIGINS/],
  ]) {
    const child = spawnSync('dotnet', args, { env: { ...env, ...settings }, encoding: 'utf8', timeout: 10000 })
    assert.notEqual(child.status, 0)
    assert.match(child.stderr, expected)
  }
})
