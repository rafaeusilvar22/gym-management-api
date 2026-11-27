# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

```bash
# Development
npm run start:dev          # watch mode
npm run db:up              # start Postgres via Docker
npm run db:down            # stop Postgres
npm run prisma:migrate:dev # apply/create migrations in dev
npm run prisma:generate    # regenerate Prisma client after schema changes
npm run seed:admin         # seed the platform admin user (uses ADMIN_* env vars)

# Testing
npm test                   # run all unit tests once
npm run test:watch         # watch mode
npm run test:e2e           # end-to-end suite (vitest.config.e2e.ts)
npx vitest run src/auth/auth.service.spec.ts  # single test file

# Quality
npm run lint               # oxlint (TypeScript-aware)
npm run format             # prettier
```

## Architecture

**Multi-tenant gym management API** (NestJS 12 + Prisma 7 + PostgreSQL). Each gym or personal trainer is an isolated **Tenant**; users belong to tenants through **Membership** records.

### Key design decisions

- **ESM-only**: all relative imports end in `.js`, no `__dirname` (use `import.meta.dirname`).
- **Prisma client is generated into `src/generated/prisma/`** (not `node_modules`) — run `prisma:generate` after schema changes; never edit generated files.
- **`PrismaService`** wraps `PrismaClient` with `@prisma/adapter-pg` and is provided globally via `PrismaModule`.
- **Validation** uses Zod (`StandardSchemaValidationPipe` / `@Body({ schema })`), not `class-validator`.
- **Auth** is JWT-based with access + refresh tokens. `AuthGuard` is registered globally via `APP_GUARD`; opt out with `@Public()`. Refresh tokens are stored as SHA-256 hashes and rotated on every use; reuse of a revoked token revokes all tokens for that user.
- **`Membership`** records are never hard-deleted — termination sets `status`/`endedAt`; `deletedAt` enables soft delete. A partial unique index (created in a manual SQL migration) allows re-joining after soft-delete.
- **`AuditLog`** captures administrative actions; it records events, not deleted data.
- **Env validation** runs at startup via `ConfigModule.forRoot({ validate: validateEnv })` using the Zod schema in `src/config/env.ts`.

### Module layout

| Module | Path | Responsibility |
|--------|------|----------------|
| `AppModule` | `src/app.module.ts` | Root; imports ConfigModule, PrismaModule, AuthModule, ObserveModule |
| `PrismaModule` | `src/prisma/` | Global DB client |
| `AuthModule` | `src/auth/` | Login, refresh, logout, `/me`; JWT + bcrypt |
| `ObserveModule` | (from `@nestjs/observe`) | Telemetry — needs `OBSERVE_APP_KEY`/`OBSERVE_APP_SECRET` in `.env` |

### Database schema (Prisma)

`User` (global identity) → `Membership` (role in a tenant) → `Tenant`  
`Invitation` (pending membership by email) → `Tenant`  
`RefreshToken` → `User`  
`AuditLog` (append-only event log)

Enums: `TenantType` (GYM | PERSONAL_TRAINER), `Role` (OWNER | TRAINER | STUDENT), `MembershipStatus` (ACTIVE | ENDED).

## Environment variables

Copy `.env.example` to `.env`. Required:
- `DATABASE_URL` — PostgreSQL connection string
- `JWT_ACCESS_SECRET` — ≥ 32 characters
- `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL` — durations (default `15m` / `30d`)

For the admin seed only: `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`.

For telemetry: run `npx @nestjs/observe link` — never write `OBSERVE_APP_KEY`/`OBSERVE_APP_SECRET` by hand.
