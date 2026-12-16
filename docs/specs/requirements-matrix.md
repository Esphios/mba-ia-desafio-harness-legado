# Matriz de requisitos e aceite
Fonte: ENUNCIADO.md, seções Requisitos, Critérios de aceite e Fluxo do avaliador. IDs locais não substituem G1–G10. W0 tem evidência em w0-evidence.md: B01 executado; G1/G3 caracterizados no original (não gates finais); C01 parcialmente caracterizado por 51 testes upstream + 6 adicionais e navegador; C02 entradas/stack/seed/fake/worker preservados. Demais aceites permanecem pendentes das respectivas waves. Não confundir caracterização W0 com entrega final.

| ID | Critério verificável | Teste/evidência planejado | Wave |
|---|---|---|---|
| B01 | Subida original antes de alterações | checkout original, README, logs e health | W0 |
| A01 | Clone limpo, comando único sobe API, worker e front, migrations e seed; informa URLs, banco e pasta de anexos | clone descartável, saída e health/login | W2/W6 |
| A02 | Repetir subida ativa sem erro nem duplicar seed, contas entram | contagens e login antes/depois, sem perda de dados | W2/W6 |
| A03 | Duas worktrees, portas, bancos, anexos, workers isolados; cada front usa sua API | duas cópias simultâneas, login no navegador, inspect dos recursos | W2/W6 |
| A04 | Chamado Fatura em dobro, urgente em A, descrição Paguei duas vezes a mesma fatura.; triagem Financeiro/Urgente em até 15s; anexo txt só em A; B não vê chamado e tria seu próprio | jornada navegador, relógio, filesystem e API | W2/W6 |
| A05 | Derrubar B encerra recursos de B e preserva health de A; B sobe novamente; derrubar ambas | inspect, health, restart e limpeza seletiva | W2/W6 |
| A06 | Blackbox oficial passa contra A e B, sem chave | clone upstream fixado, npm ci, API_URL para cada cópia, npm test | W2/W6 |
| G1 | Zero erro de tipo API/web | tsc e mutações em arquivo novo API/web | W1/W3 |
| G2 | Lint sem erro/warning API/web, acusa import/variável sem uso e any explícito | lint e mutações alternativas | W1/W3 |
| G3 | Todos unitários api/src/**/*.test.ts coletados e passam | Vitest e teste falhando plantado | W1/W3 |
| G4 | HTTP não importa Prisma nem repositório, inclusive caminhos resolvidos | mutações de imports e reexports | W1/W3 |
| G5 | process.env API apenas config; import.meta.env web apenas config | AST e variações de acesso | W1/W3 |
| G6 | Services não importam Express, Multer ou HTTP, inclusive tipos | imports normais e type-only | W1/W3 |
| G7 | openai apenas integrations | mutações de imports e formas alternativas | W1/W3 |
| G8 | web não importa arquivos API, inclusive tipos | resolução de caminhos e aliases | W1/W3 |
| G9 | Sem ciclos api/src e web/src | mutações de ciclos em ambas | W1/W4 |
| G10 | Sem arquivo/export (incluindo tipo)/dependência sem uso API/web | kit oficial e variações, nome da dependência | W1/W4 |
| H01 | Um comando executa todos os gates mesmo após falha; exit não zero; uma linha ID+arquivo por violação; dependência inclui nome | mutações simultâneas, parser e saída final | W1/W6 |
| H02 | G1–G10 passam em main sem esconder arquivos ou supressões | gates, inspeção configs e git grep | W4/W6 |
| H03 | Pelo menos duas regras próprias, motivação e exemplos versionados sensíveis | G12/G13 + fixtures, G11 automatiza restrição existente | W1/W5 |
| H04 | Hook instalado automaticamente na subida de clone limpo; bloqueia commits com erro de tipo e variável sem uso | fluxo oficial de dois commits inválidos; inspecionar hook | W5/W6 |
| D01 | AGENTS.md <=60 linhas, comandos e caminhos reais, seed e camadas | wc, execução de comandos, inspeção | W5/W6 |
| D02 | CLAUDE.md aponta AGENTS.md | inspeção | W5 |
| D03 | README humano com pré-requisitos, subir/derrubar/gates e saída, contas, regras/ferramentas/exemplos, decisões, link incidentes | inspeção e execução | W5/W6 |
| D04 | >=3 incidentes reais com mudança preventiva no harness e hash existente | git show --stat para cada hash, evidências da falha | W5/W6 |
| C01 | API HTTP imutável, corpos/status/códigos e comportamento do front | blackbox original + caracterização adicional | todas |
| C02 | Entradas fixas, stack, seed, IA fake sem chave, worker separado, modo real compila | paths, manifests, processos e blackbox | todas |
| C03 | Linux/macOS + Docker/Git/Node LTS apenas como requisitos do avaliador | clone limpo; Python somente ferramenta opcional de engenharia | W6 |
| C04 | Fork público, entrega integrada na main, sem CI/deploy/features | inspeção Git e escopo | W6 |
