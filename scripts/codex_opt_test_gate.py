#!/usr/bin/env python3
"""Gate test-first adaptado ao Balcão. Execute apenas manifestos confiáveis."""
import argparse, hashlib, json, re, subprocess, sys
from pathlib import Path, PurePosixPath

def git(*args):
    return subprocess.check_output(['git', *args], stderr=subprocess.PIPE).decode().strip()
def require(ok, msg):
    if not ok: raise ValueError(msg)
def digest(data): return hashlib.sha256(data).hexdigest()
def delta(a,b):
    return subprocess.check_output(['git','diff','--no-renames','--name-only','-z',a,b,'--']).decode().split('\0')[:-1]
def ancestor(a,b): return subprocess.run(['git','merge-base','--is-ancestor',a,b]).returncode == 0
def clean(): return not git('status','--porcelain','--untracked-files=all')
def covered(x, paths): return any(x==p or x.startswith(p+'/') for p in paths)
def main():
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('phase',choices=['red','green','verify']); p.add_argument('--manifest',required=True,type=Path); p.add_argument('--evidence',required=True,type=Path); p.add_argument('--base'); a=p.parse_args()
    root=Path(git('rev-parse','--show-toplevel')).resolve(); require(Path.cwd()==root,'execute na raiz')
    ev=a.evidence.resolve(); mf=a.manifest.resolve(); require(not ev.is_relative_to(root) and mf.is_relative_to(root),'evidência externa e manifesto interno obrigatórios')
    rel=mf.relative_to(root).as_posix(); raw=mf.read_bytes(); m=json.loads(raw)
    def paths(key):
        v=m.get(key,[]); require(isinstance(v,list),'lista esperada: '+key)
        for x in v:
            require(isinstance(x,str) and x and x==PurePosixPath(x).as_posix() and not PurePosixPath(x).is_absolute() and '..' not in PurePosixPath(x).parts and x!='.' and not x.startswith('-') and '\\' not in x and ':' not in x,'path inválido')
            require(bool(git('ls-files','--',x)), 'path não rastreado: '+x)
        return v
    specs,tests,support=paths('spec_paths'),paths('test_paths'),paths('support_paths'); require(specs and tests,'spec e testes obrigatórios'); git('ls-files','--error-unmatch','--',rel)
    allowed=tests+support+[rel]; protected=specs+allowed
    for x in allowed:
        require(not any(covered(x,[y]) or covered(y,[x]) for y in specs),'spec e testes/suporte sobrepostos')
        require(x.startswith(('harness/acceptance/','api/src/','api/test/','web/src/')) or x==rel,'suporte/teste fora do escopo permitido')
        if x.startswith(('api/src/','web/src/')): require(x.endswith(('.test.ts','.test.tsx','.test.js','.test.mjs')), 'código de produção não pode ser suporte/teste')
    cmd=m['command']; require(isinstance(cmd,list) and cmd and all(isinstance(x,str) and x for x in cmd),'argv inválido')
    codes=m.get('red_exit_codes',[1]); require(isinstance(codes,list) and codes and all(type(x)==int and 1<=x<=125 for x in codes),'exit codes inválidos')
    pat=re.compile(m['red_pattern'],re.M); require(not pat.search(''),'padrão vazio inválido')
    sha=git('rev-parse','HEAD'); require(clean(),'worktree suja')
    def load(phase):
        r=json.loads((ev/f'{phase}.json').read_text()); log=(ev/f'{phase}.log').read_bytes()
        require(r['phase']==phase and r['manifest_sha256']==digest(raw) and r['command']==cmd and r['log_sha256']==digest(log),'evidência divergente')
        require(r['exit_code']==0 if phase=='green' else r['exit_code'] in codes and pat.search(log.decode(errors='replace')),'resultado inválido'); return r
    def red_check(base,red):
        require(base!=red and ancestor(base,red),'RED não descende da baseline'); d=delta(base,red)
        require(any(covered(x,tests) for x in d) and all(covered(x,allowed) for x in d) and not any(covered(x,specs) for x in d),'RED deve conter apenas alterações de testes/suporte/manifesto')
    def green_check(red,green):
        require(red!=green and ancestor(red,green),'GREEN não descende de RED'); d=delta(red,green)
        require(d and not any(covered(x,protected) for x in d),'spec/testes/suporte/manifesto congelados ou candidato vazio')
    if a.phase=='verify':
        r,g=load('red'),load('green'); red_check(r['base'],r['sha']); green_check(r['sha'],g['sha']); require(r['base']==g['base'] and sha==g['sha'],'SHA divergente'); print('PASS integridade estrutural RED/GREEN; não atesta autoria nem semântica'); return
    require(not (ev/f'{a.phase}.json').exists() and not (ev/f'{a.phase}.log').exists(),'evidência existente; use outra pasta')
    if a.phase=='red':
        require(a.base and re.fullmatch('[0-9a-fA-F]{40}|[0-9a-fA-F]{64}',a.base),'SHA completo obrigatório'); base=git('rev-parse',a.base+'^{commit}'); red_check(base,sha)
    else:
        r=load('red'); base=r['base']; red_check(base,r['sha']); green_check(r['sha'],sha)
    ev.mkdir(parents=True,exist_ok=True); run=subprocess.run(cmd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=m.get('timeout_seconds',600)); log=run.stdout
    (ev/f'{a.phase}.log').write_bytes(log); require(clean() and git('rev-parse','HEAD')==sha,'teste alterou checkout')
    require(run.returncode==0 if a.phase=='green' else run.returncode in codes and pat.search(log.decode(errors='replace')),'resultado rejeitado; examine log')
    record=dict(phase=a.phase,base=base,sha=sha,command=cmd,exit_code=run.returncode,manifest_sha256=digest(raw),log_sha256=digest(log)); (ev/f'{a.phase}.json').write_text(json.dumps(record,indent=2)+'\n'); print('PASS registro '+a.phase+' '+sha)
if __name__=='__main__':
    try: main()
    except (ValueError,KeyError,TypeError,OSError,re.error,subprocess.SubprocessError) as e: print('BLOCKED:',e,file=sys.stderr); sys.exit(1)
