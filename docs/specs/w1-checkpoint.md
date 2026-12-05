# Checkpoint W1 — 05/12/2026

- Commit material aprovado: `113e1bdfc79d59f64e9ec81a6e002f6a8edf71c2`; integração: `b5a7c11446131484bbb1c79eab92d1bd2545cb91`.
- Aceites: G11 16/16 + GREEN/verify; fronteiras 12/12; kit oficial em fixture limpa 19/19; exemplos G12/G13; unitários 33/33. Revisão independente PASS no commit material, com probes extras e hashes verificados.
- Regressão pós-merge no SHA integrado: comando canônico das três suítes 84/84, 0 falhas/skips (452,96s); unitários originais 33/33; aplicação, blackbox e kit sem diferenças para a referência. Nenhuma alteração nos dez arquivos congelados.
- O gate da aplicação continua RED por 57 violações herdadas, sem G1/G3 ou falha de infraestrutura. W1 entrega detecção/sensibilidade, não a conformidade final W4. Kit na fixture não substitui kit final na aplicação.
- Bloqueios W1: nenhum de aceite. Limpeza de backups antigos foi recusada pela revisão automática; eles permanecem contabilizados. Não houve push.
- Armazenamento: árvores Windows do projeto 545.727.433 bytes, crescimento 7.783.991; filesystem Linux cresceu 1.591.214.080 bytes desde a medição inicial. VHD Ubuntu observado 6.517.948.416 bytes (+179.306.496 desde a primeira observação física, feita após restauração); tamanho físico anterior não foi medido, portanto não inventar delta. Docker: zero imagens/containers/volumes/cache. Variações globais de espaço livre acima de 2GiB foram investigadas separadamente; não são atribuídas automaticamente ao projeto. Nenhum disco virtual foi compactado/resetado/desregistrado.
- Recursos recuperados: fixtures de teste removidas automaticamente após cada caso; pacotes de revisão usam arquivos imutáveis com hardlinks e caches privados, sem duplicar seus dados. Não foi removido banco persistente, trabalho ativo ou evidência necessária.
- Próxima tarefa: W2-01 RPI/SDD e testes revisados/congelados para up/down, seed e isolamento; somente depois RED/implementação. W2–W6 seguem autorizadas pelo usuário, respeitando dependências e checkpoints.

Evidências brutas: diretório irmão balcao-w1-evidence-20261130; [índice e hashes](w1-evidence-index.json), [decisões da implementação](w1-implementation.md), [orçamento](../storage-budget.md). A aprovação da baseline e as caracterizações W0 não foram repetidas.
