#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync, realpathSync, mkdtempSync, writeFileSync, rmSync, statSync } from 'node:fs'
import { dirname, resolve, relative, join, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { extensions, knipConfig, lintConfig } from './gates-config.mjs'

const harness = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
if (args.length && (args.length !== 2 || args[0] !== '--root')) {
  console.error('Usage: bash scripts/gates.sh [--root <directory>]')
  process.exit(2)
}
const requested = args[1] ?? harness
if (!existsSync(requested) || !['api/package.json', 'web/package.json', 'api/src', 'web/src'].every(p => existsSync(resolve(requested, p)))) {
  console.error(`Invalid root directory: ${requested}; API and web source trees and manifests are required`)
  process.exit(2)
}
const root = realpathSync(requested)
const rows = new Set()
const slash = p => p.replaceAll('\\', '/')
const local = p => slash(relative(root, isAbsolute(p) ? p : resolve(root, p)))
const report = (rule, file, detail = '') => rows.add(`${rule} ${local(file)}${detail ? ` ${detail}` : ''}`)
const explain = (rule, text) => console.error(`[${rule}] ${String(text).replaceAll('\n', ' ')}`)
function sourceFiles(directory, projectTree = false, projectRoot = directory) {
  const files = []
  for (const item of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, item.name)
    if (item.isDirectory() && !(projectTree && directory === projectRoot && ['node_modules', 'dist', '.git'].includes(item.name))) files.push(...sourceFiles(path, projectTree, projectRoot))
    else if (item.isFile() && extensions.test(item.name)) files.push(path)
  }
  return files.sort()
}
const sources = ['api', 'web'].flatMap(project => sourceFiles(join(root, project, 'src')))
const projectSources = ['api', 'web'].flatMap(project => sourceFiles(join(root, project), true))
async function protect(rules, file, run) {
  try { await run() } catch (error) {
    for (const rule of rules) { report(rule, file); explain(rule, `infrastructure failure: ${error.message}`) }
  }
}
function execute(command, argv, cwd) {
  const run = spawnSync(command, argv, { cwd, encoding: 'utf8', timeout: 90000, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, NO_COLOR: '1', CI: '1' } })
  if (run.error || run.signal) throw new Error(run.error?.message ?? `tool terminated by ${run.signal}`)
  return run
}

const compilerOptions = new Map()
await protect(['G1'], 'package.json', async () => {
  const ts = (await import('typescript')).default
  for (const project of ['api', 'web']) await protect(['G1'], `${project}/tsconfig.json`, () => {
    const configFile = join(root, project, 'tsconfig.json')
    const config = ts.readConfigFile(configFile, ts.sys.readFile)
    if (config.error) { report('G1', configFile); explain('G1', ts.flattenDiagnosticMessageText(config.error.messageText, ' ')); return }
    const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, dirname(configFile), {}, configFile)
    compilerOptions.set(project, parsed.options)
    // A project's exclude setting cannot hide a newly planted source file.
    const allSourceTypescript = sources.filter(file => local(file).startsWith(`${project}/src/`) && /\.[cm]?tsx?$/.test(file))
    const program = ts.createProgram([...new Set([...parsed.fileNames, ...allSourceTypescript])], { ...parsed.options, noEmit: true })
    for (const diagnostic of [...parsed.errors, ...ts.getPreEmitDiagnostics(program)]) {
      report('G1', diagnostic.file?.fileName ?? configFile)
      explain('G1', ts.flattenDiagnosticMessageText(diagnostic.messageText, ' '))
    }
  })
})

await protect(['G2'], 'package.json', async () => {
  const [{ ESLint }, { default: typescriptEslint }] = await Promise.all([import('eslint'), import('typescript-eslint')])
  const eslint = new ESLint({ cwd: root, overrideConfigFile: true, overrideConfig: lintConfig(typescriptEslint.parser, typescriptEslint.plugin) })
  for (const result of await eslint.lintFiles(projectSources)) {
    // Any warning is a failure too; ESLint's warning counts cannot be ignored.
    if (result.errorCount || result.warningCount || result.fatalErrorCount) report('G2', result.filePath)
    for (const message of result.messages) explain('G2', `${local(result.filePath)}:${message.line ?? 0} ${message.message}`)
  }
})

