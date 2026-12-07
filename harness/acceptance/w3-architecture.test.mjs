import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import ts from 'typescript'
import { command } from './w2-support.mjs'
import { root, assertOriginalCases } from './w3-unit-ledger.mjs'
import { assertGateResult } from './w3-gate-result.mjs'

test('W3-L01 actual gates report no G1-G8 violations; later-wave diagnostics stay visible', { timeout: 300000 }, async () => {
  const result = await command(['bash', join(root, 'scripts/gates.sh')], { cwd: root, timeout: 240000 })
  const base = process.env.W3_EVIDENCE_DIR || resolve(root, '../balcao-w3-evidence-20261206')
  await mkdir(base, { recursive: true })
  await writeFile(join(base, `architecture-${Date.now()}.log`), JSON.stringify(result, null, 2))
  assertGateResult(result)
})

test('W3-U01 retain every original unit case, matcher value and covered action', async () => { await assertOriginalCases() })

test('W3-D01 domain errors and DTOs are independent of transport and persistence', async () => {
  const module = join(root, 'api/src/domain/errors.ts')
  assert.ok(existsSync(module), 'W3-D01: domain/errors.ts must define transport-independent DomainError')
  const configFile = ts.readConfigFile(join(root, 'api/tsconfig.json'), ts.sys.readFile)
  assert.equal(configFile.error, undefined)
  const config = ts.parseJsonConfigFileContent(configFile.config, ts.sys, join(root, 'api'))
  const program = ts.createProgram(config.fileNames, config.options), checker = program.getTypeChecker()
  const source = program.getSourceFile(module)
  const symbol = checker.getSymbolAtLocation(source)
  const error = checker.getExportsOfModule(symbol).find(value => value.name === 'DomainError')
  assert.ok(error, 'W3-D01: DomainError must be exported')
  const properties = checker.getDeclaredTypeOfSymbol(error).getProperties().map(value => value.name)
  for (const property of ['status', 'statusCode', 'httpStatus']) assert.ok(!properties.includes(property), 'W3-D01: HTTP status mapping belongs in transport')
  assert.ok(properties.includes('code') && properties.includes('message'))
  for (const domain of program.getSourceFiles().filter(value => value.fileName.startsWith(join(root, 'api/src/domain') + '/'))) {
    function visit(node) {
      let specifier
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) specifier = node.moduleSpecifier
      if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) specifier = node.moduleReference.expression
      if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) specifier = node.argument.literal
      if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) specifier = node.arguments[0]
      if (specifier && ts.isStringLiteralLike(specifier)) {
        const name = specifier.text
        const forbidden = ['express', 'multer', '@prisma/client', 'openai', '@types/express', '@types/multer', 'http', 'https', 'node:http', 'node:https']
        const resolved = ts.resolveModuleName(name, domain.fileName, config.options, ts.sys).resolvedModule
        const target = resolved?.resolvedFileName
        assert.ok(!forbidden.some(value => name === value || name.startsWith(value + '/') || resolved?.packageId?.name === value || target?.includes(`/node_modules/${value}/`)), `W3-D01: domain imports ${name}`)
        if (target?.startsWith(join(root, 'api/src') + '/')) assert.ok(target.startsWith(join(root, 'api/src/domain') + '/'), `W3-D01: domain imports another layer: ${target}`)
      }
      ts.forEachChild(node, visit)
    }
    visit(domain)
  }
})

test('W3-D02 attachment input is user/id/file DTO rather than a request', () => {
  const configFile = ts.readConfigFile(join(root, 'api/tsconfig.json'), ts.sys.readFile)
  const config = ts.parseJsonConfigFileContent(configFile.config, ts.sys, join(root, 'api'))
  const program = ts.createProgram(config.fileNames, config.options), checker = program.getTypeChecker()
  const source = program.getSourceFile(join(root, 'api/src/services/attachment-service.ts'))
  const symbol = checker.getExportsOfModule(checker.getSymbolAtLocation(source)).find(value => value.name === 'AttachmentService')
  const service = checker.getDeclaredTypeOfSymbol(symbol), upload = service.getProperty('upload')
  const signatures = checker.getTypeOfSymbolAtLocation(upload, source).getCallSignatures()
  assert.equal(signatures.length, 1, 'W3-D02: no request-shaped compatibility overload in production')
  const parameters = signatures[0].getParameters()
  assert.equal(parameters.length, 3, 'W3-D02: upload receives user, ticketId, optional file')
  const properties = parameter => checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(parameter, source)).getProperties().map(value => value.name).sort()
  assert.deepEqual(properties(parameters[0]), ['id', 'role'])
  assert.deepEqual(properties(parameters[2]), ['bytes', 'mimeType', 'originalName', 'sizeBytes'])
})
