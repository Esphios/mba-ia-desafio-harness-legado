import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { append, checkout, diagnostics, dispose, editJson, entrypoint, expectViolation, fixture, gates, put } from './w1-fixtures.mjs'

const cases = [
  ['G1 API new file', 'G1', 'api/src/services/novel-number.ts', r => put(r, 'api/src/services/novel-number.ts', "export const number: number = 'wrong'\n")],
  ['G1 web new file', 'G1', 'web/src/novel-number.ts', r => put(r, 'web/src/novel-number.ts', "export const number: number = 'wrong'\n")],
  ['G2 unused API variable', 'G2', 'api/src/services/unused-variable.ts', r => put(r, 'api/src/services/unused-variable.ts', 'export function count(): number { const remainder = 7; return 3 }\n')],
  ['G2 unused web variable', 'G2', 'web/src/unused-variable.ts', r => put(r, 'web/src/unused-variable.ts', 'export function count(): number { const remainder = 7; return 3 }\n')],
  ['G2 unused API import', 'G2', 'api/src/services/unused-import.ts', r => put(r, 'api/src/services/unused-import.ts', "import { sum } from './sum'\nexport const other = 2\n")],
  ['G2 unused web import', 'G2', 'web/src/unused-import.ts', async r => { await put(r, 'web/src/value.ts', 'export const value = 1\n'); await put(r, 'web/src/unused-import.ts', "import { value } from './value'\nexport const other = 2\n") }],
  ['G2 explicit API any', 'G2', 'api/src/services/unsafe.ts', r => put(r, 'api/src/services/unsafe.ts', 'export function echo(value: any): any { return value }\n')],
  ['G2 explicit web any', 'G2', 'web/src/unsafe.ts', r => put(r, 'web/src/unsafe.ts', 'export function echo(value: any): any { return value }\n')],
  ['G3 new deep unit test fails', 'G3', 'api/src/services/new-directory/deeper/new-assertion.test.ts', r => put(r, 'api/src/services/new-directory/deeper/new-assertion.test.ts', "import { expect, it } from 'vitest'\nit('deliberate acceptance mutation', () => { expect(2).toBe(3) })\n")],
  ['G4 Prisma type-only', 'G4', 'api/src/http/prisma-type.ts', r => put(r, 'api/src/http/prisma-type.ts', "import type { PrismaClient } from '@prisma/client'\nexport type Database = PrismaClient\n")],
  ['G4 repository reexport', 'G4', 'api/src/http/barrel.ts', async r => { await put(r, 'api/src/repositories/rows.ts', 'export const rows = () => 1\n'); await put(r, 'api/src/http/barrel.ts', "export { rows } from '../repositories/rows'\n") }],
  ['G4 repository TypeScript alias', 'G4', 'api/src/http/aliased.ts', async r => { await editJson(r, 'api/tsconfig.json', j => { j.compilerOptions.baseUrl = '.'; j.compilerOptions.paths = { '@records/*': ['src/repositories/*'] } }); await put(r, 'api/src/repositories/records.ts', 'export const records = () => 1\n'); await put(r, 'api/src/http/aliased.ts', "import { records } from '@records/records'\nconsole.log(records())\n") }],
  ['G4 repository dynamic import', 'G4', 'api/src/http/dynamic.ts', async r => { await put(r, 'api/src/repositories/dynamic-record.ts', 'export const value = 1\n'); await put(r, 'api/src/http/dynamic.ts', "export const load = () => import('../repositories/dynamic-record')\n") }],
  ['G5 direct API env', 'G5', 'api/src/services/env-direct.ts', r => put(r, 'api/src/services/env-direct.ts', 'export const mode = process.env.MODE\n')],
  ['G5 computed API env', 'G5', 'api/src/services/env-computed.ts', r => put(r, 'api/src/services/env-computed.ts', "export const mode = process['env']['MODE']\n")],
  ['G5 destructured API env', 'G5', 'api/src/services/env-destructured.ts', r => put(r, 'api/src/services/env-destructured.ts', 'const { env } = process\nexport const mode = env.MODE\n')],
  ['G5 direct web env', 'G5', 'web/src/env-direct.ts', r => put(r, 'web/src/env-direct.ts', 'export const mode = import.meta.env.MODE\n')],
  ['G5 computed web env', 'G5', 'web/src/env-computed.ts', r => put(r, 'web/src/env-computed.ts', "export const mode = import.meta['env']['MODE']\n")],
  ['G6 Express type-only', 'G6', 'api/src/services/request-type.ts', r => put(r, 'api/src/services/request-type.ts', "import type { Request } from 'express'\nexport type Incoming = Request\n")],
  ['G6 Multer type-only', 'G6', 'api/src/services/upload-type.ts', r => put(r, 'api/src/services/upload-type.ts', "import type { Multer } from 'multer'\nexport type Upload = Multer\n")],
  ['G6 HTTP require', 'G6', 'api/src/services/require-http.ts', async r => { await put(r, 'api/src/http/http-value.ts', 'export const value = 1\n'); await put(r, 'api/src/services/require-http.ts', "export const value = require('../http/http-value')\n") }],
  ['G6 HTTP dynamic import', 'G6', 'api/src/services/load-http.ts', async r => { await put(r, 'api/src/http/http-load.ts', 'export const value = 1\n'); await put(r, 'api/src/services/load-http.ts', "export const load = () => import('../http/http-load')\n") }],
  ['G7 OpenAI import', 'G7', 'api/src/services/wrong-ai.ts', r => put(r, 'api/src/services/wrong-ai.ts', "import OpenAI from 'openai'\nexport const client = () => new OpenAI({ apiKey: 'fixture' })\n")],
  ['G7 OpenAI require', 'G7', 'api/src/domain/require-ai.ts', r => put(r, 'api/src/domain/require-ai.ts', "export const client = require('openai')\n")],
  ['G8 API type-only in web', 'G8', 'web/src/domain-copy.ts', async r => { await put(r, 'api/src/domain/contract.ts', 'export interface Contract { id: string }\n'); await put(r, 'web/src/domain-copy.ts', "import type { Contract } from '../../api/src/domain/contract'\nexport type Copy = Contract\n") }],
  ['G8 API alias in web', 'G8', 'web/src/aliased-contract.ts', async r => { await editJson(r, 'web/tsconfig.json', j => { j.compilerOptions.baseUrl = '.'; j.compilerOptions.paths = { '@backend/*': ['../api/src/*'] } }); await put(r, 'api/src/domain/alias-contract.ts', 'export interface Contract { id: string }\n'); await put(r, 'web/src/aliased-contract.ts', "import type { Contract } from '@backend/domain/alias-contract'\nexport type Copy = Contract\n") }],
  ['G9 API ordinary cycle', 'G9', 'api/src/services/loop-a.ts', async r => { await put(r, 'api/src/services/loop-a.ts', "import { b } from './loop-b'\nexport function a(): number { return b() }\n"); await put(r, 'api/src/services/loop-b.ts', "import { a } from './loop-a'\nexport function b(): number { return a() }\n") }],
  ['G9 web three-edge cycle', 'G9', 'web/src/loop-a.ts', async r => { await put(r, 'web/src/loop-a.ts', "import { b } from './loop-b'\nexport function a(): number { return b() }\n"); await put(r, 'web/src/loop-b.ts', "import { c } from './loop-c'\nexport function b(): number { return c() }\n"); await put(r, 'web/src/loop-c.ts', "import { a } from './loop-a'\nexport function c(): number { return a() }\n") }],
  ['G9 API type-only cycle', 'G9', 'api/src/domain/type-a.ts', async r => { await put(r, 'api/src/domain/type-a.ts', "import type { B } from './type-b'\nexport interface A { b?: B }\n"); await put(r, 'api/src/domain/type-b.ts', "import type { A } from './type-a'\nexport interface B { a?: A }\n"); await append(r, 'api/src/main.ts', "import type { A } from './domain/type-a'\nconst object: A = {}\nconsole.log(object)\n") }],
  ['G10 orphan API file', 'G10', 'api/src/domain/forgotten.ts', r => put(r, 'api/src/domain/forgotten.ts', 'export const forgotten = 1\n')],
  ['G10 orphan web file', 'G10', 'web/src/forgotten.ts', r => put(r, 'web/src/forgotten.ts', 'export const forgotten = 1\n')],
  ['G10 unused value export', 'G10', 'api/src/services/sum.ts', r => append(r, 'api/src/services/sum.ts', 'export const forgottenValue = 1\n')],
  ['G10 unused type export', 'G10', 'api/src/services/sum.ts', r => append(r, 'api/src/services/sum.ts', 'export interface ForgottenType { id: string }\n')],
  ['G10 entry export', 'G10', 'web/src/main.tsx', r => append(r, 'web/src/main.tsx', 'export const forgottenEntryExport = 1\n')],
  ['G10 API entry type export', 'G10', 'api/src/main.ts', r => append(r, 'api/src/main.ts', 'export interface ForgottenEntryType { id: string }\n')],
  ['G10 web unused type export', 'G10', 'web/src/used.ts', async r => { await put(r, 'web/src/used.ts', 'export const kept = 1\nexport interface ForgottenWebType { id: string }\n'); await append(r, 'web/src/main.tsx', "import { kept } from './used'\nconsole.log(kept)\n") }],
  ['G10 web unused value export', 'G10', 'web/src/used.ts', async r => { await put(r, 'web/src/used.ts', 'export const kept = 1\nexport const forgottenWebValue = 2\n'); await append(r, 'web/src/main.tsx', "import { kept } from './used'\nconsole.log(kept)\n") }],
  ['G10 unused API dependency', 'G10', 'api/package.json', r => editJson(r, 'api/package.json', j => { j.dependencies = { lodash: '4.18.1' } }), 'lodash'],
  ['G10 unused web dependency', 'G10', 'web/package.json', r => editJson(r, 'web/package.json', j => { j.dependencies = { axios: '1.20.0' } }), 'axios'],
  ...['eslint-disable', '@ts-ignore', '@ts-expect-error', '@ts-nocheck'].map((marker, i) => [`G11 ${marker}`, 'G11', `api/src/services/suppressed-${i}.ts`, r => put(r, `api/src/services/suppressed-${i}.ts`, `// ${marker}\nexport const hidden = 1\n`)]),
  ['G12 localhost API URL', 'G12', 'api/src/services/fixed-url.ts', r => put(r, 'api/src/services/fixed-url.ts', "export const url = 'http://localhost:4555/api'\n")],
  ['G12 loopback web URL', 'G12', 'web/src/fixed-url.ts', r => put(r, 'web/src/fixed-url.ts', 'export const url = `https://127.0.0.1:4545/api`\n')],
  ['G12 fixed upload storage', 'G12', 'api/src/services/fixed-storage.ts', r => put(r, 'api/src/services/fixed-storage.ts', "export const directory = '/tmp/balcao/uploads/nested'\n")],
  ['G13 repository service type', 'G13', 'api/src/repositories/inverted-type.ts', async r => { await append(r, 'api/src/services/sum.ts', 'export interface Value { number: number }\n'); await put(r, 'api/src/repositories/inverted-type.ts', "import type { Value } from '../services/sum'\nexport type Copy = Value\n") }],
  ['G13 repository HTTP require', 'G13', 'api/src/repositories/inverted-http.ts', async r => { await put(r, 'api/src/http/value.ts', 'export const value = 1\n'); await put(r, 'api/src/repositories/inverted-http.ts', "export const value = require('../http/value')\n") }],
]

