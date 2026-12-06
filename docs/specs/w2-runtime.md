# W2 — Ambiente por worktree e ferramentas disponíveis após up

Base autorizada: `82010701ad5245607cbfc4e5ab44aa09c306fd14`; W1 integrada e regressão canônica 84/84 comprovada. Este RPI/SDD concretiza A01–A06/C01–C03 da baseline aprovada. Nenhum RED/código antes de revisar e congelar os testes deste ciclo. Não repetir caracterização W0 nem alterar seus critérios.

## Ownership e limites

Implementador persistente na worktree existente balcao-w1-native, branch wave/w2-runtime; coordenador mantém estado/merge e reviewer checkout próprio. W1 permanece preservada em sua ref. W2 possui Dockerfile/dockerignore/Compose, scripts de ambiente/fallback de gates, seed, api/src/config, web/src/config e vite.config. Exceção HTTP única: importar getter de origem e substituir a origem literal do cors em api/src/http/app.ts. Nenhum outro HTTP/services/repositories/domain/consumidor frontend, blackbox, kit, hook final, feature/CI/deploy é modificado.

## Interface pública do harness

- `bash scripts/up.sh` sobe DB, API, worker separado e front, migra e carrega seed, espera readiness e informa URLs públicas, banco e pasta de anexos. `--json` retorna somente um objeto JSON em stdout; logs vão para stderr. Sem npm ci manual, .env manual, chave de IA ou outro comando.
- `bash scripts/down.sh` encerra somente os recursos iniciados por up dessa cópia. `--json` informa instanceId e dataPreserved=true. Não remove bancos, uploads nem outra cópia; down repetido é seguro.
- JSON de up: `instanceId`, `apiUrl`, `webUrl`, `imageId`, `imageKey`, `sourceHash`, `stateDirectory`, `uploadsDirectory`; `api`, `web`, `worker` contêm `containerId`; `database` contém `name`, `containerId`, `volumeName`, `hostPort`. Nenhum segredo no objeto/log.
- API/front/DB publicam portas atribuídas pelo Docker somente em loopback; cada URL usa localhost com porta descoberta. Banco tem nome exclusivo por instância. IDs/paths se mantêm na reexecução sem mudança de fonte. Após mudança real de fonte, URLs atualizadas são novamente informadas.

Identidade vem do caminho canônico da cópia, não do nome da branch. Estado persistente externo ao Git, com permissões privadas, contém segredo JWT aleatório exclusivo, identificação dos recursos e configuração. Cada recurso administrado carrega labels `io.balcao.instance`, `io.balcao.root` e `io.balcao.role`. Antes de operações destrutivas, conferir identidade real/labels; nunca kill global, prune global, down -v ou operar recurso alheio por nome parecido.

## Imagem, cache e visibilidade de fontes

Uma imagem imutável compartilhada por cópias com inputs iguais, referenciada por ID e imageKey. Bases Node 24.22.3/Debian e Postgres 16 versionadas; resolver e registrar digests antes do primeiro build, sem inventar identificação. ImageKey considera Dockerfile/receita, manifests/locks e schema Prisma necessários ao cliente gerado; não inclui mudanças ordinárias de fonte. SourceHash cobre todas fontes próprias/configs/assets relevantes e dirige reinício de API/worker/front na reexecução. Não criar imagem por worktree/agente.

Contexto de build é staging restrito aos inputs declarados: sem node_modules, .git, evidências, anexos, .env ou estado privado. Bibliotecas residem na imagem; caches graváveis pertencem a cada container. Builder/cache têm nome/ownership e evidência próprios para limpeza seletiva; sem consumir ou apagar cache de terceiros. Não instalar/duplicar ferramentas host já disponíveis.

Fontes/configs/assets atuais são bind mounts read-only por entradas próprias, preservando as dependências da imagem. Não montar a árvore inteira por cima de node_modules, nem manter lista estática que esconda arquivos novos. API/web incluem todos seus arquivos próprios fora dependências/build/segredos, inclusive configs fora src e assets. Fonte nova após up exige reinício/recriação controlada com imageKey intacto, sem rebuild por fonte bindada.

Clone limpo após up também consegue rodar `bash scripts/gates.sh`. Se faltarem bibliotecas host, launcher usa a imagem preparada guardada no estado do checkout do harness, com as mesmas regras/código e mounts da árvore alvo. `--root` continua alterando apenas alvo. Nunca chamar build/npm ci a partir do fallback, nem recalcular a imagem porque o kit alterou package.json sem lock: o manifesto mutado é dado de análise, não instrução de instalação. Docker executa ferramentas reais e deve ver arquivos novos de qualquer família G1–G13.

Layout do job preparado: `/workspace` é a árvore alvo, com dependências disponíveis em `/workspace/api/node_modules`, `/workspace/web/node_modules` e `/workspace/blackbox/node_modules`; `/harness` fornece o código atual e ferramentas do harness. Isso permite job de verificação sem libs host e sem esconder imports/configs. Não guardar fonte como única cópia dentro da imagem.

## Startup, concorrência e recuperação

