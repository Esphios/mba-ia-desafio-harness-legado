# W3 — composição e contratos preservados

`api/src/main.ts` usa `composition.ts` para montar adapters de persistência,
serviços e a factory HTTP `createApp`. As rotas recebem os serviços; não importam
Prisma nem instâncias de repositórios. Os modelos, ports e erros em `domain/`
não dependem de HTTP ou persistência. Os repositórios implementam esses ports.

Os serviços de tickets e anexos recebem usuário e DTOs. O upload recebe três
argumentos: usuário, ticketId e arquivo opcional (`originalName`, `mimeType`,
`sizeBytes`, `bytes`). A rota adapta o arquivo Multer. A ordem de autorização,
presença, tamanho e MIME permanece. Download mantém o mascaramento de falhas de
consulta como 404 e o comportamento 500 de arquivo físico ausente registrado no
Golden da fonte original. Não há correção de codificação do nome recebido.

`DomainError` contém somente código semântico e mensagem. O middleware HTTP
traduz esses códigos para os status legados. Registro/login mantêm seus erros
nomeados; validação de entrada, ordem dos middlewares, DTOs completos, datas,
headers de anexo/CORS e mensagens permanecem cobertos por HTTP/SQL reais.
Health e estatísticas usam serviços e ports; os mapas e suas chaves zeradas
permanecem explícitos no serviço de estatísticas.

`api/src/config/application.ts` concentra as novas leituras de configuração por
getters lazy. `config/env.ts`, `getCorsOrigin()` e o seed da W2 permanecem
intactos. A entrada do worker continua separada. OpenAI só é importado pela
integração; a sugestão preserva o prompt, modelo e conteúdo nulo da rota original.
O modo fake continua padrão. `web/src/config/api.ts` fornece a origem para os
três consumidores JSON/upload/download; os tipos de wire do browser são locais.

Os 33 casos unitários mantêm nomes, ações, argumentos e matchers originais sob
ledger congelado. As únicas adaptações são tipagem de fakes, entrada de upload e
projeção test-only de erro de domínio para o status já caracterizado por HTTP.
Essa projeção observa a promise/erro real e não participa da produção.

A W3 exige o perfil G1–G8 limpo. O runner continua executando todos os gates;
diagnósticos de ciclos/código morto permanecem visíveis para tratamento na W4.
Os oráculos congelados e o Golden não são regenerados para acomodar produção.
