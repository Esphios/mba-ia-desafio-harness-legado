# Balcão

Central de chamados com API Express/Prisma, frontend React/Vite e worker separado de triagem. IA fake por padrão; nenhuma chave é necessária. O contrato HTTP permanece em [docs/specs/http-contract.md](docs/specs/http-contract.md).

## Como executar

Use Linux ou macOS, Docker Engine com Compose e Buildx, Git e Node LTS (a imagem usa Node 24.22.3). Execute na raiz da cópia. Não é necessário npm ci no host, .env manual ou processos em terminais separados.

```bash
bash scripts/up.sh
bash scripts/gates.sh
bash scripts/down.sh
```

O up prepara ou reutiliza a imagem compartilhada e exibe a URL da API e a URL do frontend, o nome do banco e o caminho da pasta de uploads. Use os endereços informados: as portas são descobertas por cópia. Para automação, `bash scripts/up.sh --json` retorna apiUrl, webUrl e identidades dos recursos. O navegador usa a API pública correspondente ao seu frontend.

Reexecutar up é idempotente; após alterar fontes, reexecute para reiniciar API, worker e frontend com o código atual. Down encerra somente os recursos da cópia e preserva banco e anexos. Consulte [runtime](docs/runtime.md) para caminhos, cache, ownership e retomada. Não remova volumes nem execute prune global para reiniciar o projeto.

Up instala automaticamente core.hooksPath para .githooks no Git da própria raiz canônica, incluindo worktrees e submódulos. O pre-commit executa todos os gates e bloqueia commits com violações; não filtra regras. Uma árvore sem Git continua utilizável e não configura um repositório pai. A instalação é silenciosa para preservar a saída JSON.

### Identidade Git para o hook

O Git exige autor e committer para criar um commit e falha com código 128 antes de executar o hook se nenhuma identidade estiver configurada. Para verificar o hook (um commit com erro de tipo e outro com variável sem uso, que devem ser bloqueados), configure a identidade só neste repositório ou apenas para o comando, sem tocar na configuração global:

```bash
git config --local user.name avaliador && git config --local user.email avaliador@exemplo.com
# ou, temporariamente, só para um comando:
GIT_AUTHOR_NAME=avaliador GIT_AUTHOR_EMAIL=avaliador@exemplo.com GIT_COMMITTER_NAME=avaliador GIT_COMMITTER_EMAIL=avaliador@exemplo.com git commit -m teste-do-hook
```

## Contas do seed

| Papel | Email | Senha |
| --- | --- | --- |
| Admin | admin@balcao.dev | Admin@123 |
| Agente | agente@balcao.dev | Agente@123 |
| Cliente | cliente@balcao.dev | Cliente@123 |

O seed cria identidades ausentes numa transação e preserva dados e alterações existentes.

## Gates

| Regras | Ferramenta e objetivo |
| --- | --- |
| G1 | TypeScript: tipos e compilação dos dois projetos |
| G2 | ESLint/typescript-eslint: sem any explícito ou símbolos sem uso; zero warnings |
| G3 | Vitest: unitários da API |
| G4–G8 | AST/Compiler API: fronteiras HTTP, serviços, ambiente, OpenAI e web/API |
| G9 | AST/Compiler API e Tarjan: ciclos no grafo de imports |
| G10 | Knip: arquivos, tipos, exports e dependências mortos |
| G11 | AST/Compiler API: comentários reais de supressão |
| G12 | AST/Compiler API: endereços/storage locais fora de config |
| G13 | AST/Compiler API: repositories não dependem de services/http |

G12 protege o isolamento entre cópias; G13 protege a direção das camadas. Em uma árvore descartável limpa, aplique cada exemplo, execute gates e reverta o patch antes de continuar. Confirme ID e arquivo no diagnóstico, além do exit não zero.

```bash
git apply harness/examples/G12.patch
bash scripts/gates.sh
git apply -R harness/examples/G12.patch
git apply harness/examples/G13.patch
bash scripts/gates.sh
git apply -R harness/examples/G13.patch
```

Detalhes e formatos de diagnósticos em [gates](docs/gates.md). A regressão de sensibilidade pode ser executada com `npm run test:harness` quando as dependências de engenharia estão disponíveis; não é pré-requisito manual para subir o projeto.

## Decisões

Cada caminho canônico identifica uma cópia isolada: banco, uploads, segredo e processos próprios. Worktrees usam portas loopback distintas e a mesma imagem de dependências; o frontend recebe a API pública da sua própria cópia. Down preserva os dados dessa identidade para retomada.

O legado tinha acoplamento HTTP/Prisma e ciclos de notificações/chamados. A extração de interfaces, composição na entrada, configuração centralizada e remoção de código morto preservaram status, corpos HTTP e os casos unitários originais. O worker continua separado e a integração fake permanece o padrão.

AGENTS é um índice curto de comandos, limites e fontes normativas. CLAUDE aponta para esse mesmo índice; os detalhes ficam em documentos próprios para evitar instruções duplicadas e divergentes.

As falhas reais, evidências e proteções adicionadas estão no [registro de incidentes](docs/incidents.md). Estado e waves estão em [plano](docs/specs/execution-plan.md); nenhuma aprovação ou PASS deve ser inferido só da atualização do estado.
