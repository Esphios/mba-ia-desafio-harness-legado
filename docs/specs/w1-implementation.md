# Implementação W1

Spec congelada: `d6ffa9831cf10b3ddadaa4e6de2c2fc2cb515bcf`; testes/suporte/manifesto revisados: `01ad3df2735fdd55a70ef1254d45ab22b0156b74`. O coordenador autorizou RED no checkpoint `6f4ddb87169cc57979d449054fc5cf407aeb1e1a` após revisão independente. Não houve mudança dos bytes protegidos depois da autorização.

RED real registrado em `../balcao-w1-evidence-20261130/cycle-01/red.json` e red.log: único assert W1-H01 pelo entrypoint exigido ausente, exit 1, zero skipped. Não foi falha de módulo/ferramenta. GREEN e verify devem ser vinculados ao SHA candidato pelo mesmo gate Python; logs externos são a evidência, não este texto.

## Decisões de implementação

- `scripts/gates.sh` encaminha ao CLI Node; a raiz padrão é o checkout do script e `--root` troca somente a árvore analisada. Ferramentas e regras permanecem idênticas. Raiz ausente/incompleta falha antes de analisar qualquer aplicação.
- G1 usa TypeScript Compiler API real com configFilePath correto, diagnostics de configuração e compilação. Acrescenta todos arquivos TypeScript de src à coleta para que exclude de tsconfig não esconda arquivo plantado. Não emite arquivos.
- G2 usa ESLint API e typescript-eslint reais; unused variável/import e explicit any são erros, e todo warning também reprova. Coleta fontes próprias API/web, preservando todos arquivos src; somente dependências, saída dist e .git na raiz de cada projeto não são fontes próprias.
- G3 invoca Vitest instalado na API com JSON em arquivo temporário externo. Verifica status dos testes e se todo src/**/*.test.ts foi coletado; falha/skip não equivale a passar. JSON temporário evita resíduos rastreáveis na árvore. Config padrão original permanece inalterada.
- G4–G9/G11–G13 usam AST TypeScript e resolução real de módulos, incluindo imports de tipo, reexports, require, import dinâmico estático e import type query. Paths/aliases usam tsconfig. Fallback de caminhos existentes preserva fronteiras para JSON/assets que TS não resolve. Grafo Tarjan considera todo api/src/web/src, inclusive ciclos type-only e módulos órfãos. Não depende de nomes do kit.
- Escopos permanecem separados: G8 cobre fontes próprias em todo web, inclusive configs; G5/G9/G11/G12 respeitam as árvores src normativas. G5/G12 permitem somente config da árvore correspondente. G11 inspeciona comentários reais; strings inertes não são supressão.
- G10 usa Knip real com todas fontes próprias do projeto, worker, testes e seed como raízes reais. `includeEntryExports` protege valores/tipos das entradas. Configs com consumidor real Vitest/Vite entram explicitamente para não esconder exports adicionais. A normalização descarta somente o símbolo default da exata configuração consumida por esses comandos; named exports e o arquivo continuam analisados. Probe de export extra em vitest.config.mts gera G10. Dependências/devDependencies/optionalPeerDependencies são diagnosticadas com nome.
- Cada família tem tratamento de infraestrutura e o runner continua para as seguintes. Linhas normalizadas são deduplicadas, ordenadas por ID/caminho e emitidas após toda a execução. Mensagens explicativas não substituem as linhas finais.

## Ferramentas e fontes

Lock raiz separado, sem alterar manifests/locks funcionais: ESLint 10.16.0, typescript-eslint 8.74.0, TypeScript 5.9.3, Knip 6.49.0. Vitest 5.0.3 e Prisma 6.19.3 continuam os locks originais da API. Runtime utilizado: Node Linux 24.22.3/npm 11.19.1. Scripts Bash com LF protegido por .gitattributes.

