import test from 'node:test'
import assert from 'node:assert/strict'
import { append, diagnostics, dispose, editJson, fixture, gates, put } from './w1-fixtures.mjs'

async function alias(root, project, name, target) {
  await editJson(root, `${project}/tsconfig.json`, config => {
    config.compilerOptions.baseUrl = '.'
    config.compilerOptions.paths = { ...config.compilerOptions.paths, [name]: [target] }
  })
}

function requireDetection(result, id, rule, file) {
  assert.doesNotMatch(result.output, /infrastructure failure:/i, `${id}: analyzer infrastructure must be available`)
  const rows = diagnostics(result)
  assert.equal(rows.filter(row => row.startsWith('G1 ')).length, 0, `${id}: the fixture must type-check with real package resolution\n${result.output}`)
  assert.notEqual(result.status, 0, `${id}: a violation must fail the command`)
  assert.ok(rows.some(row => row === `${rule} ${file}` || row.startsWith(`${rule} ${file} `)), `${id}: expected ${rule} ${file}\n${result.output}`)
}

const cases = [
  ['W1-CORR-G7-WEB', 'G7', 'web/src/correction-ai.ts', async root => {
    await alias(root, 'web', 'openai', '../api/node_modules/openai/index.d.ts')
    await put(root, 'web/src/correction-ai.ts', "import type OpenAI from 'openai'\nexport type FrontendClient = OpenAI\n")
  }],
  ['W1-CORR-G7-API-ALIAS', 'G7', 'api/src/services/correction-ai-alias.ts', async root => {
    await alias(root, 'api', '@correction-ai', 'node_modules/openai/index.d.ts')
    await put(root, 'api/src/services/correction-ai-alias.ts', "import type OpenAI from '@correction-ai'\nexport type ServiceClient = OpenAI\n")
  }],
  ['W1-CORR-G7-WEB-ALIAS', 'G7', 'web/src/correction-ai-alias.ts', async root => {
    await alias(root, 'web', '@correction-ai', '../api/node_modules/openai/index.d.ts')
    await put(root, 'web/src/correction-ai-alias.ts', "import type OpenAI from '@correction-ai'\nexport type FrontendClient = OpenAI\n")
  }],
  ['W1-CORR-G4-PACKAGE-ALIAS', 'G4', 'api/src/http/correction-prisma.ts', async root => {
    await alias(root, 'api', '@correction-prisma', 'node_modules/@prisma/client/default.d.ts')
    await put(root, 'api/src/http/correction-prisma.ts', "import type { PrismaClient } from '@correction-prisma'\nexport type Database = PrismaClient\n")
  }],
  ['W1-CORR-G6-EXPRESS-ALIAS', 'G6', 'api/src/services/correction-express.ts', async root => {
    await alias(root, 'api', '@correction-express', 'node_modules/@types/express/index.d.ts')
    await put(root, 'api/src/services/correction-express.ts', "import type { Request } from '@correction-express'\nexport type Incoming = Request\n")
  }],
  ['W1-CORR-G6-MULTER-ALIAS', 'G6', 'api/src/services/correction-multer.ts', async root => {
    await alias(root, 'api', '@correction-multer', 'node_modules/@types/multer/index.d.ts')
    await put(root, 'api/src/services/correction-multer.ts', "import type { Multer } from '@correction-multer'\nexport type IncomingUpload = Multer\n")
  }],
  ['W1-CORR-G5-API-ASSIGNMENT', 'G5', 'api/src/services/correction-env-assignment.ts', root => put(root, 'api/src/services/correction-env-assignment.ts', 'let env: NodeJS.ProcessEnv = {}\n;({ env } = process)\nexport const mode = env.MODE\n')],
  ['W1-CORR-G5-API-RENAMED-ASSIGNMENT', 'G5', 'api/src/services/correction-env-renamed.ts', root => put(root, 'api/src/services/correction-env-renamed.ts', 'let runtime: NodeJS.ProcessEnv = {}\n;({ env: runtime } = process)\nexport const mode = runtime.MODE\n')],
  ['W1-CORR-G5-WEB-ASSIGNMENT', 'G5', 'web/src/correction-env-assignment.ts', root => put(root, 'web/src/correction-env-assignment.ts', 'declare global { interface ImportMeta { env: Record<string, string | undefined> } }\nlet env: Record<string, string | undefined> = {}\n;({ env } = import.meta)\nexport const mode = env.MODE\n')],
]

test('W1 supplementary boundary and environment corrections', { timeout: 300000 }, async t => {
  for (const [id, rule, file, mutate] of cases) await t.test(id, async () => {
    const root = await fixture()
    try { await mutate(root); requireDetection(gates(root), id, rule, file) } finally { await dispose(root) }
  })

  await t.test('W1-CORR-POSITIVE-INTEGRATIONS-ALIAS', async () => {
    const root = await fixture()
    try {
      await alias(root, 'api', '@correction-ai', 'node_modules/openai/index.d.ts')
      await put(root, 'api/src/integrations/correction-ai.ts', "import type OpenAI from '@correction-ai'\nexport type AllowedClient = OpenAI\n")
      await append(root, 'api/src/main.ts', "import type { AllowedClient } from './integrations/correction-ai'\nconst allowed: AllowedClient | null = null\nconsole.log(allowed)\n")
      const result = gates(root)
      assert.equal(result.status, 0, result.output)
      assert.deepEqual(diagnostics(result), [], result.output)
    } finally { await dispose(root) }
  })

  await t.test('W1-CORR-POSITIVE-CONFIG-ASSIGNMENTS', async () => {
    const root = await fixture()
    try {
      await put(root, 'api/src/config/correction-env.ts', 'let env: NodeJS.ProcessEnv = {}\n;({ env } = process)\nexport const mode = env.MODE\n')
      await append(root, 'api/src/main.ts', "import { mode } from './config/correction-env'\nconsole.log(mode)\n")
      await put(root, 'web/src/config/correction-env.ts', 'declare global { interface ImportMeta { env: Record<string, string | undefined> } }\nlet env: Record<string, string | undefined> = {}\n;({ env } = import.meta)\nexport const mode = env.MODE\n')
      await append(root, 'web/src/main.tsx', "import { mode } from './config/correction-env'\nconsole.log(mode)\n")
      const result = gates(root)
      assert.equal(result.status, 0, result.output)
      assert.deepEqual(diagnostics(result), [], result.output)
    } finally { await dispose(root) }
  })
})
