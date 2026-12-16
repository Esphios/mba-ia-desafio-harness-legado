import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { homedir } from 'node:os'
import { createHash, randomUUID } from 'node:crypto'
import { root } from './w3-unit-ledger.mjs'
import { command, checked, cli, docker, inspect, health, assertOwned, assertStopped } from './w2-support.mjs'

export { root, command, checked, cli, docker }
export const reference = '30cd136dfe8687e6ac1e73f5a253817a704978c9'
export const imageId = 'sha256:d071c12e18908058eda31899b1714573e476b2a367465199e38cc52e4843cf2b'
export const imageKey = 'ef819ae2f58e157e3243c35df7cdfafd9bd459796487ce2b3aa321bb7ea16363'
const scopes = ['api','web','scripts','.githooks','.gitattributes','README.md','AGENTS.md','CLAUDE.md','docs/gates.md','docs/incidents.md','harness/examples']
const inputPaths = ['Dockerfile','package.json','package-lock.json',...['api','web','blackbox'].flatMap(p=>[`${p}/package.json`,`${p}/package-lock.json`]),'api/prisma/schema.prisma']
const sha = b => createHash('sha256').update(b).digest('hex')
export const git = (source,...args) => checked(['git','-C',source,...args],{env:{GIT_OPTIONAL_LOCKS:'0'}})
export const gitResult = (source,...args) => command(['git','-C',source,...args],{env:{GIT_OPTIONAL_LOCKS:'0'}})
export function normalExit(result) {
  assert.equal(result.timedOut,false,'W5 infrastructure: command timeout')
  assert.equal(result.signal,null,'W5 infrastructure: command signal')
  assert.equal(typeof result.status,'number','W5 infrastructure: numeric exit required')
}
export async function evidenceDirectory(prefix) {
  const base=resolve(process.env.W5_EVIDENCE_DIR||resolve(root,'../balcao-w5-evidence-20261213'))
  assert.ok(!base.startsWith(root+'/')&&base.endsWith('balcao-w5-evidence-20261213'))
  const directory=join(base,`${prefix}-${Date.now()}-${randomUUID().slice(0,8)}`)
  await fs.mkdir(directory,{recursive:true});return {base,directory}
}
async function recipe(source) {
  const h=createHash('sha256').update(JSON.stringify({node:'node:24.22.3-bookworm-slim',postgres:'postgres:16.11-bookworm'}))
  for(const p of inputPaths){h.update(p);h.update(await fs.readFile(join(source,p)))}
  return h.digest('hex')
}
async function gitFile(source,name) {return resolve(source,(await git(source,'rev-parse','--git-path',name)).trim())}
async function refs(source) {return (await git(source,'for-each-ref','--format=%(refname) %(objectname)')).trim().split('\n').filter(Boolean)}
async function snapshot(source) {
  assert.equal((await fs.realpath((await git(source,'rev-parse','--show-toplevel')).trim())),source)
  assert.equal((await git(source,'status','--porcelain')).trim(),'','owned source must start clean')
  const head=(await git(source,'rev-parse','HEAD')).trim();assert.equal(head,reference)
  const branch=await gitResult(source,'symbolic-ref','--quiet','--short','HEAD');normalExit(branch)
  const indexPath=await gitFile(source,'index'),headPath=await gitFile(source,'HEAD')
  const common=await fs.realpath(resolve(source,(await git(source,'rev-parse','--git-common-dir')).trim()))
  return {source,head,branch:branch.status===0?branch.stdout.trim():null,indexPath,headPath,index:await fs.readFile(indexPath),headBytes:await fs.readFile(headPath),common,refs:await refs(source),originals:new Map(),probes:new Map(),attempted:false}
}
export async function openHookCopies() {
  const {base,directory}=await evidenceDirectory('hooks')
  const entries=[];let configPath,configBytes,beforeImages,beforeUsed
  const retained=[]
  async function storage(name) {
    const usedBytes=Number((await checked(['df','-B1','--output=used','/'])).trim().split(/\s+/).at(-1))
    assert.ok(Number.isSafeInteger(usedBytes))
    const deltaBytes=beforeUsed===undefined?0:usedBytes-beforeUsed
    await fs.writeFile(join(directory,`${name}-storage.json`),JSON.stringify({usedBytes,globalFilesystemDeltaBytes:deltaBytes,coordinatorBudgetAnchorGiB:9.202,maximumAdditionalGiB:10,note:'Global delta is an operational conservative guard, not attribution to Balcao; coordinator revalidates host attribution before/after'},null,2))
    assert.ok(deltaBytes<=(10-9.202)*1024**3,'W5 infrastructure: conservative operational budget guard requires coordinator review of global drift')
    return usedBytes
  }
  async function cleanup() {
    const failures=[]
    for(const e of [...entries].reverse())if(e.attempted)try{await fs.writeFile(join(directory,`down-${sha(e.source).slice(0,20)}.json`),JSON.stringify(await cli(e.source,'down')));if(e.meta)await assertStopped(e.meta)}catch(error){failures.push(error.message)}
    for(const e of [...entries].reverse()) {
      for(const[p,bytes]of e.probes)try{const indexed=await gitResult(e.source,'ls-files','--error-unmatch','--',p);normalExit(indexed);if(indexed.status===0)await git(e.source,'restore','--staged','--',p);if(bytes===null){if(existsSync(join(e.source,p)))await fs.unlink(join(e.source,p))}else await fs.writeFile(join(e.source,p),bytes)}catch(error){failures.push(error.message)}
      try {if(e.branch)await git(e.source,'switch',e.branch);else await git(e.source,'switch','--detach',e.head)}catch(error){failures.push(error.message)}
      for(const[p,bytes]of e.originals)try{if(bytes===null){if(existsSync(p))await fs.unlink(p)}else{await fs.mkdir(dirname(p),{recursive:true});await fs.writeFile(p,bytes)}}catch(error){failures.push(error.message)}
      try{await fs.writeFile(e.indexPath,e.index);assert.deepEqual(await fs.readFile(e.headPath),e.headBytes);assert.equal((await git(e.source,'rev-parse','HEAD')).trim(),e.head);assert.equal((await git(e.source,'status','--porcelain')).trim(),'');for(const initial of e.refs)assert.ok((await refs(e.source)).includes(initial),'existing user refs must remain unchanged')}catch(error){failures.push(error.message)}
    }
    if(configPath)try{await fs.writeFile(configPath,configBytes);assert.deepEqual(await fs.readFile(configPath),configBytes)}catch(error){failures.push(error.message)}
    for(const item of retained)try{assert.equal((await git(entries[0].source,'rev-parse',item.ref)).trim(),item.sha)}catch(error){failures.push(error.message)}
    if(beforeImages)try{assert.deepEqual((await docker('image','ls','--quiet','--no-trunc')).trim().split(/\s+/).sort(),beforeImages);await fs.writeFile(join(directory,'after-docker.log'),await docker('system','df','-v'));await storage('after-cleanup')}catch(error){failures.push(error.message)}
    await fs.writeFile(join(directory,'cleanup.json'),JSON.stringify({failures,retained,roots:entries.map(e=>({root:e.source,originalHead:e.head})),note:'worktree retained for review; no branch/commit/DB/upload/image deletion'},null,2))
    assert.deepEqual(failures,[],'W5 cleanup must attempt every owned resource/ref/source/config restoration')
  }
  try {
    assert.equal((await git(root,'status','--porcelain')).trim(),'','candidate must be committed and clean')
    assert.equal(await recipe(root),imageKey,'W5 may not churn image inputs')
    const home=join(process.env.XDG_DATA_HOME||join(homedir(),'.local/share'),'balcao/runtime-v1')
    const cache=JSON.parse(await fs.readFile(join(home,'images',`${imageKey}.json`),'utf8'))
    assert.equal(cache.imageId,imageId);assert.equal(cache.imageKey,imageKey)
    const image=await inspect(imageId,'image');assert.equal(image.Config.Labels['io.balcao.image-key'],imageKey);await inspect(cache.postgresImage,'image')
    beforeImages=(await docker('image','ls','--quiet','--no-trunc')).trim().split(/\s+/).sort()
    await fs.writeFile(join(directory,'before-docker.log'),await docker('system','df','-v'))
    beforeUsed=await storage('before-up')
    const source=await fs.realpath(process.env.W5_RUNTIME_FIXTURE||resolve(root,'../balcao-w2-evidence-20261205/acceptance-1796525456644/copy-a'))
    assert.ok(source!==root&&!source.startsWith(root+'/'))
    const a=await snapshot(source);entries.push(a);configPath=join(a.common,'config');configBytes=await fs.readFile(configPath)
    const bPath=resolve(process.env.W5_WORKTREE_PATH||join(base,'hook-worktree'))
    assert.ok(bPath.startsWith(base+'/')&&!bPath.startsWith(source+'/'))
    if(!existsSync(bPath))await git(source,'worktree','add','--detach',bPath,a.head)
    const b=await snapshot(await fs.realpath(bPath));assert.equal(b.common,a.common);entries.push(b)
    for(const e of entries)assert.equal((await docker('ps','-aq','--filter',`label=io.balcao.instance=${sha(e.source).slice(0,20)}`)).trim(),'','never take over an active instance')
    const current=(await git(root,'ls-files','-z','--',...scopes)).split('\0').filter(Boolean)
    for(const e of entries){const previous=(await git(e.source,'ls-files','-z','--',...scopes)).split('\0').filter(Boolean);for(const p of new Set([...current,...previous])){const target=resolve(e.source,p);assert.ok(target.startsWith(e.source+'/'));e.originals.set(target,existsSync(target)?await fs.readFile(target):null);if(current.includes(p)){await fs.mkdir(dirname(target),{recursive:true});await fs.writeFile(target,await fs.readFile(join(root,p)));if(p==='.githooks/pre-commit'&&(await git(root,'ls-files','--stage','--',p)).startsWith('100755 '))await fs.chmod(target,0o755)}else if(existsSync(target))await fs.unlink(target)}assert.equal(await recipe(e.source),imageKey,'overlay candidate manifests before up; never start historical source')}
    await fs.writeFile(join(directory,'provenance.json'),JSON.stringify({material:(await git(root,'rev-parse','HEAD')).trim(),imageId,imageKey,roots:entries.map(e=>({root:e.source,head:e.head,refs:e.refs})),sourceHashes:Object.fromEntries(await Promise.all(current.map(async p=>[p,sha(await fs.readFile(join(root,p)))])))},null,2))
    return {entries,directory,cleanup,retained,
      async up(e){e.attempted=true;e.meta=await cli(e.source,'up');e.upCount=(e.upCount||0)+1;assert.equal(e.meta.imageId,imageId);assert.equal(e.meta.imageKey,imageKey);await health(e.meta);await assertOwned(e.meta,e.source);assert.deepEqual((await docker('image','ls','--quiet','--no-trunc')).trim().split(/\s+/).sort(),beforeImages);await storage(`after-up-${sha(e.source).slice(0,20)}-${e.upCount}`);return e.meta},
      async ownProbe(e,p){assert.ok(p.startsWith('api/src/services/w5-')||p.startsWith('.w5-evidence/')||['api/src/services/harness-fixed-address-example.ts','api/src/services/harness-layer-example-contract.ts','api/src/repositories/harness-layer-example-storage.ts'].includes(p));assert.equal(existsSync(join(e.source,p)),false);e.probes.set(p,null);await fs.mkdir(dirname(join(e.source,p)),{recursive:true})},
    }
  }catch(error){await cleanup();throw error}
}
export async function installerFixture(directory,source) {
  await fs.mkdir(join(directory,'scripts'),{recursive:true});await fs.mkdir(join(directory,'.githooks'),{recursive:true})
  for(const p of ['scripts/install-hooks.mjs','.githooks/pre-commit'])await fs.writeFile(join(directory,p),await fs.readFile(join(source,p)))
  await fs.chmod(join(directory,'.githooks/pre-commit'),0o755)
}
export async function commit(source,message) {return gitResult(source,'-c','user.name=W5 Acceptance','-c','user.email=w5-acceptance@local.test','-c','commit.gpgsign=false','commit','-m',message)}