1. Adquirir lock exclusivo por cópia e lock de preparação da imagem compartilhada. Up concorrente aguarda/inspeciona o mesmo resultado; não cria worker/seed extras. Locks têm ownership e tratamento de processo morto/timeout, sem roubar lock ativo.
2. Preparar/reutilizar imagem; iniciar DB persistente; aguardar DB pronto. Criar API/front/worker em estágio de espera, com geração de configuração única. Portas publicadas são descobertas antes dos processos de negócio.
3. Aplicar migrations e seed transacional; gerar configuração privada por papel e publicá-la atomicamente para a geração esperada. API recebe URL DB e WEB_ORIGIN, worker seu DB/fake, Vite VITE_API_URL pública. Nenhuma URL Docker interna chega ao browser.
4. Liberar os processos, aguardar health API/db, HTTP do front e worker vivo. Falha intermediária é explícita; up seguinte recupera recursos próprios preservando dados. Re-up com fonte atualizada testa código atual, não processo antigo.
5. Down verifica ownership e remove containers/rede próprios; mantém DB/volume/uploads/segredos necessários ao restart. Retomada após processo API parado manualmente deve restabelecer a cópia, sem afetar a outra.

## Seed e contrato de configuração congelado para W3

Seed usa uma transação e identificadores estáveis para seus três tickets/três replies. Usuários são localizados por email, criando as três contas originais somente se ausentes; não resetar senha/nome/role/dados existentes na reexecução. Fixtures existentes não têm status/triagem/conversa sobrescritos. Novos dados comuns permanecem. Colisão inconsistente deve falhar atomicamente em vez de adotar ou apagar dado alheio. Nenhuma mudança de schema/rota/resposta para resolver seed.

`api/src/config/env.ts` preserva compatibilidade `env.DATABASE_URL`/NODE_ENV e exporta `getCorsOrigin(): string`, lendo WEB_ORIGIN e preservando fallback original localhost:5173. Importar esse módulo/getter sem DATABASE_URL não deve validar banco: validar URL somente quando seu consumidor de banco a solicitar. app.ts altera exclusivamente o argumento origin para esse getter. W3 recebe essa interface/ownership após W2; centralização dos demais consumidores permanece W3.

Vite mantém porta interna 5173 com host de container, cache privado e VITE_API_URL pública fornecida antes de iniciar; os três consumidores atuais de JSON/upload/download continuam funcionando. api/src/main.ts e jobs/triage-worker.ts permanecem entradas; processos distintos, fake por padrão sem chave.

## Aceites prévios reais

| ID | Prova |
|---|---|
| W2-A01 | Clone limpo sem node_modules/.env; um up deixa API/worker/front ativos e seed/migrations; JSON completo e health/login. |
| W2-A02 | Re-up mantém contas/IDs/contagens, ticket comum e conversa/status alterados pelo usuário; up simultâneo não duplica worker/seed. |
| W2-A03 | Duas worktrees simultâneas compartilham imageId/imageKey, mas diferem portas, DB/volume/uploads, workers e instanceId; labels reais corretos. |
| W2-A04 | Browser real nas duas: login, criação, triagem até15s; A usa caso Fatura em dobro, urgente/descrição normativa, upload/download txt e só sua API. B não vê ticket/anexo A e tria seu próprio. |
| W2-A05 | Down B preserva health A e os dados B; restart B recupera ticket/anexo; down repetido seguro; recuperação após parar API própria. |
| W2-A06 | Blackbox upstream e515681 intacta passa nos dois endpoints públicos, fake e sem chave; não usar cópia alterada do fork. |
| W2-H01 | Sem libs host, gates após up executam a imagem preparada; mutação nova G1/G2/G5/G10 aparece por ID/arquivo/dependência, inclusive package.json sem lock e config fora src para G8. Não altera imageId nem prepara imagem nova. |
| W2-H02 | Mudar fonte bindada e re-up inicia processo com código atual e imageId intacto; preservar dados. |
| W2-CFG | Getter CORS importável/funcional sem DATABASE_URL; CORS real permite origem própria e browser usa URL pública correta nos três caminhos. |

Automação Node usa Docker real e checkout/worktrees descartáveis de fonte, sem copiar bibliotecas. Browser driver reutiliza Playwright/browser existentes por configuração externa de engenharia; ausência de browser/engine é BLOCKED de infraestrutura, nunca skip/PASS. Suíte blackbox é lida de checkout upstream fixado ou fonte upstream conferida, com seus locks; dependências podem ser preparadas na única imagem, sem instalação host extra. Não adicionar mocks de Docker, HTTP, worker ou navegador para substituir essas provas.

## Evidências, armazenamento e sequência

Reutilizar inventário storage-before-provision.log do coordenador: Docker vazio; filesystem Linux5203550208, tools/deps826281984, npm527159296 e VHD6551502848 bytes. Medir Docker system df -v e filesystem nas fronteiras de bases/build/duas cópias/teardown; incluir VHD físico quando observado no host. Meta <=10GiB adicionais persistentes, investigar delta >2GiB antes de prosseguir. Sem compact/reset/unregister, prune global ou remoção de DB persistente. Reportar tamanho físico anterior desconhecido como desconhecido. Testes removem somente recursos descartáveis próprios; down não apaga dados.

Commit desta spec isolado é BASE. Testes/suporte/manifesto vêm depois, são revisados/congelados antes do RED. Assert inicial W2-A01 pelo up exigido ausente produz RED funcional sem criar recursos. Depois implementação mínima, GREEN real, review independente e regressão pós-merge. Logs novos exclusivamente em ../balcao-w2-evidence-20261205. Rollback reverte só commits W2; mantém dados e evidências. Nenhum PASS por atualização de estado, nenhum push.
