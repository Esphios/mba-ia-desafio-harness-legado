# Auditoria estática do legado — W0

Estado: proposta técnica pendente de aprovação. Referência analisada: `e515681c6173ac8e22b46f5ca3cadf052adc2c71`. Auditoria em 30/11/2026, sem alteração funcional. Resultados de instalação, runtime e comandos de teste pertencem ao registro do coordenador; este documento não declara PASS de execução.

## Instalação metodológica observável

Na leitura inicial, `git diff e515681 -- api web blackbox kit-gates README.md ENUNCIADO.md` estava vazio. Código, testes originais, kit e enunciado mantinham conteúdo da referência. `.codex/config.toml` fixa max_threads=3 e max_depth=1; existem papéis implementer/reviewer/critical/routine e 13 skills locais. CLAUDE.md aponta para AGENTS.md. Isso confirma a presença dos artefatos, sem atestar que as práticas foram executadas.

O template `docs/codex-optimization/templates/test-first.example.json` contém REPLACE e AC-REPLACE: sozinho não prova scaffolding executável. O coordenador prepara e valida o scaffolding W0 separadamente. Nenhum ciclo RED é autorizado pela aprovação da adoção metodológica. Aprovação técnica da baseline, testes congelados/revisados e evidência do motivo correto precedem implementação.

## Violações e candidatos observados

| Regra | Evidência estática | Limite da conclusão |
|---|---|---|
| G1 tipos | API/web têm strict; API inclui src/prisma/test, web inclui src | Resultado depende de tsc executado; não inferir PASS/FAIL por leitura |
| G2 lint | any em `api/src/http/errors.ts:14,25`, `http/middlewares/auth.ts:17,18,27`, `http/routes/stats.ts:16,21,26`, interfaces/fakes de repositories/services; não há lint original | Violações de any confirmadas; inventário completo depende da ferramenta |
| G3 unitários | `api/vitest.config.mts` coleta src/**/*.test.ts; quatro arquivos auth-service/ticket-service/attachment-service/ai-client | Fakes não validam HTTP/Prisma/worker; execução registrada separadamente |
| G4 HTTP → Prisma/repository | `http/routes/health.ts:2`, `stats.ts:2`, `auth.ts:5`, `tickets.ts:7`, `attachments.ts:6` | Health/stats importam módulo repository/prisma e o usam diretamente |
| G5 env fora config | API: `main.ts:3`, `http/middlewares/auth.ts:4`, `services/attachment-service.ts:10`, `integrations/ai-client.ts:51,76,83`, `jobs/triage-worker.ts:5,8`, `http/routes/tickets.ts:118,119`; web: `api/client.ts:1`, `api/tickets.ts:79`, `pages/TicketDetailPage.tsx:89` | Config atual só valida DATABASE_URL/NODE_ENV; centralizar todos os consumidores |
| G6 services → transporte | `services/attachment-service.ts:4` importa type Request Express; `:5` importa http/errors; `ticket-service.ts:2` idem | Também testes em services: `ticket-service.test.ts:3` e import dinâmico em `attachment-service.test.ts:9`; não excluí-los |
| G7 OpenAI | `http/routes/tickets.ts:3` | Extração deve manter modo fake/texto e real compilando |
| G8 web → API | `web/src/api/tickets.ts:2`, `pages/TicketDetailPage.tsx:17` | Ambos são type-only; cópia dos tipos públicos web deve ser independente |
| G9 ciclos | `services/ticket-service.ts:6` importa notification-service, que importa ticket-service em `:1` | Ciclo confirmado; grafo completo ainda depende do analisador |
| G10 sem uso | Candidatos sem referência encontrada: `api/src/utils/legacy-sla.ts`, export calculateSlaDeadline em `services/ticket-service.ts:29`, formatCurrency em `web/src/utils/format.ts:5`, lodash em `api/package.json:22` | Validar entradas/exports/dependências com ferramenta antes de remover; não é atestado completo G10 |

Pastas de testes dentro de src também pertencem às invariantes. Não esconder violações usando exclusões ou comentários de supressão. Prisma generated/node_modules não são código src próprio; configurar essa distinção sem omitir arquivos próprios.

