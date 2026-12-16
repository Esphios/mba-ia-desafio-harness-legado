# Retomada e test-first
Abra nova sessão após instalação. Coordenador lê AGENTS.md, state/project-state.json e somente os documentos da tarefa atual. Inicie W0-01 no SHA original em checkout descartável. Não implemente W1 ou refatore até aprovação técnica explícita. Registre comandos reais, versões, saídas, bloqueios, SHA e próximo passo. Perfis usam o modelo selecionado no cliente (não fixam IDs não confirmados), com esforços configurados; máximo três agentes.

Gate opcional de engenharia (Python 3.11+, não necessário ao avaliador). Na raiz limpa, com spec aprovada e script versionado, guarde BASE=$(git rev-parse HEAD). Crie testes e manifesto a partir do exemplo, revise em contexto separado, faça commit apenas de testes e suporte autorizado. Substitua os placeholders por caminhos e argv reais; não execute o exemplo sem adaptar.

```bash
python3 scripts/codex_opt_test_gate.py red --manifest harness/acceptance/cycle.json --evidence ../evidence-ciclo --base "$BASE"
# Após implementação e commit candidato:
python3 scripts/codex_opt_test_gate.py green --manifest harness/acceptance/cycle.json --evidence ../evidence-ciclo
python3 scripts/codex_opt_test_gate.py verify --manifest harness/acceptance/cycle.json --evidence ../evidence-ciclo
```

Inspecione logs e valide semântica do RED; falha de infraestrutura não conta. Evidência externa não é atestação, não prova autoria independente; preserve logs e hashes. Novo candidato exige novo registro em pasta distinta, RED reproduzido no SHA original. Não altere specs/testes/suporte congelados. Não use shell pipelines para mascarar exit codes. Testes de caracterização já verdes não exigem RED falso; documente exceções mecânicas e use testes negativos para a sensibilidade do harness. O gate não substitui os gates oficiais do desafio.
