import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { root } from './w3-unit-ledger.mjs'
import { openRuntime, referenceSha } from './w3-runtime.mjs'
import { runHttpCases } from './w3-http-cases.mjs'

export async function protocolHash() {
  const hash = createHash('sha256')
  for (const file of ['w3-runtime.mjs', 'w3-http-cases.mjs', 'w3-capture.mjs', 'w3-unit-ledger.mjs', 'w2-support.mjs']) { hash.update(file); hash.update(await readFile(join(root, 'harness/acceptance', file))) }
  return hash.digest('hex')
}
export async function runCharacterization(mode) {
  assert.ok(['record', 'verify'].includes(mode))
  const ref = JSON.parse(await readFile(join(root, 'harness/acceptance/w3-http-golden-ref.json'), 'utf8'))
  let golden
  if (mode === 'verify') {
    assert.match(ref.golden_sha256 || '', /^[a-f0-9]{64}$/, 'W3 characterization: freeze the reviewed REAL Golden before code changes')
    const raw = await readFile(process.env.W3_HTTP_GOLDEN || resolve(root, ref.golden_path))
    assert.equal(createHash('sha256').update(raw).digest('hex'), ref.golden_sha256, 'W3 characterization: Golden bytes differ from reviewed hash')
    golden = JSON.parse(raw)
    assert.equal(golden.reference_sha, referenceSha)
    assert.equal(golden.protocol_sha256, await protocolHash(), 'W3 characterization: capture protocol changed')
  }
  const session = await openRuntime(mode)
  try {
    const result = await runHttpCases(session)
    await writeFile(join(session.directory, 'http-observations.json'), JSON.stringify(result.records, null, 2))
    if (mode === 'record') {
      const artifact = { reference_sha: session.sha, protocol_sha256: await protocolHash(), captured_at: new Date().toISOString(), node: process.version, argv: process.argv, contract: result.contract }
      const output = process.env.W3_GOLDEN_OUTPUT || resolve(root, ref.golden_path)
      assert.ok(!resolve(output).startsWith(root + '/'), 'W3 characterization: Golden must remain external')
      const raw = JSON.stringify(artifact, null, 2) + '\n'
      await writeFile(output, raw, { flag: 'wx', mode: 0o600 })
      console.log(`Recorded real HTTP reference: ${output}; sha256=${createHash('sha256').update(raw).digest('hex')}; requires final independent freeze`)
    } else {
      assert.deepEqual(result.contract, golden.contract, 'W3-C01: literal headers/Unicode/missing-file behavior changed from the reviewed source')
      console.log('W3-C01: real HTTP literals, complete DTOs/SQL and reviewed Golden preserved')
    }
  } finally { await session.close() }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await runCharacterization(process.argv[2])
