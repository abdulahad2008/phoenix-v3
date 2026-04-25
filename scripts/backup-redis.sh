#!/usr/bin/env bash
# Phoenix V2.0 — Redis Backup
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
REDIS_CONTAINER="${REDIS_CONTAINER:-phoenix-net-redis-1}"

mkdir -p "$BACKUP_DIR"

echo "=== Redis Backup — $TIMESTAMP ==="
docker exec "$REDIS_CONTAINER" redis-cli BGSAVE
sleep 2
docker cp "$REDIS_CONTAINER":/data/dump.rdb "$BACKUP_DIR/redis_${TIMESTAMP}.rdb"
echo "Redis backup: $BACKUP_DIR/redis_${TIMESTAMP}.rdb"
echo "=== Done ==="
