import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile, writeFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { assertMetadata, assertOwned, assertStopped, assertUploads, checked, cli, command, createEvidenceDirectory, docker, health, inspect, login, officialBlackbox, prepareCopies, request, runBrowser, snapshot, storage, upFile, downFile } from './w2-support.mjs'

test('W2 real runtime acceptance in two isolated worktrees', { timeout: 1800000 }, async t => {
  assert.ok(existsSync(upFile), 'W2-A01: scripts/up.sh must provide the required clean-clone startup')
  assert.ok(existsSync(downFile), 'W2-A05: scripts/down.sh must provide selective teardown')
  const directory = await createEvidenceDirectory()
  await docker('version')
  await storage(directory, 'before-resources')
  const copies = await prepareCopies(directory)
  let a, b, browser
  async function stage(name, run) {
    let passed = false
    await t.test(name, async () => { await run(); passed = true })
    assert.ok(passed, `${name}: stop after a failed stage; see its real evidence`)
  }
  try {
    await stage('W2-A01 one command from clean clone starts all components', async () => {
      a = await cli(copies.a, 'up')
      assertMetadata(a)
      await health(a)
      await assertOwned(a, copies.a)
      for (const role of ['customer', 'agent', 'admin']) await login(a, role)
      assert.equal(existsSync(join(copies.a, 'node_modules')), false, 'up must not require/install host tool libraries')
      assert.equal(existsSync(join(copies.a, 'api/.env')), false)
      assert.ok(!a.stateDirectory.startsWith(copies.a + '/'))
      assert.ok(!a.uploadsDirectory.startsWith(copies.a + '/'))
      await writeFile(join(directory, 'a-public-metadata.json'), JSON.stringify(a, null, 2))
      await storage(directory, 'after-first-image-and-copy')
    })

    await stage('W2-A02 re-up and simultaneous up preserve seed and user state', async () => {
      const token = await login(a, 'customer')
      const listing = await request(a, '/api/tickets', { token })
      const original = listing.data.items.find(item => item.status === 'resolved')
      assert.ok(original, 'original seed contains a resolved ticket')
      const reply = await request(a, `/api/tickets/${original.id}/replies`, { token, method: 'POST', json: { body: 'W2 preserve this customer conversation across startup.' } })
      assert.equal(reply.status, 201)
      const email = `ordinary-${Date.now()}@w2.test`, password = 'W2Ordinary@123'
      const registered = await request(a, '/api/auth/register', { method: 'POST', json: { name: 'Cliente comum W2', email, password } })
      assert.equal(registered.status, 201)
      const ordinaryLogin = await request(a, '/api/auth/login', { method: 'POST', json: { email, password } })
      assert.equal(ordinaryLogin.status, 200)
      const ordinaryToken = ordinaryLogin.data.token
      const changedName = 'Carlos W2 preservado'
      await docker('exec', a.database.containerId, 'psql', '-U', 'balcao', '-d', a.database.name, '-c', `UPDATE "User" SET name = '${changedName}' WHERE email = 'cliente@balcao.dev'`)
      const created = await request(a, '/api/tickets', { token: ordinaryToken, method: 'POST', json: { title: 'Chamado comum W2', description: 'Este registro comum precisa sobreviver às subidas.' } })
      assert.equal(created.status, 201)
      const before = await snapshot(a)
      assert.ok(before.users.some(user => user.id === registered.data.id && user.email === email))
      assert.ok(before.users.some(user => user.email === 'cliente@balcao.dev' && user.name === changedName))
      const repeated = await cli(copies.a, 'up')
      assert.equal(repeated.instanceId, a.instanceId)
      assert.equal(repeated.apiUrl, a.apiUrl)
      assert.equal(repeated.webUrl, a.webUrl)
      assert.equal(repeated.imageId, a.imageId)
      assert.deepEqual(await snapshot(repeated), before)
      const preserved = await request(repeated, `/api/tickets/${original.id}`, { token })
      assert.equal(preserved.data.status, 'open')
      assert.ok(preserved.data.replies.some(item => item.id === reply.data.id))
      assert.equal((await request(repeated, `/api/tickets/${created.data.id}`, { token: ordinaryToken })).status, 200)
      const concurrent = await Promise.all([cli(copies.a, 'up'), cli(copies.a, 'up')])
      for (const meta of concurrent) { assert.equal(meta.instanceId, a.instanceId); assert.equal(meta.worker.containerId, repeated.worker.containerId) }
      assert.deepEqual(await snapshot(a), before)
      await assertOwned(a, copies.a)
    })

    await stage('W2-A03 a second worktree reuses image and isolates resources', async () => {
      b = await cli(copies.b, 'up')
      assertMetadata(b)
      await health(b)
      await assertOwned(b, copies.b)
      assert.notEqual(a.instanceId, b.instanceId)
      assert.equal(a.imageId, b.imageId)
      assert.equal(a.imageKey, b.imageKey)
      assert.notEqual(a.database.name, b.database.name)
      assert.notEqual(a.database.volumeName, b.database.volumeName)
      assert.notEqual(a.database.containerId, b.database.containerId)
      assert.notEqual(a.worker.containerId, b.worker.containerId)
      assert.notEqual(a.uploadsDirectory, b.uploadsDirectory)
      const ports = [new URL(a.apiUrl).port, new URL(a.webUrl).port, String(a.database.hostPort), new URL(b.apiUrl).port, new URL(b.webUrl).port, String(b.database.hostPort)]
      assert.equal(new Set(ports).size, ports.length)
      const tokenA = await login(a, 'customer')
      assert.equal((await request(b, '/api/auth/me', { token: tokenA })).status, 401, 'copies use distinct private JWT secrets')
      await storage(directory, 'after-two-copies')
    })

    await stage('W2-CFG configured CORS is importable without DATABASE_URL', async () => {
      const code = "delete process.env.DATABASE_URL; import('./src/config/env.ts').then(m => { const value = (m.getCorsOrigin ?? m.default?.getCorsOrigin)(); if (value !== process.env.WEB_ORIGIN) process.exit(4); console.log('config getter independent from DB') })"
      const output = await docker('exec', '-w', '/workspace/api', '-e', `WEB_ORIGIN=${a.webUrl}`, a.api.containerId, 'node', 'node_modules/tsx/dist/cli.mjs', '--eval', code)
      assert.match(output, /config getter independent from DB/)
      const response = await fetch(`${a.apiUrl}/api/health`, { headers: { Origin: a.webUrl } })
      assert.equal(response.headers.get('access-control-allow-origin'), a.webUrl)
    })

    await stage('W2-A04 real browsers create, triage, upload, download and isolate', async () => {
      browser = await runBrowser(directory, a, b)
      assert.ok(browser.triageA <= 15000 && browser.triageB <= 15000)
      const tokenA = await login(a, 'customer'), tokenB = await login(b, 'customer')
      assert.equal((await request(b, `/api/tickets/${browser.ticketA}`, { token: tokenB })).status, 404)
      assert.equal((await request(a, `/api/tickets/${browser.ticketB}`, { token: tokenA })).status, 404)
      await assertUploads(a, b, browser.attachment, tokenA, browser.attachmentText)
      await assertUploads(b, a, browser.attachmentB, tokenB, browser.attachmentTextB)
    })

    await stage('W2-H01 prepared Docker gates see fresh source and unlocked manifest mutations', async () => {
      const original = await readFile(join(copies.a, 'api/package.json'), 'utf8')
      const files = {
        'api/src/services/w2-gate-type.ts': "export const invalid: number = 'wrong'\n",
        'web/src/w2-gate-any.ts': 'export function echo(value: any): any { return value }\n',
        'web/src/w2-gate-env.ts': 'export const mode = import.meta.env.MODE\n',
        'api/w2-gate-data.json': '{"probe":1}\n',
        'web/w2-gate.config.ts': "import data from '../api/w2-gate-data.json'\nconsole.log(data)\n",
      }
      const beforeImages = (await docker('image', 'ls', '--no-trunc', '--quiet')).trim().split(/\s+/).sort()
      try {
        for (const [file, data] of Object.entries(files)) await writeFile(join(copies.a, file), data)
        const changed = JSON.parse(original)
        changed.dependencies['left-pad'] = '1.3.0'
        await writeFile(join(copies.a, 'api/package.json'), JSON.stringify(changed))
        const result = await command(['bash', join(copies.a, 'scripts/gates.sh')], { cwd: copies.a })
        await writeFile(join(directory, 'docker-gates-mutations.log'), result.stdout + result.stderr)
        assert.equal(result.timedOut, false, 'a timed-out command is infrastructure failure, not successful detection')
        assert.equal(result.signal, null)
        assert.ok(Number.isInteger(result.status) && result.status !== 0, 'gates must terminate normally with a numeric nonzero exit')
        assert.notEqual(result.status, 0)
        assert.doesNotMatch(result.stdout + result.stderr, /infrastructure failure:/i)
        const rows = result.stdout.split(/\r?\n/)
        for (const line of ['G1 api/src/services/w2-gate-type.ts', 'G2 web/src/w2-gate-any.ts', 'G5 web/src/w2-gate-env.ts', 'G8 web/w2-gate.config.ts']) assert.ok(rows.some(row => row === line || row.startsWith(line + ' ')), line)
        assert.ok(rows.some(row => row.startsWith('G10 api/package.json ') && row.includes('left-pad')))
        assert.deepEqual((await docker('image', 'ls', '--no-trunc', '--quiet')).trim().split(/\s+/).sort(), beforeImages, 'gates must not build/pull an image for kit mutations')
        assert.equal((await inspect(a.api.containerId)).Image, a.imageId)
        for (const path of ['node_modules', 'api/node_modules', 'web/node_modules']) assert.equal(existsSync(join(copies.a, path)), false)
      } finally {
        await writeFile(join(copies.a, 'api/package.json'), original)
        for (const file of Object.keys(files)) await unlink(join(copies.a, file))
      }
    })

    await stage('W2-H02 source change restarts current code without a new image', async () => {
      const file = join(copies.a, 'api/src/main.ts'), original = await readFile(file, 'utf8')
      const marker = `W2_CURRENT_SOURCE_${Date.now()}`
      const before = await snapshot(a)
      try {
        await writeFile(file, original + `\nconsole.log('${marker}')\n`)
        const changed = await cli(copies.a, 'up')
        assert.equal(changed.imageId, a.imageId)
        assert.notEqual(changed.sourceHash, a.sourceHash)
        assert.ok((await docker('logs', changed.api.containerId)).includes(marker), 'the running process must execute current source')
        assert.deepEqual(await snapshot(changed), before)
        a = changed
      } finally { await writeFile(file, original) }
      a = await cli(copies.a, 'up')
      await health(a)
      await assertOwned(a, copies.a)
    })

    await stage('W2-A05 selective down, restart and reasonable partial recovery', async () => {
      const before = await snapshot(b)
      const down = await cli(copies.b, 'down')
      assert.equal(down.instanceId, b.instanceId)
      assert.equal(down.dataPreserved, true)
      await assertStopped(b)
      await health(a)
      await assertOwned(a, copies.a)
      assert.equal((await fetch(a.webUrl)).status, 200, 'front A must stay usable while B is down')
      await cli(copies.b, 'down')
      await assertStopped(b)
      b = await cli(copies.b, 'up')
      assert.deepEqual(await snapshot(b), before)
      await health(b)
      assert.equal((await request(b, `/api/tickets/${browser.ticketB}`, { token: await login(b, 'customer') })).status, 200)
      const download = await fetch(`${b.apiUrl}/api/attachments/${browser.attachmentB.id}/download`, { headers: { Authorization: `Bearer ${await login(b, 'customer')}` } })
      assert.equal(download.status, 200)
      assert.equal(await download.text(), browser.attachmentTextB)
      await docker('stop', b.api.containerId)
      b = await cli(copies.b, 'up')
      await health(b)
      await assertOwned(b, copies.b)
      await health(a)
      await assertOwned(a, copies.a)
    })

    await stage('W2-A06 original upstream blackbox passes both public endpoints', async () => {
      await officialBlackbox(directory, a, 'a')
      await officialBlackbox(directory, b, 'b')
    })
  } finally {
    const cleanupFailures = []
    for (const root of [copies.b, copies.a]) {
      const result = await command(['bash', join(root, 'scripts/down.sh'), '--json'], { cwd: root })
      await writeFile(join(directory, root === copies.a ? 'final-down-a.log' : 'final-down-b.log'), result.stdout + result.stderr)
      if (result.status !== 0 || result.signal !== null || result.timedOut) cleanupFailures.push(root)
      const meta = root === copies.a ? a : b
      if (meta) {
        try { await assertStopped(meta) } catch (error) { cleanupFailures.push(`${root}: ${error.message}`) }
      }
    }
    await storage(directory, 'after-selective-down')
    assert.deepEqual(cleanupFailures, [], 'cleanup must attempt both copies and preserve persistent data')
  }
})
