# W1 — Correções aditivas de fronteiras e acesso ao ambiente

Retomada em 05/12/2026 sobre `2dd7171a751c859a98d2f4dd3c5718ba2972cb78`. O usuário autorizou corrigir G7 frontend/aliases e adicionar testes suplementares por ciclo test-first revisado, preservando a suíte congelada `01ad3df`. Este adendo concretiza G4–G7 já normativos; não muda critérios nem libera W2.

## Evidência, escopo e contratos

O reviewer encontrou faltas de diagnóstico G7 no frontend e em alias de OpenAI, G4 em alias físico de Prisma, G6 em alias físico dos tipos Express e G5 em assignment destructuring. Probes e logs reais estão em `../balcao-w1-evidence-20261130/review-final/` (`G7-web-import.log`, `G7-api-aliased-package.log`, `G4-aliased-Prisma-package.log`, `G6-aliased-Express-package.log`, `G5-assignment-destructuring.log`). Não reclassificar G10 concomitante como detecção da regra correta.

- G7 permite importar o pacote OpenAI somente em `api/src/integrations/`; fontes próprias do frontend e demais áreas da API estão sujeitas à mesma proibição. Imports de tipo também contam. O pacote é identificado pelo specifier, identidade de resolução e destino físico, inclusive aliases TS; nomes distintos que apenas começam por openai continuam permitidos.
- G4 e G6 preservam a mesma identidade resolvida para aliases de Prisma, Express e Multer, inclusive quando a resolução aponta para declarations dos pacotes de tipos correspondentes. Não classificar qualquer pacote de nome semelhante como dependência proibida.
- G5 reconhece `({ env } = process)` e `({ env: local } = process)`, além de binding declarations já cobertos. No frontend, a mesma regra vale para assignment destructuring de `import.meta`. As exceções continuam exclusivamente nas respectivas pastas src/config; não ampliar G5 para configurações fora de src.
- Diagnóstico, agregação, saída não zero e semântica do modo oficial/--root permanecem os do contrato W1 original. Outros IDs emitidos não substituem a linha do ID e arquivo esperados.

## Aceite suplementar

Testes Node nativos reutilizam `w1-fixtures.mjs` congelado e analisadores reais. Casos negativos: G7 frontend direto com pacote realmente resolvido; G7 alias API; G7 alias frontend; G4 alias Prisma; G6 aliases Express e Multer; G5 assignment API shorthand/renomeado e frontend. Casos positivos: OpenAI por alias em integrations; assignment de env nas duas pastas config. A suíte original mantém a prova de nomes de pacote prefixados distintos, coleta, ciclos, mortos e demais invariantes; deve ser reexecutada como regressão após as correções.

Em cada negativo, exigir ausência de erro G1 e de falha de infraestrutura antes da assertion do ID esperado: o RED deve mostrar regra ausente sobre programa válido, não import/tipagem/ferramenta quebrada. O manifesto suplementar ancora o RED à assertion específica de ausência G7 no frontend. Nenhum caso modifica o node_modules compartilhado: aliases apontam para pacotes reais já instalados.

## Sequência e ownership

Um implementador persistente em `../balcao-w1-native`, reviewer somente leitura em checkout distinto e coordenador responsável por estado/integração. Não delegar. Primeiro commit somente deste adendo (BASE); depois commit somente do novo teste/manifesto. Revisão independente e checkpoint antes de RED. Spec, teste, suporte e manifestos originais permanecem byte a byte congelados e também protegidos pelo manifesto suplementar.

Após RED aceito: corrigir somente harness/config e documentação pertinente; nenhum api/src, web/src, blackbox, kit, seed, dependência funcional ou hook final. GREEN/verify no SHA exato, regressão da suíte original e review independente; regressão pós-merge pertence ao coordenador. Evidências novas ficam em subpastas externas `recovery-20261205/`, sem sobrescrever as tentativas de novembro.

Na preparação, WSL estava indisponível com HCS_E_CONNECTION_TIMEOUT. Nenhum RED/instalação/fix de código pode ser alegado enquanto as pré-condições de runtime não forem restauradas e conferidas. O coordenador trata acesso/armazenamento; este adendo e os testes podem ser preparados sem executar WSL ou reinstalar ferramentas.
