# W1 — Gates determinísticos e prova de sensibilidade

Base autorizada: `9a0d81698abf2ccc515f5d12f4bca73c4fbe713a`, após aprovação humana da baseline `c6635bb` e checkpoint `0d0f2e3` em 30/11/2026. Esta unidade concretiza W1-01/W1-02 do plano aprovado, sem alterar os critérios de ENUNCIADO.md. Antes de RED: revisão independente destes testes e congelamento de spec/testes/manifesto em SHAs separados. Não executar RED neste primeiro handoff.

## Ownership, limites e pesquisa

Um implementador persistente possui somente a worktree W1, scripts de gates, configurações/ferramentas do harness, fixtures/testes e documentação W1. Coordenador possui estado e integração; reviewer lê checkout próprio. Nenhuma delegação recursiva. Não modificar api/src, web/src, seed, stack, comportamento HTTP, blackbox ou kit oficial; não instalar hook final. Nenhuma W2 liberada por esta unidade.

W0 confirmou tipos/unitários verdes e violações herdadas G2/G4–G10. A suíte oficial do kit exige baseline GREEN: executá-la no legado poderá produzir diagnóstico, mas não PASS integral válido. A prova W1 usa programas temporários limpos e mutações independentes das formas do kit, com analisadores reais. Após W4, repetir o kit oficial integral no aplicativo.

Ferramentas propostas e alternativas: TypeScript real para G1; ESLint/typescript-eslint para G2; Vitest real para G3; resolução TypeScript preservando imports de tipo e AST para G4–G8/G11–G13; dependency-cruiser com dependências anteriores à compilação ou grafo Compiler API equivalente para G9; Knip para G10, incluindo exports de tipo e entradas. As versões/engines consultadas em W0 permanecem propostas até instalação e teste de sensibilidade; não ocultar resultado trocando regra por heurística de nomes. Lock de ferramentas separado dos manifests funcionais permite instalar sem upgrade da aplicação. Antes de implementar, consultar documentação primária das opções efetivamente usadas e registrar versões.

## Contrato do comando

Entrada normal: `bash scripts/gates.sh`, executável a partir da raiz do checkout. Entrada de aceitação: o mesmo comando com `--root <diretório absoluto>` seleciona a árvore API/web analisada; nunca uma modalidade que pula regras. Ferramentas/configurações são as do harness versionado, árvore alvo e cwd dos comandos são os da raiz escolhida. Em ambos os modos G1–G13 executam integralmente.

Cada violação produz linha final normalizada `G<ID> caminho/relativo` e, para dependência sem uso, o nome da dependência na mesma linha. Podem existir logs explicativos além das linhas normalizadas. IDs são G1 a G13, sem zero à esquerda. Caminhos usam `/`, relativos à raiz alvo. Não imprimir violações inexistentes para apenas satisfazer a procura do kit. Exit zero somente quando todas as regras passaram; qualquer violação ou erro de infraestrutura produz exit não zero. Ordenação determinística e deduplicação de linhas iguais; executar todas as famílias mesmo se uma falhar, sem pipeline que masque exit code.

Erro de ferramenta/configuração também deve ser identificado com regra e caminho do projeto/config afetado, sem inventar arquivo de código. Por exemplo tsconfig inválido produz linha G1 apontando o tsconfig, e não impede G5 de analisar outra pasta. Root inválida deve ser rejeitada com mensagem e exit não zero, sem analisar silenciosamente outra árvore.

## Critérios e provas de aceite congeláveis

