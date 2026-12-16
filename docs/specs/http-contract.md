# Contrato legado HTTP e frontend — W0

Estado: caracterização estática para aprovação técnica; não autoriza refatoração. Referência: `e515681c6173ac8e22b46f5ca3cadf052adc2c71`. Fontes e números de linha referem-se a esse SHA. Resultados de execução são registrados separadamente pelo coordenador. A suíte upstream permanece intacta; os casos adicionais abaixo ainda são testes planejados.

## Transporte e representações

`api/src/http/app.ts:12` habilita CORS para `http://localhost:5173`; `:13` instala JSON antes das rotas; `:15`–`:19` montam os prefixos abaixo. Rotas de chamados usam autenticação comum (`routes/tickets.ts:45`). Autenticação exige cabeçalho que começa exatamente com `Bearer `; JWT contém `sub` e `role`, expira em oito horas, usa JWT_SECRET ou o fallback original (`middlewares/auth.ts:4`–`:21`). Alterar a organização das camadas não autoriza alterar essas semânticas.

| Representação | Campos observados na implementação |
|---|---|
| Usuário público | `id,name,email,role`; sem hash (`services/auth-service.ts:19`) |
| Login | `{token,user}` (`http/routes/auth.ts:36`) |
| Ticket | `id,title,description,status,category,priority,triageStatus,customerId,assigneeId,createdAt,updatedAt`; datas ISO (`http/routes/tickets.ts:18`) |
| Página | `{items,page,pageSize,total}`, pageSize 20 (`services/ticket-service.ts:8,51`) |
| Reply | `id,ticketId,authorId,body,createdAt,author`; author contém `id,name,role`; data ISO (`http/routes/tickets.ts:34`, `repositories/reply-repository.ts:12`) |
| Detalhe | Ticket + `replies` e `attachments`; ambos ordenados por criação ascendente (`http/routes/tickets.ts:63`, `repositories/ticket-repository.ts:32`) |
| Anexo | Registro Prisma integral: `id,ticketId,uploaderId,originalName,storedName,mimeType,sizeBytes,createdAt` (`prisma/schema.prisma:84`, `http/routes/tickets.ts:104`, `repositories/attachment-repository.ts:20`) |
| Erro conhecido | `{error,message}` (`http/errors.ts:27`) |

O tipo `Attachment` do frontend omite campos retornados pela API. Isso não permite remover `storedName` ou `uploaderId` da resposta durante a refatoração. O detalhe também devolve diretamente os registros de anexos. Preservar a forma real, incluindo campos não exigidos pelas asserções parciais da blackbox.

## Entradas HTTP

Todos os caminhos da tabela incluem `/api`. A coluna de erros registra comportamento do código; sua execução deve ser corroborada pelas evidências W0 e pelos testes prévios.

