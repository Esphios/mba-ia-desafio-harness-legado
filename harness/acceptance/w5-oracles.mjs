import assert from 'node:assert/strict'

export function assertHookFile({tracked,working,mode,eol}) {
  assert.equal(mode,'100755','W5-H02: tracked executable mode is required even on DrvFS')
  assert.equal(tracked.includes('\r'),false,'W5-H02: tracked hook bytes must be LF without CR')
  assert.equal(working.includes(13),false,'W5-H02: physical hook bytes must be LF without CR')
  assert.equal(eol.trim(),'.githooks/pre-commit: eol: lf','W5-H02: versioned LF checkout attribute must apply')
}

export function assertHookGates(result) {
  assert.equal(result.timedOut,false,'W5 infrastructure: hook timeout')
  assert.equal(result.signal,null,'W5 infrastructure: hook signal')
  assert.ok([0,1].includes(result.status),'W5 infrastructure: unexpected Git/hook exit')
  const output=result.stdout+'\n'+result.stderr
  assert.doesNotMatch(output,/infrastructure failure:|command not found|ERR_MODULE_NOT_FOUND|SyntaxError:/i)
  const completed=[...output.matchAll(/^Gates finished: (\d+) violation or infrastructure diagnostic\(s\)\r?$/gm)]
  assert.equal(completed.length,1,'W5-H04: hook must forward one completed real gates run')
  const rows=output.split(/\r?\n/).filter(line=>/^G\d+ /.test(line))
  for(const row of rows)assert.match(row,/^G(?:[1-9]|1[0-3]) \S.*$/)
  assert.equal(new Set(rows).size,rows.length)
  assert.equal(Number(completed[0][1]),rows.length,'W5-H04: diagnostic count must match completed runner')
  assert.equal(result.status,rows.length?1:0,'W5-H04: Git result must agree with full gates result')
  return rows
}
function section(text,pattern) {
  const heads=[...text.matchAll(/^(#{1,6})[ \t]+([^\n]+)$/gm)],index=heads.findIndex(m=>pattern.test(m[2]))
  assert.ok(index>=0,'W5-D03: missing substantive section '+pattern)
  const start=heads[index],end=heads.slice(index+1).find(m=>m[1].length<=start[1].length)
  return text.slice(start.index+start[0].length,end?.index??text.length)
}
const requiredCommands=['bash scripts/up.sh','bash scripts/down.sh','bash scripts/gates.sh']
const accounts=[['admin@balcao.dev','Admin@123'],['agente@balcao.dev','Agente@123'],['cliente@balcao.dev','Cliente@123']]
function assertAccounts(text) {
  for(const[email,password]of accounts)assert.ok(text.split(/\r?\n/).some(line=>line.includes(email)&&line.includes(password)),'W5-D03: each seed identity must be associated with its password')
}
export function validateDocumentCommands(text,context) {
  const {exists,packageScripts}=context
  const fragments=[]
  for(const m of text.matchAll(/\x60{3}(bash|sh|shell)?[ \t]*\r?\n([\s\S]*?)\x60{3}/g))for(const line of m[2].replace(/\\\r?\n/g,' ').split(/\r?\n/))if(line.trim()&&!line.trim().startsWith('#'))fragments.push(line.trim().replace(/^\$\s*/,''))
  for(const m of text.matchAll(/\x60([^\x60\n]+)\x60/g))if(/\s/.test(m[1])&&/^[a-zA-Z][\w-]*\s/.test(m[1]))fragments.push(m[1])
  const executables=new Set(['bash','sh','node','python3','npm','npx','git','docker','cd','pwd','printf','wc'])
  const gitCommands=new Set(['apply','add','commit','restore','show','diff','status','worktree','switch','checkout','config','rev-parse','init','clone','fetch','log','cat-file','ls-tree'])
  for(const fragment of fragments) {
    let cwd=''
    for(const piece of fragment.split(/\s*&&\s*/)) {
      const tokens=(piece.match(/"[^"]*"|'[^']*'|\S+/g)||[]).map(s=>s.replace(/^(['"])(.*)\1$/,'$2'))
      while(tokens[0]?.includes('='))tokens.shift()
      const executable=tokens.shift();if(!executable)continue
      assert.ok(executables.has(executable),'W5-D01: unknown documented command '+executable)
      if(executable==='cd'){assert.ok(tokens[0]&&exists(tokens[0],cwd));cwd=[cwd,tokens[0]].filter(Boolean).join('/');continue}
      if(['bash','sh','node','python3'].includes(executable)) {
        const path=tokens.find(t=>!t.startsWith('-'))
        assert.ok(path&&exists(path,cwd),'W5-D01: nonexistent documented script '+path)
      }
      if(executable==='npm') {
        assert.ok(['ci','install','test','run'].includes(tokens[0]),'W5-D01: unknown npm command')
        if(tokens[0]==='run'||tokens[0]==='test')assert.ok(packageScripts(cwd)?.[tokens[0]==='test'?'test':tokens[1]],'W5-D01: nonexistent npm script')
      }
      if(executable==='git')assert.ok(gitCommands.has(tokens.find(t=>!t.startsWith('-'))),'W5-D01: unknown Git command')
      if(executable==='docker')assert.ok(['compose','version','info','system','image','images','ps','logs','buildx'].includes(tokens[0]),'W5-D01: unknown Docker command')
      if(executable==='npx')assert.ok(context.packageTools(cwd).includes(tokens.find(t=>!t.startsWith('-'))),'W5-D01: nonexistent package executable')
      for(const argument of tokens) {
        if(/\s/.test(argument)&&executables.has(argument.split(/\s+/)[0]))validateDocumentCommands('\x60'+argument+'\x60',{exists:(p,nested='')=>exists(p,[cwd,nested].filter(Boolean).join('/')),packageScripts:(nested='')=>packageScripts([cwd,nested].filter(Boolean).join('/')),packageTools:(nested='')=>context.packageTools([cwd,nested].filter(Boolean).join('/'))})
        else if(!/\s/.test(argument)&&!argument.startsWith('-')&&/\.(?:md|json|[cm]?[jt]sx?|py|sh|patch)$/.test(argument))assert.ok(exists(argument,cwd),'W5-D01: missing documented path '+argument)
      }
    }
  }
}
export function assertGuidance({agents,readme,claude,gates},context) {
  assert.ok(agents.trimEnd().split(/\r?\n/).length<=60,'W5-D01: AGENTS must stay <=60 lines')
  for(const c of requiredCommands){assert.ok(agents.includes(c),'W5-D01 missing '+c);assert.ok(readme.includes(c),'W5-D03 missing '+c)}
  assertAccounts(agents)
  for(const pattern of [
    /HTTP[^\n]*(?:não|nunca|sem)[^\n]*(?:Prisma|reposit)/i,
    /servi[çc]os?[^\n]*(?:não|nunca|sem)[^\n]*(?:Express|Multer|HTTP)/i,
    /(?:ambiente|env)[^\n]*(?:só|somente|apenas|exclusiv)[^\n]*config/i,
    /OpenAI[^\n]*(?:só|somente|apenas|exclusiv)[^\n]*integrations/i,
    /web[^\n]*(?:não|nunca|sem)[^\n]*API/i,
  ])assert.match(agents,pattern,'W5-D01: layer/configuration boundary missing')
  for(const p of ['docs/architecture.md','docs/gates.md','docs/incidents.md'])assert.ok(agents.includes(p)&&context.exists(p),'W5-D01: details index missing '+p)
  assert.match(claude,/\]\(AGENTS\.md\)/,'W5-D02: CLAUDE points to AGENTS')
  const run=section(readme,/como (?:rodar|executar)|ambiente local|execução/i)
  for(const c of requiredCommands)assert.ok(run.includes(c),'W5-D03: run section needs '+c)
  for(const p of [/Linux/i,/macOS/i,/Docker/i,/Buildx/i,/\bGit\b/,/Node.*LTS/i])assert.match(run,p)
  assert.match(run,/(?:informa|exibe|imprime|retorna|mostra|saída)/i,'W5-D03: explain actual up output')
  assert.match(run,/(?:URL|endere[çc]o|https?:)[^\n]{0,100}API|API[^\n]{0,100}(?:URL|endere[çc]o|https?:)|apiUrl/i)
  assert.match(run,/(?:URL|endere[çc]o|https?:)[^\n]{0,100}(?:front|web)|(?:front|web)[^\n]{0,100}(?:URL|endere[çc]o|https?:)|webUrl/i)
  assert.match(run,/(?:nome|identidade)[^\n]{0,70}banco|banco[^\n]{0,70}nome|database[\s\S]{0,70}name|Database:\s*\S+/i)
  assert.match(run,/(?:pasta|diretório|caminho)[^\n]{0,80}(?:uploads|anexos)|uploadsDirectory|Uploads:\s*\/\S+/i)
  assertAccounts(section(readme,/contas.*seed|credenciais/i))
  const mapping=section(readme,/^gates\b/i),rows=mapping.split(/\r?\n/).filter(l=>/^\s*\||^\s*[-*]\s+G\d/.test(l))
  const group=id=>id===1?'typescript':id===2?'eslint':id===3?'vitest':id===10?'knip':'ast'
  const mapped=new Map()
  for(const row of rows) {
    const cell=row.includes('|')?row.split('|').filter(Boolean)[0]:row,ids=[]
    for(const m of cell.matchAll(/\bG(\d+)(?:\s*[–-]\s*G?(\d+))?\b/g))for(let n=Number(m[1]);n<=Number(m[2]||m[1]);n++)ids.push(n)
    if(!ids.length)continue
    assert.equal(new Set(ids.map(group)).size,1,'W5-D03: distinguish tools per rule instead of one token bag')
    for(const id of ids)mapped.set(id,row)
  }
  for(let id=1;id<=13;id++) {
    assert.ok(mapped.has(id),'W5-D03: missing rule/tool mapping G'+id)
    const tool={typescript:/TypeScript|\btsc\b/i,eslint:/ESLint|typescript-eslint/i,vitest:/Vitest/i,knip:/Knip/i,ast:/Compiler API|\bAST\b|parser/i}[group(id)]
    assert.match(mapped.get(id),tool,'W5-D03: incorrect analyzer mapping G'+id)
  }
  assert.match(mapped.get(9),/Tarjan|ciclos?.*grafo/i,'W5-D03: cycle analysis tool/method')
  for(const doc of [mapping,gates])for(const id of ['G12','G13']) {
    const p='harness/examples/'+id+'.patch'
    assert.ok(context.exists(p))
    assert.ok(doc.includes('git apply '+p),'W5-H03: show how to apply '+id)
    assert.ok(doc.includes('git apply -R '+p)||doc.includes('git apply --reverse '+p),'W5-H03: show how to reverse '+id)
  }
  assert.match(gates,/G12[\s\S]*(?:isolamento|endereços|storage)/i)
  assert.match(gates,/G13[\s\S]*(?:camadas|repository|repositories)/i)
  const decisions=section(readme,/decis[õo]es/i),paragraphs=decisions.split(/\n\s*\n/)
  assert.ok(paragraphs.some(p=>/cópias?|worktrees?/i.test(p)&&/canônico|isolad/i.test(p)&&/banco/i.test(p)&&/uploads|anexos/i.test(p)&&/própri|separad|distint|cada/i.test(p)&&/portas|loopback/i.test(p)),'W5-D03: substantive isolation decision')
  assert.ok(paragraphs.some(p=>/legad|violaç|acopl|ciclos?|código morto/i.test(p)&&/inje|compos|extra|remov|config|camadas/i.test(p)),'W5-D03: substantive legacy cleanup decision')
  assert.ok(paragraphs.some(p=>/AGENTS/.test(p)&&/índice|index|detalhe/i.test(p)&&/CLAUDE/.test(p)),'W5-D03: substantive agent guidance decision')
  assert.match(readme,/\]\(docs\/incidents\.md\)/)
  for(const doc of [agents,readme,gates])validateDocumentCommands(doc,context)
  for(const m of agents.matchAll(/\x60([^\x60\n]+)\x60/g)) {
    if(!/\s/.test(m[1])&&m[1].includes('/')&&!/^https?:/.test(m[1]))assert.ok(context.exists(m[1]),'W5-D01: missing indexed path '+m[1])
    for(const p of m[1].matchAll(/(?:[\w.-]+\/)*[\w.-]+\.(?:md|json|[cm]?[jt]sx?|py|sh)/g))assert.ok(context.exists(p[0]),'W5-D01: missing indexed path '+p[0])
  }
  for(const m of agents.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g))if(!/^https?:/.test(m[1]))assert.ok(context.exists(m[1]),'W5-D01: missing details link')
}
export function incidentEntries(text) {
  const starts=[...text.matchAll(/^(?:#{1,6}\s+)?(I\d{2})\s+[—–-]\s+.*$/gm)],entries=[]
  for(let i=0;i<starts.length;i++) {
    const body=text.slice(starts[i].index,starts[i+1]?.index??text.length)
    const preventionMatches=[...body.matchAll(/[Pp]reven[çc][ãa]o([^\x60]{0,180})\x60([a-f0-9]{40})\x60/g)]
    const preventive=preventionMatches.map(m=>m[2])
    const evidenceMatch=/\b(?:logs?|evid[eê]ncias?)\b[\s\S]{0,240}(?:\.log|\.json|\.tsv|review-|cycle-|corrections-|recovery-|saída|handoff|resposta|checkpoint)/i.exec(body)
    const preventionIndex=body.search(/[Pp]reven[çc][ãa]o/)
    const narrative=body.slice(0,Math.min(evidenceMatch?.index??body.length,preventionIndex<0?body.length:preventionIndex))
    const failure=/erro|error|falh|ausência|ignor|ocult|não cumpre|renome|incomplet|falso|omiti/i.test(narrative)
    const evidence=Boolean(evidenceMatch)
    const protection=preventionMatches.some(m=>/[A-Za-zÀ-ÿ]{3}/.test(body.slice(m.index+m[0].length))||/exig|valid|verific|preserv|parser|AST|claims|locks|selecion|escop|identidade|interval|configuração|test|gate|hook/i.test(m[1]))
    if(failure&&evidence&&protection&&preventive.length)entries.push({id:starts[i][1],body,preventive})
  }
  assert.ok(new Set(entries.map(e=>e.id)).size>=3,'W5-D04: require three individual real failure/evidence/prevention/hash records')
  return entries
}
