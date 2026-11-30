# Evidências W0 — 30/11/2026

Execução pelo coordenador. Base metodológica `45ed256cc7aabd994d22c0fbe4a8ebdd6bf37ff2`; original e upstream `e515681c6173ac8e22b46f5ca3cadf052adc2c71`. `git ls-remote upstream HEAD refs/heads/main` confirmou ambos. Clone oficial separado obtido diretamente de devfullcycle; não se executou a cópia blackbox do fork. API/web/blackbox/kit/enunciado sem diferença para original.

## Integridade e ambiente

Git inicial limpo; main um commit à frente de origin/main. `git fsck --full` exit 0. Instalação adicionou 31 arquivos de metodologia/documentação e o ponteiro CLAUDE, sem aplicação. Treze skills locais, quatro papéis, max_threads=3/max_depth=1. Coordenador e auditor, depois reviewer em contexto novo; sem delegação recursiva.

Windows com WSL2 Ubuntu; runtime em `/tmp/balcao-w0-original`, upstream em `/tmp/balcao-w0-upstream`. Cópias auxiliares de proveniência também em diretórios irmãos no Windows. Node Linux temporário 24.22.3 (tarball conferido contra SHASUMS256 oficial), npm 11.19.1, Git Linux 2.53.0, Python Linux 3.14.4; host Node 24.12.0/Python 3.12.10. Docker Desktop iniciado, engine 29.9.2/Compose 5.6.1. Portas 4000/5173/5432 livres antes de subir. Nenhum processo alheio encerrado.

Imagem `postgres:16` resolvida para `postgres@sha256:ce81150802644ddfac1db4da9e63be6f2a3818aa6ee98a7a28838aeea65dc37a`.

Logs brutos externos: diretório irmão `../balcao-w0-evidence-20261130/` (caminho absoluto D:/Docs/Workspace/mba-ia-workspace/desafios/balcao-w0-evidence-20261130). Scripts de preparação, comandos .command, results.tsv, logs e checksums preservados ali. Não contêm tokens HTTP; logs de infraestrutura usam somente credenciais públicas do exemplo. Resumos versionados abaixo; não apresentar os logs como atestação de autoria independente.

## Comandos e resultados

Com cwd indicado, Linux/WSL. `npm ci` substituiu `npm install` do README para preservar lockfiles. Compose recebeu apenas nome de projeto exclusivo `balcao-w0-original`; arquivos originais inalterados. `.env` copiado do exemplo; fake sem chave. API, worker e front executados separadamente pelos scripts originais.

| cwd | comando | resultado / log externo |
|---|---|---|
| original | docker compose -p balcao-w0-original up -d | exit 0, compose-up.log |
| original/api | npm ci | exit 0, api-ci.log |
| original/api | cp .env.example .env | arquivo ignorado, sem mudança rastreada |
| original/api | npx prisma migrate deploy | exit 0, migrate.log |
| original/api | npm run seed | exit 0, seed.log |
| original/api | npm run dev | API localhost:4000, api-runtime.log |
| original/api | npm run worker | processo separado, worker-runtime.log |
| original/web | npm ci; npm run dev (comandos separados) | ci exit 0, Vite localhost:5173, web-ci.log/web-runtime.log |
| original/api | npm test | exit 0, 4 arquivos / 33 testes, unit.log |
| upstream/blackbox | npm ci | exit 0, blackbox-ci.log |
| upstream/blackbox | API_URL=http://localhost:4000 npm test | primeira tentativa prematura exit 1, 51 falhas ECONNREFUSED, blackbox.log; incidente I02 |
| original | curl --fail http://localhost:4000/api/health | exit 0, status ok/db ok, health.log |
| original | curl --fail http://localhost:5173 | exit 0, HTML Vite, frontend.log |
| upstream/blackbox | API_URL=http://localhost:4000 npm test | serviços ativos: exit 0, 8 arquivos / 51 testes, 20.98s, blackbox-ready.log |
| original/api | npm run seed (segunda execução) | exit 1, Prisma P2002 User.email, seed-repeat.log; defeito herdado, não incidente do agente |
| original/api e original/web | npx tsc --noEmit (cada cwd) | ambos exit 0, api-types.log/web-types.log |
| original/web | npm run build | exit 0, web-build.log |
| raiz metodológica | API_URL=http://localhost:4000 node --test harness/acceptance/legacy-contract.test.mjs | exit 0, 6 testes, characterization-tests.log |
| raiz metodológica | python3 scripts/codex_opt_test_gate.py --help | exit 0, test-first-help.log; não prova ciclo RED/GREEN |
| original e upstream | git status --porcelain --untracked-files=all | vazios após execução, original-integrity.log/upstream-integrity.log |
| original/api e original/web | npm audit --json | exit 1: API 9 (8 high/1 moderate), web 2 high; audit-api.log/audit-web.log |

