# Get Air — Backend (NestJS + Prisma)

## Desenvolvimento

### Opção A — MySQL com Docker (recomendado no Windows)

1. Instale o [Docker Desktop](https://www.docker.com/products/docker-desktop/) e deixe-o rodando.
2. No `.env`, use `DATABASE_URL` compatível com o `docker-compose.yml` (usuário/senha/banco `getair`):

   `mysql://getair:getair@127.0.0.1:3306/getair`

3. Na raiz do projeto:

```bash
npm install
npm run db:setup
npm run start:dev
```

`db:setup` sobe o container, espera a porta 3306 e roda `prisma generate` + `migrate deploy`. Opcional: `npm run db:seed`.

Comandos úteis: `npm run db:up` / `npm run db:down` (só o container).

### Opção B — MySQL já instalado (XAMPP, serviço local, nuvem)

1. Crie o banco vazio e ajuste `DATABASE_URL` no `.env`.
2. `npm install`, depois `npm run db:generate` e `npm run db:migrate:dev` (ou `npm run db:migrate` se só aplicar migrations existentes).
3. `npm run start:dev`

Em ambientes onde o banco já está migrado, use `npm run db:migrate` (equivalente a `prisma migrate deploy`) em homologação/produção.

## Build / produção

O **Prisma** não entra no `npm run build` — só o Nest (`nest build`). O client do Prisma é gerado no **`postinstall`** (`npm install` / `npm ci`).

```bash
npm ci                 # roda postinstall → prisma generate
npm run build          # só nest build
npm run start:prod
```

Se o pipeline usar `npm ci --ignore-scripts`, rode antes do build: `npm run db:generate`.

## Banco (Prisma + MySQL)

O datasource do projeto usa **MySQL**. Não utilize SQLite em novos ambientes.

| Comando | Uso |
|--------|-----|
| `npm run db:setup` | (PowerShell) Sobe MySQL via Docker + `generate` + `migrate deploy` |
| `npm run db:up` / `db:down` | Sobe / derruba só o `docker compose` |
| `npm run db:prepare` | `prisma generate` + `migrate deploy` (MySQL já acessível) |
| `npm run db:generate` | Regenera `@prisma/client` |
| `npm run db:migrate:dev` | Cria/aplica migrations em dev |
| `npm run db:migrate` | **`prisma migrate deploy`** — homolog/prod |
| `npm run db:push` | Aplica schema sem migration (apenas cenários especiais; prefira migrate em time) |
| `npm run db:seed` | Roda `prisma/seed.ts` |
| `npm run db:studio` | Interface visual do banco |

O `postinstall` roda `prisma generate` após `npm install`/`npm ci` (exceto se `--ignore-scripts`).

## Documentação da API

Com o servidor no ar: **Swagger UI** em `/api-docs` (ex.: `http://localhost:3000/api-docs`). Cada endpoint possui resumo e descrição no OpenAPI.