## Contrato e cobertura existente

O inventário de endpoints, payloads, precedência, mensagens, anexos e frontend está em [http-contract.md](http-contract.md). A suíte upstream é o contrato externo; não será editada para acomodar implementação.

| Família upstream | O que já verifica | Lacunas relevantes para testes prévios |
|---|---|---|
| auth.test.ts | cadastro sem hash; email duplicado; senha curta; seed; login inválido; me e token inválido | mensagens completas, normalização/trim, usuário removido com token válido |
| tickets.test.ts | criação/validações; permissões; segregação cliente; status; paginação 20; detalhe vazio; inexistente | chaves exatas em todas respostas, páginas malformadas, status inválido, detalhes com anexos integrais, fronteiras trim |
| lifecycle.test.ts | assumir/resolver; reatribuir em andamento; erro 403 antes 409; reabertura por cliente mantendo assignee; reply staff não reabre | mensagens completas e combinações de papel/acesso/corpo inválido; regressão de serialização author |
| attachments.test.ts | bytes txt/png; admin download; 5MiB e limite+1; GIF negado; intruso 404; token/inexistente | arquivo ausente, Unicode/aspas no nome, storedName/uploaderId na forma completa, arquivo físico ausente, demais MIME aceitos, MulterError |
| triage.test.ts | quatro classificações fake e falha [falha-ia], polling até 15s | processo/DB exclusivos por cópia, backlog, polling real do navegador |
| suggest.test.ts | fake exato para staff; customer 403; inexistente 404; sem token 401 | precedência completa e real apenas compilando, sem chave/rede |
| stats.test.ts | papéis; chaves e totais; efeito criar/triar/resolver | transporte 500 e preservação de todos os campos/mensagens |
| health.test.ts | 200 com banco | 503 sem banco; JSON inválido e rota desconhecida ficam fora dessas famílias |

Unitários originais usam fake de repositórios; attachments verifica recusa sem arquivo/tamanho/MIME/acesso, mas não escreve/baixa um arquivo em caso feliz. Não interpretar cobertura de linha ou unitários verdes como prova de isolamento, autenticação HTTP ou integração real. Integração original em api/test/integration permanece preservada e fora do gate obrigatório do enunciado.

## Riscos e decisões propostas

1. Composição das dependências: HTTP hoje instancia repositories. Introduzir composição fora http, injetar serviços e mover erro/DTO para domain, preservando tradução HTTP. Testar precedência e respostas completas antes de extrair. Não transformar DTO de upload em Request/Multer.
2. Configuração: definir contrato de DATABASE_URL, JWT_SECRET, PORT, AI_MODE, OPENAI_API_KEY, UPLOAD_DIR, TRIAGE_INTERVAL_MS e origem pública do front. Web deve centralizar JSON/upload/download. Separar URL do browser de DNS interno Docker e definir descoberta/readiness persistidas antes de consumidores.
3. Isolamento: Compose atual publica 5432 e pgdata do projeto; API 4000, Vite 5173 strictPort, CORS origem fixa e anexos /tmp/balcao/uploads. Identificador por caminho canônico, portas do engine, volumes/pasta exclusivos e down seletivo são propostas, a verificar com duas worktrees. Não matar processos alheios.
4. Seed: `api/prisma/seed.ts:7` usa creates sequenciais sem transação. Contém três usuários, três tickets e três replies. Repetição/falha parcial é risco real pela estrutura; prova runtime é separada. Propor IDs de fixtures estáveis e upsert transacional preservando contas e dados de usuário; não resetar o banco nem duplicar fixtures.
5. Worker: `jobs/triage-worker.ts:8` usa 2000ms padrão; até dez pending por lote, ordem createdAt asc, failed sem category/priority no caso fake. Manter processo separado e banco da cópia, sem introduzir concorrência no mesmo banco.
6. Dead code: entradas API/worker/Vite/testes e configurações precisam ser explícitas; exports de tipo contam. Ferramenta mal configurada pode esconder arquivo sem uso ou acusar entrada legítima. Corrigir por configuração semanticamente correta, sem ignorar src.
7. Incidentes: problemas herdados não são erros de agente. Registrar apenas eventos reais com evidência causal, proteção testada e commit existente. Não criar incidentes para cumprir quantidade.