Auditoria npm é observação de dependências herdadas, não novo critério nem autorização de upgrade. npm ci advertiu scripts de instalação não aprovados; migrations, tipos, unitários e build efetivamente funcionaram. Não executar npm audit fix em W0.

Blackbox comprova login das contas, anexos/download, autorização, triagem fake em até 15s e falha simulada. Não comprova duas cópias, lifecycle do futuro up/down, hook ou gates ainda inexistentes. Seed repetida comprova o problema atual; futura idempotência exigirá contagens e dados preservados.

Browser Linux: tentativa bloqueada antes de abrir página por libnspr4.so ausente (browser.log). Não conta como falha funcional nem PASS de navegador. Resultado da alternativa Windows e limpeza registrados em complemento, se executados.

## Complemento de navegador

Playwright temporário fora do repositório; Edge headless do Windows acessou a aplicação original no WSL. `node ../balcao-w0-evidence-20261130/browser-final.mjs` exit 0: login customer, criação do chamado exigido pelo enunciado, triagem Financeiro/Urgente em **3395ms**, upload w0-browser.txt (27 bytes). Screenshot browser.png inspecionado; browser.json registra apenas URLs/status, sem tokens. Todas as requisições de negócio observadas usaram http://localhost:4000. Não se testaram duas cópias nesta wave.

Tentativas de probe preservadas: browser-windows.log contém timeout por seletor exact inadequado ao parágrafo com status; browser-verified.log contém assert indevido sobre módulos Vite /src/api/. Ambos são erros do probe, documentados como I04; a versão final corrigiu seletores/filtro após leitura da tela. Não reclassificar essas tentativas como falhas funcionais nem apagar logs.

## Sondagens finais e encerramento

`npm run migrate` no original/api retornou exit 1 (Missing script), em legacy-migrate-command.log. Caminhos api/src/controllers, api/src/middlewares, api/tests e web/src/store citados no CLAUDE original não existem (legacy-paths.log). Instrução global C:/Users/eduar/.codex/AGENTS.md vazia e nenhum AGENTS ancestral encontrado. Não foram adotadas instruções falsas/perigosas do CLAUDE original.

Consulta SQL após a segunda seed falhar confirmou exatamente uma conta por e-mail seed (seed-counts.log). Isso não demonstra idempotência: o comando efetivamente falhou.

Depois de o reviewer liberar o runtime, cleanup.py conferiu /proc/PID/cwd dentro de /tmp/balcao-w0-original e encerrou somente seus processos Node; nenhum permaneceu. `docker compose -f /tmp/balcao-w0-original/docker-compose.yml -p balcao-w0-original down` removeu container e rede dessa cópia, preservando balcao-w0-original_pgdata. Portas 4000/5173/5432 ficaram livres; Docker Desktop permaneceu ativo. Logs cleanup-processes.log/cleanup-compose.log/cleanup-remaining.log. Checkouts, ferramentas temporárias e anexos foram preservados para auditoria, sem exclusão recursiva.

O índice em c6635bb era um snapshot pré-revisão e tinha um hash de árvore calculado antes da tradução LF/CRLF. O checkpoint final substitui-o por hashes dos bytes reais após fechar os escritores; preservar histórico da correção (I06), sem alegar que o índice anterior já era íntegro.
