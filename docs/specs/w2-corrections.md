# W2 — Correções de atualização, seleção de ferramentas e lock

Adendo RPI/SDD à spec W2 congelada, sem alterar seus critérios. Candidato rejeitado: `2e4d53911ad65aa938d6bee366809b1215ade2d5`. Evidência independente: `../balcao-w2-evidence-20261205/review-candidate-2e4d539/`. R1/R3 foram reproduzidos; R2 é achado estático e ainda não possui reprodução. A tentativa GREEN inicial permanece FAIL em cycle-01; seu bloqueio upstream foi resolvido somente por metadata Git, sem mudar fonte oficial.

## Problemas e contratos derivados

- W2-C01/R1: nomes `dist`/`coverage` dentro de fontes próprias não tornam essas fontes artefatos. Alterar módulo realmente importado em api/src/dist ou web/src/coverage deve alterar sourceHash e reexecutar processos com a fonte atual, mantendo imageId. Artefatos genuínos de build na raiz do projeto podem continuar excluídos; não percorrer dependências para fazer hash.
- W2-C02/R2: observar um dono morto não autoriza remover um lock que outro processo já assumiu. Dois reclaimers concorrentes devem serializar, sem roubar lock de PID vivo. Processo que aguarda precisa adquirir normalmente após o dono ativo liberar; timeout, sinal ou erro de Docker não comprovam essa regra.
- W2-C03/R3: escolher execução host exige todas as ferramentas do harness e dependências dos projetos da árvore alvo, inclusive typescript-eslint. `--root` não muda a origem do harness. Se o alvo não tiver bibliotecas, ou faltar ferramenta do harness, usar a imagem já preparada, sem instalar/rebuild. Fixture limpa deve produzir exit0 sem diagnósticos de infraestrutura, assim como execução direta na imagem; ambiente host completo continua utilizável.

## Testes focados e evidência

Um suplemento Node serializado, com manifesto próprio, preserva os cinco congelamentos W2 e todos os congelamentos W1. Nenhuma jornada completa/browser/blackbox é repetida durante a correção focada.

R1 reutiliza a cópia descartável, estado e imagem da aceitação anterior, indicados por `W2_RUNTIME_FIXTURE`. O suporte aplica os scripts atuais do harness nessa cópia e restaura seus bytes ao terminar. Os módulos de probe são importados de fato; API escreve marcador em seus logs e Vite serve o módulo web. Mutações independentes demonstram sensibilidade a API/dist e web/coverage. Alterar somente artefato api/dist não deve recriar API. Down seletivo preserva dados/anexos.

R3 usa a fixture limpa real W1, sem substituir analisadores. Remove somente symlinks criados pelo suporte; não apaga bibliotecas existentes. A matriz cobre alvo sem dependências, harness sem typescript-eslint e positivo completo. Bibliotecas são symlinks para instalações existentes, sem cópia/reinstalação. Wrapper e imagem preparada devem produzir os mesmos resultados funcionais.

R2 executa o CLI real em namespace descartável próprio, sem iniciar aplicação/banco. Um preload de engenharia usa as funções fs/process originais, acrescentando barreiras somente nos checkpoints do lock desse namespace. Um processo real é iniciado e termina; seu PID morto é confirmado antes de publicar o lock inicial. B observa ESRCH real e pausa antes de entregar o erro ao controller. A assume e publica seu PID vivo; B então retoma a decisão antiga. A publicação indevida por B enquanto A está vivo falha com `W2-C02`. Após a correção, duas observações reais de A ativo demonstram espera antes de A liberar. Ambos CLIs devem terminar normalmente; timeout/infraestrutura falham separadamente. As barreiras sempre são liberadas no cleanup e não alteram retornos/erros das operações originais.

## Implementação posterior e rollback

Ownership continua scripts/runtime.mjs e scripts/gates.sh, com documentação W2 pertinente. Não alterar HTTP/config/seed/negócio nem specs/testes anteriores. Depois de aprovação independente e RED funcional, corrigir exclusões por escopo, preflight das dependências do alvo e reclaim seguro. Nenhuma nova dependência, imagem por agente ou cópia de bibliotecas. Rollback reverte somente os commits corretivos e preserva dados/evidências.

Este commit isolado será BASE; testes/suporte/manifesto vêm em commit posterior para revisão antes do RED. O RED deve demonstrar W2-C02 por roubo real do lock, não por infraestrutura. GREEN/verify focados precedem candidato estável; a aceitação W2 completa, blackbox original e regressões exigidas permanecem obrigatórias antes de integrar.
