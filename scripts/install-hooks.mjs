import { realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

// A nested source directory must never configure an unrelated parent repository.
const root = realpathSync(join(dirname(fileURLToPath(import.meta.url)), '..'))
const probe = spawnSync('git', ['-C', root, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' })
if (probe.error) throw probe.error
if (probe.status === 0 && realpathSync(probe.stdout.trim()) === root) {
  const installed = spawnSync('git', ['-C', root, 'config', '--local', 'core.hooksPath', '.githooks'], { encoding: 'utf8' })
  if (installed.error) throw installed.error
  if (installed.status !== 0) throw new Error(installed.stderr || 'Cannot install project Git hooks')
}
