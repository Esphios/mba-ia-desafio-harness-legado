# Orçamento operacional de armazenamento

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
