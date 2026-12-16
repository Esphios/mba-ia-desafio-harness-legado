# Plano por waves
Baseline W0 aprovada pelo usuário em 30/11/2026 (checkpoint 0d0f2e3). W1 liberada; demais waves dependem de seus gates e autorizações. Coordenador mantém estado; cada unidade tem spec, testes prévios, RED/GREEN (ou exceção mecânica/characterização justificada), revisão independente e regressão pós-merge. Não altere testes congelados sem revisão e novo ciclo aprovado. Nenhum PASS por mera edição do estado.

| Wave/unidade | Depende de | Ownership / entregável | Saída |
|---|---|---|---|
| W0-01 | instalação | coordenador: executar baseline original em checkout descartável, preservar upstream SHA | evidências B01/C01 |
| W0-02 | W0-01 | coordenador/reviewer: contratos, matriz, escolha ferramentas, scaffolding executável | aprovação técnica |
| W1-01 | W0 | harness: scripts gates, configs e testes do orquestrador | H01, RED do legado, fixtures |
| W1-02 | W1-01 | harness: G1–G13, testar kit, variações e formatos | sensibilidade comprovada; legado pode seguir RED |
| W2-01 | W1 | infra: Compose, scripts up/down, seed, configuração de runtime e frontend | A01–A06, testes de isolamento |
| W3-01 | W1 + contratos W0 | refatoração API: HTTP/services/domain/repositories, stats e anexos | G4/G6 e contrato preservado |
| W3-02 | W3-01 + W2-01 | refatoração: G1/G2/G5/G7/G8, resolver conflitos com infra | G1–G8 e blackbox |
| W4-01 | W3 | refatoração: ciclos, código morto, deps e lockfiles | G9/G10, todos gates GREEN |
| W5-01 | W4 | documentação/harness: hooks, regras próprias, README, incidentes reais | H03/H04/D01–D04 |
| W6-01 | W5 | reviewer independente: fluxo oficial completo em clone limpo | matriz com evidências, regressão na main |

W2-01 e W3-01 podem ocorrer em paralelo somente após coordenador congelar contratos e separar arquivos: infra detém compose/scripts/seed/config; refatoração detém domain/http/services/repositories. Se ambos precisarem do mesmo arquivo, serialize a mudança ou entregue interface em commit anterior. W3-02 integra ajustes de configuração após ambos. Não execute agentes em mesma worktree.

## Organização aprovada na baseline W0

Coordenador mantém integração/estado e uma fila de revisão. No máximo três agentes ativos: coordenador + implementador + reviewer; quando W2/W3 estiverem paralelas, coordenador + dois implementadores e revisão após um encerrar. Cada unidade usa um implementador persistente e worktree/branch exclusiva criada da base integrada validada; reviewer usa checkout separado e não modifica candidato. Nenhum agente delega recursivamente.

| Unidade | Worktree/branch proposta | Arquivos exclusivos | Pré-condição antes de RED |
|---|---|---|---|
| W1 | ../balcao-w1 / wave/w1-harness | scripts de gates, configs lint/dep/knip, fixtures, testes harness, manifests/locks de ferramentas | baseline aprovada + spec de sensibilidade e formato revisada/congelada |
| W2 | ../balcao-w2 / wave/w2-runtime | Compose, Dockerfiles, scripts up/down, seed, api/src/config, web/src/config, vite.config | W1 integrado; spec de descoberta URL/CORS/lock/seed revisada; testes de duas cópias |
| W3-01 | ../balcao-w3 / wave/w3-api | api domain/http/services/repositories e composição fora http | W1 + DTOs/erros/composição congelados; caracterização adicional de lacunas |
| W3-02 | worktree W3, após integração W2 | consumidores de config main/worker/integrations e web/src (exceto config) | W2 e W3-01 integrados, revisão dos testes CORS/JSON/upload/download |
| W4 | ../balcao-w4 / wave/w4-cleanup | módulos identificados pelo grafo e manifests/locks de limpeza | W3 integrado; propriedade liberada de W1; fixtures export de tipo/ciclos/deps |
| W5 | ../balcao-w5 / wave/w5-docs-hooks | hooks, docs, README, AGENTS/CLAUDE, exemplos próprios | W4 GREEN; não ativar hook incapaz de permitir ciclo aprovado de testes |
| W6 | clone limpo + segunda worktree | avaliação somente leitura; coordenador atualiza evidências | W5 integrado; roteiro oficial completo, regressão pós-merge |

Pontos de conflito: manifests/locks só W1 até integração; seed/config só W2; consumidores web só W3-02 depois W2; composição pertence W3-01 e não pode exigir edição simultânea de config. Se contrato exigir mesmo arquivo, serializar e rebase/retestar. Criar somente worktrees da unidade liberada, após conferir base e ownership. Regras/testes específicos ainda precisam de aceite por unidade, sem reduzir a matriz.

Rollback de cada unidade: reverter seus commits de integração sem apagar dados nem a blackbox original; coletar logs e repetir regressão na base restaurada. Merge só após revisão independente do SHA e checagem de ancestralidade/diff pelo coordenador; testar de novo o resultado integrado, sem reaproveitar PASS de branch como prova do merge.

## Checkpoint por unidade
- Base SHA, branch/worktree, escopo, não escopo, arquivos autorizados, IDs, dependências, comandos e evidências.
- Testes planejados revisados independentemente; commit RED contém apenas testes/manifesto/suporte autorizado; confirme motivo real. Em caracterização já verde, preserve o teste sem simular falha.
- Implementação mínima, GREEN, refactor, regressão. Reviewer recebe spec, SHA e comandos, sem narrativa do implementador; não modifica candidato.
- Coordenador verifica SHA/ancestralidade/diff e evidências, integra, roda regressão e atualiza estado. Sem push não autorizado.
- Ao esgotar franquia, checkpoint verificável e próxima ação; não reconstruir contexto nem repetir fases aprovadas.

## Particularidade dos gates
W1 prova que gates detectam violações, inclusive as já existentes. O kit oficial pode exigir baseline limpa para validação integral; use fixtures isoladas para provar sensibilidade antes das refatorações e repita kit completo após W4. Não desabilite gates para obter GREEN. Hook final só é ativado após os gates obrigatórios estarem funcionais; ciclos RED posteriores devem prever estratégia de commits de testes sem burlar o hook oficial (ex.: fixtures fora de src).
