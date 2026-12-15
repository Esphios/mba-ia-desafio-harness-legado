# Gates do harness

Execute na raiz depois de preparar o ambiente com up. Gates usa as bibliotecas host quando completas ou a imagem já preparada, com a mesma semântica e fontes atuais; não instala nem reconstrói imagens.

```bash
bash scripts/up.sh
bash scripts/gates.sh
```

Up instala automaticamente o hook versionado em .githooks/pre-commit para o Git da raiz canônica. Cada commit executa todos os gates; diagnósticos incluem ID, arquivo/dependência e mensagem real. Qualquer violação ou falha de infraestrutura impede o commit. O hook não usa perfis reduzidos, filtros ou bypass de ambiente. Em worktrees, o caminho relativo .githooks resolve na cópia em que Git executa o hook. Árvores sem Git e diretórios internos de um Git pai não alteram a configuração desse pai.

Para desenvolvimento do próprio harness com bibliotecas host já preparadas, `npm run test:harness` executa a regressão de sensibilidade. A instalação manual dessas bibliotecas é opcional de engenharia, não requisito de subida.

`test:harness` executa em série as três suítes explícitas: aceite original, correções de fronteiras/ambiente e contexto lexical de G11. Assim os suplementos permanecem regressão obrigatória com menor concorrência de ferramentas. A caracterização HTTP W0 tem [comando próprio](../harness/acceptance/README.md) e exige API_URL apontando para a API ativa.

G1 TypeScript; G2 ESLint/typescript-eslint, zero warnings; G3 Vitest; G4–G9 análise AST/resolução Compiler API e ciclos Tarjan; G10 Knip, incluindo tipos/exports das entradas; G11 comentários de supressão; G12 endereços/storage locais fora config; G13 repository não depende de services/http. Regras G1–G10 preservam IDs e critérios do ENUNCIADO.md. G11 não conta entre as duas regras próprias.

Uma linha final por violação no formato G4 seguido do caminho do arquivo; dependência inclui nome, por exemplo G10 api/package.json lodash. Tudo é executado mesmo após falha. `--root <caminho absoluto>` usa a mesma semântica para uma árvore API/web descartável; não é modo reduzido. Não são aceitos parâmetros que desliguem regras.

Exemplos próprios versionados (usar checkout descartável, com imagem preparada ou bibliotecas host completas e árvore limpa):

```bash
git apply harness/examples/G12.patch
bash scripts/gates.sh
# Confirmar G12 api/src/services/harness-fixed-address-example.ts na lista final.
git apply -R harness/examples/G12.patch
git apply harness/examples/G13.patch
bash scripts/gates.sh
# Confirmar G13 api/src/repositories/harness-layer-example-storage.ts na lista final.
git apply -R harness/examples/G13.patch
```

O exemplo G12 protege isolamento contra URL local fixa; G13 protege direção de camadas durante extração de lógica HTTP. Exemplos podem também disparar G10 por arquivos órfãos; verificar ID e arquivo esperados, não apenas exit não zero. Nunca aplicar exemplos sobre arquivos de mesmo nome já existentes ou manter a mutação no candidato.

## Histórico da proposta W0
W0 verificou engines/peers via registro npm e documentação primária; propostas originais em [decisões](specs/w0-decisions.md). W1 concretizou essas decisões sem reduzir critérios. O kit integral na aplicação depende da limpeza W4; uma fixture limpa prova sensibilidade do harness, não a conformidade final do legado.
