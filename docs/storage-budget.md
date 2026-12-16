# Orçamento operacional de armazenamento

## Fronteira W4 — 13/12/2026

W4 integrada e regressionada em 3d15d2e. Imagem atual compartilhada d071c12e (recipe ef819ae2), bases anteriores e builder/cache reutilizados. Uma imagem nova foi construída; pós-merge foi cache hit. A imagem substituída 8535fb4b foi removida seletivamente após ownership/tag/ausência de containers e validação da atual; queda global observada de 926.203.904 bytes. Nenhum volume, banco, upload, base compartilhada ou recurso alheio foi removido.

O aumento global do filesystem acima de 2 GiB foi investigado e inclui imagens e cache de Catraca, outro projeto no mesmo engine. O controle deixou de atribuir cegamente todo o delta global a Balcão: foram identificados 3.098.509.509 bytes de limite inferior de snapshots committed exclusivos de Catraca, sem interseção com os snapshots das imagens/bases/builder de Balcão, e 1.272.913.920 bytes alocados de blobs comprimidos alcançáveis somente pelos manifests de Catraca. A contagem de blobs usa du com arquivos de Balcão primeiro para não descontar hardlinks compartilhados; snapshots e blobs são armazenamentos físicos distintos. Todos os demais dados globais, inclusive não atribuídos, permanecem conservadoramente contados.

Na observação registrada, filesystem global usado 17.789.644.800 bytes; baseline Linux 3.595.415.552; bound Windows 595.270.979 e baseline Windows 537.943.442. Limite superior adicional: 9.880.133.356 bytes (**9,202 GiB**), abaixo de 10 GiB. Não somar novamente o VHD. A investigação e os IDs/contadores estão em ../balcao-w4-evidence-20261206/storage-delta-investigation-20261213.json; mudanças externas posteriores exigem nova medição antes de provisionar. Recursos de Catraca foram apenas inspecionados. Sem prune global, compactação/reset/unregister ou contorno de exclusões negadas.

W5 deve reutilizar a imagem atual sem alterar inputs de dependência desnecessariamente. Uma worktree Git pequena, ligada ao clone existente, é necessária para provar H04; isso não dispensa o clone limpo e as duas worktrees do fluxo oficial W6. A atribuição de recursos externos é controle operacional do coordenador, não novo requisito do produto ou dependência de testes portáveis.

Autorização do usuário em 05/12/2026: meta de no máximo **10 GiB adicionais persistentes** sobre a medição inicial; investigar aumentos acima de **2 GiB** entre checkpoints. O orçamento não reduz nenhum aceite, isolamento, revisão ou fluxo do avaliador.

## Medições e limites de precisão

Evidências externas: `../balcao-w1-evidence-20261130/recovery-20261205/`.

- `storage-initial.json`: 537.943.442 bytes lógicos nas árvores Windows do projeto, incluindo backups antigos. A leitura declarou os erros em links Linux; não representa o disco virtual completo.
- `linux-inventory.log`: filesystem Linux inicialmente com 3.595.415.552 bytes usados; `/tmp/balcao*` e ferramentas anteriores ausentes. Docker indisponível inicialmente.
- `storage-after-runtime-restore.log`: filesystem Linux com 4.976.435.200 bytes usados; diferença de 1.381.019.648 bytes. Ferramentas/dependências/cache npm foram medidos separadamente, sem somá-los novamente ao VHD.
- `storage-delta-investigation.log`: investigação da redução global de espaço livre acima de 2 GiB. Diretórios do projeto no Windows receberam apenas pequenos arquivos e um arquivo temporário incompleto; também foram observados o VHD Ubuntu e o pagefile Windows. Sem suas medições anteriores, não atribuir toda a variação global ao projeto.
- Primeiro tamanho de VHD observado após a restauração: 6.338.641.920 bytes. Falta o tamanho físico inicial para calcular exatamente seu crescimento anterior. Registrar tamanho/alocação e espaço livre nas próximas fronteiras, usando contabilidade conservadora e distinguindo dados internos de seu contêiner virtual.
- `docker-inventory-before-provisioning.log`: engine restaurado, zero imagens/containers/volumes/cache. Nenhuma imagem foi construída durante a recuperação W1.

Os backups de dependências foram conferidos contra os locks, mas a restauração direta travou no acesso à montagem Windows. As instalações Linux realmente ausentes foram restauradas com locks exatos e preferência pelo cache npm; nenhum manifest funcional mudou. Remoções dos backups antigos foram bloqueadas pela revisão automática de permissões. Permanecem preservados e contabilizados, sem alegação de limpeza concluída.

## Procedimento por wave

