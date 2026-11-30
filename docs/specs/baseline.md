# Baseline W0: Balcão

Estado: APROVADA pelo usuário em 30/11/2026: "Aprovado. Prossiga." Baseline c6635bbd27021f56f5a0132e66a53bb5cda031d4, checkpoint 0d0f2e3e03699063f847c8916c48c6f42bfc72dc. W0 encerrada com evidências e revisão independente; W1 autorizada conforme plano. O histórico W0 abaixo descreve a proposta aprovada; manifests/revisão/freeze por unidade continuam obrigatórios.
Referência original: e515681c6173ac8e22b46f5ca3cadf052adc2c71.
Fonte normativa: ENUNCIADO.md, imutável nesta instalação.

## Objetivo e limites
Instalar harness que permita agentes paralelos com worktrees isoladas, gates e documentação confiável. Preservar stack, entradas fixas, contas seed, IA fake, worker separado, contrato HTTP e comportamento do front. Sem features, CI/deploy, troca de framework ou mudanças comportamentais. Integração existente preservada, mas não exigida como gate oficial. Suíte blackbox do upstream é o contrato externo, não a cópia modificada pelo implementador.

## Research obrigatório antes da aprovação
1. Em checkout descartável do SHA original, verificar Git, Docker/Compose, Node LTS, npm, SO (Linux/macOS/WSL), portas e instruções locais/globais. Registrar versões, lockfiles e imagens efetivamente usadas.
2. Subir seguindo README original, com portas livres; usar npm ci para lockfiles, registrar essa adaptação; não matar processos alheios nem destruir volumes compartilhados. Registrar comandos, resultados, health, login e triagem. Se falhar, registrar erro real, não corrigir antes de aprovar baseline.
3. Rodar testes unitários e blackbox oficial a partir de clone separado de devfullcycle/mba-ia-desafio-harness-legado; fixar SHA e verificar arquivos. Registrar resultados reais, inclusive falhas.
4. Inventariar rotas, status, códigos, corpos, autenticação, anexos, triagem e comportamento do frontend; preservar evidências sem segredos. Auditar cobertura da blackbox e caracterizar lacunas com testes prévios.
5. Inspecionar imports, tipos, configurações, seed, dependências, scripts e kit-gates. Confirmar violações, caminhos e dependências de mudança; não assumir que toda hipótese está confirmada.
6. Revisar matriz, arquitetura, plano e ferramentas; aprovar contratos de configuração, fronteiras, ownership e critérios. Registrar SHA da baseline documental e aprovação humana explícita em state/project-state.json.

## Gate de saída W0
Ambiente original tentado de forma controlada e evidências coletadas; contrato upstream congelado por SHA; resultados dos testes e limitações documentados; matriz revisada sem perda de critérios; dúvidas impeditivas resolvidas ou aceitas explicitamente; scaffolding de testes executável; aprovação técnica registrada. Nenhuma refatoração até esse gate.

## Evidências
Execução real em WSL no original e clone upstream isolados: 33/33 unitários e 51/51 blackbox; tipos API/web e build web passaram. Seed repetida falhou P2002. Navegador Edge no host confirmou login, triagem em 3395ms e upload, com aplicação original no WSL. Nenhuma refatoração funcional.

- [Evidências, comandos e ambiente](w0-evidence.md), [contrato HTTP](http-contract.md) e [auditoria do legado](legacy-audit.md).
- [Decisões, ferramentas e bloqueios para aprovação](w0-decisions.md); [procedimento de operação](w0-operating-procedure.md).
- [Testes adicionais executáveis](../../harness/acceptance/README.md); [plano/ownership](execution-plan.md); [matriz completa](requirements-matrix.md).

Logs brutos externos com hashes; resumos versionados. Test-first parcialmente preparado: CLI e caracterização verde executadas, porém cada unidade exige manifesto concreto, revisão e congelamento antes do RED. Não foi executado ciclo RED/GREEN nesta wave. O SHA documental será registrado no estado após commit e revisão independente; aprovação humana continua obrigatória.
