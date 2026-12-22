// npm runs this after an install. It points Git at the tracked hooks folder,
// unless this copy is not a Git checkout or already uses other hooks.
import { spawnSync } from 'node:child_process'

const git = (...args) => spawnSync('git', args, { encoding: 'utf8' })
const current = git('config', '--get', 'core.hooksPath')
if (!current.error && !current.stdout.trim() && git('rev-parse', '--show-prefix').stdout === '\n')
  git('config', '--local', 'core.hooksPath', '.githooks')
