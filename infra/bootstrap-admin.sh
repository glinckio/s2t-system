#!/usr/bin/env bash
# Creates the first organizer of one environment, only if that e-mail has no account yet
# (an existing account and its password are never touched). Run by the deploy workflow
# when the ADMIN_EMAIL / ADMIN_PASSWORD secrets are set; the password comes on stdin so it
# never appears in a command line:
#   printf '%s' "$PASSWORD" | infra/bootstrap-admin.sh prod voce@email.com "Seu Nome"
set -euo pipefail

STACK="${1:?usage: infra/bootstrap-admin.sh <prod|staging> <email> [name]}"
EMAIL="${2:?usage: infra/bootstrap-admin.sh <prod|staging> <email> [name]}"
NAME="${3:-Organizador}"
[[ "$STACK" == "prod" || "$STACK" == "staging" ]] || { echo "stack must be prod or staging"; exit 1; }

cd "$(dirname "$0")/.."
docker compose -f infra/app/docker-compose.yml --env-file "infra/app/.env.${STACK}" -p "s2t-$STACK" \
  exec -T api node dist/cli/create-admin.js --if-missing "$EMAIL" "$NAME"
