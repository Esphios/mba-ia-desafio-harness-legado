import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import ts from 'typescript'

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const files = ['services/auth-service.test.ts', 'services/ticket-service.test.ts', 'services/attachment-service.test.ts', 'integrations/ai-client.test.ts']
const printer = ts.createPrinter({ removeComments: true })
const sha = value => createHash('sha256').update(value).digest('hex')
const projectionTemplates = {
  legacyError: `function legacyError(error) {
    if (!(error instanceof HttpError)) throw error
    const statusByCode = { forbidden: 403, not_found: 404, invalid_transition: 409, validation_error: 422, file_too_large: 413, unsupported_type: 415 }
    return { status: statusByCode[error.code], code: error.code }
  }`,
  legacyFailure: `function legacyFailure(promise) { return promise.catch((error) => { throw legacyError(error) }) }`,
  uploadFile: `function uploadFile(file) {
    if (!file) return undefined
    return { originalName: file.originalname, mimeType: file.mimetype, sizeBytes: file.size, bytes: file.buffer }
  }`,
}
function tokens(node, source) {
  const printed = printer.printNode(ts.EmitHint.Unspecified, node, source)
  const code = ts.isFunctionDeclaration(node) ? printed : `const __ledger = (${printed});`
  const emitted = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, removeComments: true } }).outputText
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, emitted)
  const result = []
  for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan()) result.push([kind, kind === ts.SyntaxKind.StringLiteral ? scanner.getTokenValue() : scanner.getTokenText()])
  return JSON.stringify(result)
}
function approvedHelpers(source) {
  const approved = new Set()
  for (const statement of source.statements) if (ts.isFunctionDeclaration(statement) && projectionTemplates[statement.name?.text]) {
    const expected = ts.createSourceFile('template.ts', projectionTemplates[statement.name.text], ts.ScriptTarget.Latest, true)
    assert.equal(tokens(statement, source), tokens(expected.statements[0], expected), `W3-U01: projection ${statement.name.text} must consume the real error/file without fabrication`)
    approved.add(statement.name.text)
  }
  if (approved.has('legacyFailure')) assert.ok(approved.has('legacyError'), 'W3-U01: promise projection requires the reviewed error projection')
  return approved
}
function normalized(node, source, approved) {
  const strip = value => {
    while (value && (ts.isAsExpression(value) || ts.isTypeAssertionExpression(value) || ts.isNonNullExpression(value) || ts.isParenthesizedExpression(value))) value = value.expression
    return value
  }
  const transformed = ts.transform(node, [context => {
    const visit = value => {
      value = strip(value)
      if (ts.isCallExpression(value) && ts.isIdentifier(value.expression) && ['legacyError', 'legacyFailure'].includes(value.expression.text) && approved.has(value.expression.text) && value.arguments.length === 1) return ts.visitNode(value.arguments[0], visit)
      if (ts.isCallExpression(value) && ts.isPropertyAccessExpression(value.expression) && ts.isIdentifier(value.expression.expression) && value.expression.expression.text === 'service' && value.expression.name.text === 'upload') {
        const first = strip(value.arguments[0])
        if (first && ts.isPropertyAccessExpression(first) && first.name.text === 'user' && ts.isIdentifier(first.expression)) {
          const request = first.expression
          const third = strip(value.arguments[2])
          const fileArgument = third && ts.isCallExpression(third) && ts.isIdentifier(third.expression) && third.expression.text === 'uploadFile' && approved.has('uploadFile') && third.arguments.length === 1 ? strip(third.arguments[0]) : null
          if (fileArgument && ts.isPropertyAccessExpression(fileArgument) && fileArgument.name.text === 'file' && ts.isIdentifier(fileArgument.expression) && fileArgument.expression.text === request.text) return ts.factory.updateCallExpression(value, value.expression, undefined, [request, ts.visitNode(value.arguments[1], visit)])
        }
      }
      return ts.visitEachChild(value, visit, context)
    }
    return value => ts.visitNode(value, visit)
  }])
  try { return tokens(transformed.transformed[0], source) }
  finally { transformed.dispose() }
}
function literalFixture(node) {
  if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node) || [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(node.kind)) return true
  if (ts.isObjectLiteralExpression(node)) return node.properties.every(property => ts.isPropertyAssignment(property) && literalFixture(property.initializer))
  if (ts.isArrayLiteralExpression(node)) return node.elements.every(literalFixture)
  return false
}
export async function ledger(overrides = new Map()) {
  const cases = [], helpers = [], fixtures = [], setups = [], files_sha256 = {}
  for (const relative of files) {
    const file = `api/src/${relative}`, bytes = overrides.has(file) ? Buffer.from(overrides.get(file)) : await readFile(join(root, file))
    files_sha256[file] = sha(bytes)
    const source = ts.createSourceFile(file, bytes.toString('utf8'), ts.ScriptTarget.Latest, true), approved = approvedHelpers(source)
    const text = node => normalized(node, source, approved)
    function assertions(callback) {
      const matchers = [], actions = [], errorCalls = []
      function visit(node) {
        if (ts.isCallExpression(node)) {
          if (ts.isPropertyAccessExpression(node.expression)) {
            let receiver = node.expression.expression
            const modifiers = []
            while (ts.isPropertyAccessExpression(receiver)) { modifiers.unshift(receiver.name.text); receiver = receiver.expression }
            if (ts.isCallExpression(receiver) && ts.isIdentifier(receiver.expression) && receiver.expression.text === 'expect') matchers.push({ subject: text(receiver.arguments[0]), matcher: [...modifiers, node.expression.name.text].join('.'), expected: node.arguments.map(text) })
            if (ts.isIdentifier(node.expression.expression) && ['service', 'tickets', 'replies'].includes(node.expression.expression.text)) actions.push(text(node))
          } else if (ts.isIdentifier(node.expression) && node.expression.text === 'expectHttpError') errorCalls.push(node.arguments.map(text))
        }
        ts.forEachChild(node, visit)
      }
      visit(callback)
      return { flow_sha256: sha(text(callback)), matchers, actions, errorCalls }
    }
    function walk(node, context = []) {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const name = node.expression.text, callback = node.arguments.find(arg => ts.isArrowFunction(arg) || ts.isFunctionExpression(arg))
        if (callback && ['describe', 'it', 'test'].includes(name) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
          if (name === 'describe') walk(callback.body, [...context, node.arguments[0].text])
          else cases.push({ file, context, name: node.arguments[0].text, ...assertions(callback) })
          return
        }
        if (callback && ['beforeEach', 'afterEach', 'beforeAll', 'afterAll'].includes(name)) { setups.push({ file, context, name, flow_sha256: sha(text(callback)) }); return }
      }
      if (ts.isClassDeclaration(node)) return // typed fake methods are reviewed separately
      if (ts.isFunctionDeclaration(node)) {
        if (node.name?.text === 'expectHttpError') helpers.push({ file, name: node.name.text, ...assertions(node) })
        return
      }
      if (ts.isVariableDeclaration(node) && node.initializer && literalFixture(node.initializer)) fixtures.push({ file, context, name: printer.printNode(ts.EmitHint.Unspecified, node.name, source), value: text(node.initializer) })
      ts.forEachChild(node, child => walk(child, context))
    }
    walk(source)
  }
  return { reference_sha: '30cd136dfe8687e6ac1e73f5a253817a704978c9', files_sha256, cases, helpers, fixtures, setups }
}
export async function assertOriginalCases(overrides = new Map()) {
  const original = JSON.parse(await readFile(join(root, 'harness/acceptance/w3-unit-ledger.json'), 'utf8')), current = await ledger(overrides)
  assert.equal(original.cases.length, 33)
  for (const type of ['cases', 'helpers', 'fixtures', 'setups']) for (const previous of original[type]) {
    const matches = current[type].filter(value => value.file === previous.file && value.name === previous.name && JSON.stringify(value.context) === JSON.stringify(previous.context))
    assert.equal(matches.length, 1, `W3-U01: preserve original ${previous.file}: ${previous.name}`)
    assert.deepEqual(matches[0], previous, `W3-U01: preserve original flow/arguments/matchers/fixture: ${previous.name}`)
  }
}
export async function sensitivity() {
  const file = 'api/src/services/ticket-service.test.ts', original = await readFile(join(root, file), 'utf8')
  const wrongActor = original.replace('service.resolve(otherAgent, ticket.id)', 'service.resolve(agent, ticket.id)')
  assert.notEqual(wrongActor, original)
  await assert.rejects(() => assertOriginalCases(new Map([[file, wrongActor]])), /W3-U01/)
  const parsed = ts.createSourceFile(file, original, ts.ScriptTarget.Latest, true)
  const helper = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'expectHttpError')
  const fabricated = original.slice(0, helper.body.getStart(parsed)) + `{ void promise.catch(() => undefined); const err = new HttpError(status, code, 'fabricated'); expect(err).toBeInstanceOf(HttpError); expect(err.status).toBe(status); expect(err.code).toBe(code) }` + original.slice(helper.body.end)
  await assert.rejects(() => assertOriginalCases(new Map([[file, fabricated]])), /W3-U01/)
  const attachmentFile = 'api/src/services/attachment-service.test.ts', attachment = await readFile(join(root, attachmentFile), 'utf8')
  const weakened = attachment.replace('.rejects.toMatchObject', '.resolves.toMatchObject')
  assert.notEqual(weakened, attachment)
  await assert.rejects(() => assertOriginalCases(new Map([[attachmentFile, weakened]])), /W3-U01/)
  const templates = Object.values(projectionTemplates).join('\n')
  const adapted = attachment.replaceAll("service.upload(req, 't1')", "legacyFailure(service.upload(req.user, 't1', uploadFile(req.file)))") + '\n' + templates
  assert.notEqual(adapted, attachment)
  await assertOriginalCases(new Map([[attachmentFile, adapted]]))
  console.log('Ledger sensitivity: wrong actor, fabricated error and weakened rejection rejected; reviewed DTO/error adaptation accepted; no source file changed or unit executed')
}
if (process.argv[2] === '--record') {
  const snapshot = await ledger(), path = join(root, 'harness/acceptance/w3-unit-ledger.json')
  assert.equal(snapshot.cases.length, 33)
  if (existsSync(path)) {
    assert.equal(process.argv[3], '--refresh-pre-freeze')
    const previous = JSON.parse(await readFile(path, 'utf8'))
    assert.deepEqual(snapshot.files_sha256, previous.files_sha256, 'Never regenerate the baseline from modified original tests')
  }
  await writeFile(path, JSON.stringify(snapshot, null, 2) + '\n')
  console.log('Recorded static ledger of 33 original cases; no tests executed')
}
if (process.argv[2] === '--sensitivity') await sensitivity()