## Ferramentas propostas e verificação necessária

TSC/Vitest continuam nos lockfiles originais. ESLint/typescript-eslint deve verificar any e import/variável sem uso, sem warnings. AST/resolução TypeScript deve cobrir G4–G8 incluindo type-only, aliases, reexports e formas dinâmicas pertinentes. Grafo dependency-cruiser ou equivalente para G9; Knip ou equivalente para G10. A seleção/pin de versões requer conferir engines, peer dependencies e sensibilidade; nomes de ferramentas não são evidência de cobertura. Não instalar tooling de W1 em W0.

G11 proíbe supressões e automatiza restrição existente, não conta como regra própria. G12 proposta: endereços locais/paths de armazenamento fixos fora config, com escopo AST e exceções justificadas sem enfraquecer isolamento. G13 proposta: repositories não importam services/http, incluindo tipos. Cada própria precisa motivação e fixture versionada fora src. Não afirmar violação G13 herdada sem evidência.

Kit oficial exige Git limpo e gates passando antes das mutações (`kit-gates/README.md`). W1 pode caracterizar legado RED e demonstrar sensibilidade em fixtures isoladas. Validação integral do kit deve ser repetida com baseline GREEN após W4; não desativar regras para fazê-lo passar. Python do gate test-first é auxiliar de engenharia; o ambiente do avaliador não o exige fora container.

## Testes prévios e ownership por unidade

| Unidade | Aceites/negativos antes da implementação | Ownership proposto e dependências |
|---|---|---|
| W1-01 | coleta de todas as falhas mesmo com erro de infraestrutura; exit não zero; ID+arquivo por linha; dependência com nome | Implementador harness: scripts/config/fixtures; depende de aprovação W0 e teste revisado/congelado |
| W1-02 | mutações de G1–G13 com nomes alternativos, type-only/dinâmicos e arquivo novo; ciclos API/web; dead export de tipo/dependência | Mesmo implementador persistente harness; kit completo só quando aplicável |
| W2-01 | clone limpo; up duas vezes; seed/login/contagens; duas cópias e navegador; triagem ≤15s; anexo exclusivo; down/restart seletivo; falha parcial | Implementador infra: compose/scripts/seed/config; depende W1 e contrato de config/composição |
| W3-01 | blackbox oficial intacta + caracterização HTTP deste inventário; erros/mensagens/ordem; storage e author completos | Implementador API: domain/http/services/repositories/composição; não compartilhar worktree com infra |
| W3-02 | mesmas respostas após tipagem/config; JSON/upload/download na API correta; CORS; fake sem chave; real compila | API integra após W3-01 e W2; alterações web/config compartilhadas serializadas |
| W4-01 | ciclo removido com notificação preservada; G10 entradas legítimas e negativos; todos gates e blackbox | Mesmo implementador da refatoração; lockfiles/deps sob ownership único |
| W5-01 | commits inválidos do fluxo oficial bloqueados; configuração do hook; docs reais ≤60 linhas; fixtures próprias sensíveis; hashes de incidentes | Harness/docs após W4; sem ativar hook incompleto |
| W6-01 | fluxo oficial inteiro em clone limpo + duas worktrees, kit, hooks e regressão sobre SHA integrado | Reviewer independente somente leitura; coordenador integra e valida ancestralidade/regressão |

Cada unidade registra base SHA, branch/worktree, arquivos autorizados, dependências e rollback. Rollback proposto: reverter apenas commits da unidade após identificar dependentes; nunca resetar dados ou worktrees alheios. Máximo coordenador + implementador + reviewer; sem delegação recursiva. W2/W3 em paralelo somente se contratos congelados e arquivos disjuntos. Testes de caracterização verdes não requerem RED inventado; RED de implementação só após aprovação técnica e congelamento independente.