await protect(['G3'], 'api/package.json', () => {
  const vitest = join(root, 'api/node_modules/vitest/vitest.mjs')
  if (!existsSync(vitest)) throw new Error('Vitest installation missing; run npm ci in api')
  const temporary = mkdtempSync(join(tmpdir(), 'balcao-vitest-'))
  const output = join(temporary, 'tests.json')
  let run, result
  try {
    run = execute(process.execPath, [vitest, 'run', '--config', join(root, 'api/vitest.config.mts'), '--reporter=json', '--outputFile', output], join(root, 'api'))
    try { result = JSON.parse(readFileSync(output, 'utf8')) } catch { throw new Error(`Vitest did not return JSON: ${run.stderr || run.stdout}`) }
  } finally { rmSync(temporary, { recursive: true, force: true }) }
  const collected = new Set((result.testResults ?? []).map(test => resolve(test.name)))
  for (const expected of sources.filter(file => local(file).startsWith('api/src/') && file.endsWith('.test.ts'))) if (!collected.has(expected)) report('G3', expected)
  for (const test of result.testResults ?? []) if (test.status !== 'passed' || (test.assertionResults ?? []).some(assertion => assertion.status !== 'passed')) report('G3', test.name)
  if (run.status !== 0 && !(result.testResults ?? []).some(test => test.status !== 'passed')) {
    report('G3', 'api/vitest.config.mts')
    explain('G3', 'Vitest reported a runner failure without a failing test file')
  }
  if (!result.numTotalTests) { report('G3', 'api/vitest.config.mts'); explain('G3', 'No unit tests collected') }
})