test('W1 harness meets its frozen acceptance contract', { timeout: 900000 }, async t => {
  assert.ok(existsSync(entrypoint), 'W1-H01: scripts/gates.sh must provide the required gate command')

  await t.test('W1-H01 clean fixture passes every real gate, including worker-only files', async () => {
    const root = await fixture()
    try { const result = gates(root); assert.equal(result.status, 0, result.output); assert.deepEqual(diagnostics(result), [], result.output) } finally { await dispose(root) }
  })

  await t.test('W1-H01 official invocation has parity with explicit checkout root', () => {
    const official = gates()
    const explicit = gates(checkout)
    assert.equal(official.status, explicit.status, 'official and explicit-root modes must agree; neither requires the legacy to be GREEN')
    assert.deepEqual(diagnostics(official), diagnostics(explicit), 'official mode must enforce exactly the same rules on the checkout')
  })

  await t.test('W1-H01 invalid root is rejected without falling back to application files', async () => {
    const root = await fixture()
    try {
      const missing = `${root}/absent-root`
      const result = gates(missing)
      assert.notEqual(result.status, 0, 'invalid root must fail')
      assert.ok(result.output.includes(missing), `invalid-root message must identify the requested target: ${result.output}`)
      assert.match(result.output, /root|raiz|diret[oó]rio|directory/i)
      assert.doesNotMatch(result.output, /^G\d+ (?:api|web)\//m, 'an invalid target has no application source files to analyze')
    } finally { await dispose(root) }
  })

  await t.test('G7 a different package with the openai prefix is allowed outside integrations', async () => {
    const root = await fixture()
    try {
      await put(root, 'api/vendor/openai-fixture-helper/package.json', JSON.stringify({ name: 'openai-fixture-helper', version: '1.0.0', main: 'index.js', types: 'index.d.ts' }))
      await put(root, 'api/vendor/openai-fixture-helper/index.js', "exports.label = 'fixture helper'\n")
      await put(root, 'api/vendor/openai-fixture-helper/index.d.ts', 'export declare const label: string\n')
      await editJson(root, 'api/tsconfig.json', j => { j.compilerOptions.baseUrl = '.'; j.compilerOptions.paths = { 'openai-fixture-helper': ['vendor/openai-fixture-helper'] } })
      await append(root, 'api/src/main.ts', "import { label } from 'openai-fixture-helper'\nconsole.log(label)\n")
      const result = gates(root)
      assert.doesNotMatch(result.output, /^G7 /m, 'G7 must identify the openai package rather than a textual prefix')
      assert.doesNotMatch(result.output, /^G1 /m, 'the local package must resolve through its real package metadata/types')
    } finally { await dispose(root) }
  })

  for (const [name, rule, path, mutate, detail] of cases) await t.test(name, async () => {
    const root = await fixture()
    try { await mutate(root); expectViolation(gates(root), rule, path, detail) } finally { await dispose(root) }
  })

  await t.test('W1-H02 reports concurrent independent failures and stable diagnostics', async () => {
    const root = await fixture()
    try {
      const selected = ['G1 API new file', 'G2 explicit web any', 'G4 Prisma type-only', 'G5 computed web env', 'G10 unused API dependency']
      for (const name of selected) await cases.find(c => c[0] === name)[3](root)
      const result = gates(root)
      for (const name of selected) { const [, rule, path, , detail] = cases.find(c => c[0] === name); expectViolation(result, rule, path, detail) }
      assert.deepEqual(diagnostics(gates(root)), diagnostics(result), 'normalized diagnostics must be deterministic')
      assert.equal(new Set(diagnostics(result)).size, diagnostics(result).length, 'identical summary rows must not repeat')
    } finally { await dispose(root) }
  })

  await t.test('W1-H02 a real tsc configuration failure does not prevent other rules', async () => {
    const root = await fixture()
    try {
      await put(root, 'api/tsconfig.json', '{ malformed json')
      await put(root, 'web/src/not-config.ts', 'export const mode = import.meta.env.MODE\n')
      const result = gates(root)
      expectViolation(result, 'G1', 'api/tsconfig.json')
      expectViolation(result, 'G5', 'web/src/not-config.ts')
    } finally { await dispose(root) }
  })

  await t.test('allowed config, directions and inert text do not cause false positives', async () => {
    const root = await fixture()
    try {
      await put(root, 'api/src/config/options.ts', "export const options = { mode: process['env'].MODE, url: 'http://localhost:4000', uploads: '/tmp/balcao/uploads' }\n")
      await put(root, 'api/src/repositories/read.ts', 'export const read = () => 4\n')
      await put(root, 'api/src/services/read.ts', "import { read } from '../repositories/read'\nexport const service = () => read()\n")
      await put(root, 'api/src/http/read.ts', "import { service } from '../services/read'\nexport const route = () => service()\n")
      await put(root, 'api/src/integrations/client.ts', "import OpenAI from 'openai'\nexport const client = () => new OpenAI({ apiKey: 'fixture' })\n")
      await editJson(root, 'api/package.json', j => { j.dependencies = { openai: '7.27.0' } })
      await append(root, 'api/src/main.ts', "import { options } from './config/options'\nimport { route } from './http/read'\nimport { client } from './integrations/client'\nconsole.log(options, route(), typeof client)\n// process.env.MODE and import.meta.env are only documentation here\nconsole.log('process.env, import.meta.env, eslint-disable, @ts-ignore, docs about http://localhost:4000')\n")
      await put(root, 'web/src/config/options.ts', "declare global { interface ImportMeta { env: Record<string, string | undefined> } }\nexport const options = { mode: import.meta['env'].MODE, url: 'http://127.0.0.1:4000' }\n")
      await append(root, 'web/src/main.tsx', "import { options } from './config/options'\nconsole.log(options)\n")
      const result = gates(root)
      assert.equal(result.status, 0, result.output)
      assert.deepEqual(diagnostics(result), [], result.output)
    } finally { await dispose(root) }
  })
})
