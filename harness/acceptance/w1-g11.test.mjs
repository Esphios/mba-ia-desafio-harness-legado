import test from 'node:test'
import assert from 'node:assert/strict'
import { append, diagnostics, dispose, fixture, gates } from './w1-fixtures.mjs'

const sumFile = 'api/src/services/sum.ts'
const markers = ['eslint-disable', '@ts-ignore', '@ts-expect-error', '@ts-nocheck']
const inert = [
  ['W1-G11-INERT-TEMPLATE', sumFile, 'const doc = `prefix ${1} // @ts-ignore`\nconsole.log(doc)\n'],
  ['W1-G11-INERT-NESTED-TEMPLATE', sumFile, 'const doc = `outer ${`inner ${1} // @ts-ignore`} // @ts-expect-error`\nconsole.log(doc)\n'],
  ['W1-G11-INERT-STRINGS', sumFile, "console.log('// eslint-disable @ts-ignore @ts-expect-error @ts-nocheck')\n"],
  ['W1-G11-INERT-REGEX', sumFile, 'console.log(/https?:\\/\\/ eslint-disable @ts-ignore @ts-expect-error @ts-nocheck/.source)\n'],
  ['W1-G11-INERT-JSX-TEXT', 'web/src/main.tsx', 'const doc = <p>// eslint-disable @ts-ignore @ts-expect-error @ts-nocheck</p>\nconsole.log(doc)\n'],
]

function requireRealComment(result, id, file) {
  assert.doesNotMatch(result.output, /infrastructure failure:/i, `${id}: analyzer infrastructure must be available`)
  assert.notEqual(result.status, 0, `${id}: a real suppression comment must fail`)
  assert.ok(diagnostics(result).some(row => row === `G11 ${file}` || row.startsWith(`G11 ${file} `)), `${id}: expected G11 ${file}\n${result.output}`)
}

test('W1 supplementary G11 lexical context contract', { timeout: 360000 }, async t => {
  for (const [id, file, code] of inert) await t.test(id, async () => {
    const root = await fixture()
    try {
      await append(root, file, code)
      const result = gates(root)
      assert.doesNotMatch(result.output, /infrastructure failure:/i, `${id}: analyzer infrastructure must be available`)
      assert.equal(diagnostics(result).filter(row => row.startsWith('G1 ')).length, 0, `${id}: the inert fixture must type-check\n${result.output}`)
      assert.equal(diagnostics(result).filter(row => row.startsWith('G11 ')).length, 0, `${id}: expected zero G11 diagnostics in ${file}\n${result.output}`)
      assert.equal(result.status, 0, result.output)
      assert.deepEqual(diagnostics(result), [], result.output)
    } finally { await dispose(root) }
  })

  for (const [index, marker] of markers.entries()) {
    await t.test(`W1-G11-AFTER-TEMPLATE-${index}`, async () => {
      const root = await fixture()
      try {
        await append(root, sumFile, `console.log(\`prefix \${1} suffix\`)\n// ${marker}\nconsole.log('after-template')\n`)
        requireRealComment(gates(root), `W1-G11-AFTER-TEMPLATE-${index}`, sumFile)
      } finally { await dispose(root) }
    })
    await t.test(`W1-G11-INSIDE-INTERPOLATION-${index}`, async () => {
      const root = await fixture()
      try {
        await append(root, sumFile, `console.log(\`prefix \${\n// ${marker}\n1\n} suffix\`)\n`)
        requireRealComment(gates(root), `W1-G11-INSIDE-INTERPOLATION-${index}`, sumFile)
      } finally { await dispose(root) }
    })
  }

  await t.test('W1-G11-REAL-COMMENT-AFTER-INERT-TAIL', async () => {
    const root = await fixture()
    try {
      await append(root, sumFile, 'console.log(`prefix ${1} // @ts-ignore`); // @ts-ignore\nconsole.log("real-comment-after-text")\n')
      requireRealComment(gates(root), 'W1-G11-REAL-COMMENT-AFTER-INERT-TAIL', sumFile)
    } finally { await dispose(root) }
  })

  await t.test('W1-G11-REAL-JSX-COMMENT', async () => {
    const root = await fixture()
    try {
      await append(root, 'web/src/main.tsx', 'const doc = <p>{/* @ts-ignore */}text</p>\nconsole.log(doc)\n')
      requireRealComment(gates(root), 'W1-G11-REAL-JSX-COMMENT', 'web/src/main.tsx')
    } finally { await dispose(root) }
  })
})