await protect(['G4', 'G5', 'G6', 'G7', 'G8', 'G9', 'G11', 'G12', 'G13'], 'package.json', async () => {
  const ts = (await import('typescript')).default
  const graph = new Map(sources.map(file => [file, new Set()]))
  function text(node) {
    if (ts.isStringLiteralLike(node)) return node.text
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      const left = text(node.left), right = text(node.right)
      if (left !== undefined && right !== undefined) return left + right
    }
  }
  const isName = (node, name) => ts.isIdentifier(node) && node.text === name
  function unwrap(node) {
    while (ts.isParenthesizedExpression(node)) node = node.expression
    return node
  }
  function propertyKey(node) {
    if (ts.isIdentifier(node)) return node.text
    if (ts.isComputedPropertyName(node)) return text(node.expression)
    return text(node)
  }
  function member(node) {
    if (ts.isPropertyAccessExpression(node)) return node.name.text
    if (ts.isElementAccessExpression(node) && node.argumentExpression) return text(node.argumentExpression)
  }
  const isMeta = node => { node = unwrap(node); return ts.isMetaProperty(node) && node.keywordToken === ts.SyntaxKind.ImportKeyword && node.name.text === 'meta' }
  const isProcess = node => { node = unwrap(node); return isName(node, 'process') || ((ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) && member(node) === 'process' && isName(unwrap(node.expression), 'globalThis')) }
  const isPackage = (specifier, name) => specifier === name || specifier.startsWith(`${name}/`)
  const inertKinds = new Set([ts.SyntaxKind.StringLiteral, ts.SyntaxKind.NoSubstitutionTemplateLiteral, ts.SyntaxKind.TemplateHead, ts.SyntaxKind.TemplateMiddle, ts.SyntaxKind.TemplateTail, ts.SyntaxKind.RegularExpressionLiteral, ts.SyntaxKind.JsxText])
  const packageCache = new Map()
  function physicalPackage(file) {
    let directory = dirname(realpathSync(file))
    const visited = []
    let name
    while (true) {
      if (packageCache.has(directory)) { name = packageCache.get(directory); break }
      visited.push(directory)
      const manifest = join(directory, 'package.json')
      if (existsSync(manifest)) {
        const candidate = JSON.parse(readFileSync(manifest, 'utf8')).name
        if (typeof candidate === 'string' && candidate) { name = candidate; break }
      }
      const parent = dirname(directory)
      if (parent === directory) break
      directory = parent
    }
    for (const path of visited) packageCache.set(path, name)
    return name
  }
  for (const file of projectSources) {
    const path = local(file)
    const project = path.startsWith('api/') ? 'api' : 'web'
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
    const inSource = path.startsWith(`${project}/src/`)
    const configArea = path.startsWith(`${project}/src/config/`)
    const inertRanges = []
    function existingTarget(specifier, options) {
      const candidates = []
      if (specifier.startsWith('.')) candidates.push(resolve(dirname(file), specifier))
      for (const [pattern, values] of Object.entries(options.paths ?? {})) {
        const marker = pattern.indexOf('*')
        const match = marker < 0 ? specifier === pattern : specifier.startsWith(pattern.slice(0, marker)) && specifier.endsWith(pattern.slice(marker + 1))
        if (!match) continue
        const middle = marker < 0 ? '' : specifier.slice(marker, specifier.length - (pattern.length - marker - 1))
        for (const value of values) candidates.push(resolve(options.baseUrl ?? options.pathsBasePath ?? join(root, project), value.replace('*', middle)))
      }
      for (const candidate of candidates) for (const value of [candidate, ...['.ts', '.tsx', '.js', '.jsx', '.mts', '.cts', '.mjs', '.cjs', '.json', '/index.ts', '/index.tsx', '/index.js'].map(extension => candidate + extension)]) {
        if (existsSync(value) && statSync(value).isFile()) return value
      }
    }
    function dependency(specifier) {
      const options = compilerOptions.get(project) ?? { moduleResolution: ts.ModuleResolutionKind.Node10 }
      const module = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule
      const resolved = module?.resolvedFileName ?? existingTarget(specifier, options)
      const identities = new Set([module?.packageId?.name, resolved && physicalPackage(resolved)].filter(Boolean))
      const importsPackage = name => isPackage(specifier, name) || identities.has(name) || (['express', 'multer'].includes(name) && identities.has(`@types/${name}`))
      const destination = resolved ? local(resolve(resolved)) : ''
      if (resolved && graph.has(file) && graph.has(resolve(resolved))) graph.get(file).add(resolve(resolved))
      if (path.startsWith('api/src/http/') && (importsPackage('@prisma/client') || destination.startsWith('api/src/repositories/'))) report('G4', file)
      if (path.startsWith('api/src/services/') && (['express', 'multer'].some(importsPackage) || destination.startsWith('api/src/http/'))) report('G6', file)
      if (!path.startsWith('api/src/integrations/') && importsPackage('openai')) report('G7', file)
      if (path.startsWith('web/') && destination.startsWith('api/')) report('G8', file)
      if (path.startsWith('api/src/repositories/') && (destination.startsWith('api/src/http/') || destination.startsWith('api/src/services/'))) report('G13', file)
    }
    function visit(node) {
      if (inSource && inertKinds.has(node.kind)) inertRanges.push([node.getStart(source), node.end])
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) { const value = text(node.moduleSpecifier); if (value !== undefined) dependency(value) }
      if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference) && node.moduleReference.expression) { const value = text(node.moduleReference.expression); if (value !== undefined) dependency(value) }
      if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) { const value = text(node.argument.literal); if (value !== undefined) dependency(value) }
      if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || isName(node.expression, 'require')) && node.arguments[0]) { const value = text(node.arguments[0]); if (value !== undefined) dependency(value) }
      if (inSource && !configArea && (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) && member(node) === 'env') {
        if ((project === 'api' && isProcess(node.expression)) || (project === 'web' && isMeta(node.expression))) report('G5', file)
      }
      if (inSource && !configArea && ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer) {
        const environment = project === 'api' ? isProcess(node.initializer) : isMeta(node.initializer)
        if (environment && node.name.elements.some(item => propertyKey(item.propertyName ?? item.name) === 'env')) report('G5', file)
      }
      if (inSource && !configArea && ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
        const target = unwrap(node.left)
        const environment = project === 'api' ? isProcess(node.right) : isMeta(node.right)
        if (environment && ts.isObjectLiteralExpression(target) && target.properties.some(item => (ts.isShorthandPropertyAssignment(item) || ts.isPropertyAssignment(item)) && propertyKey(item.name) === 'env')) report('G5', file)
      }
      if (inSource && !configArea && ts.isStringLiteralLike(node)) {
        const value = node.text
        let fixed = value === '/tmp/balcao/uploads' || value.startsWith('/tmp/balcao/uploads/')
        if (/^https?:\/\//i.test(value)) { try { fixed ||= ['localhost', '127.0.0.1'].includes(new URL(value).hostname) } catch { /* Invalid URLs are not environment addresses. */ } }
        if (fixed) report('G12', file)
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
    if (inSource) {
      // Parser ranges distinguish template/JSX text from interpolation code.
      // Preserve UTF-16 offsets/newlines; getStart excludes real leading trivia.
      const commentText = source.text.split('')
      for (const [start, end] of inertRanges) for (let index = start; index < end; index++) {
        if (commentText[index] !== '\n' && commentText[index] !== '\r') commentText[index] = ' '
      }
      const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, commentText.join(''))
      for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
        if ([ts.SyntaxKind.SingleLineCommentTrivia, ts.SyntaxKind.MultiLineCommentTrivia].includes(token) && /(?:eslint-disable(?:-next-line|-line)?|@ts-ignore|@ts-expect-error|@ts-nocheck)\b/.test(scanner.getTokenText())) report('G11', file)
      }
    }
  }
  // Tarjan's components include all source files, not only execution roots.
  let sequence = 0
  const indices = new Map(), low = new Map(), active = new Set(), stack = []
  function component(file) {
    indices.set(file, sequence); low.set(file, sequence++); stack.push(file); active.add(file)
    for (const target of graph.get(file)) {
      if (!indices.has(target)) { component(target); low.set(file, Math.min(low.get(file), low.get(target))) }
      else if (active.has(target)) low.set(file, Math.min(low.get(file), indices.get(target)))
    }
    if (low.get(file) === indices.get(file)) {
      const group = []
      let target
      do { target = stack.pop(); active.delete(target); group.push(target) } while (target !== file)
      if (group.length > 1 || graph.get(file).has(file)) for (const source of group) report('G9', source)
    }
  }
  for (const file of graph.keys()) if (!indices.has(file)) component(file)
})