Fontes primárias consultadas via Context7: [TypeScript Compiler API](https://github.com/microsoft/typescript/wiki/Using-the-Compiler-API), [Knip JSON](https://knip.dev/features/reporters), [includeEntryExports](https://knip.dev/reference/configuration), [Knip CLI](https://knip.dev/reference/cli). O pacote instalado confirmou JSON por `issues`, e a normalização também aceita o formato antigo `files`. O JSON do Vitest instalado é lido do outputFile explícito, sem presumir JSON em stdout.

## Evidências e limites

Logs externos no diretório irmão balcao-w1-evidence-20261130, separados por tentativa. Smoke inicial expôs resolução de @types/configFilePath e saída JSON do Vitest; corrigidos no código do harness, sem mudar teste. Probe de Knip expôs export adicional de config invisível no modo plugin; corrigido sem excluir arquivos nem todos os exports da configuração. Tentativas e correções foram preservadas.

Suíte exploratória: 56 testes, zero falhas/skips; não usar esse resultado como GREEN do candidato final porque houve evolução do rascunho durante a execução. A execução final via green/verify e a avaliação independente precisam ocorrer no SHA final, com árvore limpa. Probes adicionais comprovaram G8 em JSON/API importado por web/extra.config.ts, G5 em api/src/dist e G10 com devDependency não usada nomeada. Kit oficial pode ser testado contra fixture limpa real; isso não é prova do kit na aplicação legada.

Kit oficial inalterado sobre fixture limpa real: baseline GREEN, 19/19 mutações barradas, exit 0; kit-fixture.log e cópia durável dos logs em kit-official-fixture-logs/. Gate legado: exit 1, 57 linhas de violações herdadas, sem afirmar aplicação GREEN. Esses resultados são da preparação do candidato; o gate green/verify continuará sendo executado no commit final exato.

W1 não corrige violações herdadas nem ativa hook final. O gate do aplicativo deve permanecer não zero enquanto W3/W4 não corrigirem os desvios. Nenhum arquivo de api/src, web/src, blackbox, kit, seed ou configuração de runtime foi alterado. A regressão após integração e a liberação da próxima wave pertencem ao coordenador.

## Correções suplementares de 05/12/2026

O review de `2dd7171` encontrou lacunas concretas de G7 no frontend/aliases, G4/G6 em aliases físicos de pacotes e G5 em assignment destructuring. A suíte original não cobria essas formas; seu resultado anterior não aprova esse candidato nem encerra W1. Os probes originais foram preservados em review-final/.

Adendo aprovado para execução no checkpoint `f839995`: BASE `8495e2ed0ebe1e81baa7c0aac76a9add055ee1f4`, testes suplementares `3abb58360938bff77355047a97aa85fbdefec4dc`. RED real pelo manifesto suplementar em recovery-20261205/cycle-corrections: assertion específica W1-CORR-G7-WEB, sem G1/falha de infraestrutura; nove negativos falharam por ID ausente e dois positivos passaram. Nenhum arquivo congelado original ou suplementar foi alterado para acomodar a correção.

A identificação de pacotes agora combina specifier, packageId da resolução TypeScript e nome do package.json físico após realpath, com cache por diretório. Tipos @types/express e @types/multer preservam a identidade dos respectivos contratos de transporte. A comparação continua por identidade exata, incluindo subpaths, sem confundir prefixos distintos. G7 aplica essa identidade a fontes próprias API/web e permite apenas api/src/integrations.

G5 passou a visitar assignment destructuring de env em objeto, tanto shorthand quanto renomeado/computado, além de bindings já existentes; parênteses não mudam o objeto de ambiente identificado. As exceções continuam somente nas respectivas pastas src/config. Não houve mudança de critério, de runtime da aplicação ou de escopo das outras invariantes.

GREEN/verify suplementares, suíte original completa e review devem avaliar o novo SHA exato; logs ficam em recovery-20261205 sem sobrescrever novembro. A preparação/restauração do ambiente e o limite de armazenamento são controlados pelo coordenador; o implementador não reinstalou nem duplicou bibliotecas durante esta correção.

## Contexto lexical G11 e regressão canônica

O review de 8ba211e reproduziu falso positivo em texto inerte de template/JSX e falso negativo em comentário real após template. A suíte original 56/56 e o suplemento 12/12 passaram nesse SHA, mas não comprovavam essa classe lexical. O ciclo G11 preservou ambos: BASE `36de452eaa2ebf8d4e3874907adea4da05f7b018`, testes `b4c58a9742565ca816af778965548ff00e2daedf` e autorização `555917739faee4b36ce3a4f81dee75e594cc5c5d`. RED em cycle-g11 mostrou a assertion específica do template inerte sem G1/infra: 16 coletados, 8 passaram e 8 falharam.

G11 agora usa as faixas de tokens do AST real para neutralizar somente conteúdo inerte de strings, regex, JSXText e partes textuais dos templates. Expressões interpoladas e comentários reais permanecem no texto examinado. São preservados offsets UTF-16 e quebras de linha; getStart exclui trivia real antes da cauda do template, evitando esconder comentário entre expressão e fechamento. A cópia lexical é usada só por G11; o texto/AST original das demais regras permanece disponível. Probes focais verificaram sete casos, incluindo comentário real antes do fechamento da interpolação e na mesma linha após tail inerte.

O comando canônico npm run test:harness agora enumera explicitamente as três suítes congeladas com --test-concurrency=1. Nenhum timeout ou teste foi reduzido. GREEN/verify G11 e regressões pertinentes devem apontar o candidato final; a execução canônica completa pós-merge e a avaliação independente permanecem obrigatórias. Não usar resultados de candidatos rejeitados como aprovação do código final.
