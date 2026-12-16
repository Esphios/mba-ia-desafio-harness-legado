import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { existsSync,readFileSync } from 'node:fs'
import { join,resolve,dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { root,openHookCopies,git,gitResult,normalExit,command,checked,evidenceDirectory,installerFixture,commit } from './w5-support.mjs'
import { assertGateResult } from './w3-gate-result.mjs'
import { assertHookGates,assertHookFile,assertGuidance,incidentEntries } from './w5-oracles.mjs'

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
async function hookPath(source) {return resolve(source,(await git(source,'rev-parse','--git-path','hooks/pre-commit')).trim())}
async function assertInstalled(source,id='W5-H01') {
  const config=await gitResult(source,'config','--local','--get','core.hooksPath');normalExit(config)
  assert.equal(config.status,0,`${id}: up must install the project hook automatically`)
  assert.equal(await hookPath(source),join(source,'.githooks/pre-commit'),`${id}: hook must resolve in its own canonical project/worktree`)
  assert.ok(existsSync(await hookPath(source)),`${id}: installed hook file must exist`)
}
test('W5-H01/H04 real up enables type and lint rejection plus a valid commit in clone and worktree', {timeout:1200000},async()=>{
  const session=await openHookCopies()
  try {
    for(const[index,e]of session.entries.entries()) {
      // Arrange the same absent local hook setting as a clean clone, including
      // the shared common config before testing the second worktree's own up.
      const unset=await gitResult(e.source,'config','--local','--unset-all','core.hooksPath');normalExit(unset);assert.ok([0,5].includes(unset.status))
      const first=await session.up(e);await assertInstalled(e.source)
      const again=await session.up(e);await assertInstalled(e.source)
      for(const field of ['apiUrl','webUrl'])assert.equal(again[field],first[field],'up remains idempotent after hook installation')
      for(const role of ['api','web','worker','database'])assert.equal(again[role].containerId,first[role].containerId)
      await fs.writeFile(join(session.directory,`${index}-reup.json`),JSON.stringify({first,again},null,2))
      const branch=`evidence/w5-${Date.now()}-${randomUUID().slice(0,8)}-${index}`
      await git(e.source,'switch','-c',branch)
      for(const[rule,body,detail]of [['G1',"export const total: number = 'muitos'\n",/Type 'string' is not assignable to type 'number'\./],['G2','export function f(): number {\n  const sobra = 1\n  return 2\n}\n',/'sobra' is assigned a value but never used\./]]) {
        const p=`api/src/services/w5-${rule.toLowerCase()}-${randomUUID()}.ts`
        await session.ownProbe(e,p);await fs.writeFile(join(e.source,p),body);await git(e.source,'add','--',p)
        const before=(await git(e.source,'rev-parse','HEAD')).trim(),result=await commit(e.source,`W5 rejected ${rule}`),after=(await git(e.source,'rev-parse','HEAD')).trim()
        await fs.writeFile(join(session.directory,`${index}-${rule}-commit.json`),JSON.stringify({p,before,after,result},null,2));normalExit(result)
        assertHookGates(result)
        assert.notEqual(result.status,0,`W5-H01: ${rule} must reject the real commit`)
        assert.equal(after,before,'W5-H01: rejected commit must leave HEAD unchanged')
        assert.match(result.stdout+result.stderr,new RegExp(`^${rule} ${escape(p)}(?:\\s|$)`,'m'),'W5-H01: rejection needs the correct rule and file')
        assert.match(result.stdout+result.stderr,detail,'W5-H01: rejection needs the real type/lint diagnostic')
        await git(e.source,'restore','--staged','--',p);await fs.unlink(join(e.source,p))
      }
      const p=`.w5-evidence/${randomUUID()}.md`;await session.ownProbe(e,p);await fs.writeFile(join(e.source,p),'Valid W5 hook acceptance marker.\n');await git(e.source,'add','--',p)
      const before=(await git(e.source,'rev-parse','HEAD')).trim(),result=await commit(e.source,'W5 valid hook control'),after=(await git(e.source,'rev-parse','HEAD')).trim()
      await fs.writeFile(join(session.directory,`${index}-valid-commit.json`),JSON.stringify({p,before,after,result,ref:`refs/heads/${branch}`},null,2));normalExit(result)
      assertHookGates(result)
      assert.equal(result.status,0,'W5-H01: valid commit must pass; hook cannot block everything');assert.notEqual(after,before)
      session.retained.push({ref:`refs/heads/${branch}`,sha:after,root:e.source})
      assert.equal((await git(e.source,'diff-tree','--no-commit-id','--name-only','-r',after)).trim(),p,'positive control may commit only its own marker')
    }
    // Actual versioned examples, actual full gates; no analyzer mocks.
    const e=session.entries[0]
    for(const[id,paths,expected]of [['G12',['api/src/services/harness-fixed-address-example.ts'],'api/src/services/harness-fixed-address-example.ts'],['G13',['api/src/services/harness-layer-example-contract.ts','api/src/repositories/harness-layer-example-storage.ts'],'api/src/repositories/harness-layer-example-storage.ts']]) {
      for(const p of paths)await session.ownProbe(e,p)
      const patch=join(root,`harness/examples/${id}.patch`)
      await git(e.source,'apply',patch)
      try {const result=await command(['bash',join(e.source,'scripts/gates.sh')],{cwd:e.source,timeout:240000});await fs.writeFile(join(session.directory,`${id}-example.json`),JSON.stringify(result,null,2));assertGateResult(result);assert.equal(result.status,1);assert.match(result.stdout,new RegExp(`^${id} ${escape(expected)}(?:\\s|$)`,'m'))}
      finally {await git(e.source,'apply','-R',patch)}
    }
  }finally{await session.cleanup()}
})

test('W5-H02 installer respects canonical Git roots including worktree/submodule and skips non-Git parents',async()=>{
  const installer=join(root,'scripts/install-hooks.mjs')
  assert.ok(existsSync(installer),'W5-H02: canonical project hook installer is required')
  const mode=(await git(root,'ls-tree','HEAD','.githooks/pre-commit')).split(' ')[0]
  const tracked=await git(root,'show','HEAD:.githooks/pre-commit'),working=await fs.readFile(join(root,'.githooks/pre-commit'))
  const eol=await git(root,'check-attr','--cached','eol','--','.githooks/pre-commit')
  assertHookFile({tracked,working,mode,eol})
  const{directory}=await evidenceDirectory('installer-git-fixtures')
  const seed=join(directory,'seed');await installerFixture(seed,root);await git(seed,'init');await git(seed,'add','.');const initial=await commit(seed,'W5 installer fixture seed');normalExit(initial);assert.equal(initial.status,0)
  const install=async p=>{const result=await command([process.execPath,join(p,'scripts/install-hooks.mjs')],{cwd:p,timeout:30000});normalExit(result);await fs.writeFile(join(directory,`install-${(await fs.realpath(p)).replaceAll('/','_')}.json`),JSON.stringify(result,null,2));assert.equal(result.status,0);assert.equal(result.stdout.trim(),'','installer must not pollute up JSON stdout')}
  await install(seed);await assertInstalled(seed,'W5-H02')
  const linked=join(directory,'linked');await git(seed,'worktree','add','--detach',linked,'HEAD');await install(linked);await assertInstalled(linked,'W5-H02');await assertInstalled(seed,'W5-H02')
  const parent=join(directory,'parent');await fs.mkdir(parent);await git(parent,'init')
  const child=join(parent,'nested/project');await installerFixture(child,root)
  const parentConfig=join(parent,'.git/config'),before=await fs.readFile(parentConfig)
  await install(child);assert.deepEqual(await fs.readFile(parentConfig),before,'nested non-Git project must not configure parent Git')
  const plain=join(directory,'plain');await installerFixture(plain,root);await install(plain);assert.equal(existsSync(join(plain,'.git')),false)
  const superRoot=join(directory,'super');await fs.mkdir(superRoot);await git(superRoot,'init')
  await git(superRoot,'-c','protocol.file.allow=always','submodule','add',seed,'module')
  const superConfig=join(superRoot,'.git/config'),superBefore=await fs.readFile(superConfig),module=join(superRoot,'module')
  assert.equal((await fs.stat(join(module,'.git'))).isFile(),true)
  await install(module);await assertInstalled(module,'W5-H02');assert.deepEqual(await fs.readFile(superConfig),superBefore,'submodule installer must not configure superproject')
  await fs.writeFile(join(directory,'retained.json'),JSON.stringify({note:'owned source-only miniature Git fixtures retained with all commits/refs for review; no user commit deletion',roots:[seed,linked,parent,plain,superRoot,module]},null,2))
})

function documentContext() {
  const pkg=cwd=>{const path=resolve(root,cwd||'','package.json');return existsSync(path)?JSON.parse(readFileSync(path,'utf8')):{}}
  return {exists:(p,cwd='')=>{const full=resolve(root,cwd,p);return(full===root||full.startsWith(root+'/'))&&existsSync(full)},packageScripts:cwd=>pkg(cwd).scripts,packageTools:cwd=>{const p=pkg(cwd),names=Object.keys({...p.dependencies,...p.devDependencies});return [...names,...(names.includes('typescript')?['tsc']:[])]}}
}
test('W5-D01/D02/D03 complete agent index and substantive human guidance',async()=>{
  const agents=await fs.readFile(join(root,'AGENTS.md'),'utf8'),readme=await fs.readFile(join(root,'README.md'),'utf8'),claude=await fs.readFile(join(root,'CLAUDE.md'),'utf8'),gates=await fs.readFile(join(root,'docs/gates.md'),'utf8')
  assertGuidance({agents,readme,claude,gates},documentContext())
  assert.doesNotMatch(agents,/serão registrados|enquanto W0 estiver bloqueada/i)
  assert.doesNotMatch(readme,/Siga os passos na ordem|cada parte roda em um terminal separado/i)
})
test('W5-D04 three individual real incidents associate failures evidence prevention and harness commits',async()=>{
  const incidents=await fs.readFile(join(root,'docs/incidents.md'),'utf8'),entries=incidentEntries(incidents)
  const verified=[]
  for(const entry of entries){const sha=entry.preventive[0];await git(root,'cat-file','-e',`${sha}^{commit}`);const paths=await git(root,'show','--format=','--name-only',sha);assert.match(paths,/(^|\n)(scripts\/|\.githooks\/|\.agents\/|AGENTS\.md|CLAUDE\.md|docs\/)/,`preventive commit must change harness for ${entry.id}`);verified.push({id:entry.id,sha});if(verified.length===3)break}
  assert.equal(verified.length,3)
})
