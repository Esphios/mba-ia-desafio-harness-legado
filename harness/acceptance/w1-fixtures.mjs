import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, readFile, symlink, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, basename } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export const checkout = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const entrypoint = join(checkout, 'scripts/gates.sh')

export async function put(root, file, content) {
  const target = resolve(root, file)
  assert.ok(target.startsWith(resolve(root) + '/'), 'fixture path must remain inside its root')
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, content, 'utf8')
}
export async function append(root, file, content) {
  await put(root, file, (await readFile(join(root, file), 'utf8')) + '\n' + content)
}
export async function editJson(root, file, change) {
  const value = JSON.parse(await readFile(join(root, file), 'utf8'))
  change(value)
  await put(root, file, JSON.stringify(value, null, 2) + '\n')
}

export async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'balcao-w1-acceptance-'))
  const files = {
    'api/package.json': JSON.stringify({ name: 'w1-api-fixture', private: true, scripts: { test: 'vitest run', typecheck: 'tsc --noEmit' }, devDependencies: { typescript: '5.9.3', vitest: '5.0.3', '@types/node': '22.20.5' } }),
    'web/package.json': JSON.stringify({ name: 'w1-web-fixture', private: true, type: 'module', scripts: { typecheck: 'tsc --noEmit' }, devDependencies: { typescript: '5.9.3' } }),
    'api/tsconfig.json': JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'commonjs', esModuleInterop: true, strict: true, skipLibCheck: true, types: ['node'] }, include: ['src'] }),
    'web/tsconfig.json': JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler', strict: true, jsx: 'react-jsx', skipLibCheck: true, noEmit: true }, include: ['src'] }),
    'api/vitest.config.mts': "import { defineConfig } from 'vitest/config'\nexport default defineConfig({ test: { include: ['src/**/*.test.ts'] } })\n",
    'api/src/main.ts': "import { sum } from './services/sum'\nconsole.log(sum(1, 2))\n",
    'api/src/jobs/triage-worker.ts': "import { workerValue } from './worker-value'\nconsole.log(workerValue())\n",
    'api/src/jobs/worker-value.ts': 'export function workerValue(): number { return 5 }\n',
    'api/src/services/sum.ts': 'export function sum(a: number, b: number): number { return a + b }\n',
    'api/src/services/sum.test.ts': "import { expect, it } from 'vitest'\nimport { sum } from './sum'\nit('adds', () => { expect(sum(2, 3)).toBe(5) })\n",
    'web/src/main.tsx': "console.log('web fixture')\n",
  }
  for (const [path, content] of Object.entries(files)) await put(root, path, content)
  for (const path of ['api/src/http', 'api/src/domain', 'api/src/repositories', 'api/src/config', 'api/src/integrations', 'web/src/config']) await mkdir(join(root, path), { recursive: true })
  // The application dependencies are real installations, not fake analyzers.
  // The harness locates its own pinned toolchain; these links resolve project imports.
  await symlink(join(checkout, 'api/node_modules'), join(root, 'api/node_modules'), 'dir')
  await symlink(join(checkout, 'web/node_modules'), join(root, 'web/node_modules'), 'dir')
  return root
}

export async function dispose(root) {
  const absolute = resolve(root)
  assert.equal(dirname(absolute), resolve(tmpdir()))
  assert.ok(basename(absolute).startsWith('balcao-w1-acceptance-'))
  await rm(absolute, { recursive: true, force: true })
}

export function gates(root) {
  const args = root === undefined ? [entrypoint] : [entrypoint, '--root', root]
  const result = spawnSync('bash', args, { cwd: root === undefined ? checkout : tmpdir(), encoding: 'utf8', timeout: 120000, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, NO_COLOR: '1', CI: '1' } })
  assert.equal(result.error, undefined, `W1-H01 gate process must execute: ${result.error}`)
  assert.equal(result.signal, null, 'W1-H01 gate must finish without a timeout or signal')
  return { status: result.status, output: result.stdout + result.stderr }
}

export function expectViolation(result, rule, path, detail) {
  assert.notEqual(result.status, 0, `${rule}: violation must fail the gate`)
  const lines = result.output.split(/\r?\n/)
  const matching = lines.filter((line) => line === `${rule} ${path}` || line.startsWith(`${rule} ${path} `))
  assert.ok(matching.length > 0, `${rule}: expected final diagnostic for ${path}\n${result.output}`)
  if (detail) assert.ok(matching.some((line) => line.includes(detail)), `${rule}: diagnostic must name dependency ${detail}\n${result.output}`)
}

export function diagnostics(result) {
  return result.output.split(/\r?\n/).filter((line) => /^G(?:[1-9]|1[0-3]) \S/.test(line))
}
