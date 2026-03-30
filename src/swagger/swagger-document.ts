/**
 * Texto exibido no Swagger UI (OpenAPI) em /api-docs — visão geral da API.
 */
export const SWAGGER_API_DESCRIPTION = `
## Get Air — API REST (NestJS)

Backend do aplicativo **Get Air**: clientes, técnicos, serviços sob demanda, PMOC, pagamentos, chat e painel administrativo.

### Autenticação
- Endpoints marcados com **cadeado** exigem header \`Authorization: Bearer <JWT>\` (obtido em \`POST /mobile/login\` ou fluxos sociais/biométricos).
- O painel **Admin** (\`/admin/*\`) exige usuário com role **ADMIN** além do JWT válido.

### Documentação por rota
Cada operação possui **resumo** e, quando aplicável, **descrição** com fluxo, parâmetros e regras de negócio.

### Banco de dados
Persistência via **Prisma** com **MySQL**. Configure \`DATABASE_URL\` no ambiente (ver README).

### Ambiente
- Prefixo mobile: rotas sob \`/mobile/...\`
- Upload de arquivos: multipart; fotos podem ir para S3 ou disco local conforme \`.env\`.
`.trim();
