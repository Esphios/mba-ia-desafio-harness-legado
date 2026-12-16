# Caracterização W0

Pré-condições: Node Linux no WSL, cópia descartável original com banco migrado, seed, API e worker ativos. Execute na raiz desta worktree:

```bash
API_URL=http://localhost:4000 node --test harness/acceptance/legacy-contract.test.mjs
```

Sem dependências adicionais; não execute contra ambiente com dados reais. Os testes complementam a blackbox upstream congelada em `e515681c6173ac8e22b46f5ca3cadf052adc2c71`. Não alteram a aplicação nem substituem a suíte oficial. São caracterização já verde: não há RED simulado nem autorização para implementação. A variável API_URL é obrigatória para evitar alvo implícito.

Após aprovação técnica, cada unidade terá manifesto próprio, revisão independente e SHA de congelamento antes do código. O template em docs/codex-optimization/templates continua deliberadamente não executável sem adaptação. `python3 scripts/codex_opt_test_gate.py --help` apenas valida a disponibilidade da CLI; não comprova ciclos RED/GREEN/verify. O gate exige árvore limpa, manifesto/testes versionados e evidências externas, e não atesta aprovação humana ou independência do reviewer.
