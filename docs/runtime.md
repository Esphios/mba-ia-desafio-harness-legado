# Ambiente local por cópia

Pré-requisitos: Linux/macOS, Docker Engine com Buildx, Git e Node LTS. Não é necessário instalar dependências npm no host, criar `.env` ou fornecer chave de IA.

```sh
bash scripts/up.sh
bash scripts/up.sh --json
bash scripts/gates.sh
bash scripts/down.sh
```

O primeiro up prepara uma imagem compartilhada com dependências dos locks. As bases Node 24.22.3/Debian e Postgres 16.11 são resolvidas a digests antes do build. O staging contém somente Dockerfile, manifests, locks e schema Prisma. Os digests, o log do build e medições Docker/filesystem ficam em `$XDG_DATA_HOME/balcao/runtime-v1` (padrão `~/.local/share/balcao/runtime-v1`). Nenhum arquivo de estado é criado no Git.

Cada caminho canônico tem banco, volume, uploads, segredo JWT, rede e processos próprios. As portas públicas são descobertas em loopback antes de iniciar API, worker e Vite. A saída JSON contém URLs, IDs e caminhos, sem credenciais. Reexecutar up sem mudanças preserva URLs e containers. Alterar fontes e reexecutar up recria os processos com a fonte atual, preservando imagem, banco e uploads.

O seed transacional cria somente identidades ausentes. Não redefine nomes, senhas, conversas ou estados existentes. Colisões de identidade incompatíveis falham sem aplicar parcialmente o seed. O modo de IA é fake por padrão.

Down verifica labels de ownership e remove somente containers e redes dessa cópia. Banco e anexos continuam no volume/pasta informados. Down repetido é seguro. Não use `down -v`, prune global ou remoção manual de volumes como procedimento de retomada.

Sem bibliotecas host, gates usa a imagem registrada pelo up dessa cópia. O comando não instala nem reconstrói imagens; arquivos/configs novos e manifests alterados continuam visíveis para as mesmas regras. `--root <diretório>` muda somente a árvore analisada. A imagem deve continuar disponível após down.

O builder exclusivo chama-se `balcao-runtime-v1`; seu cache reside no volume `buildx_buildkit_balcao-runtime-v10_state`. Identificação e medições ficam no estado compartilhado. Qualquer manutenção deve ser seletiva a esses recursos e ocorrer fora de builds ativos; bancos persistentes não fazem parte do cache. As imagens são compartilhadas por inputs e não pertencem a um agente/worktree individual.

Os locks usam claims únicos por processo, com publicação atômica de choosing/ticket e ordenação por ticket/token. A pasta compartilhada permanece; nenhum reclaimer a renomeia. Um PID morto permite remover somente seu arquivo de claim único. A metadata owner.json é atualizada sob exclusão e removida antes de liberar o claim próprio. Isso evita que uma observação antiga de PID morto remova o lock assumido por outro processo vivo.

O hash exclui dependências/artefatos na raiz de cada projeto; nomes como src/dist ou src/coverage continuam sendo fonte própria. A seleção host dos gates valida ferramentas reais do harness e dependências da árvore alvo. Os locks npm descrevem as bibliotecas instaladas: acrescentar uma dependência somente ao package.json continua sendo dado analisado, sem instalar ou construir imagem durante gates.

Configuração congelada para W3: `getCorsOrigin(): string` em `api/src/config/env.ts`, `WEB_ORIGIN` com fallback `http://localhost:5173`. Importar esse getter não exige DATABASE_URL. A validação de banco ocorre somente quando `env.DATABASE_URL` é consultado. Nesta wave, app.ts altera apenas a configuração de CORS; os consumidores restantes serão tratados em W3.
