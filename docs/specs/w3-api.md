# W3-01/W3-02 — Camadas e contrato observável

Base integrada: `30cd136dfe8687e6ac1e73f5a253817a704978c9`. Preparação autorizada enquanto o coordenador conclui o pós-merge W2; nenhum RED, captura pesada ou código funcional antes de W2 PASS e revisão/congelamento W3. Referências normativas: ENUNCIADO.md, baseline/matriz, http-contract.md, architecture.md e execution-plan.md. Não repetir W0/W1 nem alterar critérios.

## RPI, ownership e dependências

Mesmo implementador/worktree, branch wave/w3-api; ref wave/w2-runtime permanece em aae3a1b. Coordenador mantém estado/merge e reviewer contexto próprio. Neste estágio só docs/specs/w3-* e novos harness/acceptance/w3-*. W3-01 futura possui domain/http/services/repositories/composição. W3-02 possui consumidores main/worker/integrations e web, após liberar ownership de novos acessores em api/src/config/application.ts e web/src/config/api.ts. Preservar env.ts/getCorsOrigin() congelado na W2, seed, runtime, scripts/gates, blackbox e kit oficiais. Sem hook/feature/CI/deploy.

Estado real: rotas importam repositórios/Prisma, services importam HttpError/Express e upload recebe Request, OpenAI aparece no HTTP, há leituras env fora de config e any explícito. W1 já detecta isso; o RED será a assertion de perfil G1–G8 executando todos os gates reais e exibindo violações herdadas. G9/G10 pertencem W4: não ocultar suas linhas nem desabilitar verificadores para obter GREEN parcial.

A alternativa de manter status HTTP no erro de domínio preservaria acoplamento; rejeitada. A composição fica fora de HTTP e injeta serviços numa factory createApp, evitando que rotas importem um composition root que carregue repositórios. O app mantém seus prefixos/middlewares e CORS via getter W2. Entradas main.ts/triage-worker.ts e processo separado permanecem.

## Contratos de camada e tipos

Domain contém CurrentUser, estados, User/PublicUser, Ticket/Reply/Attachment/Details e erros de negócio sem Express/Multer/Prisma/status HTTP. DTO de upload contém originalName, mimeType, sizeBytes e bytes, além do usuário/id recebidos separadamente; a ordem autorização→arquivo→tamanho→MIME é preservada. Repositórios adaptam Prisma para esses modelos/ports; serviços recebem ports e DTOs, não Request/Response. Composição instancia adapters/serviços; HTTP autentica, adapta entrada/saída e traduz erros.

DomainError mantém motivo/código semântico e mensagem; HTTP faz mapeamento explícito para status/código legados. Nenhum status numérico HTTP passa a integrar erro de produção no domínio. AuthService continua distinguindo EmailTakenError/InvalidCredentialsError. A integração de sugestão preserva o payload real existente no handler, inclusive modelo/prompt e retorno null quando houver; não reutilizar o helper que troca null por string vazia alterando contrato. Não executar chamada paga para validar esse caminho: compilar e testar o adapter isolado, com fake default.

Datas dos DTOs de domínio continuam Date; HTTP emite ISO. Usuário público contém somente id/name/email/role. Ticket contém exatamente onze campos: id,title,description,status,category,priority,triageStatus,customerId,assigneeId,createdAt,updatedAt. Reply conserva author{id,name,role}; detalhes conservam replies/attachments ordenados. Attachment conserva todos os oito campos, incluindo uploaderId/storedName. Nenhuma remoção de campos apoiada apenas em tipagem parcial do frontend.

Stats sai do HTTP para serviço/repositório, mantendo todas as chaves zeradas, null→untriaged e contagens globais somente para admin. Health usa port de disponibilidade e conserva 200/503. Auth/me passa pelo serviço, preservando usuário removido→401 e mensagem. Não corrigir quirks nem endurecer validações sob pretexto de refatoração.

## Matriz de preservação

| Área | Evidência anterior/casos adicionais obrigatórios |
|---|---|
| Registro/login/me | trim/lowercase; primeiro erro literal; usuário completo sem hash; email_taken409; invalid_credentials401; Token ausente/inválido e Sem permissão literais; conta removida401 |
| Tickets/página | corpo completo/nulos/ISO, pageSize20, parseInt/limite inferior/página inválida, ordenação; cliente só próprios; papel precede corpo/busca; acesso precede validação de reply |
| Transições | customer403 antes lookup; assignee403 antes estado409 na resolução; resolved não assume; admin resolve; reatribuição permitida; reply customer reabre mantendo assignee, staff não reabre |
| Replies/anexos | author projetado/ordem; upload sem arquivo422, tamanho inclusivo5MiB/413, MIME415; campos integrais; Unicode/aspas e Content-Disposition/Content-Type; download sem registro/outra conta404; arquivo físico faltante caracterizado antes de mudar |
| Stats/erros | mapas completos/zeros/untriaged; health indisponível503; stats indisponível500 controlado; rota404 e JSON inválido400; sugestão fake literal/papel antes lookup |
| Front/config | três consumidores JSON/upload/download usam config própria; duas origens corretas/CORS, polling/triagem≤15s, visibilidade de assumir/resolver/sugestão e reabertura; fake default e modo real compila |

