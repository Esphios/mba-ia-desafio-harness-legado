import assert from 'node:assert/strict'
import { mkdir, writeFile, readFile, realpath, unlink } from 'node:fs/promises'
import { readdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { randomUUID, randomBytes, createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { checked, command, cli, docker, inspect } from './w2-support.mjs'
import { root as harness } from './w3-unit-ledger.mjs'

export const referenceSha = '30cd136dfe8687e6ac1e73f5a253817a704978c9'
export async function preflightFixtures(mode) {
  assert.ok(['record', 'verify'].includes(mode))
  const base = process.env.W3_EVIDENCE_DIR || resolve(harness, '../balcao-w3-evidence-20261206')
  assert.ok(!resolve(base).includes('balcao-w2-evidence-'), 'W2 evidence is closed')
  await mkdir(base, { recursive: true })
  const report = { mode, status: 'BLOCKED', node: process.version, argv: process.argv, fixtures: [] }
  const path = join(base, `preflight-${Date.now()}.json`)
  try {
    assert.equal((await checked(['git', '-C', harness, 'status', '--porcelain'])).trim(), '', 'protocol/candidate checkout must be committed and clean')
    const home = join(process.env.XDG_DATA_HOME || join(homedir(), '.local/share'), 'balcao/runtime-v1')
    const bases = JSON.parse(await readFile(join(home, 'bases.json'), 'utf8'))
    const builder = JSON.parse(await readFile(join(home, 'builder.json'), 'utf8'))
    assert.equal(builder.owner, 'balcao/runtime-v1'); assert.equal(builder.name, 'balcao-runtime-v1')
    await docker('buildx', 'inspect', builder.name) // read only; no bootstrap/build/pull
    await inspect(builder.cache, 'volume')
    report.cache = { home, builder: builder.name, cacheVolume: builder.cache, nodeImage: (await inspect(bases.node, 'image')).Id, postgresImage: (await inspect(bases.postgres, 'image')).Id }
    const imageIds = () => docker('image', 'ls', '--quiet', '--no-trunc')
    report.images = (await imageIds()).trim().split(/\s+/).sort()
    for (const variable of ['W3_RUNTIME_FIXTURE', 'W3_SECOND_RUNTIME_FIXTURE']) {
      assert.ok(process.env[variable], `provide ${variable}`)
      const source = await realpath(process.env[variable])
      assert.ok(source !== harness && !source.startsWith(harness + '/'))
      assert.ok(!report.fixtures.some(value => source.startsWith(value.source + '/') || value.source.startsWith(source + '/') || value.source === source), 'two distinct canonical namespaces are required')
      assert.equal((await checked(['git', '-C', source, 'rev-parse', 'HEAD'])).trim(), referenceSha)
      assert.equal((await checked(['git', '-C', source, 'status', '--porcelain'])).trim(), '')
      const instance = createHash('sha256').update(source).digest('hex').slice(0, 20)
      assert.equal((await docker('ps', '-aq', '--filter', `label=io.balcao.instance=${instance}`)).trim(), '', 'owned fixture must already be down')
      const stateDirectory = join(home, 'instances', instance)
      const meta = JSON.parse(await readFile(join(stateDirectory, 'state.json'), 'utf8'))
      assert.equal(meta.instanceId, instance)
      assert.equal(meta.database.name, `balcao_${instance}`)
      assert.equal(meta.database.volumeName, `balcao-${instance}-db`)
      assert.equal(await realpath(meta.stateDirectory), await realpath(stateDirectory))
      const uploads = await realpath(meta.uploadsDirectory)
      assert.ok(uploads.startsWith(await realpath(stateDirectory) + '/'))
      const recipe = createHash('sha256').update(JSON.stringify({ node: 'node:24.22.3-bookworm-slim', postgres: 'postgres:16.11-bookworm' }))
      for (const file of ['Dockerfile', 'package.json', 'package-lock.json', ...['api', 'web', 'blackbox'].flatMap(project => [`${project}/package.json`, `${project}/package-lock.json`]), 'api/prisma/schema.prisma']) { recipe.update(file); recipe.update(await readFile(join(source, file))) }
      const key = recipe.digest('hex')
      assert.equal(meta.imageKey, key, 'reference inputs must match the already prepared recipe')
      const cache = JSON.parse(await readFile(join(home, 'images', `${key}.json`), 'utf8'))
      assert.equal(cache.imageId, meta.imageId)
      const image = await inspect(meta.imageId, 'image')
      assert.equal(image.Id, meta.imageId); assert.equal(image.Config.Labels['io.balcao.image-key'], key)
      assert.equal(cache.postgresImage, bases.postgres)
      const volume = await inspect(meta.database.volumeName, 'volume')
      assert.equal(volume.Labels['io.balcao.instance'], instance); assert.equal(volume.Labels['io.balcao.root'], source)
      report.fixtures.push({ variable, source, sha: referenceSha, instance, stateDirectory, uploads, imageId: image.Id, imageKey: key, databaseVolume: volume.Name, databaseName: meta.database.name })
    }
    assert.equal(report.fixtures[0].imageId, report.fixtures[1].imageId)
    report.status = 'PASS'
    await writeFile(path, JSON.stringify(report, null, 2))
    return { ...report, path }
  } catch (error) {
    report.reason = error.message
    await writeFile(path, JSON.stringify(report, null, 2))
    throw new Error(`W3 infrastructure: preflight BLOCKED; no provision attempted; ${error.message}; ${path}`)
  }
}
export async function prepareSource(mode, variable = 'W3_RUNTIME_FIXTURE', preflight) {
  preflight ||= await preflightFixtures(mode)
  assert.equal((await checked(['git', '-C', harness, 'status', '--porcelain'])).trim(), '', 'W3 infrastructure: protocol/candidate checkout must be committed and clean')
  assert.ok(process.env[variable], `W3 infrastructure: provide existing disposable ${variable}`)
  const source = await realpath(process.env[variable])
  assert.equal(preflight.fixtures.find(value => value.variable === variable)?.source, source)
  assert.notEqual(source, harness); assert.ok(!source.startsWith(harness + '/'))
  assert.equal((await checked(['git', '-C', source, 'rev-parse', 'HEAD'])).trim(), referenceSha, 'W3 infrastructure: existing fixture must be pinned to the real 30cd reference')
  assert.equal((await checked(['git', '-C', source, 'status', '--porcelain'])).trim(), '')
  const instance = (await import('node:crypto')).createHash('sha256').update(source).digest('hex').slice(0, 20)
  assert.equal((await docker('ps', '-q', '--filter', `label=io.balcao.instance=${instance}`)).trim(), '', 'W3 infrastructure: fixture must be down; never take over an active copy')
  const originals = new Map()
  const materialSha = mode === 'record' ? referenceSha : (await checked(['git', '-C', harness, 'rev-parse', 'HEAD'])).trim()
  async function restore() {
    for (const [path, bytes] of originals) {
      if (bytes === null) { if (existsSync(path)) await unlink(path) }
      else { await mkdir(resolve(path, '..'), { recursive: true }); await writeFile(path, bytes) }
    }
    assert.equal((await checked(['git', '-C', source, 'status', '--porcelain'])).trim(), '', 'W3 cleanup: restore the original reference bytes')
  }
  if (mode === 'verify') {
    const paths = async root => (await checked(['git', '-C', root, 'ls-files', '-z', '--', 'api', 'web'])).split('\0').filter(Boolean)
    const candidate = await paths(harness), baseline = await paths(source)
    for (const file of ['api/package.json', 'api/package-lock.json', 'web/package.json', 'web/package-lock.json', 'api/prisma/schema.prisma', 'api/prisma/seed.ts', 'api/src/config/env.ts', 'web/vite.config.ts']) assert.deepEqual(await readFile(join(harness, file)), await readFile(join(source, file)), `W3 ownership: preserve W2 inputs/interface ${file}`)
    try {
      for (const file of new Set([...candidate, ...baseline])) {
        const target = resolve(source, file)
        assert.ok(target.startsWith(source + '/'))
        originals.set(target, existsSync(target) ? await readFile(target) : null)
        if (candidate.includes(file)) { await mkdir(resolve(target, '..'), { recursive: true }); await writeFile(target, await readFile(join(harness, file))) }
        else if (existsSync(target)) await unlink(target)
      }
    } catch (error) { await restore(); throw error }
  }
  return { source, sha: materialSha, referenceSha, instance, restore }
}
export async function openRuntime(mode) {
  const preflight = await preflightFixtures(mode)
  const base = process.env.W3_EVIDENCE_DIR || resolve(harness, '../balcao-w3-evidence-20261206')
  const directory = join(base, `${mode}-${Date.now()}`)
  let prepared, source, sha, instance, meta, apiId, database, attemptedUp = false
  const runId = randomUUID(), contractId = `w3-${runId}`, origin = 'http://localhost:61234'
  const secret = randomBytes(32).toString('hex')
  const uploads = join(directory, 'uploads')
  let config
  async function close() {
    const failures = []
    if (apiId) try {
      const actual = await inspect(apiId)
      assert.equal(actual.Config.Labels['io.balcao.instance'], contractId)
      assert.equal(actual.Config.Labels['io.balcao.root'], source)
      const logs = await command(['docker', 'logs', apiId])
      await writeFile(join(directory, 'contract-api.log'), logs.stdout + logs.stderr)
      await docker('rm', '-f', apiId)
      apiId = undefined
    } catch (error) { failures.push(error.message) }
    if (meta) try {
      const db = await inspect(meta.database.containerId)
      assert.equal(db.Config.Labels['io.balcao.instance'], instance)
      if (!db.State.Running) await docker('start', meta.database.containerId)
    } catch (error) { failures.push(error.message) }
    try {
      if (attemptedUp) await writeFile(join(directory, 'selective-down.log'), JSON.stringify(await cli(source, 'down')))
    } catch (error) { failures.push(error.message) }
    try { if (prepared) await prepared.restore() } catch (error) { failures.push(error.message) }
    if (existsSync(directory)) {
      try { await writeFile(join(directory, 'after-docker.log'), await docker('system', 'df', '-v')) } catch (error) { failures.push(error.message) }
      try { await writeFile(join(directory, 'preserved-data.json'), JSON.stringify({ database, uploads, source, instance, note: 'No DROP, volume removal or upload-directory removal' }, null, 2)) } catch (error) { failures.push(error.message) }
    }
    assert.deepEqual(failures, [], 'W3 cleanup: attempt every owned resource and byte restoration')
  }
  try {
    prepared = await prepareSource(mode, 'W3_RUNTIME_FIXTURE', preflight)
    ;({ source, sha, instance } = prepared)
    await mkdir(directory, { recursive: true, mode: 0o700 })
    await writeFile(join(directory, 'before-docker.log'), await docker('system', 'df', '-v'))
    await mkdir(uploads, { mode: 0o700 })
    attemptedUp = true
    meta = await cli(source, 'up')
    assert.equal(meta.imageId, preflight.fixtures[0].imageId)
    assert.deepEqual((await docker('image', 'ls', '--quiet', '--no-trunc')).trim().split(/\s+/).sort(), preflight.images, 'prepared up must not create/pull/build images')
    config = join(meta.stateDirectory, 'w3-contracts', runId, 'config')
    assert.ok(!config.startsWith(source + '/') && !config.startsWith(directory + '/'))
    await mkdir(config, { recursive: true, mode: 0o700 })
    const db = await inspect(meta.database.containerId)
    assert.equal(db.Config.Labels['io.balcao.instance'], instance)
    assert.equal(db.Config.Labels['io.balcao.root'], source)
    const network = Object.values(db.NetworkSettings.Networks)[0].NetworkID
    const networkData = await inspect(network, 'network')
    assert.equal(networkData.Labels['io.balcao.instance'], instance)
    database = `w3_${runId.replaceAll('-', '')}`
    await docker('exec', meta.database.containerId, 'psql', '-U', 'balcao', '-d', meta.database.name, '-v', 'ON_ERROR_STOP=1', '-c', `CREATE DATABASE "${database}" OWNER balcao`)
    const sql = async statement => {
      const value = (await docker('exec', meta.database.containerId, 'psql', '-U', 'balcao', '-d', database, '-v', 'ON_ERROR_STOP=1', '-A', '-t', '-c', statement)).trim()
      return value
    }
    const appMounts = readdirSync(join(source, 'api'), { withFileTypes: true }).filter(entry => !['node_modules', 'dist', 'coverage', '.git'].includes(entry.name) && !entry.name.startsWith('.env') && !entry.isSymbolicLink()).flatMap(entry => ['--mount', `type=bind,src=${join(source, 'api', entry.name)},dst=/workspace/api/${entry.name},readonly`])
    const url = `postgresql://balcao:balcao@db:5432/${database}?connect_timeout=1&pool_timeout=1`
    for (const args of [['node', 'node_modules/prisma/build/index.js', 'migrate', 'deploy'], ['node', 'node_modules/tsx/dist/cli.mjs', 'prisma/seed.ts']]) {
      await docker('run', '--rm', '--label', `io.balcao.instance=${contractId}`, '--label', `io.balcao.root=${source}`, '--label', 'io.balcao.role=w3-setup', '--network', network, '-w', '/workspace/api', '-e', `DATABASE_URL=${url}`, ...appMounts, meta.imageId, ...args)
    }
    // Stable dates remove SQL ties without changing any application database.
    await sql(`UPDATE "Ticket" SET "createdAt" = CASE right(id,1) WHEN '1' THEN '2024-01-01T00:00:01Z'::timestamp WHEN '2' THEN '2024-01-01T00:00:02Z'::timestamp ELSE '2024-01-01T00:00:03Z'::timestamp END, "updatedAt" = '2024-01-01T00:00:04Z'; UPDATE "Reply" SET "createdAt" = CASE right(id,1) WHEN '1' THEN '2024-01-01T00:00:01Z'::timestamp WHEN '2' THEN '2024-01-01T00:00:02Z'::timestamp ELSE '2024-01-01T00:00:03Z'::timestamp END`)
    apiId = (await docker('run', '-d', '--label', `io.balcao.instance=${contractId}`, '--label', `io.balcao.root=${source}`, '--label', 'io.balcao.role=w3-contract-api', '--network', network, '-p', '127.0.0.1::4000', '--mount', `type=bind,src=${config},dst=/runtime,readonly`, '--mount', `type=bind,src=${uploads},dst=/w3-uploads`, '--mount', `type=bind,src=${join(source, 'scripts/runtime-entry.mjs')},dst=/w3-entry.mjs,readonly`, ...appMounts, meta.imageId, 'node', '/w3-entry.mjs', 'api', runId)).trim()
    const api = await inspect(apiId)
    const ports = api.NetworkSettings.Ports['4000/tcp']
    assert.ok(ports.length && ports.every(value => ['127.0.0.1', '::1'].includes(value.HostIp)))
    const apiUrl = `http://localhost:${ports[0].HostPort}`
    await writeFile(join(config, 'api.json'), JSON.stringify({ generation: runId, env: { DATABASE_URL: url, JWT_SECRET: secret, WEB_ORIGIN: origin, PORT: '4000', UPLOAD_DIR: '/w3-uploads', NODE_ENV: 'development', AI_MODE: 'fake' } }), { mode: 0o600 })
    const deadline = Date.now() + 30000
    while (true) {
      try { if ((await fetch(apiUrl + '/api/health', { signal: AbortSignal.timeout(2000) })).status === 200) break } catch {}
      assert.ok(Date.now() < deadline, 'W3 infrastructure: contract API readiness timeout')
      await new Promise(resolveWait => setTimeout(resolveWait, 100))
    }
    await writeFile(join(directory, 'provenance.json'), JSON.stringify({ sha, referenceSha, source, imageId: meta.imageId, imageKey: meta.imageKey, database, apiUrl, origin, contractId, argv: process.argv }, null, 2))
    return {
      sha, source, directory, uploads, secret, origin, apiUrl, sql, close,
      async dbOnline(online) {
        const actual = await inspect(meta.database.containerId)
        assert.equal(actual.Config.Labels['io.balcao.instance'], instance)
        await docker(online ? 'start' : 'stop', meta.database.containerId)
        if (online) {
          const deadline = Date.now() + 15000
          while (true) {
            const result = await command(['docker', 'exec', meta.database.containerId, 'pg_isready', '-U', 'balcao', '-d', database])
            if (result.status === 0) break
            assert.ok(Date.now() < deadline, 'W3 infrastructure: owned DB recovery timeout')
            await new Promise(resolveWait => setTimeout(resolveWait, 100))
          }
        }
      },
    }
  } catch (error) { await close(); throw error }
}
