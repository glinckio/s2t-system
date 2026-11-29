# S2T System

Gestão de torneios de vôlei de areia com placar e classificação em tempo real.

Plano completo: [docs/PLANO.md](docs/PLANO.md).

## Requisitos

- Node.js 22.12+
- pnpm 11 (`corepack enable`)
- Docker

## Rodando local

```bash
pnpm install
docker compose up -d
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
pnpm --filter @s2t/api db:migrate
pnpm --filter @s2t/api db:seed   # torneio de exemplo + admin local
pnpm dev
```

- Web: http://localhost:3000
- API: http://localhost:3333 (health em `/health`, rotas REST em `/api`)
- MinIO console: http://localhost:9021
- Admin local (seed): credenciais em `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` do `apps/api/.env`
- Teste de carga do tempo real: `node apps/api/scripts/load-test-live.mjs --clients 500 --points 20 --match <id>` (dentro de `apps/api`, com `.env` carregado)
- Testes e2e: `pnpm exec turbo run test:e2e` (usa o banco `s2t_test`, criado automaticamente)
- Teste no navegador (Playwright, fluxo completo): `pnpm test:browser` — sobe API (3334) e web (3100) próprias com o banco `s2t_e2e`, recriado a cada execução. Usa o Chrome instalado; no CI baixa o Chromium.

## Scripts

| Comando          | O que faz                        |
| ---------------- | -------------------------------- |
| `pnpm dev`       | sobe web, api e pacotes em watch |
| `pnpm build`     | build de tudo                    |
| `pnpm lint`      | lint                             |
| `pnpm typecheck` | checagem de tipos                |
| `pnpm test`      | testes unitários                 |
| `pnpm format`    | formata com Prettier             |