function consumedToolConfigs(project) {
  const directory = join(root, project)
  const scripts = Object.values(JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')).scripts ?? {})
  const configs = new Set()
  // G3 actually invokes this exact Vitest configuration; its default export is consumed.
  if (project === 'api' && existsSync(join(directory, 'vitest.config.mts'))) configs.add('vitest.config.mts')
  for (const script of scripts) {
    if (!/(?:^|\s)(?:vitest|vite)(?:\s|$)/.test(script)) continue
    const explicit = script.match(/--config(?:=|\s+)["']?([^\s"']+)/)?.[1]
    if (explicit && existsSync(resolve(directory, explicit))) configs.add(slash(relative(directory, resolve(directory, explicit))))
    else if (/(?:^|\s)vite(?:\s|$)/.test(script)) {
      const config = ['js', 'mjs', 'ts', 'cjs', 'mts', 'cts'].map(ext => `vite.config.${ext}`).find(file => existsSync(join(directory, file)))
      if (config) configs.add(config)
    }
  }
  return [...configs]
}

for (const project of ['api', 'web']) await protect(['G10'], `${project}/package.json`, () => {
  const temporary = mkdtempSync(join(tmpdir(), 'balcao-knip-'))
  try {
    const config = join(temporary, 'knip.json')
    const consumers = consumedToolConfigs(project)
    writeFileSync(config, JSON.stringify(knipConfig(project, consumers)))
    const run = execute(process.execPath, [join(harness, 'node_modules/knip/bin/knip.js'), '--directory', join(root, project), '--config', config, '--reporter', 'json', '--include', 'files,dependencies,exports,types,nsExports,nsTypes,enumMembers,namespaceMembers', '--no-progress', '--no-config-hints', '--no-gitignore'], root)
    let result
    try { result = JSON.parse(run.stdout) } catch { throw new Error(`Knip did not return JSON: ${run.stderr || run.stdout}`) }
    let found = false
    // Older Knip releases used a top-level files list; handle it explicitly.
    for (const file of result.files ?? []) { found = true; report('G10', join(root, project, typeof file === 'string' ? file : file.file)) }
    for (const issue of result.issues ?? []) for (const [type, rawEntries] of Object.entries(issue)) {
      if (!Array.isArray(rawEntries) || !rawEntries.length) continue
      // Knip cannot observe an external tool calling a config's default export.
      // Normalize only that exact consumed symbol, not named exports or the file.
      const entries = rawEntries.filter(item => !(type === 'exports' && item.name === 'default' && consumers.includes(slash(issue.file))))
      found = true
      if (!Array.isArray(entries) || !entries.length) continue
      explain('G10', `${project}/${issue.file}: ${type}: ${entries.map(item => item.name).join(', ')}`)
      if (['dependencies', 'devDependencies', 'optionalPeerDependencies'].includes(type)) for (const item of entries) report('G10', join(root, project, issue.file), item.name)
      else report('G10', join(root, project, issue.file))
    }
    if (run.status !== 0 && !found) throw new Error(`Knip failed without issue details: ${run.stderr || run.stdout}`)
  } finally {
    // Only our own mkdtemp, never the selected project or a shared volume.
    if (dirname(temporary) !== tmpdir() || !temporary.startsWith(join(tmpdir(), 'balcao-knip-'))) throw new Error('Unsafe temporary directory cleanup')
    rmSync(temporary, { recursive: true, force: true })
  }
})

const sorted = [...rows].sort((a, b) => Number(a.match(/^G(\d+)/)[1]) - Number(b.match(/^G(\d+)/)[1]) || a.localeCompare(b, 'en'))
for (const row of sorted) console.log(row)
console.error(`Gates finished: ${sorted.length} violation or infrastructure diagnostic(s)`)
process.exitCode = sorted.length ? 1 : 0
