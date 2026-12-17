# Incidentes reais de agentes

Este registro contém seis incidentes de operação do coordenador em W0 (30/11/2026), dois incidentes de implementação do harness em W1 (05/12/2026) e três no runtime W2 (06/12/2026). A base inicial publicada do fork é `e515681c6173ac8e22b46f5ca3cadf052adc2c71`. Problemas herdados de seed/arquitetura e biblioteca ausente do navegador não foram contados como erros do agente.

## Rastreabilidade dos commits publicados

A PR #1 consolidou os commits de trabalho por wave. Por isso, os SHAs de prevenção abaixo apontam para commits reais da `main`, não para commits intermediários de worktrees que não foram publicados.

| Incidentes | Commit de prevenção na `main` | Alterações relevantes confirmadas no commit |
|---|---|---|
| I01–I06 | `95b80d5495986c1c82c5a8756fe637e499575e4b` | `docs/specs/w0-operating-procedure.md` e documentação W0; prevenção operacional/documental, sem alegação de gate automático. |
| I07–I08 | `d48275b6bdfa49306f5f763dc2b722f084a31ebb` | `scripts/gates.mjs`, `scripts/gates-config.mjs` e testes de aceitação W1; correções dos gates. |
| I09–I11 | `566ef8474b858d77d33f433e7106f862adbbb3c6` | `scripts/runtime.mjs`, `scripts/gates.sh`, `scripts/runtime-entry.mjs` e testes de aceitação W2; correções do runtime e do launcher. |

Para reproduzir a inspeção do histórico publicado:

```bash
git show --stat --oneline 95b80d5495986c1c82c5a8756fe637e499575e4b
git show --stat --oneline d48275b6bdfa49306f5f763dc2b722f084a31ebb
git show --stat --oneline 566ef8474b858d77d33f433e7106f862adbbb3c6
```

Equivalência conferida localmente contra os commits de trabalho preservados: `docs/specs/w0-operating-procedure.md` em `95b80d5` é idêntico ao da última prevenção W0; `scripts/gates.mjs`, `package.json` e `docs/gates.md` em `d48275b` são idênticos aos da última correção W1; `scripts/runtime.mjs`, `scripts/gates.sh` e `docs/runtime.md` em `566ef84` são idênticos aos da correção W2. Ou seja, cada prevenção está inteira no commit publicado citado.

Os identificadores de candidatos e de commits de testes usados durante as waves foram retirados quando não pertencem ao histórico publicado. A descrição dos candidatos rejeitados, dos ciclos RED/GREEN e das evidências foi preservada sem apresentá-los como commits existentes na `main`.

| ID | Acontecimento, evidência e causa | Prevenção e verificação real |
|---|---|---|
| I01 | `prepare.sh` foi escrito por PowerShell com CRLF; Compose recebeu `version` com CR e falhou. Log externo `prepare.log`: `unknown docker command compose version` com CR. | Escrever Bash LF explicitamente e conferir CR. `characterize.sh`, em LF, retornou Compose 5.6.1; versões em `versions.log`. Prevenção operacional registrada no procedimento W0, commit `95b80d5495986c1c82c5a8756fe637e499575e4b`. |
| I02 | Blackbox foi executada antes de iniciar API/worker: `blackbox.log`, exit 1, 51 falhas ECONNREFUSED. Causa: sequência do coordenador omitiu os processos antes da suíte. | Exigir health e PID do worker antes da blackbox. Logs de health/processes precedem `blackbox-ready.log`: exit 0, 51/51, mesma cópia oficial. Falha inicial não conta como RED. Prevenção operacional registrada no procedimento W0, commit `95b80d5495986c1c82c5a8756fe637e499575e4b`. |
| I03 | Lançamento inline via `wsl bash -lc` perdeu proteção do PATH entre shells e parou com `syntax error near unexpected token '('`; evidência nas duas respostas `exec_command` de lançamento inline desta sessão (não há log bruto externo dessas chamadas). | Transportar script LF por arquivo e citar PATH dentro dele. `launch.sh` iniciou API/worker/front; logs runtime e `processes.log` comprovam. Prevenção operacional registrada no procedimento W0, commit `95b80d5495986c1c82c5a8756fe637e499575e4b`. |
| I04 | Probe de navegador presumiu texto exact num parágrafo com status e botão inexistente; depois filtro `includes('/api/')` capturou módulos Vite `/src/api/`. Logs `browser-windows.log` e `browser-verified.log` registram timeout/AssertionError. | Ler markup antes dos seletores e filtrar pathname iniciado em `/api/`. `browser-final.mjs`/log exit 0, triagem 3395ms e upload; screenshot inspecionado. Os probes incorretos foram preservados. Prevenção operacional registrada no procedimento W0, commit `95b80d5495986c1c82c5a8756fe637e499575e4b`. |

