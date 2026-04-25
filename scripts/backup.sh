#!/usr/bin/env bash
set -euo pipefail

SERVER="root@49.13.118.46"
BACKUP_DIR="/var/backups/phoenix"
DATE=$(date +%Y-%m-%d_%H%M)
CONTAINER="compose-quantify-haptic-pixel-olisy3-postgresql-1"

echo "=== Phoenix V2.0 — Backup ($DATE) ==="

# Create backup directory
ssh $SERVER "mkdir -p $BACKUP_DIR"

# 1. PostgreSQL dump
echo "--- PostgreSQL ---"
ssh $SERVER "docker exec $CONTAINER pg_dump -U phoenix -d phoenix --format=custom > $BACKUP_DIR/phoenix_$DATE.dump"
echo "  Saved: $BACKUP_DIR/phoenix_$DATE.dump"

# 2. Redis snapshot
echo "--- Redis ---"
ssh $SERVER "docker exec compose-quantify-haptic-pixel-olisy3-redis-1 redis-cli BGSAVE && sleep 2 && docker cp compose-quantify-haptic-pixel-olisy3-redis-1:/data/dump.rdb $BACKUP_DIR/redis_$DATE.rdb"
echo "  Saved: $BACKUP_DIR/redis_$DATE.rdb"

# 3. MC data
echo "--- Mission Control ---"
ssh $SERVER "docker cp compose-quantify-haptic-pixel-olisy3-mission-control-1:/app/.data/mission-control.db $BACKUP_DIR/mc_$DATE.db"
echo "  Saved: $BACKUP_DIR/mc_$DATE.db"

# 4. Cleanup old backups (keep last 7)
echo "--- Cleanup ---"
ssh $SERVER "cd $BACKUP_DIR && ls -t phoenix_*.dump | tail -n +8 | xargs -r rm && ls -t redis_*.rdb | tail -n +8 | xargs -r rm && ls -t mc_*.db | tail -n +8 | xargs -r rm"
echo "  Kept last 7 backups"

# 5. Show backup sizes
ssh $SERVER "ls -lh $BACKUP_DIR/*_$DATE* 2>/dev/null"

echo ""
echo "=== Backup Complete ==="
