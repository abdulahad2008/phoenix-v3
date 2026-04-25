#!/usr/bin/env bash
# Usage: ./scripts/deploy.sh [services...]
# Examples:
#   ./scripts/deploy.sh                          # Default: phoenix-api pipeline amt-comms
#   ./scripts/deploy.sh phoenix-pipeline         # Single service
#   ./scripts/deploy.sh mc                       # Mission Control only
#   ./scripts/deploy.sh mc phoenix-pipeline      # MC + pipeline
#   ./scripts/deploy.sh all                      # Everything
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

SERVER="root@49.13.118.46"
COMPOSE_DIR="/etc/dokploy/compose/compose-quantify-haptic-pixel-olisy3/code"
MC_BUILD="/tmp/mc-phoenix-build"

echo "=== Phoenix V3 Deploy ==="

PROJ="compose-quantify-haptic-pixel-olisy3"
PGCONTAINER="${PROJ}-postgresql-1"

# Expand 'all' into full service list
SERVICES="${@:-phoenix-api phoenix-pipeline amt-comms}"
if [ "$SERVICES" = "all" ]; then
  SERVICES="mc phoenix-api phoenix-pipeline amt-comms amt-intel amt-guard amt-eval amt-trust amt-rag amt-conversations"
fi

DEPLOY_MC=false
if echo "$SERVICES" | grep -qE "mc|mission-control"; then
  DEPLOY_MC=true
  SERVICES=$(echo "$SERVICES" | sed 's/mc//g; s/mission-control//g' | xargs)
fi

# 1. Sync code (exclude .env)
echo "--- Syncing code ---"
rsync -az --exclude=node_modules --exclude=.next --exclude=.data --exclude=.env --exclude=.git \
  /Users/owner/phoenix-v3/ $SERVER:$COMPOSE_DIR/

# 2. Sync .env to server (secrets loaded from local file, never hardcoded)
echo "--- Syncing .env ---"
ENV_FILE="${SCRIPT_DIR}/.env.production"
if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: $ENV_FILE not found. Copy scripts/.env.production.example and fill in values."
  exit 1
fi
ssh $SERVER "
cd $COMPOSE_DIR
cp .env .env.backup.\$(date +%s) 2>/dev/null || true
"
# Upload base secrets
scp "$ENV_FILE" $SERVER:$COMPOSE_DIR/.env
# Append runtime secrets from running containers
ssh $SERVER "
cd $COMPOSE_DIR
for var in OPENROUTER_API_KEY META_VERIFY_TOKEN META_APP_SECRET META_ACCESS_TOKEN INSTAGRAM_BUSINESS_ACCOUNT_ID GOOGLE_SHEETS_SERVICE_ACCOUNT; do
  val=\$(docker exec ${PROJ}-amt-comms-1 printenv \$var 2>/dev/null || docker exec ${PROJ}-phoenix-pipeline-1 printenv \$var 2>/dev/null)
  [ -n \"\$val\" ] && echo \"\$var=\$val\" >> .env
done
MC_S=\$(grep MC_SECRET /etc/dokploy/compose/compose-parse-mobile-application-xsucl2/code/.env 2>/dev/null | cut -d= -f2)
echo \"MC_SECRET=\$MC_S\" >> .env
"

# 3. Run pending migrations
echo "--- Running migrations ---"
ssh $SERVER "docker exec $PGCONTAINER psql -U phoenix -d phoenix -c 'SELECT 1 FROM lead_events LIMIT 0' 2>/dev/null" && echo "  Migration 009 already applied" || \
  (ssh $SERVER "docker cp $COMPOSE_DIR/infra/sql/migrations/009_create_lead_events.sql $PGCONTAINER:/tmp/ && docker exec $PGCONTAINER psql -U phoenix -d phoenix -f /tmp/009_create_lead_events.sql" && echo "  Migration 009 applied")

# 4. Build and deploy MC (if requested)
if [ "$DEPLOY_MC" = true ]; then
  echo "--- Building Mission Control ---"
  rsync -az --exclude=node_modules --exclude=.next --exclude=.data --exclude=.git \
    /Users/owner/phoenix-v3/apps/dashboard/ $SERVER:$MC_BUILD/
  ssh $SERVER "cd $MC_BUILD && docker build -t mission-control-phoenix:latest . 2>&1 | tail -3"
  ssh $SERVER "cd $COMPOSE_DIR/infra/docker && docker compose -f docker-compose.production.yml -p $PROJ --env-file ../../.env up -d --force-recreate mission-control"
  echo "--- MC deployed ---"
fi

# If no phoenix services remain, skip phoenix steps
if [ -z "$SERVICES" ]; then
  echo "=== Deploy Complete ==="
  exit 0
fi

# 5. Build and deploy phoenix services
echo "--- Building: $SERVICES ---"
ssh $SERVER "cd $COMPOSE_DIR/infra/docker && docker compose -f docker-compose.production.yml -p $PROJ --env-file ../../.env build --no-cache $SERVICES && docker compose -f docker-compose.production.yml -p $PROJ --env-file ../../.env up -d --force-recreate $SERVICES"

# 6. Sync trust count
echo "--- Syncing trust ---"
ssh $SERVER "for i in \$(seq 1 50); do docker exec ${PROJ}-phoenix-api-1 wget -qO- --post-data='' http://amt-trust:8085/approve/wolteruz 2>/dev/null; done"

echo "=== Deploy Complete ==="