I05 — isolamento de autoria documental: o coordenador autorizou o auditor a escrever `http-contract.md` e `legacy-audit.md` no checkout compartilhado, apesar do plano exigir worktrees distintas. Ownership por arquivo evitou conflito, mas não cumpre isolamento. Evidência: handoff `followup_task` ao agente contracts nesta sessão e documentos integrados no checkpoint W0. Prevenção no commit `95b80d5495986c1c82c5a8756fe637e499575e4b` (publicado na `main`): checkpoint exige conferir `show-toplevel` distinto e informar caminho absoluto antes de permitir escrita, inclusive documental; sem isso agente permanece somente leitura. O reviewer independente recebeu instrução de usar checkout próprio. Confirmar o checkout distinto na revisão final é a verificação desta proteção documental; não alegar gate automatizado nem reescrever a história da execução.

I06 — coletor de evidências: `index.py` inicialmente usou parent de `Path('.')` não resolvido e falhou `FileNotFoundError`; após correção produziu índice anterior ao fechamento dos escritores. O reviewer identificou `extra-results.tsv` modificado e hash de `upstream-tree.txt` calculado sobre texto LF, diferente dos bytes CRLF gravados no Windows. Evidências: saída `exec` de `index.py` e mensagens do reviewer nesta sessão; índice no checkpoint W0. Prevenção documental no commit `95b80d5495986c1c82c5a8756fe637e499575e4b` (publicado na `main`): raiz absoluta, fechar escritores e hash dos bytes gravados; erro de coleta bloqueia staging. Coletor externo final separado, índice refeito após cleanup e conferido independentemente; resultado exato no checkpoint de revisão. Não alegar integridade do índice antigo nem apagar sua versão histórica.

Para cada incidente real: data/sessão, tarefa, SHA publicado de prevenção, ação e erro observável, evidência, causa, mudança preventiva no harness e teste de sensibilidade. Verificar os commits publicados com `git show --stat`. Registrar após commit real, mantendo relação causal. O coordenador acompanha o mínimo de três sem induzir falhas artificiais.

## I07 — Identidade de dependências e formas equivalentes de env (W1)

Na revisão independente do primeiro candidato W1, a suíte então congelada passou, mas foi provada ausência de G7 no frontend e em alias OpenAI, de G4/G6 em aliases físicos Prisma/Express e de G5 em destructuring por atribuição. Causa: escopo/texto do import e apenas binding declarations, sem identidade resolvida e assignment. Evidências: `review-final/*probe-summary.json` e ciclo suplementar `recovery-20261205/cycle-corrections`. Prevenção incorporada no commit `d48275b6bdfa49306f5f763dc2b722f084a31ebb` (publicado na `main`): identidade specifier/packageId/manifest físico, escopo frontend e AST de atribuição. Testes adicionais foram revisados e congelados antes do RED real e do fix; 12/12 e verify, também independentes. O candidato inicial não foi entregue como aprovado.

## I08 — Scanner sem estado de template aceita supressão real (W1)

