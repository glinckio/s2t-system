# S2T System

Beach volleyball tournament management with realtime public display. Plan and business rules: `docs/PLANO.md`.

## Monorepo

pnpm workspaces + Turborepo.

- `apps/web` — Next.js 16 (App Router). See `apps/web/AGENTS.md`.
- `apps/api` — NestJS 12 (ESM, Vitest, oxlint). See `apps/api/AGENTS.md`.
- `packages/shared` — Zod schemas, enums, socket contracts used by both apps.
- `packages/domain` — pure business rules (scoring, standings, brackets). No DB, no Nest.
- `packages/config` — base tsconfigs.
- `apps/e2e` — Playwright full-flow browser test (`pnpm test:browser`, own API/web/DB).

Internal packages compile to `dist/` with `tsc`; turbo runs `^build` before dev/test/typecheck.

## Conventions

- UI copy in **pt-BR**, centralized in `apps/web/src/messages/pt-BR.ts`.
- Routes, code, DB, socket events, commits in **English**.
- API returns English error codes; web translates.
- Writes via REST only; sockets broadcast.
- Business rules go in `packages/domain` with unit tests.
- TypeScript pinned to `~6.0` (typescript-eslint does not support 7 yet).
- Conventional Commits (enforced by commitlint).

## Commands

```bash
docker compose up -d   # postgres, redis, minio
pnpm dev               # all apps
pnpm lint | typecheck | test | build
```
