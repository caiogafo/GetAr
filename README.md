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

O **Prisma** não entra no `npm run build` — só o Nest (`nest build`). O client do Prisma é gerado no **`postinstall`** (`npm install` / `npm ci`).

```bash
npm ci                 # roda postinstall → prisma generate
npm run build          # só nest build
npm run start:prod
```

Se o pipeline usar `npm ci --ignore-scripts`, rode antes do build: `npm run db:generate`.

## Banco (Prisma)

| Comando | Uso |
|--------|-----|
| `npm run db:generate` | Regenera `@prisma/client` |
| `npm run db:migrate:dev` | Cria/aplica migrations em dev |
| `npm run db:migrate` | **`prisma migrate deploy`** — homolog/prod |
| `npm run db:push` | Aplica schema sem migration (rápido no SQLite local) |
| `npm run db:seed` | Roda `prisma/seed.ts` |
| `npm run db:studio` | Interface visual do banco |

O `postinstall` roda `prisma generate` após `npm install`/`npm ci` (exceto se `--ignore-scripts`).
