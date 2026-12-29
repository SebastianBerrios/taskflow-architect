#!/usr/bin/env bash
# Dumps both databases and removes dumps older than KEEP_DAYS.
#
#   ./ops/backup.sh
#   BACKUP_DIR=./backups KEEP_DAYS=3 ./ops/backup.sh
#
# Restore one with:
#   docker compose exec -T postgres pg_restore -U postgres --clean --if-exists \
#     -d taskflow < taskflow-<timestamp>.dump
set -euo pipefail
cd "$(dirname "$0")/.."

backup_dir=${BACKUP_DIR:-/var/backups/taskflow}
keep_days=${KEEP_DAYS:-7}
umask 077 # The dumps contain user data.
mkdir -p "$backup_dir"
timestamp=$(date -u +%Y%m%dT%H%M%SZ)

for database in taskflow analytics; do
  file=$backup_dir/$database-$timestamp.dump
  # Written under another name so a failed dump never looks like a good one.
  docker compose exec -T postgres pg_dump -U postgres --format=custom "$database" >"$file.partial"
  mv "$file.partial" "$file"
  echo "saved $file"

  find "$backup_dir" -maxdepth 1 -name "$database-*.dump" -mtime "+$((keep_days - 1))" -delete
done
