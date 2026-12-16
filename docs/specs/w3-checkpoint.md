# Checkpoint W3 — 06/12/2026

- Material aprovado: `9058dd916c67d10ec6cb7cdc4dd0bba89f03a84c`; integração: `df50cad4c165b352e76700d3decb79cd092aba14`.
- SDD `71cf3aa`, testes `dda69e6`, Golden real de `30cd136` e 35 artefatos congelados preservados. RED arquitetural genuíno e GREEN/verify 5/5 em cycle-01; ledger mantém os 33 casos originais.
- Aceite do candidato: arquitetura/IA 5/5, HTTP Golden 1/1, frontend real em duas origens 1/1, API 33/33, blackbox upstream e515681 51/51 em cada API isolada. Sem reinstalação ou reconstrução de imagem.
- Revisão independente **PASS**, sem findings impeditivos: análise estática, auditoria dos resultados por SHA e 19 requests próprios cobrindo precedências, autorização, reabertura, DTOs contra SQL, bytes/headers/CORS e privacidade dos anexos. Relatório: review-candidate-9058dd9/9058dd9-final-review.txt.
- Regressão **pós-merge**, no SHA integrado: arquitetura/IA 5/5, HTTP Golden 1/1, frontend em duas origens 1/1, API 33/33 e blackbox oficial 51/51 por API; zero skips e exit0. Comando reproduzível: postmerge-02.sh, usando postmerge-upstream.mjs. Evidência: postmerge-execution.log e postmerge/. Os resultados da branch não substituíram os do merge.
- Cleanup: fontes restauradas, checkout limpo, recursos temporários próprios encerrados; bancos, uploads, imagens e cache preservados. Suítes W1/W2 já aprovadas não foram repetidas: scripts de gates/runtime, seed, manifests/locks e infraestrutura não mudaram em W3.
- O I/O Windows/WSL apresentou esperas transitórias em 9p; recuperou sem reset, compactação, reinstalação ou exclusão. Não foi classificado como defeito do candidato. Falha de parser externo de auditoria por ANSI foi corrigida somente no coletor, preservando logs e sem repetir testes.
- Armazenamento adicional conservador: **5.448 GiB** (5.849.763.761 bytes), abaixo de 10 GiB; aumento de 829.313.279 bytes sobre W2, abaixo de 2 GiB. Filesystem Linux: 9.387.851.776 bytes; bound Windows deliberadamente superestimado: 595.270.979 bytes. VHD observado: 10.681.843.712 bytes, sem somá-lo novamente ao conteúdo Linux. Medições: storage-W3-boundary.json e storage-windows-W3.json.
- Bloqueios W3: nenhum. G9/G10 permanecem visíveis e atribuídos a W4. Recursos cuja exclusão foi anteriormente recusada permanecem preservados; nenhuma tentativa de contorno. Não houve push.
- Próxima tarefa: W4, mesmo implementador e worktree, branch wave/w4-cleanup; spec/testes revisados, congelamento e RED antes da limpeza mecânica. Preservar comportamento, entradas fixas, 35 artefatos e blackbox oficial.

Evidências externas: `../balcao-w3-evidence-20261206`; índice de integridade em [w3-evidence-index.json](w3-evidence-index.json). W0–W2 não foram reiniciadas. O fluxo integral do avaliador permanece obrigatório em W6.
