#!/usr/bin/env bash
set -euo pipefail

SERVER="root@49.13.118.46"
BACKUP_DIR="/var/backups/phoenix"
CONTAINER="compose-quantify-haptic-pixel-olisy3-postgresql-1"

if [ -z "${1:-}" ]; then
  echo "Usage: ./scripts/restore.sh <backup-date>"
  echo "Example: ./scripts/restore.sh 2026-04-08_1430"
  echo ""
  echo "Available backups:"
  ssh $SERVER "ls $BACKUP_DIR/phoenix_*.dump 2>/dev/null | sed 's|.*/phoenix_||;s|.dump||'"
  exit 1
fi

DATE="$1"
echo "=== Phoenix V2.0 — Restore from $DATE ==="
echo "⚠️  This will OVERWRITE the current database!"
read -p "Continue? (yes/no): " CONFIRM
if [ "$CONFIRM" != "yes" ]; then echo "Cancelled."; exit 0; fi

# Restore PostgreSQL
echo "--- Restoring PostgreSQL ---"
ssh $SERVER "docker exec -i $CONTAINER pg_restore -U phoenix -d phoenix --clean --if-exists < $BACKUP_DIR/phoenix_$DATE.dump"
echo "  PostgreSQL restored"

echo "=== Restore Complete ==="