## Caracterização antes da refatoração

Protocolo/ferramenta de captura serão revisados antes de executar. Usar uma cópia real descartável da fonte 30cd, imagem/dependências/browser W2 existentes e namespace próprio; sem novo clone/instalação não necessário e sem tocar recursos do pós-merge. Casos de falha usam somente banco/arquivos dessa cópia com labels/paths verificados; parar DB para health503/stats500 e reiniciar/preservar dados, nunca processo alheio. Nenhum mock substitui HTTP, DB, arquivo ou browser nesses testes.

Casos conhecidos têm expectations literais derivadas do contrato. O quirk de sendFile com arquivo físico ausente não recebe resultado inventado: a captura registra status/body e headers relevantes reais. O Golden externo resultante inclui SHA da fonte, comandos, hashes dos cenários/ferramenta e resultados; coordenador/reviewer aprovam seu hash e o incluem no congelamento final antes do RED/refatoração. Não regenerar Golden depois de mudar código.

Normalização limitada a IDs UUID realmente gerados (substituição bijetiva consistente), datas ISO realmente geradas (validar ISO e ordem antes de usar tokens), storedName UUID+extensão (validar extensão/identidade entre upload/detalhe/download) e URLs/portas da cópia. Nomes/mensagens/códigos/status, chaves de JSON, nulls, ordem de arrays, bytes, MIME e Content-Disposition não são apagados/ordenados/normalizados genericamente. Headers voláteis HTTP Date/connection/keep-alive/etag/length ficam fora da comparação de contrato, mantendo explicitamente Content-Type, Content-Disposition e CORS. Nomes Unicode dos uploads são valores fixos de cenário, não campos voláteis.

Concretização econômica do protocolo: o Golden comparativo cobre o quirk ainda não observado de arquivo físico ausente. Os demais casos usam assertions literais e DTOs completos comparados com SQL independente no banco de teste real, sem comparar timestamps/IDs aleatórios entre execuções. Tokens JWT são verificados (assinatura, sub/role e exp−iat=8h) em memória e nunca persistidos. Não há normalização genérica de respostas; somente o storedName efetivamente gerado pode receber alias no quirk se aparecer no conteúdo. Dados SQL de fixture têm datas fixas para ordenar seed/replies sem empates. O capturador cria banco de teste nomeado por UUID no Postgres já preparado e API descartável com a mesma imagem/fontes, sem worker sobre esse banco para evitar corrida de triagem nos DTOs; a jornada frontend usa o runtime completo com worker. Banco de teste/anexos são preservados, sem DROP/prune, e só processos iniciados pelo capturador são encerrados. Antes/depois e nomes/ownership são registrados. Nenhuma alteração de dados na base normal existente é usada como oráculo.

Caracterização já GREEN não é RED artificial. O ciclo test-first arquitetural usa manifesto próprio e assertion ancorada nas violações reais G1–G8 do legado. Testes HTTP/frontend/ledger ficam congelados e são regressão obrigatória no GREEN do candidato, junto de 33 unitários,51 upstream, W2 ambiente e canon84 conforme impacto. Executar em série e preservar evidências por SHA.

## Preservação dos 33 casos unitários

Ledger AST registra todos os casos atuais, contextos/nome e matchers/valores esperados, incluindo helpers de erro. Tipar fakes e adaptar apenas a entrada Request→DTO e identificação HttpError→DomainError. Quando necessário, projeção test-only código de domínio→status legado conserva assertions antigas e é ligada a caso HTTP REAL que prova esse mesmo status/código/mensagem antes da refatoração; não pode validar a produção apenas copiando seu mapper. Nenhum helper HTTP é importado de services, nem indiretamente para esconder G6. Não retirar matcher, branch ou caso sem equivalência explícita revisada. O ledger não substitui revisão semântica nem o resultado Vitest33.

## Sequência, gates e rollback

1. Commit isolado desta spec como BASE; depois testes/suporte/manifesto e ledger, protegendo os vinte congelamentos anteriores.
2. Revisão dos testes/protocolo; após W2 PASS, captura real 30cd e revisão/congelamento final do Golden/testes. Somente então RED arquitetural pelo gate local, sem falha de módulo/ambiente como prova.
3. Implementação coesa W3-01, adaptação dos 33 casos sem enfraquecer e composição/DTOs/erros; W3-02 acessores/consumidores depois da liberação do coordenador. Zero G1–G8; demais diagnósticos continuam visíveis até W4.
4. GREEN/verify, HTTP/Golden, frontend real, unitários/upstream e regressões adequadas; revisão independente do SHA; integração/pós-merge pelo coordenador. Preservar runtime/seed/dados e evidências. Reverter somente commits W3 em rollback, sem apagar banco/anexos.

Evidências novas em ../balcao-w3-evidence-20261206. Não atualizar estado/main pelo implementador, não fazer push e não iniciar W4. Se W2 pós-merge falhar, suspender W3 e voltar à unidade anterior preservando estes commits de preparação.
