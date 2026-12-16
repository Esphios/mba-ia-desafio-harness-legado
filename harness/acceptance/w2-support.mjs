import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'

export const checkout = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const upFile = join(checkout, 'scripts/up.sh')
export const downFile = join(checkout, 'scripts/down.sh')
export const upstreamSha = 'e515681c6173ac8e22b46f5ca3cadf052adc2c71'
export const seed = { customer: ['cliente@balcao.dev', 'Cliente@123'], agent: ['agente@balcao.dev', 'Agente@123'], admin: ['admin@balcao.dev', 'Admin@123'] }

export async function command(argv, { cwd = checkout, input, timeout = 900000, env = {} } = {}) {
  return await new Promise((resolveResult, reject) => {
    const child = spawn(argv[0], argv.slice(1), { cwd, env: { ...process.env, NO_COLOR: '1', CI: '1', ...env }, stdio: ['pipe', 'pipe', 'pipe'] })
    let stdout = '', stderr = ''
    let timedOut = false
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM') }, timeout)
    child.stdout.on('data', data => { stdout += data })
    child.stderr.on('data', data => { stderr += data })
    child.on('error', error => { clearTimeout(timer); reject(error) })
    child.on('close', (status, signal) => { clearTimeout(timer); resolveResult({ status, signal, timedOut, stdout, stderr }) })
    child.stdin.end(input)
  })
}
export async function checked(argv, options) {
  const result = await command(argv, options)
  assert.equal(result.timedOut, false, `W2 infrastructure: command timed out: ${argv[0]}`)
  assert.equal(result.signal, null, `W2 infrastructure: command timed out: ${argv[0]}`)
  assert.equal(result.status, 0, `${argv.join(' ')} failed\n${result.stderr}`)
  return result.stdout
}
export async function cli(root, action) {
  const output = await checked(['bash', join(root, `scripts/${action}.sh`), '--json'], { cwd: root })
  return JSON.parse(output)
}
export const docker = (...args) => checked(['docker', ...args])
export async function inspect(id, type = 'container') { return JSON.parse(await docker(type, 'inspect', id))[0] }
export async function health(meta) {
  const response = await fetch(`${meta.apiUrl}/api/health`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { status: 'ok', db: 'ok' })
}
export async function request(meta, path, { token, json, method = 'GET', body } = {}) {
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json) }
  const response = await fetch(`${meta.apiUrl}${path}`, { method, headers, body })
  const data = await response.json()
  return { status: response.status, data }
}
export async function login(meta, role) {
  const [email, password] = seed[role]
  const result = await request(meta, '/api/auth/login', { method: 'POST', json: { email, password } })
  assert.equal(result.status, 200, `seed ${role} must login; status=${result.status}`)
  assert.equal(typeof result.data.token, 'string')
  assert.equal(result.data.user.role, role)
  return result.data.token
}
export async function snapshot(meta) {
  const deadline = Date.now() + 15000
  while (true) {
    const pending = Number((await docker('exec', meta.database.containerId, 'psql', '-U', 'balcao', '-d', meta.database.name, '-t', '-A', '-c', 'SELECT count(*) FROM "Ticket" WHERE "triageStatus" = \'pending\'')).trim())
    if (pending === 0) break
    assert.ok(Date.now() < deadline, 'worker must settle legitimate triage before comparing stable persisted data')
    await new Promise(resolveWait => setTimeout(resolveWait, 250))
  }
  const sql = `SELECT json_build_object(
    'users', (SELECT json_agg(row_to_json(u) ORDER BY u.id) FROM (SELECT id,name,email,role,"createdAt",md5("passwordHash") AS "passwordFingerprint" FROM "User") u),
    'tickets', (SELECT json_agg(row_to_json(t) ORDER BY t.id) FROM "Ticket" t),
    'replies', (SELECT json_agg(row_to_json(r) ORDER BY r.id) FROM "Reply" r),
    'attachments', (SELECT json_agg(row_to_json(a) ORDER BY a.id) FROM "Attachment" a))`
  return JSON.parse((await docker('exec', meta.database.containerId, 'psql', '-U', 'balcao', '-d', meta.database.name, '-t', '-A', '-c', sql)).trim())
}
export async function storage(directory, phase) {
  await writeFile(join(directory, `${phase}-docker-df.log`), await docker('system', 'df', '-v'))
  const fs = await checked(['df', '-B1', directory])
  await writeFile(join(directory, `${phase}-filesystem.log`), fs)
}
export async function prepareCopies(directory) {
  const sha = (await checked(['git', 'rev-parse', 'HEAD'])).trim()
  const a = join(directory, 'copy-a'), b = join(directory, 'copy-b')
  await checked(['git', 'clone', '--no-hardlinks', '--no-checkout', checkout, a])
  await checked(['git', '-C', a, 'checkout', '--detach', sha])
  await checked(['git', '-C', a, 'worktree', 'add', '--detach', b, sha])
  for (const root of [a, b]) {
    assert.equal((await checked(['git', '-C', root, 'status', '--porcelain'])).trim(), '')
    assert.equal(existsSync(join(root, 'node_modules')), false)
    assert.equal(existsSync(join(root, 'api/node_modules')), false)
    assert.equal(existsSync(join(root, 'api/.env')), false)
  }
  return { a, b, sha }
}
export function assertMetadata(meta) {
  for (const key of ['instanceId', 'apiUrl', 'webUrl', 'imageId', 'imageKey', 'sourceHash', 'stateDirectory', 'uploadsDirectory']) assert.equal(typeof meta[key], 'string', `up JSON field ${key}`)
  for (const role of ['api', 'web', 'worker', 'database']) assert.equal(typeof meta[role].containerId, 'string')
  for (const key of ['name', 'volumeName']) assert.equal(typeof meta.database[key], 'string')
  assert.equal(typeof meta.database.hostPort, 'number')
  for (const url of [meta.apiUrl, meta.webUrl]) { assert.equal(new URL(url).hostname, 'localhost'); assert.ok(Number(new URL(url).port) > 0) }
  assert.ok(!JSON.stringify(meta).match(/JWT_SECRET|OPENAI_API_KEY|postgresql:\/\//), 'public metadata must not contain secret configuration')
}
export async function assertOwned(meta, root) {
  const networks = new Set()
  for (const role of ['api', 'web', 'worker', 'database']) {
    const data = await inspect(meta[role].containerId)
    assert.equal(data.State.Running, true)
    assert.equal(data.Config.Labels['io.balcao.instance'], meta.instanceId)
    assert.equal(data.Config.Labels['io.balcao.root'], root)
    assert.equal(data.Config.Labels['io.balcao.role'], role === 'database' ? 'db' : role)
    if (role !== 'database') assert.equal(data.Image, meta.imageId)
    const bindings = Object.values(data.NetworkSettings.Ports ?? {}).flatMap(value => value ?? [])
    for (const binding of bindings) assert.ok(['127.0.0.1', '::1'].includes(binding.HostIp), `${role} must bind only loopback, got ${binding.HostIp}`)
    if (role !== 'worker') {
      const expected = String(role === 'database' ? meta.database.hostPort : new URL(role === 'api' ? meta.apiUrl : meta.webUrl).port)
      assert.ok(bindings.some(binding => binding.HostPort === expected), `${role} public metadata must match an actual published port`)
    }
    for (const network of Object.values(data.NetworkSettings.Networks ?? {})) networks.add(network.NetworkID)
  }
  for (const id of networks) {
    const data = await inspect(id, 'network')
    assert.equal(data.Labels['io.balcao.instance'], meta.instanceId)
    assert.equal(data.Labels['io.balcao.root'], root)
  }
  const workers = (await docker('ps', '-q', '--filter', `label=io.balcao.instance=${meta.instanceId}`, '--filter', 'label=io.balcao.role=worker')).trim().split(/\s+/).filter(Boolean)
  assert.equal(workers.length, 1, 'exactly one worker per copy')
}
export async function assertStopped(meta) {
  assert.equal((await docker('ps', '-q', '--filter', `label=io.balcao.instance=${meta.instanceId}`)).trim(), '', 'down must leave no running owned containers, including stale generations')
  for (const role of ['api', 'web', 'worker', 'database']) {
    const result = await command(['docker', 'container', 'inspect', meta[role].containerId])
    assert.equal(result.timedOut, false)
    assert.equal(result.signal, null)
    if (result.status === 0) {
      const data = JSON.parse(result.stdout)[0]
      assert.equal(data.State.Running, false, `${role} must actually stop`)
      assert.equal(data.State.Restarting, false)
    } else {
      assert.equal(typeof result.status, 'number')
      assert.match(result.stderr, /No such (?:object|container)|not found/i, 'inspect must confirm removal, not fail for another reason')
    }
  }
  assert.equal((await docker('network', 'ls', '-q', '--filter', `label=io.balcao.instance=${meta.instanceId}`)).trim(), '', 'owned ephemeral networks must be removed')
  const volume = await inspect(meta.database.volumeName, 'volume')
  assert.ok(volume, 'down must preserve the persistent database volume')
  assert.equal(existsSync(meta.uploadsDirectory), true, 'down must preserve uploads')
}
export async function runBrowser(directory, a, b) {
  const supplied = process.env.W2_BROWSER_COMMAND_JSON
  const argv = supplied ? JSON.parse(supplied) : [process.execPath, join(checkout, 'harness/acceptance/w2-browser.mjs')]
  assert.ok(process.env.W2_PLAYWRIGHT_MODULE, 'W2 infrastructure: configure existing Playwright/browser; never download it implicitly')
  const output = await checked(argv, { timeout: 120000, input: JSON.stringify({ a, b, evidenceDirectory: directory }), env: { W2_PLAYWRIGHT_MODULE: process.env.W2_PLAYWRIGHT_MODULE } })
  const result = JSON.parse(output)
  await writeFile(join(directory, 'browser-summary.json'), JSON.stringify(result, null, 2))
  return result
}
export async function officialBlackbox(directory, meta, name) {
  const existing = process.env.W2_UPSTREAM_CHECKOUT ?? resolve(checkout, '../balcao-w0-upstream')
  assert.equal((await checked(['git', '-C', existing, 'rev-parse', 'HEAD'])).trim(), upstreamSha)
  assert.equal((await checked(['git', '-C', existing, 'status', '--porcelain', '--', 'blackbox'])).trim(), '')
  const entries = ['package.json', 'package-lock.json', 'tests']
  const args = ['run', '--rm', '--network', 'host', '--entrypoint', 'npm', '-e', `API_URL=${meta.apiUrl}`, '-w', '/workspace/blackbox']
  for (const entry of entries) args.push('--mount', `type=bind,src=${join(existing, 'blackbox', entry)},dst=/workspace/blackbox/${entry},readonly`)
  args.push(meta.imageId, 'test')
  const result = await command(['docker', ...args])
  await writeFile(join(directory, `${name}-official-blackbox.log`), result.stdout + result.stderr)
  assert.equal(result.timedOut, false)
  assert.equal(result.signal, null)
  assert.equal(result.status, 0, `official upstream blackbox ${name} must pass; see its external log`)
  assert.match(result.stdout + result.stderr, /51 passed/)
}
export async function createEvidenceDirectory() {
  const base = process.env.W2_EVIDENCE_DIR ?? resolve(checkout, '../balcao-w2-evidence-20261205')
  const directory = join(base, `acceptance-${Date.now()}`)
  assert.ok(!directory.startsWith(checkout + '/'), 'evidence must remain external')
  await mkdir(directory, { recursive: true })
  return directory
}
export async function assertUploads(meta, other, attachmentId, token, expected) {
  const detail = await request(meta, `/api/tickets/${attachmentId.ticketId}`, { token })
  const file = detail.data.attachments.find(item => item.id === attachmentId.id)
  assert.ok(file)
  assert.equal(await readFile(join(meta.uploadsDirectory, file.storedName), 'utf8'), expected)
  assert.equal(existsSync(join(other.uploadsDirectory, file.storedName)), false)
}
