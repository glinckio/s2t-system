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
pnpm dev
```

- Web: http://localhost:3000
- API: http://localhost:3333 (health em `/health`, rotas REST em `/api`)
- MinIO console: http://localhost:9001

## Scripts

| Comando          | O que faz                        |
| ---------------- | -------------------------------- |
| `pnpm dev`       | sobe web, api e pacotes em watch |
| `pnpm build`     | build de tudo                    |
| `pnpm lint`      | lint                             |
| `pnpm typecheck` | checagem de tipos                |
| `pnpm test`      | testes unitários                 |
| `pnpm format`    | formata com Prettier             |
