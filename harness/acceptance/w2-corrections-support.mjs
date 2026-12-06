import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile, copyFile, realpath, readdir, symlink, unlink, lstat, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { command, checked } from './w2-support.mjs'

export const checkout = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export async function waitFor(predicate, description, timeout = 15000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const value = await predicate()
    if (value) return value
    await new Promise(resolveWait => setTimeout(resolveWait, 10))
  }
  assert.fail(`W2 corrections infrastructure: timeout waiting for ${description}`)
}
export async function normal(result, name) {
  assert.equal(result.timedOut, false, `${name}: timeout is infrastructure`)
  assert.equal(result.signal, null, `${name}: signal is infrastructure`)
  assert.equal(typeof result.status, 'number', `${name}: numeric exit required`)
  assert.equal(result.status, 0, `${name}: ${result.stderr}`)
  return result
}
export function start(argv, options) {
  const child = spawn(argv[0], argv.slice(1), { ...options, env: { ...process.env, ...options?.env }, stdio: ['ignore', 'pipe', 'pipe'] })
  let stdout = '', stderr = '', timedOut = false
  child.stdout.on('data', data => { stdout += data })
  child.stderr.on('data', data => { stderr += data })
  const result = new Promise((resolveResult, reject) => {
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM') }, 45000)
    child.on('error', error => { clearTimeout(timer); reject(error) })
    child.on('close', (status, signal) => { clearTimeout(timer); resolveResult({ status, signal, stdout, stderr, timedOut }) })
  })
  return { child, result }
}
export async function prepare(directory) {
  assert.ok(process.env.W2_RUNTIME_FIXTURE, 'W2 corrections infrastructure: provide an existing disposable W2_RUNTIME_FIXTURE; no implicit clone/install')
  const root = await realpath(process.env.W2_RUNTIME_FIXTURE)
  assert.notEqual(root, checkout)
  assert.ok(!root.startsWith(checkout + '/'), 'runtime fixture must be outside the harness checkout')
  assert.ok(existsSync(join(root, '.git')), 'reuse an existing disposable W2 checkout')
  for (const path of ['node_modules', 'api/node_modules', 'web/node_modules']) assert.equal(existsSync(join(root, path)), false, `fixture must not own host libraries: ${path}`)
  const scripts = ['runtime.mjs', 'runtime-entry.mjs', 'up.sh', 'down.sh', 'gates.sh']
  const originals = new Map()
  for (const file of scripts) {
    const target = join(root, 'scripts', file)
    originals.set(target, await readFile(target))
  }
  try { for (const file of scripts) await copyFile(join(checkout, 'scripts', file), join(root, 'scripts', file)) }
  catch (error) { for (const [path, value] of originals) await writeFile(path, value); throw error }
  let needsDown = false
  return {
    root,
    get needsDown() { return needsDown },
    async cli(action, name) {
      if (action === 'up') needsDown = true
      const result = await command(['bash', join(root, `scripts/${action}.sh`), '--json'], { cwd: root })
      await writeFile(join(directory, `${name}.log`), JSON.stringify(result, null, 2))
      await normal(result, name)
      if (action === 'down') needsDown = false
      return JSON.parse(result.stdout)
    },
    async restore() { for (const [path, value] of originals) await writeFile(path, value) },
  }
}
export async function hostLinks(root, { missingParser = false } = {}) {
  const created = [], shallow = join(root, 'node_modules')
  let ownShallow = false
  const cleanup = async () => {
    for (const path of created) { assert.equal((await lstat(path)).isSymbolicLink(), true); await unlink(path) }
    if (ownShallow) {
      assert.equal((await lstat(shallow)).isSymbolicLink(), false)
      assert.equal(resolve(shallow), join(root, 'node_modules'))
      await rm(shallow, { recursive: true })
    }
  }
  try {
  if (missingParser) {
    assert.equal(existsSync(shallow), false)
    await mkdir(shallow)
    ownShallow = true
    const libraries = await realpath(join(checkout, 'node_modules'))
    for (const name of await readdir(libraries)) {
      if (name === 'typescript-eslint') continue
      await symlink(join(libraries, name), join(shallow, name))
    }
    assert.throws(() => createRequire(join(root, 'scripts/gates.mjs')).resolve('typescript-eslint'), { code: 'MODULE_NOT_FOUND' }, 'fixture must genuinely lack the harness parser package')
  } else {
    await symlink(await realpath(join(checkout, 'node_modules')), shallow, 'dir')
    created.push(shallow)
  }
  for (const project of ['api', 'web']) {
    const target = join(root, project, 'node_modules')
    assert.equal(existsSync(target), false)
    await symlink(await realpath(join(checkout, project, 'node_modules')), target, 'dir')
    created.push(target)
  }
  } catch (error) { await cleanup(); throw error }
  return cleanup
}
export async function cleanGate(root, target, directory, name, direct = false) {
  const argv = direct ? [process.execPath, join(root, 'scripts/runtime.mjs'), 'gates', '--root', target] : ['bash', join(root, 'scripts/gates.sh'), '--root', target]
  const result = await command(argv, { cwd: root, timeout: 180000 })
  await writeFile(join(directory, `${name}.log`), JSON.stringify(result, null, 2))
  assert.equal(result.timedOut, false, `${name}: timeout is infrastructure`)
  assert.equal(result.signal, null, `${name}: signal is infrastructure`)
  assert.equal(typeof result.status, 'number')
  return result
}
export async function imageIds() { return (await checked(['docker', 'image', 'ls', '--no-trunc', '--quiet'])).trim().split(/\s+/).sort() }