| ID | Critério | Prova real planejada |
|---|---|---|
| W1-H01 | entrypoint existente, fixture limpa GREEN, sem exclusão de arquivos novos | assert funcional explícito do entrypoint; execução integral em API/web temporários com unitário real |
| W1-H02 | formato, agregação e exit não zero | mutações G1/G2/G4/G5/G10 simultâneas; todas as linhas presentes; cwd externo; erro real de configuração não interrompe demais regras |
| W1-G1 | TypeScript sem erros API/web | erros em arquivos novos de ambas as árvores, nomes distintos do kit |
| W1-G2 | lint zero erros/warnings, unused e explicit any | variável, import e parâmetro any em arquivos novos; mesmos casos em API e web |
| W1-G3 | todos src/**/*.test.ts coletados e executados | teste Vitest com expect(2).toBe(3), linha G3 com arquivo exato |
| W1-G4 | HTTP não importa Prisma/repositories | import type de pacote, reexport de repositório, alias TS e import dinâmico de repositório |
| W1-G5 | env só config API/web | process.env, process['env'], destructuring de env; import.meta.env e acesso computado; comentários e strings inertes não contam |
| W1-G6 | services não importa Express/Multer/HTTP, inclusive tipos | tipos Express/Multer, require HTTP e import dinâmico de HTTP |
| W1-G7 | OpenAI só integrations | import e require de openai fora integrations; pacote de mesmo prefixo não confunde |
| W1-G8 | web não importa API, inclusive tipos | import type e alias resolvido ao domain API |
| W1-G9 | sem ciclos API/web, inclusive dependências de tipo | ciclos de duas e três arestas e ciclo type-only com arquivo novo |
| W1-G10 | zero arquivos/exports/deps sem uso, inclusive tipos | arquivo órfão, export de valor e de tipo não usados em módulo alcançado, dependência lodash declarada sem referência; ambos projetos |
| W1-G11 | nenhuma supressão proibida | comentários eslint-disable, @ts-ignore, @ts-expect-error e @ts-nocheck em arquivos novos; strings inertes não contam |
| W1-G12 | nenhum endereço local/storage fixo fora config | literal HTTP localhost/127.0.0.1 e /tmp/balcao/uploads em fontes API/web; config e comentários inertes permitidos |
| W1-G13 | repositories não importa services/http | import type de serviço e require HTTP; direção services→repositories permanece permitida |
| W1-H03 | nenhuma regra é regex limitada ao kit ou a arquivos alcançados | mutações usam nomes próprios; scan de todos api/src/web/src; resolução sem perda de type-only/aliases/reexports |

G12 e G13 são as duas regras próprias; G11 automatiza restrição já obrigatória e não conta como uma delas. G12 cobre strings literais/template sem interpolação representando URL HTTP(S) cujo host seja localhost ou loopback 127.0.0.1, e o caminho /tmp/balcao/uploads (inclusive subcaminhos). Não proíbe toda string com substring localhost ou toda barra absoluta. API/config e web/config são exceções apenas de G5/G12; não ficam fora de tipos/lint/mortos/ciclos. G13 protege a direção inferior das camadas durante extração de lógica; não implica que essa violação já exista no legado.

Fixtures positivas devem incluir env/config legítimos, imports de OpenAI em integrations, HTTP→service→repository, strings de documentação e supressões inertes, e arquivos alcançados exclusivamente pelo worker. Nenhum desses casos pode gerar sua regra proibitiva; a fixture limpa deve passar todas as regras. Para G10, api main/worker, testes, seed/config de ferramentas reais são entradas verificadas, sem tratar cada arquivo src como entrada ou ignorar exports de entradas por conveniência.

## Sequência, evidências e rollback

1. Commit apenas esta spec: BASE do ciclo. Depois commit apenas testes/suporte/manifesto. Reviewer recebe spec + SHA de testes sem código de implementação; revisão e autorização explícita do coordenador antes de RED.
2. RED via gate Python com árvore limpa, SHA BASE completo e evidência externa. O primeiro assert da suíte falha com `W1-H01` porque o entrypoint exigido ainda não existe; não contar módulo/comando ausente como prova. Nenhuma ferramenta nova é necessária para produzir esse assert Node nativo.
3. Implementação mínima e instalação das ferramentas após RED; manter bytes de spec/testes/manifesto congelados. GREEN da suíte de sensibilidade usa ferramentas reais; gate do aplicativo permanece legitimamente não zero pelas violações herdadas.
4. Rodar gate Python green/verify, testes originais, gate no legado e prova de agregação; registrar SHAs, argv/cwd, versões, exits e logs externos. Reviewer independente executa os critérios em checkout distinto. Coordenador confere ancestralidade/diff, integra e repete regressão do harness após merge.
5. Reverter somente commits W1 se necessário. Não remover fonte/testes oficiais nem dados de ambiente. Se teste congelado estiver incorreto, parar e pedir revisão de novo ciclo, sem alterar teste para acomodar implementação.

Saída W1: suíte de sensibilidade GREEN, gates detectam desvios reais e agregam tudo, limitações/RED do legado explícitos, avaliação independente e regressão integrada. Não equivale a todos gates GREEN no aplicativo nem libera automaticamente W2/W3 sem o checkpoint do coordenador.
