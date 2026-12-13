# W4 — Limpeza de ciclos e código morto

Base material aprovada: df50cad4c165b352e76700d3decb79cd092aba14; checkpoint W3 b69ddf4. Mesma worktree/implementador, branch wave/w4-cleanup. Coordenador controla estado/merge e reviewer avalia outro checkout. Sem delegação, W5, features, CI, hook ou push.

## RPI e escopo

Reusar os diagnósticos reais architecture-1796586227277.log: ciclo notification-service ↔ ticket-service; arquivo legacy-sla, exports/tipos não consumidos e dependências lodash/axios. Não pesquisar novamente W0–W3. A limpeza altera somente api/web e seus manifests/locks necessários; entradas, HTTP, worker, seed, configuração W2, gates/config/blackbox/kit e os 35 congelamentos anteriores permanecem intactos.

Romper o ciclo extraindo a formatação compartilhada para módulo puro, conservando a exportação consumida pelos testes originais e o texto da notificação. Tornar privados símbolos usados só no próprio módulo; remover somente funções/arquivo sem consumidores reais. Não apagar comportamento para satisfazer Knip. Remover lodash/axios dos manifests e locks de seus projetos sem atualizar outras versões nem dependências funcionais. Não desabilitar regras, ignorar exports ou adicionar consumidores artificiais.

## Critérios e testes

- W4-C01: o runner real completo G1–G13 termina normalmente com seu marcador/count consistentes, zero diagnósticos, exit0 e nenhuma falha de infraestrutura. No baseline W3, G9/G10 causam RED funcional por assertion explícita; timeout, sintaxe ou ferramenta ausente não são RED.
- W4-C02: ledger congelado preserva os 33 casos, argumentos, fluxo, fixtures e matchers, incluindo suas adaptações de fronteira já aprovadas. Nenhuma edição adicional dos unitários é planejada.
- A suíte W1 canônica de sensibilidade (84) e API33 passam; blackbox oficial e515 intacta passa 51/51 nas DUAS APIs W4 com worker, sem chave de IA, em série. Gates completos exit0, sem perfil parcial W3.
- Nenhuma mudança de status/corpo/DTO/header/ordem HTTP, codificação de anexo, download faltante, origem da API ou modo fake é autorizada.

Os testes novos usam comando real de gates e ledger existente, sem mocks de analisadores ou expectativas que espelhem uma remoção específica. O manifesto protege os 35 paths congelados anteriores e os novos oráculos. Spec BASE separada; testes revisados e congelados antes de RED; implementação só após RED pelo motivo correto, GREEN/verify e revisão independente por SHA, seguida de regressão pós-merge do coordenador.

## Runtime, regressão e orçamento

Os suportes W3 congelados exigem fonte30cd e igualdade de manifests; não serão alterados nem usados para alegar falha funcional da W4 por incompatibilidade de fixture. Para a regressão oficial, um runner externo revisado aplica/restaura bytes de fonte E manifests W4 nas duas fixtures existentes com HEAD30cd, Git clean e ownership/idle verificados; CLI real up/down e worker continuam os da W2/W3. Nenhum novo clone/deps host/browser é necessário. Os dados DB/uploads persistem; fontes são restauradas mesmo em falhas. O aceite deve registrar SHA e provar que processos e manifests servidos são realmente W4.

Como os manifests entram na chave da imagem, capturar Docker system df -v/IDs e armazenamento antes/depois; permitir preparação de UMA imagem imutável compartilhada pelas duas cópias apenas após RED e somente pelos inputs reais alterados. Reusar bases/cache com ownership, sem imagem por worktree, build por fonte, pull/install host desnecessário ou rebuild por mutação do kit. Orçamento adicional persistente máximo10GiB; último W3 5.448GiB. Investigar delta>2GiB e parar duplicação não essencial se exceder; sem prune global, remover DB/uploads, compact/reset/unregister ou contornar remoções negadas.

A limpeza não altera fronteiras HTTP/frontend; API33, gates, sensibilidade e blackbox51x2 são a regressão prevista. Se surgir mudança além de limpeza mecânica, reavaliar impacto e caracterização real antes de modificar contrato ou congelamentos; nunca adaptar Golden para produção. Rollback reverte somente commits W4, preservando dados e evidências.

Evidências novas: ../balcao-w4-evidence-20261206. W3 já indexada/fechada; não reescrever logs antigos. Estado atualizado não substitui resultados reais.
