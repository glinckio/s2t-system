# syntax=docker/dockerfile:1
# Build from the repository root: docker build -f apps/api/Dockerfile .
FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
RUN pnpm exec turbo run build --filter=@s2t/api...
RUN pnpm --filter @s2t/api deploy --prod --legacy /out \
  && cp -r apps/api/dist /out/dist

# One-shot migrations, runs before the API starts. Lean: only the Prisma CLI + migrations.
FROM node:22-alpine AS migrate
# Keep in sync with "prisma" in apps/api/package.json.
ARG PRISMA_VERSION=7.10.1
WORKDIR /app
RUN npm init -y >/dev/null && npm install --no-audit --no-fund prisma@${PRISMA_VERSION}
COPY apps/api/prisma.config.ts ./
COPY apps/api/prisma/schema.prisma ./prisma/schema.prisma
COPY apps/api/prisma/migrations ./prisma/migrations
USER node
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

FROM node:22-alpine AS api
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 3333
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s \
  CMD wget -qO- http://127.0.0.1:3333/health || exit 1
CMD ["node", "dist/main.js"]