Na revisão independente do candidato W1, uma string template interpolada causou falso G11 em texto inerte e ocultou um comentário real posterior, com gates exit 0. A revisão reproduziu ambos em módulos alcançados válidos; logs externos `review-{positive-inert-template,negative-suppression-after-template}.log`. Causa: scanner linear sem contexto após interpolação. Prevenção incorporada no commit `d48275b6bdfa49306f5f763dc2b722f084a31ebb` (publicado na `main`): intervalos do parser preservam código/comentários e mascaram somente conteúdo textual inerte, mantendo offsets/newlines. Testes suplementares tiveram RED real antes do fix; 16/16 independentes e probes Unicode/CRLF/nested/JSX, além de regressão canônica 84/84 pós-merge. O comando `test:harness` inclui permanentemente todas as suítes, serializadas.

## I09 — Fonte importada omitida do hash de reinício (W2)

A revisão do primeiro candidato W2 demonstrou que nomes `dist`/`coverage` eram ignorados em qualquer nível. O reviewer alterou somente um módulo importado em `api/src/dist`: `sourceHash` e container permaneceram iguais, o marcador antigo executou e o novo não. Evidência real: `real-probe-summary.json` e logs `r1-*` no diretório externo W2. Causa: exclusões de artefatos aplicadas recursivamente à fonte. O ciclo suplementar congelado reproduziu o problema também em `web/src/coverage`. Prevenção incorporada no commit `566ef8474b858d77d33f433e7106f862adbbb3c6` (publicado na `main`): exclusões escopadas à raiz de cada projeto; fontes aninhadas participam do hash. GREEN 8/8 e execução independente confirmam os reinícios, com imagem mantida e controle positivo de `api/dist` sem reinício.

## I10 — Recuperação de lock renomeia o dono vivo (W2)

A revisão do primeiro candidato W2 identificou inicialmente apenas um interleaving estático: dois reclaimers observam PID morto, e o segundo pode renomear a pasta já assumida por um processo vivo. Não foi declarado reproduzido nessa revisão. Depois, o RED real no ciclo suplementar controlou o agendamento sem fabricar ESRCH/PIDs: B tomou o lock com A vivo (actual stolen, expected waiting). Evidência: `corrections-cycle-01/red.log`, assertion W2-C02. Prevenção incorporada no commit `566ef8474b858d77d33f433e7106f862adbbb3c6` (publicado na `main`): claims de identidade única, choosing/tickets atômicos e prioridade total; nenhum reclaimer renomeia a pasta compartilhada. O suplemento passou e o reviewer executou crash real SIGKILL/ESRCH e oito contendentes sem sobreposição de região crítica. Evidências e limites no relatório de revisão do candidato W2, no diretório externo de evidências `balcao-w2-evidence-20261205`.

## I11 — Launcher escolhe bibliotecas host incompletas (W2)

Na revisão do primeiro candidato W2, `gates.sh` considerava somente parte das bibliotecas do harness e ignorava a prontidão do alvo de `--root`. O reviewer demonstrou wrapper exit 1 com falhas G1/G3 de infraestrutura e chamada direta na mesma imagem preparada/alvo exit 0. Evidências: `r3-wrapper-clean-target.log` e `r3-direct-prepared-image.log` no diretório externo de evidências W2. O RED suplementar distinguiu seleção incorreta de ambiente indisponível: oracle Docker e host completo funcionavam; as duas instalações host deliberadamente incompletas eram escolhidas pelo launcher. Prevenção incorporada no commit `566ef8474b858d77d33f433e7106f862adbbb3c6` (publicado na `main`): validar ferramentas reais do harness, incluindo typescript-eslint, e bibliotecas/locks da árvore alvo; recorrer à imagem preparada sem instalar/buildar. GREEN 8/8, execução independente e regressão canônica 84/84 confirmaram sensibilidade preservada. Os logs citados estão em `../balcao-w2-evidence-20261205`.
