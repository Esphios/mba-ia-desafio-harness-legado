import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile, copyFile, unlink, rmdir, realpath } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createHash, randomBytes } from 'node:crypto'
import { fixture, dispose } from './w1-fixtures.mjs'
import { checked, health } from './w2-support.mjs'
import { checkout, waitFor, normal, start, prepare, hostLinks, cleanGate, imageIds } from './w2-corrections-support.mjs'

let directory, runtime
before(async () => {
  directory = join(process.env.W2_EVIDENCE_DIR || resolve(checkout, '../balcao-w2-evidence-20261205'), `corrections-${Date.now()}`)
  await mkdir(directory, { recursive: true })
  directory = await realpath(directory)
  runtime = await prepare(directory)
})
after(async () => {
  if (!runtime) return
  try { if (runtime.needsDown) await runtime.cli('down', 'final-selective-down') }
  finally { await runtime.restore() }
})

test('W2-C02 stale observation cannot take a lock acquired by a live contender', { timeout: 90000 }, async () => {
  // Root identity is separate from the real runtime fixture, not just XDG.
  const namespace = join(directory, 'lock-schedule'), root = join(namespace, 'root')
  const control = join(namespace, 'barriers'), xdg = join(namespace, 'data')
  await mkdir(join(root, 'scripts'), { recursive: true })
  await mkdir(control)
  await copyFile(join(checkout, 'scripts/runtime.mjs'), join(root, 'scripts/runtime.mjs'))
  const instance = createHash('sha256').update(root).digest('hex').slice(0, 20)
  const lock = join(xdg, 'balcao/runtime-v1/instances', instance, 'operation.lock')
  await mkdir(lock, { recursive: true })
  const exited = start([process.execPath, '-e', 'process.exit(0)'])
  await normal(await exited.result, 'real dead owner')
  assert.throws(() => process.kill(exited.child.pid, 0), { code: 'ESRCH' }, 'lock fixture requires an actually dead PID')
  await writeFile(join(lock, 'owner.json'), JSON.stringify({ pid: exited.child.pid, token: randomBytes(16).toString('hex') }))
  const children = []
  const release = name => writeFile(join(control, name), 'release')
  const environment = { XDG_DATA_HOME: xdg, W2_LOCK_CONTROL: control, W2_LOCK_PATH: lock, W2_LOCK_DEAD_PID: String(exited.child.pid) }
  const launch = role => {
    const child = start([process.execPath, '--import', join(checkout, 'harness/acceptance/w2-lock-barriers.mjs'), join(root, 'scripts/runtime.mjs'), 'down', '--json'], { cwd: root, env: { ...environment, W2_LOCK_ROLE: role } })
    children.push([role, child])
    return child
  }
  try {
    const b = launch('B')
    await waitFor(() => existsSync(join(control, 'B-observed-dead')), 'B observing real ESRCH')
    const a = launch('A')
    await waitFor(() => existsSync(join(control, 'A-active')), 'A publishing its active owner')
    assert.equal(JSON.parse(await readFile(join(lock, 'owner.json'), 'utf8')).pid, a.child.pid)
    assert.doesNotThrow(() => process.kill(a.child.pid, 0), 'A must really be alive')
    await release('release-stale-observation')
    const outcome = await waitFor(async () => {
      if (existsSync(join(control, 'B-active'))) return 'stolen'
      const path = join(control, 'B-active-checks')
      if (existsSync(path) && JSON.parse(await readFile(path, 'utf8')).count >= 2) return 'waiting'
    }, 'B acquiring incorrectly or proving it waits for live A')
    const aAlive = process.kill(a.child.pid, 0)
    const owner = JSON.parse(await readFile(join(lock, 'owner.json'), 'utf8'))
    await writeFile(join(directory, 'lock-interleaving.json'), JSON.stringify({ deadPid: exited.child.pid, aPid: a.child.pid, bPid: b.child.pid, aAlive, owner, outcome }, null, 2))
    assert.equal(outcome, 'waiting', 'W2-C02: stale observation must not steal an active owner lock')
    assert.equal(owner.pid, a.child.pid)
    await release('release-A')
    await normal(await a.result, 'A completing its critical region')
    await waitFor(() => existsSync(join(control, 'B-active')), 'B acquiring only after A exits')
    assert.throws(() => process.kill(a.child.pid, 0), { code: 'ESRCH' })
    await release('release-B')
    await normal(await b.result, 'B completing after A')
  } finally {
    for (const name of ['release-A', 'release-B', 'release-stale-observation']) await release(name)
    for (const [role, child] of children) {
      const result = await child.result
      await writeFile(join(directory, `lock-${role}.log`), JSON.stringify(result, null, 2))
      await normal(result, `lock ${role} cleanup`)
      const meta = JSON.parse(result.stdout)
      assert.equal(meta.instanceId, instance)
      assert.equal(meta.dataPreserved, true)
    }
    assert.equal((await checked(['docker', 'ps', '-aq', '--filter', `label=io.balcao.instance=${instance}`])).trim(), '')
    assert.equal((await checked(['docker', 'network', 'ls', '-q', '--filter', `label=io.balcao.instance=${instance}`])).trim(), '')
  }
})