| Método e rota | Sucesso | Validações e erros | Fonte em api/src/ |
|---|---|---|---|
| GET `/health` | 200 `{status:'ok',db:'ok'}` após SELECT 1 | 503 `db_unavailable`: Banco de dados não responde | `http/routes/health.ts:6` |
| POST `/auth/register` | 201 usuário público | nome trim não vazio; email trim/minúsculo/válido; senha ≥8; 422 `validation_error` com primeira issue; 409 `email_taken`: E-mail já cadastrado | `http/routes/auth.ts:10`; `services/auth-service.ts:8,26` |
| POST `/auth/login` | 200 login | email trim/minúsculo, senha string; 422 primeira issue; email ausente ou senha errada: 401 `invalid_credentials`: E-mail ou senha inválidos | `http/routes/auth.ts:27`; `services/auth-service.ts:14,34` |
| GET `/auth/me` | 200 usuário público | token exigido; usuário inexistente: 401 `unauthorized`: Usuário não encontrado | `http/routes/auth.ts:44` |
| GET `/tickets` | 200 página de tickets | cliente só próprios; staff todos; status inválido 422 `validation_error`: Status inválido; página `Math.max(1, parseInt(query.page || '1',10) || 1)`; criação decrescente | `http/routes/tickets.ts:47`; `services/ticket-service.ts:51`; `repositories/ticket-repository.ts:44` |
| POST `/tickets` | 201 ticket open/pending, category/priority/assignee nulos | só customer; 403 `forbidden`: Só clientes podem abrir chamados; título trim 3–120; descrição trim 10–5000; 422 primeira issue | `http/routes/tickets.ts:55`; `services/ticket-service.ts:10,40` |
| GET `/tickets/:id` | 200 detalhe | inexistente ou customer não dono: 404 `not_found`: Chamado não encontrado | `http/routes/tickets.ts:63`; `services/ticket-service.ts:65,73` |
| POST `/tickets/:id/assign` | 200 ticket in_progress, assignee do solicitante | customer 403: Só atendentes e admins assumem chamados; inexistente 404; resolved 409 `invalid_transition`: Chamado resolvido não pode ser assumido; reatribuição em andamento permitida | `http/routes/tickets.ts:75`; `services/ticket-service.ts:78` |
| POST `/tickets/:id/resolve` | 200 ticket resolved | customer 403: Só atendentes e admins resolvem chamados; inexistente 404; agente não responsável 403: Só quem assumiu o chamado pode resolver; estado não in_progress 409 `invalid_transition`: Só chamado em andamento pode ser resolvido | `http/routes/tickets.ts:83`; `services/ticket-service.ts:91` |
| POST `/tickets/:id/replies` | 201 reply | acesso ao ticket antes de validar corpo; body trim 1–5000; 422 primeira issue; customer reabre resolved para open e mantém assignee; staff não reabre | `http/routes/tickets.ts:91`; `services/ticket-service.ts:19,105` |
| POST `/tickets/:id/attachments` | 201 registro integral | Multer memoryStorage, campo file; acesso ao ticket antes da validação no serviço; sem arquivo 422 `validation_error`: Envie o arquivo no campo file; >5MiB 413 `file_too_large`: O arquivo pode ter no máximo 5 MB; MIME recusado 415 `unsupported_type`: Tipo de arquivo não suportado | `http/routes/tickets.ts:16,99`; `services/attachment-service.ts:12,21` |
| GET `/attachments/:id/download` | 200 bytes via sendFile | token exigido; registro ausente ou erro ao obter acesso ao ticket: 404 `not_found`: Anexo não encontrado | `http/routes/attachments.ts:13`; `services/attachment-service.ts:50` |
| POST `/tickets/:id/suggest-reply` | 200 `{suggestion}` | customer 403: Só atendentes e admins podem pedir sugestão, antes de buscar ticket; inexistente 404; sem token 401; OpenAI só quando AI_MODE=openai | `http/routes/tickets.ts:108` |
| GET `/stats` | 200 `{byStatus,byCategory,byPriority}` | token e papel admin; 401 sem token, 403 outros papéis; todas as chaves zero inicializadas | `http/routes/stats.ts:7` |

Na resolução, 403 de agente não responsável precede 409 de estado inválido. Não inverter essa ordem. Na criação e atribuição, a validação de papel precede corpo/busca. Downloads substituem por 404 qualquer erro capturado na busca/autorização do ticket; arquivo físico ausente passa pelo comportamento de sendFile e precisa de caracterização executada antes de qualquer alteração relacionada.

MIME permitidos: image/png, image/jpeg, application/pdf e text/plain. O limite é inclusivo em 5 × 1024 × 1024 bytes. Armazenamento usa UUID aleatório + extensão original, em UPLOAD_DIR ou `/tmp/balcao/uploads` (`services/attachment-service.ts:10,36`). Content-Type usa mimeType persistido; Content-Disposition tem fallback ASCII sem aspas e filename* UTF-8 (`http/routes/attachments.ts:18`). Não introduzir mudanças de validação/extensão/nome sob pretexto de organização.

