import test from 'node:test'
import { join } from 'node:path'
import { root } from './w3-unit-ledger.mjs'
import { checked } from './w2-support.mjs'

test('W3-AI01 real mode compiles and preserves original HTTP prompt/null semantics offline', { timeout: 30000 }, async () => {
  await checked([process.execPath, join(root, 'api/node_modules/tsx/dist/cli.mjs'), join(root, 'harness/acceptance/w3-ai-probe.mjs')], { cwd: root, timeout: 20000 })
})
