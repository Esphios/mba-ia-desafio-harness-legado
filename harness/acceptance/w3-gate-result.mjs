import assert from 'node:assert/strict'

// Validate the actual runner's completion before interpreting its diagnostics.
// A launch/syntax/tool failure must never become a clean architecture profile.
export function assertGateResult(result) {
  assert.equal(result.timedOut, false, 'W3 infrastructure: gate timeout')
  assert.equal(result.signal, null, 'W3 infrastructure: gate signal')
  assert.ok([0, 1].includes(result.status), 'W3 infrastructure: gate exit must be numeric 0 or 1')
  assert.doesNotMatch(result.stdout + result.stderr, /infrastructure failure:/i)
  const completion = [...result.stderr.matchAll(/^Gates finished: (\d+) violation or infrastructure diagnostic\(s\)$/gm)]
  assert.equal(completion.length, 1, 'W3 infrastructure: real gate runner must finish exactly once')
  const rows = result.stdout.split(/\r?\n/).filter(line => line.trim())
  for (const row of rows) assert.match(row, /^G(?:[1-9]|1[0-3]) \S.*$/, 'W3 infrastructure: malformed gate diagnostic')
  assert.equal(new Set(rows).size, rows.length, 'W3 infrastructure: duplicate diagnostic')
  assert.equal(Number(completion[0][1]), rows.length, 'W3 infrastructure: runner count differs from diagnostics')
  assert.equal(result.status, rows.length ? 1 : 0, 'W3 infrastructure: exit must agree with diagnostics')
  const profile = rows.filter(line => /^G[1-8] \S/.test(line))
  assert.equal(profile.length, 0, `W3-L01: architecture profile G1-G8 must be clean\n${profile.join('\n')}`)
}
