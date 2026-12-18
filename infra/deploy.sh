#!/usr/bin/env bash
# Deploys one environment on the server with prebuilt images from GHCR.
# Called by GitHub Actions over SSH (see .github/workflows/deploy.yml), or by hand:
#   infra/deploy.sh staging <image-tag>      # e.g. a commit SHA already published
#   infra/deploy.sh prod    <image-tag>      # roll back = deploy an older tag
set -euo pipefail

STACK="${1:?usage: infra/deploy.sh <prod|staging> <image-tag>}"
export IMAGE_TAG="${2:?usage: infra/deploy.sh <prod|staging> <image-tag>}"
export IMAGE_REGISTRY="${IMAGE_REGISTRY:-ghcr.io/glinckio}"
[[ "$STACK" == "prod" || "$STACK" == "staging" ]] || { echo "stack must be prod or staging"; exit 1; }

cd "$(dirname "$0")/.."
ENV_FILE="infra/app/.env.${STACK}"
[[ -f "$ENV_FILE" ]] || { echo "missing $ENV_FILE (copy infra/app/.env.example)"; exit 1; }
[[ -f infra/edge/.env ]] || { echo "missing infra/edge/.env (copy infra/edge/.env.example)"; exit 1; }

# The WhatsApp server (profile "whatsapp") must never start without its own API key.
env_value() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | tr -d "\"'\r"; }
if [[ ",$(env_value COMPOSE_PROFILES)," == *",whatsapp,"* ]]; then
  key="$(env_value EVOLUTION_API_KEY)"
  [[ ${#key} -ge 32 ]] || { echo "COMPOSE_PROFILES=whatsapp needs EVOLUTION_API_KEY (32+ chars, openssl rand -hex 32)"; exit 1; }
  unset key
fi

compose() { docker compose -f infra/app/docker-compose.yml --env-file "$ENV_FILE" -p "s2t-$STACK" "$@"; }
edge() { docker compose -f infra/edge/docker-compose.yml --env-file infra/edge/.env "$@"; }

echo "▶ deploying $STACK with images $IMAGE_REGISTRY/*:$IMAGE_TAG"

# Shared HTTPS entry point: start it if needed and pick up Caddyfile changes.
# /srv/edge-sites holds other projects' sites (imported by the Caddyfile); deploy never touches its files.
mkdir -p /srv/edge-sites 2>/dev/null || echo "⚠ cannot create /srv/edge-sites (run as root: mkdir -p /srv/edge-sites)"
edge up -d
edge exec -T caddy caddy reload --config /etc/caddy/Caddyfile >/dev/null

# Download first, so the running version keeps serving if the pull fails.
compose pull migrate api web

# Safety net: dump the database before migrations run (skipped on the very first deploy).
if compose ps --status running --services 2>/dev/null | grep -qx backup; then
  compose exec -T backup sh /backup.sh now
fi

compose up -d --no-build --remove-orphans

# Photos bucket readable by everyone (idempotent). Garage may need a few seconds on first boot.
for _ in $(seq 1 20); do
  compose exec -T garage /garage bucket website --allow s2t-media >/dev/null 2>&1 && break
  sleep 3
done

# Wait until the API answers through the containers' own healthcheck.
for _ in $(seq 1 40); do
  status="$(docker inspect -f '{{.State.Health.Status}}' "$(compose ps -q api)" 2>/dev/null || true)"
  [[ "$status" == "healthy" ]] && break
  sleep 3
done
[[ "$status" == "healthy" ]] || { echo "✖ api is not healthy"; compose logs --tail 50 api; exit 1; }

compose ps
# Old images: keep a week of versions on disk for quick rollbacks (older ones stay in GHCR).
docker image prune -af --filter "until=168h" >/dev/null
echo "✔ $STACK deployed ($IMAGE_TAG)"
