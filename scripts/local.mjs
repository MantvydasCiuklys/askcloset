// Small helpers shared by the local start and check scripts.
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const generated = new Set(['bin', 'obj', 'node_modules'])

// Only this computer can connect unless FORMA_HOST says otherwise, for example
// 0.0.0.0 to open the app on a phone in the same network.
export const bindAddress = (env) => `http://${env.FORMA_HOST || '127.0.0.1'}:${env.PORT || 3000}`

export const python = (root = '.', platform = process.platform) =>
  resolve(root, platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python')

function newest(path) {
  const stat = statSync(path)
  if (!stat.isDirectory()) return stat.mtimeMs
  return readdirSync(path, { withFileTypes: true })
    .filter((entry) => !generated.has(entry.name))
    .reduce((latest, entry) => Math.max(latest, newest(join(path, entry.name))), 0)
}

export const sourcesNewerThan = (output, sources) =>
  !existsSync(output) ||
  sources.filter(existsSync).some((path) => newest(path) > statSync(output).mtimeMs)
