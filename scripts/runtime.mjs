#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync, mkdirSync, chmodSync, renameSync, readdirSync, unlinkSync, rmSync, mkdtempSync, copyFileSync, realpathSync } from 'node:fs'
import { resolve, dirname, join, relative } from 'node:path'
import { homedir } from 'node:os'
import { createHash, randomBytes } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '..'))
const home = join(process.env.XDG_DATA_HOME || join(homedir(), '.local/share'), 'balcao/runtime-v1')
const hash = value => createHash('sha256').update(value).digest('hex')
const instanceId = hash(root).slice(0, 20)
const directory = join(home, 'instances', instanceId)
const stateFile = join(directory, 'state.json')
const prefix = 'io.balcao.'
const excluded = new Set(['.git', 'node_modules', 'dist', '.env', 'uploads', '.vite', 'coverage', '__pycache__'])
const inputs = ['Dockerfile', 'package.json', 'package-lock.json', ...['api', 'web', 'blackbox'].flatMap(p => [`${p}/package.json`, `${p}/package-lock.json`]), 'api/prisma/schema.prisma']
const baseTags = { node: 'node:24.22.3-bookworm-slim', postgres: 'postgres:16.11-bookworm' }
const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const json = path => JSON.parse(readFileSync(path, 'utf8'))
const token = () => randomBytes(16).toString('hex')
function privateDir(path) { mkdirSync(path, { recursive: true, mode: 0o700 }); chmodSync(path, 0o700); return path }
function atomic(path, value) {
  privateDir(dirname(path))
  const temporary = `${path}.${token()}`
  writeFileSync(temporary, JSON.stringify(value), { flag: 'wx', mode: 0o600 })
  renameSync(temporary, path)
}
function run(args, { check = true, ...options } = {}) {
  const result = spawnSync(args[0], args.slice(1).map(String), { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options })
  if (result.error) throw result.error
  if (check && result.status !== 0) throw new Error(`${args[0]} ${args[1] || ''} failed: ${result.stderr?.trim()}`)
  return result
}
const docker = (...args) => run(['docker', ...args])
function dockerTry(...args) { return run(['docker', ...args], { check: false }) }
function inspect(id, kind = 'container') {
  const result = dockerTry(kind, 'inspect', id)
  if (result.status !== 0) {
    if (/no such|not found/i.test(result.stderr)) return null
    throw new Error(result.stderr.trim())
  }
  return JSON.parse(result.stdout)[0]
}
function lock(path, task) {
  // Lamport bakery: every contender owns a never-reused claim path. A delayed
  // dead-PID observation can only remove that dead claim, never a new lease.
  // The shared directory is permanent; owner.json is metadata, not the mutex.
  privateDir(path)
  const deadline = Date.now() + 900000
  const owner = { pid: process.pid, token: token() }
  const ownerPath = join(path, 'owner.json'), claimPath = join(path, `claim-${owner.token}.json`)
  const read = file => { try { return json(file) } catch (error) { if (error.code === 'ENOENT') return null; throw error } }
  const remove = file => { try { unlinkSync(file) } catch (error) { if (error.code !== 'ENOENT') throw error } }
  const alive = pid => {
    if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error('Invalid lock PID')
    try { process.kill(pid, 0); return true } catch (error) {
      if (error.code === 'ESRCH') return false
      if (error.code === 'EPERM') return true
      throw error
    }
  }
  const pause = () => { if (Date.now() > deadline) throw new Error('Timed out waiting for an active harness operation'); sleep(200) }
  const claims = () => readdirSync(path).filter(name => /^claim-[a-f0-9]{32}\.json$/.test(name)).map(name => join(path, name))
  const readLive = file => {
    const claim = read(file)
    if (!claim) return null
    if (file !== join(path, `claim-${claim.token}.json`) || typeof claim.choosing !== 'boolean' || !Number.isSafeInteger(claim.ticket) || claim.ticket < 0) throw new Error('Invalid lock claim')
    if (!alive(claim.pid)) { remove(file); return null }
    return claim
  }
  // Respect live owners from the previous PID-directory protocol as well.
  // Stale metadata is never removed here: a successor may already have won.
  while (true) {
    const incumbent = read(ownerPath)
    if (!incumbent || !alive(incumbent.pid)) break
    // New contenders queue behind the live claim rather than polling only its
    // metadata. The metadata-only wait is for an older protocol's active owner.
    if (/^[a-f0-9]{32}$/.test(incumbent.token) && existsSync(join(path, `claim-${incumbent.token}.json`))) break
    pause()
  }
  const release = () => {
    if (read(ownerPath)?.token === owner.token) remove(ownerPath)
    remove(claimPath)
  }
  let result
  try {
    atomic(claimPath, { ...owner, choosing: true, ticket: 0 })
    const ticket = Math.max(0, ...claims().map(file => readLive(file)?.ticket ?? 0)) + 1
    if (!Number.isSafeInteger(ticket)) throw new Error('Lock ticket limit exceeded')
    atomic(claimPath, { ...owner, choosing: false, ticket })
    while (true) {
      const blocked = claims().some(file => {
        if (file === claimPath) return false
        const other = readLive(file)
        return other && (other.choosing || other.ticket < ticket || (other.ticket === ticket && other.token < owner.token))
      })
      if (!blocked) break
      pause()
    }
    atomic(ownerPath, owner)
    result = task()
  } catch (error) { release(); throw error }
  if (result?.then) return result.finally(release)
  release()
  return result
}
function labels(role) {
  return ['--label', `${prefix}instance=${instanceId}`, '--label', `${prefix}root=${root}`, ...(role ? ['--label', `${prefix}role=${role}`] : [])]
}
function own(resource) {
  const actual = resource?.Config?.Labels || resource?.Labels || {}
  if (actual[`${prefix}instance`] !== instanceId || actual[`${prefix}root`] !== root) throw new Error('Resource ownership mismatch; refusing operation')
}
function removeContainers(roles) {
  const ids = docker('ps', '-aq', '--filter', `label=${prefix}instance=${instanceId}`).stdout.trim().split(/\s+/).filter(Boolean)
  for (const id of ids) {
    const resource = inspect(id); own(resource)
    if (!roles || roles.includes(resource.Config.Labels[`${prefix}role`])) docker('rm', '-f', id)
  }
}
function mounts(source, target) {
  return readdirSync(source, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap(entry => {
    if (excluded.has(entry.name) || entry.name.startsWith('.env') || entry.isSymbolicLink()) return []
    const path = join(source, entry.name), destination = `${target}/${entry.name}`
    if (['api', 'web', 'blackbox'].includes(entry.name) && entry.isDirectory()) return mounts(path, destination)
    return ['--mount', `type=bind,src=${path},dst=${destination},readonly`]
  })
}
function sourceHash() {
  const digest = createHash('sha256')
  function visit(path, projectRoot = false) {
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if ((projectRoot && excluded.has(entry.name)) || entry.name === '.git' || entry.name.startsWith('.env') || entry.isSymbolicLink()) continue
      const file = join(path, entry.name)
      if (entry.isDirectory()) visit(file)
      else if (entry.isFile()) { digest.update(relative(root, file)); digest.update(readFileSync(file)) }
    }
  }
  for (const project of ['api', 'web', 'scripts']) visit(join(root, project), true)
  return digest.digest('hex')
}
function storage(name) {
  atomic(join(home, `${name}.json`), { time: new Date().toISOString(), docker: docker('system', 'df', '-v').stdout, filesystem: run(['df', '-k', home]).stdout })
}
function prepareImage() {
  const digest = createHash('sha256')
  digest.update(JSON.stringify(baseTags))
  for (const name of inputs) { digest.update(name); digest.update(readFileSync(join(root, name))) }
  const imageKey = digest.digest('hex')
  return lock(join(home, 'images.lock'), () => {
    const record = join(home, 'images', `${imageKey}.json`)
    if (existsSync(record)) { const saved = json(record); if (inspect(saved.imageId, 'image')) return saved }
    storage('storage-before-image')
    const bases = {}
    for (const [role, tag] of Object.entries(baseTags)) {
      console.error(`Preparing versioned base ${tag}`)
      docker('pull', tag)
      const resource = inspect(tag, 'image')
      if (!resource.RepoDigests?.length) throw new Error('Base image has no immutable repository digest')
      bases[role] = resource.RepoDigests[0]
    }
    atomic(join(home, 'bases.json'), bases)
    storage('storage-after-bases')
    const builder = 'balcao-runtime-v1'
    const builderRecord = join(home, 'builder.json')
    if (dockerTry('buildx', 'inspect', builder).status === 0) {
      if (!existsSync(builderRecord) || json(builderRecord).name !== builder || json(builderRecord).owner !== 'balcao/runtime-v1') throw new Error('Existing builder has no matching ownership record')
    } else docker('buildx', 'create', '--name', builder, '--driver', 'docker-container')
    atomic(join(home, 'builder.json'), { name: builder, owner: 'balcao/runtime-v1', cache: `buildx_buildkit_${builder}0_state` })
    const stage = mkdtempSync(join(privateDir(join(home, 'staging')), 'image-'))
    try {
      copyFileSync(join(root, 'Dockerfile'), join(stage, 'Dockerfile'))
      for (const name of inputs.filter(name => name !== 'Dockerfile')) {
        const target = join(stage, name.includes('/') ? name : `root/${name}`)
        mkdirSync(dirname(target), { recursive: true }); copyFileSync(join(root, name), target)
      }
      const build = dockerTry('buildx', 'build', '--builder', builder, '--load', '--provenance=false', '--build-arg', `NODE_BASE=${bases.node}`, '--label', `${prefix}image-key=${imageKey}`, '--tag', `balcao-runtime:${imageKey}`, stage)
      const log = join(home, `build-${imageKey}.log`)
      writeFileSync(log, build.stdout + build.stderr, { mode: 0o600 })
      if (build.status !== 0) throw new Error(`Shared image build failed; see ${log}`)
    } finally { rmSync(stage, { recursive: true }) }
    const image = { imageId: inspect(`balcao-runtime:${imageKey}`, 'image').Id, imageKey, postgresImage: bases.postgres }
    atomic(record, image); storage('storage-after-image')
    return image
  })
}
function port(resource, number) {
  const bindings = resource.NetworkSettings.Ports[`${number}/tcp`]
  if (!bindings?.length || bindings.some(binding => !['127.0.0.1', '::1'].includes(binding.HostIp))) throw new Error('Published ports must bind only to loopback')
  return Number(bindings[0].HostPort)
}
async function wait(predicate, description, seconds = 90) {
  const deadline = Date.now() + seconds * 1000
  while (Date.now() < deadline) {
    try { if (await predicate()) return } catch {}
    await new Promise(resolveWait => setTimeout(resolveWait, 250))
  }
  throw new Error(`Readiness timeout: ${description}`)
}
async function httpReady(url) { const response = await fetch(url, { signal: AbortSignal.timeout(2000) }); await response.arrayBuffer(); return response.status === 200 }

