# Get Air — Backend (NestJS + Prisma)

## Desenvolvimento

```bash
npm install
# Configure o arquivo .env (DATABASE_URL, JWT, e-mail, AWS se usar S3, etc.)
npm run db:push        # primeiro uso: aplica schema no SQLite local (ou use migrate)
npm run db:seed        # opcional: dados iniciais (planos, usuários demo)
npm run start:dev
```

## Build / produção

```bash
npm ci
npm run build          # prisma generate + nest build
npm run start:prod
```

## Banco (Prisma)

| Comando | Uso |
|--------|-----|
| `npm run db:generate` | Regenera `@prisma/client` |
| `npm run db:migrate:dev` | Cria/aplica migrations em dev |
| `npm run db:migrate` | **`prisma migrate deploy`** — homolog/prod |
| `npm run db:push` | Aplica schema sem migration (rápido no SQLite local) |
| `npm run db:seed` | Roda `prisma/seed.ts` |
| `npm run db:studio` | Interface visual do banco |

O `postinstall` roda `prisma generate` após `npm install` para o client existir antes de subir o Nest.
