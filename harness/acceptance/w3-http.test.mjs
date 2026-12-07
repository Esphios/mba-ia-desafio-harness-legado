import test from 'node:test'
import { runCharacterization } from './w3-capture.mjs'

// Already-green characterization is a prerequisite/regression, not the source
// of architectural RED. A reviewed, hash-frozen real baseline is mandatory.
test('W3-C01 real HTTP/DTO/errors/attachments/stats remain literal', { timeout: 900000 }, async () => {
  await runCharacterization('verify')
})