Sugestão fake exata: `Olá, ${customerName}! Recebemos o seu chamado "${ticket.title}" e a nossa equipe já está analisando.`; customerName vem do usuário ou `cliente` quando ausente (`http/routes/tickets.ts:115,133`). Não substituir pela implementação real sem preservar o fake.

Stats inclui byStatus: open/in_progress/resolved; byCategory: billing/technical/account/other/untriaged; byPriority: low/medium/high/urgent/untriaged. Category/priority nulos incrementam untriaged (`http/routes/stats.ts:16`).

## Erros transversais

| Condição | Status, código e mensagem | Fonte |
|---|---|---|
| Sem Bearer | 401 unauthorized, Token ausente | `api/src/http/middlewares/auth.ts:13` |
| JWT inválido | 401 unauthorized, Token inválido | `api/src/http/middlewares/auth.ts:20` |
| Papel não autorizado no middleware | 403 forbidden, Sem permissão | `api/src/http/middlewares/auth.ts:28` |
| Rota desconhecida | 404 not_found, Rota não encontrada | `api/src/http/errors.ts:21` |
| MulterError | 422 validation_error, mensagem do erro | `api/src/http/errors.ts:29` |
| JSON inválido | 400 bad_request, JSON inválido | `api/src/http/errors.ts:32` |
| Erro inesperado | 500 internal_error, Erro interno | `api/src/http/errors.ts:36` |

Não congelar apenas códigos e status: mensagens explícitas e primeira issue da versão Zod no lockfile são parte do comportamento. Casos não documentados não autorizam mudanças.

## Frontend observado no código

- Rotas: `/login`, `/register`, `/tickets`, `/tickets/new`, `/tickets/:id`, `/stats`; demais redirecionam para tickets (`web/src/main.tsx:16`). Login navega para tickets; registro cadastra, autentica e navega (`pages/LoginPage.tsx:12`, `pages/RegisterPage.tsx:13`).
- Login mantém token e user em localStorage da origem; logout remove ambos (`web/src/api/auth.ts:16,32`). JSON client envia Bearer e limpa ambos em 401 quando havia token (`web/src/api/client.ts:17,27`).
- Há três acessos distintos à configuração da API: cliente JSON (`api/client.ts:1`), upload (`api/tickets.ts:79`) e download (`pages/TicketDetailPage.tsx:89`). Todos usam VITE_API_URL ou localhost:4000. A proposta de isolamento precisa tratar os três.
- Detalhe mostra Em triagem enquanto pending, Triagem falhou em failed e categoria/prioridade traduzidas nos demais casos (`pages/TicketDetailPage.tsx:19`, `utils/format.ts:21`). Enquanto pending, consulta a cada 3000ms (`TicketDetailPage.tsx:46`).
- Staff pode assumir chamado não resolvido; botão Resolver só aparece em in_progress para admin ou responsável; sugestão apenas staff (`TicketDetailPage.tsx:109,121,144`). Não alterar permissões visuais.
- Upload usa FormData/file e mensagem devolvida; download autorizado cria Blob URL e usa originalName, revogando a URL depois (`TicketDetailPage.tsx:76,88`). A blackbox HTTP não verifica esses fluxos de navegador.

## Caracterizações adicionais antes das unidades afetadas

Manter testes adicionais separados da suíte upstream, com SHA congelado e revisão independente. Primeiro executá-los sobre a referência; testes já verdes são caracterização, sem RED artificial.

1. W3-01: corpos completos, datas e mensagens; precedência papel/acesso/validação; JSON inválido, rota ausente, health com banco indisponível e 500 controlado; anexo com campos integrais, nome Unicode/aspas, ausência de arquivo e erro de download.
2. W2-01/W3-02: navegador com login, criação, triagem em até 15s, upload/download em ambas as origens; observar CORS e URL realmente requisitada; reabertura e visibilidade dos botões.
3. W2-01: mesma jornada em duas worktrees; ticket/anexo/worker de A não aparecem em B; down/restart de B preserva A.

Estes são casos planejados, não resultados executados. Blackbox oficial cobre parte desses contratos conforme [auditoria](legacy-audit.md).
