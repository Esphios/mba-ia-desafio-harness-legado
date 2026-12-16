import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { root } from './w3-unit-ledger.mjs'
import { prepareSource, preflightFixtures } from './w3-runtime.mjs'
import { cli, assertOwned, health, checked, request, login, docker } from './w2-support.mjs'

test('W3-F01/F02 two real origins preserve JSON/upload/download and role controls', { timeout: 900000 }, async () => {
  const mode = process.env.W3_FRONTEND_MODE || 'verify'
  assert.ok(['record', 'verify'].includes(mode), 'frontend mode changes source selection, never assertions')
  const directory = join(process.env.W3_EVIDENCE_DIR || resolve(root, '../balcao-w3-evidence-20261206'), `frontend-${Date.now()}`)
  await mkdir(directory, { recursive: true })
  const prepared = [], active = []
  const preflight = await preflightFixtures(mode)
  try {
    for (const variable of ['W3_RUNTIME_FIXTURE', 'W3_SECOND_RUNTIME_FIXTURE']) {
      const source = await prepareSource(mode, variable, preflight); prepared.push(source)
      assert.ok(!prepared.slice(0, -1).some(value => value.source === source.source), 'two distinct canonical roots are mandatory')
      // Register ownership before up: cleanup must also handle partial startup.
      active.push(source)
      const meta = await cli(source.source, 'up')
      source.meta = meta
      assert.equal(meta.imageId, preflight.fixtures.find(value => value.variable === variable).imageId)
      assert.deepEqual((await docker('image', 'ls', '--quiet', '--no-trunc')).trim().split(/\s+/).sort(), preflight.images, 'prepared frontend up must not create/pull/build images')
      await health(meta); await assertOwned(meta, source.source)
    }
    const [a, b] = prepared.map(value => value.meta)
    assert.equal(a.imageId, b.imageId)
    assert.notEqual(a.apiUrl, b.apiUrl); assert.notEqual(a.webUrl, b.webUrl)
    assert.ok(process.env.W2_PLAYWRIGHT_MODULE, 'W3 infrastructure: reuse the existing browser/module')
    const argv = process.env.W3_BROWSER_COMMAND_JSON ? JSON.parse(process.env.W3_BROWSER_COMMAND_JSON) : [process.execPath, join(root, 'harness/acceptance/w3-browser.mjs')]
    const output = await checked(argv, { timeout: 180000, input: JSON.stringify({ a, b, directory, runId: randomUUID() }) })
    const result = JSON.parse(output)
    await writeFile(join(directory, 'browser-summary.json'), JSON.stringify(result, null, 2))
    assert.ok(result.triageA <= 15000 && result.triageB <= 15000)
    assert.equal((await request(b, `/api/tickets/${result.ticketA}`, { token: await login(b, 'customer') })).status, 404)
    assert.equal((await request(a, `/api/tickets/${result.ticketB}`, { token: await login(a, 'customer') })).status, 404)
  } finally {
    const failures = []
    for (const source of active.reverse()) try { await writeFile(join(directory, `down-${source.instance}.json`), JSON.stringify(await cli(source.source, 'down'))) } catch (error) { failures.push(error.message) }
    for (const source of prepared.reverse()) try { await source.restore() } catch (error) { failures.push(error.message) }
    assert.deepEqual(failures, [], 'W3 frontend cleanup must try every owned copy and restore reference bytes')
  }
})