test('W2-C01 imported nested sources restart current code while build artifacts do not', { timeout: 600000 }, async t => {
  const root = runtime.root, suffix = Date.now()
  const apiFile = 'api/src/dist/w2-correction-probe.ts', webFile = 'web/src/coverage/w2-correction-probe.ts'
  const artifact = 'api/dist/w2-correction-output.txt'
  const files = [apiFile, webFile, artifact]
  const originals = new Map(), newDirectories = [], createdFiles = []
  const apiOld = `W2_API_OLD_${suffix}`, webOld = `W2_WEB_OLD_${suffix}`
  try {
    for (const file of files) {
      const path = join(root, file), parent = resolve(path, '..')
      assert.equal(existsSync(path), false, 'probe must never overwrite an existing source/artifact')
      if (!existsSync(parent)) { await mkdir(parent, { recursive: true }); newDirectories.push(parent) }
    }
    for (const main of ['api/src/main.ts', 'web/src/main.tsx']) originals.set(main, await readFile(join(root, main), 'utf8'))
    const ownFile = async (file, content) => { createdFiles.push(file); await writeFile(join(root, file), content) }
    await ownFile(apiFile, `export const marker = '${apiOld}'\n`)
    await ownFile(webFile, `console.log('${webOld}')\n`)
    await ownFile(artifact, 'build-one')
    await writeFile(join(root, 'api/src/main.ts'), originals.get('api/src/main.ts') + "\nimport { marker } from './dist/w2-correction-probe'\nconsole.log(marker)\n")
    await writeFile(join(root, 'web/src/main.tsx'), originals.get('web/src/main.tsx') + "\nimport './coverage/w2-correction-probe'\n")
    let baseline = await runtime.cli('up', 'nested-baseline')
    await health(baseline)
    assert.ok((await checked(['docker', 'logs', baseline.api.containerId])).includes(apiOld), 'baseline must execute the imported API source')
    const servedMain = await fetch(baseline.webUrl + '/src/main.tsx')
    assert.equal(servedMain.status, 200)
    assert.ok((await servedMain.text()).includes('/src/coverage/w2-correction-probe.ts'), 'Vite must parse the actual web import')
    await writeFile(join(root, artifact), 'build-two')
    const onlyArtifact = await runtime.cli('up', 'artifact-only')
    assert.equal(onlyArtifact.sourceHash, baseline.sourceHash, 'irrelevant generated output must not enter the source hash')
    assert.equal(onlyArtifact.api.containerId, baseline.api.containerId)
    for (const [name, file, old, content, role] of [
      ['api-dist', apiFile, `export const marker = '${apiOld}'\n`, `export const marker = 'W2_API_NEW_${suffix}'\n`, 'api'],
      ['web-coverage', webFile, `console.log('${webOld}')\n`, `console.log('W2_WEB_NEW_${suffix}')\n`, 'web'],
    ]) {
      await t.test(name, async () => {
        try {
          await writeFile(join(root, file), content)
          const changed = await runtime.cli('up', `nested-${name}`)
          assert.equal(changed.imageId, baseline.imageId)
          assert.notEqual(changed.sourceHash, baseline.sourceHash, `W2-C01: imported ${file} must change sourceHash`)
          assert.notEqual(changed[role].containerId, baseline[role].containerId)
          if (role === 'api') assert.ok((await checked(['docker', 'logs', changed.api.containerId])).includes(`W2_API_NEW_${suffix}`))
          else {
            const module = await fetch(changed.webUrl + '/src/coverage/w2-correction-probe.ts')
            assert.equal(module.status, 200)
            assert.ok((await module.text()).includes(`W2_WEB_NEW_${suffix}`))
          }
        } finally { await writeFile(join(root, file), old) }
      })
      baseline = await runtime.cli('up', `restore-${name}`)
    }
  } finally {
    for (const [file, content] of originals) await writeFile(join(root, file), content)
    for (const file of createdFiles) if (existsSync(join(root, file))) await unlink(join(root, file))
    for (const path of newDirectories.reverse()) await rmdir(path)
    if (runtime.needsDown) await runtime.cli('down', 'nested-selective-down')
  }
})

test('W2-C03 wrapper selects complete host or the prepared image for the actual target', { timeout: 600000 }, async t => {
  const beforeImages = await imageIds()
  for (const name of ['target-without-deps', 'harness-without-typescript-eslint', 'complete-host']) {
    await t.test(name, async () => {
      const target = await fixture()
      let removeLinks
      try {
        if (name === 'target-without-deps') for (const project of ['api', 'web']) await unlink(join(target, project, 'node_modules'))
        removeLinks = await hostLinks(runtime.root, { missingParser: name === 'harness-without-typescript-eslint' })
        if (name === 'target-without-deps') {
          const direct = await cleanGate(runtime.root, target, directory, `${name}-image`, true)
          await normal(direct, `${name} prepared-image oracle`)
          assert.doesNotMatch(direct.stdout + direct.stderr, /infrastructure failure:/i)
        }
        const wrapper = await cleanGate(runtime.root, target, directory, `${name}-wrapper`)
        assert.equal(wrapper.status, 0, `W2-C03: ${name} must execute the clean fixture without infrastructure failures\n${wrapper.stdout}${wrapper.stderr}`)
        assert.doesNotMatch(wrapper.stdout + wrapper.stderr, /infrastructure failure:/i)
      } finally { if (removeLinks) await removeLinks(); await dispose(target) }
    })
  }
  assert.deepEqual(await imageIds(), beforeImages, 'gate selection must not build or pull an image')
})
