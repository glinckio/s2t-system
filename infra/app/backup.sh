#!/bin/sh
# Daily pg_dump at BACKUP_HOUR (local time), keeping BACKUP_KEEP_DAYS days.
# Run one now: docker compose ... exec backup sh /backup.sh now
set -eu

dump() {
  file="/backups/s2t-$(date +%Y%m%d-%H%M).dump"
  pg_dump --format=custom --no-owner --file="$file.tmp"
  mv "$file.tmp" "$file"
  find /backups -name 's2t-*.dump' -mtime "+${BACKUP_KEEP_DAYS}" -delete
  echo "backup ok: $file ($(du -h "$file" | cut -f1))"
}

if [ "${1:-}" = "now" ]; then
  dump
  exit 0
fi

echo "backup scheduler: every day at ${BACKUP_HOUR}h, keeping ${BACKUP_KEEP_DAYS} days"
while true; do
  if [ "$(date +%H)" -eq "${BACKUP_HOUR}" ]; then
    dump || echo "backup FAILED"
    sleep 3700
  fi
  sleep 300
done
