# Decisões propostas e bloqueios W0

## Contratos para aprovação

Preservar contratos detalhados em http-contract.md e riscos em legacy-audit.md. HTTP recebe serviços pela composição fora de http; serviços usam DTOs/erros de domínio independentes de transporte. Adaptador HTTP preserva mensagens, status, códigos, precedência e serialização, incluindo todos os campos atuais de anexo. Domain não importa infraestrutura. Worker separado consome serviços/config da própria cópia.

Config API concentra DATABASE_URL, JWT_SECRET, PORT, AI_MODE, OPENAI_API_KEY, UPLOAD_DIR, TRIAGE_INTERVAL_MS e origem pública do front. Web config concentra URL usada por JSON, upload e download; tipos locais preservam forma HTTP, sem imports API. Nenhuma feature, correção comportamental ou mudança de resposta implícita.

Proposta de ambiente: Compose com serviços DB/API/worker/web e identificador derivado do caminho canônico; banco e anexos exclusivos, portas atribuídas pelo Docker e descoberta persistida. Comparar em W2 container web com configuração runtime injetada versus Vite com ambiente gerado antes do start. Preferência: manter Vite e gerar configuração antes do start; endereço interno Docker nunca deve ser enviado ao navegador. Primeiro publicar/descobrir portas, depois iniciar processos com URLs/CORS corretos. Up concorrente da mesma cópia exige lock; retomada verifica ownership antes de reutilizar recursos. Down só recursos dessa cópia, dados preservados; não usar kill global. Contrato final de descoberta/lock deve ser congelado na spec W2 antes do RED, sem decisão improvisada pelos dois owners.

Seed proposta: transação e identificadores estáveis para fixtures; upsert usuários seed sem resetar dados comuns, criar chamados/replies seed somente se ausentes. Validar colisão e recuperação após falha parcial; não inferir idempotência só pelo sucesso do login.

## Ferramentas e alternativas

| Função | escolha proposta | evidência W0 / pendência |
|---|---|---|
| Tipos e unitários | TypeScript 5.9.3/Vitest 5.0.3 dos locks | executados com sucesso no original |
| Lint | ESLint 10.16.0 + typescript-eslint 8.74.0 | npm view: engines/peers compatíveis com Node 24.22.3 e TS 5.9.3; sensibilidade W1 |
| Fronteiras e ciclos | grafo dependency-cruiser 18.9.0; resolvedor TS/AST para env | npm view engines ^22/^24/>=26; habilitar tsPreCompilationDeps; validar aliases/types/reexports/dinâmicos em W1 |
| Mortos/deps | Knip 6.49.0 | engines ^20.19 ou >=22.12; configurar entradas main/worker/web/testes, incluir exports de entradas; provar tipos/arquivos novos em W1 |
| Orquestração | Node + Bash + Docker, hooks nativos Git | sem Python exigido pelo avaliador; sem nova CI/deploy |
| Test-first | gate Python instalado, Node test para aceite harness | CLI e caracterização executados; manifestos por unidade e revisão antes de qualquer RED |

Escolhas de versões são propostas consultadas em registro npm (metadata-*.log), ainda não adicionadas aos manifests. Alternativa ao dependency-cruiser: grafo único via Compiler API, maior código próprio/manutenção; fallback se sensibilidade falhar, sem reduzir regra. Alternativa ao Knip: análise própria, custo alto; não aceita ignorar código legítimo para obter GREEN. Sem congelar versões antes de validar fixtures W1.

Fontes primárias consultadas: [dependency-cruiser FAQ](https://github.com/sverweij/dependency-cruiser/blob/main/doc/faq.md) exige tsPreCompilationDeps para dependências anteriores à compilação; [Knip: entradas](https://knip.dev/explanations/entry-files) e [tratamento de issues](https://knip.dev/guides/handling-issues) orientam entradas e include-entry-exports; [typescript-eslint: versões](https://typescripteslint.com/users/dependency-versions/) documenta compatibilidade. Essas opções são requisitos de configuração a provar, não evidência de detecção já implementada.

## Ambiguidades, riscos e saída

- Aprovação da adoção não aprova esta baseline. W0 permanece aguardando aprovação técnica explícita em SHA documental; W1–W6 bloqueadas.
- Gates, hooks, up/down e isolamento são entregáveis posteriores. W0 não atesta seu funcionamento; kit oficial requer gates GREEN e só terá validade integral após W4.
- G12 delimita endereços locais/storage específicos do ambiente fora config (literais HTTP localhost/127.0.0.1 e /tmp/balcao/uploads); exemplos em fixtures externas, nunca exclusão ampla de src/testes. G13 impede repository -> services/http. G11 não conta como regra própria adicional. Precisar mutações positivas/negativas na spec W1 antes de implementar.
- Node LTS do avaliador pode variar; ferramentas propostas exigem pisos de versão. Documentar >=22.13 ou LTS 24 compatível ou executar ferramentas em container, sem requerer instalação extra. Não aceitar imagem Node flutuante sem registrar digest.
- G10 deve considerar tipos e worker independente; não tratar toda entrada/teste como export público ou excluir arquivos para esconder violações. Mutações em arquivos novos e exports de tipo são obrigatórias.
- Vulnerabilidades herdadas foram registradas; upgrades funcionais fora W0 e fora escopo sem análise de preservação. Não confundir auditoria com regra extra arbitrária.
- Front tem três pontos de URL e origem CORS fixa. Necessário navegador real em duas worktrees W2/W6; teste HTTP ou HTML do Vite não substitui essa prova.
- W0 preparou caracterização executável já verde. Ainda faltam testes de aceite específicos e revisão/freeze por unidade após aprovação; o manifesto REPLACE é apenas modelo, não prontidão integral TDD.
- Incidentes herdados (seed, documentação original) não contam como erros do agente. Três erros reais de operação desta sessão documentados separadamente; prevenção documental W0, sem refatoração funcional.

Rollback W0: reverter apenas commits documentais/de testes desta wave; aplicação não foi modificada. Runtime descartável tem limpeza seletiva e dados preservados no volume de W0.
