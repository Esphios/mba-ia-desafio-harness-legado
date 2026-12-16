# Contratos arquiteturais propostos (revisar em W0)
W0 revisou fontes e preservação de comportamento em [contrato HTTP](specs/http-contract.md), [auditoria](specs/legacy-audit.md) e [decisões](specs/w0-decisions.md). Estas propostas aguardam aprovação técnica; DTOs, composição, descoberta de URL e lock terão spec congelada antes do RED de seus consumidores.
HTTP -> services -> repositories -> Prisma. Domain contém tipos e erros independentes de transporte; HTTP traduz erros preservando exatamente status/código/corpo. Services recebem DTOs/usuário/arquivo independentes de Express e Multer. Config centraliza env; integrations contém cliente OpenAI; worker usa serviços e banco da própria cópia. Web tem tipos próprios e config de URL, sem imports da API.

Ambiente: Compose por identificador de worktree derivado de caminho canônico, portas publicadas pelo Docker, volume Postgres e diretório de anexos exclusivos, worker separado, IA fake. Contrato de descoberta de URL do frontend: definir após avaliar configuração Vite e CORS, sem porta fixa nem confundir endereço interno/externo. Up deve esperar DB, migrations, seed e readiness; reexecução não duplica seed nem worker; down seletivo preserva dados salvo comando explícito distinto. Não usar kill global, down -v como padrão ou recursos compartilhados.

Seed: avaliar identificadores estáveis e transação para usuários e chamados/replies de seed; não duplicar nem sobrescrever dados de usuários comuns. Confirmar compatibilidade com schema antes de decidir.

Riscos: imports type-only, resolução aliases, CORS, Vite env, lifecycle do worker, corrida na alocação de portas, migração/seed parcial, autenticação/anexos e falsos positivos de dead code. Registrar ADR apenas para escolhas materiais; contratos antes de liberar consumidores.
