import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { command } from './w2-support.mjs'
import { root, assertOriginalCases } from './w3-unit-ledger.mjs'
import { assertGateResult } from './w3-gate-result.mjs'

test('W4-C01 complete real gates have zero violations', { timeout: 300000 }, async () => {
  const result = await command(['bash', join(root, 'scripts/gates.sh')], { cwd: root, timeout: 240000 })
  const base = process.env.W4_EVIDENCE_DIR || resolve(root, '../balcao-w4-evidence-20261206')
  await mkdir(base, { recursive: true })
  await writeFile(join(base, `gates-${Date.now()}.json`), JSON.stringify(result, null, 2))
  assertGateResult(result) // real completion, numeric exit/count/rows, no infrastructure
  assert.equal(result.status, 0, `W4-C01: complete gates must be clean\n${result.stdout}`)
  assert.equal(result.stdout.trim(), '', 'W4-C01: no later-wave diagnostic may be hidden')
})

test('W4-C02 retain every original unit case and reviewed boundary adaptation', async () => {
  await assertOriginalCases()
})