1. Registrar SHA material, resultados, veredicto independente, bloqueios, consumo, recursos recuperados e próxima tarefa executável.
2. Medir árvores próprias, cache, Docker (`docker system df -v`), espaço livre e VHD WSL/Docker Desktop existente. Investigar variações acima de 2 GiB; distinguir arquivos, hardlinks, camadas compartilhadas e crescimento do VHD para evitar dupla contagem.
3. Antes de provisionar, reutilizar imagens compatíveis e registrar ownership. Mesmas imagens imutáveis podem servir worktrees diferentes; bancos, portas, redes, anexos e workers continuam isolados.
4. Construir somente quando inputs relevantes mudarem; manter contexto restrito, cache e bases versionadas compartilhadas. Sem imagens por agente nem reinstalação desnecessária de dependências.
5. Testes usam diretórios próprios, limpeza automática e logs necessários. Não duplicar árvores de dependências mutáveis: namespaces privados e arquivos de pacote imutáveis compartilhados são permitidos, com caches separados.
6. Confirmar ownership e preservação de commits/evidências antes de remover recursos descartáveis. Nunca executar prune global indiscriminado. Não remover recursos alheios, worktrees em uso, commits não integrados, evidência necessária ou bancos persistentes.
7. Se o orçamento for excedido, parar builds e duplicações não essenciais. Antes de uma operação essencial que exceda a meta, documentar necessidade e recuperar recursos próprios descartáveis com segurança; manter todos os critérios de aceite.
8. Não compactar, resetar ou desregistrar discos virtuais sem autorização explícita. A restauração WSL usou apenas desligamento/reinício da VM, sem apagar ou reconstruir o disco.

O checkpoint final deve incluir limpeza seletiva dos recursos descartáveis autorizados e declarar o que permanece, incluindo bancos persistentes e qualquer limpeza bloqueada por permissões.

## Fronteira W3 — 06/12/2026

Material 9058dd9 aprovado independentemente, integrado e regressionado em df50cad. Incremento combinado conservador: 5.849.763.761 bytes (**5.448 GiB**); diferença sobre W2: 829.313.279 bytes, abaixo de 2 GiB. Filesystem Linux usado: 9.387.851.776 bytes. Bound Windows: 595.270.979 bytes, somando ao snapshot completo anterior os arquivos atuais fora de dependências e uma margem adicional com todos os arquivos W3 e todos os arquivos versionados do coordenador novamente. A dupla contagem é deliberada; dependências/backups Windows permaneceram imutáveis.

VHD observado: 10.681.843.712 bytes; tamanho anterior à restauração inicial continua desconhecido. Não somar backing do VHD e dados internos. Nenhuma manutenção de disco virtual, imagem nova ou instalação de dependências em W3. Os mesmos dois runtimes, browser, imagens e cache foram reutilizados; cleanup removeu somente containers/redes temporários próprios, preservando bancos/uploads e recursos cuja exclusão foi recusada. Evidência: ../balcao-w3-evidence-20261206/storage-W3-boundary.json e storage-windows-W3.json. Próxima medição obrigatória na fronteira W4 e antes de qualquer provisionamento necessário.
## Fronteira W2 — 06/12/2026

W2 integrada em `30cd136dfe8687e6ac1e73f5a253817a704978c9`, com regressão pós-merge completa. Evidência externa: ../balcao-w2-evidence-20261205/storage-W2-boundary.json, storage-windows-bound-W2.json, post-merge/storage.log e owned-image-cleanup/.

Filesystem Linux após limpeza: 8.588.742.656 bytes; incremento desde o início 4.993.327.104. O bound Windows usa 545.727.433 do snapshot completo anterior **mais** 19.339.387 de arquivos atuais fora das dependências; backups/instalações Windows não foram modificados. Essa soma deliberadamente dupla conta arquivos antigos: 565.066.820 bytes. Incremento combinado conservador: 5.020.450.482 bytes (4,676 GiB), abaixo de 10 GiB. O coletor recursivo inicial lento foi interrompido somente no processo próprio, registrado como incompleto; o bound final usa rg sem seguir dependências Linux e terminou sem erro.

O aumento >2GiB entre fronteiras foi investigado nos logs Docker/buildctl: bases versionadas, um builder/cache próprio, uma imagem atual compartilhada e volumes sintéticos/persistentes de teste. A imagem obsoleta 2e9ff241, sem containers, foi removida seletivamente após comprovar histórico/ownership; a redução observada no filesystem foi de 721.301.504 bytes. A imagem atual 8535fb4b continuou utilizável em verificação sem pull/rede. Três worktrees descartáveis foram removidas após preservação/ancestralidade/idle checks. Não se apagou banco ou anexo.

VHD observado: 10.472.128.512 bytes; crescimento conhecido de 3.920.625.664 desde a medição anterior ao provisionamento W2. O tamanho anterior à restauração inicial continua desconhecido. Não somar VHD e dados internos; não foi feita manutenção do disco virtual. A revisão automática bloqueou a remoção de dois clones A descartáveis (blocked by policy), além do bloqueio anterior dos backups. Foram retidos, sem contorno, e continuam dentro do orçamento. Primeira copy-a, bases, imagem atual, dependências e cache serão reaproveitados em W3.

Observação física em 13/12 no fechamento W4: `Ubuntu/ext4.vhdx` = 18.991.808.512 bytes. Backing compartilhado inclui Catraca e espaço já alocado; não somado ao uso do filesystem nem atribuído integralmente ao Balcão. Nenhuma compactação, reset ou unregister.

Início W5 (13/12): inventário detectou outra imagem da receita antiga `bd7c6893…`, ID `fe7ce4e81bab…`, criada antes do fechamento W4. Tag/label exclusivos Balcão, zero containers e ausência de build/runtime ativo verificados; imagem atual D071/EF preservada. Remoção somente desse ID, sem force/prune/cache/volumes, observou queda global de 832.589.824 bytes. Atualizado o mesmo limite superior conservador: **8,441 GiB / 10 GiB**. Provas em `../balcao-w5-evidence-20261213/{docker-inventory-before-w5.log,owned-obsolete-fe7-cleanup.json,storage-start-w5.json}`. Nenhum recurso alheio, banco, upload ou evidência foi removido.