async function up() {
  const image = prepareImage(), fingerprint = sourceHash()
  const old = existsSync(stateFile) ? json(stateFile) : {}
  if (old.ready === true && old.imageId === image.imageId && old.sourceHash === fingerprint) {
    const resources = ['api', 'web', 'worker', 'database'].map(role => inspect(old[role].containerId))
    if (resources.every(resource => resource?.State.Running)) {
      resources.forEach(own)
      try {
        if (await httpReady(`${old.apiUrl}/api/health`) && await httpReady(old.webUrl)) return old
      } catch {}
    }
  }
  const uploadsDirectory = privateDir(join(directory, 'uploads')), secretFile = join(directory, 'secret.json')
  if (!existsSync(secretFile)) atomic(secretFile, { jwt: randomBytes(32).toString('hex') })
  const secret = json(secretFile).jwt, networkName = `balcao-${instanceId}`
  const network = inspect(networkName, 'network')
  if (network) own(network); else docker('network', 'create', ...labels('network'), networkName)
  const name = `balcao_${instanceId}`, volumeName = `balcao-${instanceId}-db`
  const volume = inspect(volumeName, 'volume')
  if (volume) own(volume); else docker('volume', 'create', ...labels('db'), volumeName)
  let db = inspect(`balcao-${instanceId}-db`)
  if (db) { own(db); if (!db.State.Running) docker('start', db.Id); db = inspect(db.Id) }
  else {
    const id = docker('run', '-d', '--name', `balcao-${instanceId}-db`, ...labels('db'), '--network', networkName, '--network-alias', 'db', '-p', '127.0.0.1::5432', '-e', 'POSTGRES_USER=balcao', '-e', 'POSTGRES_PASSWORD=balcao', '-e', `POSTGRES_DB=${name}`, '--mount', `type=volume,src=${volumeName},dst=/var/lib/postgresql/data`, image.postgresImage).stdout.trim()
    db = inspect(id)
  }
  await wait(() => dockerTry('exec', db.Id, 'pg_isready', '-U', 'balcao', '-d', name).status === 0, 'database')
  removeContainers(['api', 'web', 'worker'])
  const generation = token(), configDirectory = privateDir(join(directory, 'config'))
  const meta = { ...image, instanceId, sourceHash: fingerprint, stateDirectory: directory, uploadsDirectory,
    database: { name, containerId: db.Id, volumeName, hostPort: port(db, 5432) } }
  const appMounts = mounts(root, '/workspace')
  for (const [role, internalPort] of [['api', 4000], ['web', 5173], ['worker', null]]) {
    const args = ['run', '-d', '--name', `balcao-${instanceId}-${role}`, ...labels(role), '--network', networkName,
      '--mount', `type=bind,src=${configDirectory},dst=/runtime,readonly`, '--mount', `type=bind,src=${uploadsDirectory},dst=/uploads`, ...appMounts]
    if (internalPort) args.push('-p', `127.0.0.1::${internalPort}`)
    const id = docker(...args, image.imageId, 'node', '/workspace/scripts/runtime-entry.mjs', role, generation).stdout.trim()
    meta[role] = { containerId: id }
    if (internalPort) meta[`${role}Url`] = `http://localhost:${port(inspect(id), internalPort)}`
  }
  atomic(stateFile, { ...meta, ready: false })
  const env = { DATABASE_URL: `postgresql://balcao:balcao@db:5432/${name}`, JWT_SECRET: secret, WEB_ORIGIN: meta.webUrl,
    VITE_API_URL: meta.apiUrl, PORT: '4000', UPLOAD_DIR: '/uploads', AI_MODE: 'fake', TRIAGE_INTERVAL_MS: '1000', NODE_ENV: 'development' }
  for (const command of [['node', 'node_modules/prisma/build/index.js', 'migrate', 'deploy'], ['node', 'node_modules/tsx/dist/cli.mjs', 'prisma/seed.ts']]) {
    const args = ['run', '--rm', ...labels('migration'), '--network', networkName, '-w', '/workspace/api', ...appMounts]
    for (const [key, value] of Object.entries(env)) args.push('-e', `${key}=${value}`)
    const result = docker(...args, image.imageId, ...command)
    process.stderr.write(result.stdout)
  }
  for (const role of ['api', 'web', 'worker']) atomic(join(configDirectory, `${role}.json`), { generation, env })
  await wait(() => httpReady(`${meta.apiUrl}/api/health`), 'API/database')
  await wait(() => httpReady(meta.webUrl), 'web')
  if (!inspect(meta.worker.containerId).State.Running) throw new Error('Worker stopped during startup')
  atomic(stateFile, { ...meta, ready: true })
  return meta
}
function down() {
  removeContainers()
  const ids = docker('network', 'ls', '-q', '--filter', `label=${prefix}instance=${instanceId}`).stdout.trim().split(/\s+/).filter(Boolean)
  for (const id of ids) { own(inspect(id, 'network')); docker('network', 'rm', id) }
  return { instanceId, dataPreserved: true }
}
function gateTarget(args) {
  if (args.length && (args.length !== 2 || args[0] !== '--root')) throw new Error('Usage: bash scripts/gates.sh [--root <directory>]')
  const target = resolve(args[1] || root)
  if (!existsSync(target) || !['api/package.json', 'web/package.json', 'api/src', 'web/src'].every(name => existsSync(join(target, name)))) throw new Error(`Invalid root directory: ${target}; API and web source trees and manifests are required`)
  return realpathSync(target)
}
async function hostToolsReady(target) {
  try {
    const fromHarness = createRequire(join(root, 'scripts/gates.mjs'))
    for (const name of ['typescript', 'eslint', 'typescript-eslint', 'knip']) await import(pathToFileURL(fromHarness.resolve(name)).href)
    if (!existsSync(join(root, 'node_modules/knip/bin/knip.js'))) return false
    if (!existsSync(join(target, 'api/node_modules/vitest/vitest.mjs'))) return false
    for (const project of ['api', 'web']) {
      const projectRoot = join(target, project)
      createRequire(join(projectRoot, 'package.json')).resolve('typescript')
      const lockFile = join(projectRoot, 'package-lock.json')
      if (!existsSync(lockFile)) continue
      // Locked inputs describe the installed baseline. A package.json mutation
      // without its lock is analysis data, not a demand to install a new package.
      const baseline = json(lockFile).packages?.[''] || {}
      for (const name of Object.keys({ ...baseline.dependencies, ...baseline.devDependencies })) {
        if (!existsSync(join(projectRoot, 'node_modules', name, 'package.json'))) return false
      }
    }
    return true
  } catch { return false }
}
async function dispatchGates(args) {
  const target = gateTarget(args)
  if (await hostToolsReady(target)) return run([process.execPath, join(root, 'scripts/gates.mjs'), ...args], { check: false, stdio: 'inherit' }).status ?? 1
  return gates(args)
}
function gates(args) {
  const target = gateTarget(args)
  if (!existsSync(stateFile)) throw new Error('Prepared harness image unavailable; run bash scripts/up.sh first')
  const meta = json(stateFile)
  if (!inspect(meta.imageId, 'image')) throw new Error('Prepared harness image unavailable; run bash scripts/up.sh first')
  const result = run(['docker', 'run', '--rm', '-w', '/harness', ...mounts(root, '/harness'), ...mounts(realpathSync(target), '/workspace'), meta.imageId, 'node', '/harness/scripts/gates.mjs', '--root', '/workspace'], { check: false, stdio: 'inherit' })
  return result.status ?? 1
}

process.umask(0o077)
const [action, ...args] = process.argv.slice(2)
try {
  if (action === 'gates') process.exitCode = gates(args)
  else if (action === 'dispatch-gates') process.exitCode = await dispatchGates(args)
  else {
    if (!['up', 'down'].includes(action) || (args.length && (args.length !== 1 || args[0] !== '--json'))) throw new Error('Usage: bash scripts/{up,down}.sh [--json]')
    const result = await lock(join(directory, 'operation.lock'), () => action === 'up' ? up() : down())
    const { ready, ...publicResult } = result
    if (args.length) console.log(JSON.stringify(publicResult))
    else if (action === 'up') console.log(`API: ${result.apiUrl}\nWeb: ${result.webUrl}\nDatabase: ${result.database.name}\nUploads: ${result.uploadsDirectory}`)
    else console.log('Stopped this copy; database and uploads preserved.')
  }
} catch (error) { console.error(`Balcão runtime: ${error.message}`); process.exitCode = 1 }
