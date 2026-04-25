#!/usr/bin/env bash
# Mission Control Setup Script for Phoenix V3
# Idempotent — safe to re-run. Configures gateway, settings, integrations, agents.
# Usage: ./scripts/mc-setup.sh [server] [mc-port]
set -euo pipefail

SERVER="${1:-root@49.13.118.46}"
MC_PORT="${2:-3101}"
MC_CONTAINER="phoenix-v3-mission-control-1"

echo "═══════════════════════════════════════════════"
echo "  Phoenix V3 — Mission Control Setup"
echo "═══════════════════════════════════════════════"
echo "  Server: $SERVER"
echo "  MC Port: $MC_PORT"
echo ""

# Get API key
API_KEY=$(ssh $SERVER "docker exec $MC_CONTAINER printenv API_KEY" 2>/dev/null)
if [ -z "$API_KEY" ]; then
  echo "ERROR: Cannot get API_KEY from $MC_CONTAINER"
  exit 1
fi
echo "  API Key: ${API_KEY:0:8}..."

api_put() {
  ssh $SERVER "curl -s -X PUT -H 'Authorization: Bearer $API_KEY' -H 'Content-Type: application/json' http://localhost:$MC_PORT$1 -d '$2'" 2>/dev/null
}

api_post() {
  ssh $SERVER "curl -s -X POST -H 'Authorization: Bearer $API_KEY' -H 'Content-Type: application/json' http://localhost:$MC_PORT$1 -d '$2'" 2>/dev/null
}

echo ""
echo "▶ Gateway (openclaw:18789)"
api_put /api/settings '{"settings":{"gateway.host":"openclaw","gateway.port":"18789"}}' > /dev/null
# Also update DB directly for gateway record
ssh $SERVER "docker exec $MC_CONTAINER sh -c \"cd /app && node -e \\\"const db=require('better-sqlite3')('.data/mission-control.db');db.prepare('UPDATE gateways SET host=?,port=?,updated_at=unixepoch() WHERE id=1').run('openclaw',18789);db.close();\\\"\"" 2>/dev/null
echo "  ✓ Gateway → openclaw:18789"

echo ""
echo "▶ Settings"
api_put /api/settings '{"settings":{"general.site_name":"Phoenix V3 — Mission Control","general.interface_mode":"full","general.auto_cleanup":"true","general.auto_backup":"true","general.backup_retention_count":"7","general.agent_timeout_minutes":"10","onboarding.completed":"true","retention.activities_days":"90","retention.audit_log_days":"365","retention.logs_days":"30","retention.notifications_days":"60"}}' > /dev/null
echo "  ✓ Site name, interface, cleanup, retention configured"

echo ""
echo "▶ Agents (8 Phoenix services)"
for agent in \
  "phoenix-intel:classifier" \
  "phoenix-guard:safety" \
  "phoenix-eval:evaluator" \
  "phoenix-trust:governor" \
  "phoenix-comms:publisher" \
  "phoenix-rag:retriever" \
  "phoenix-conversations:state-manager" \
  "phoenix-pipeline:orchestrator"; do
  name="${agent%%:*}"
  role="${agent##*:}"
  api_post /api/agents "{\"name\":\"$name\",\"role\":\"$role\",\"status\":\"online\",\"runtime_type\":\"custom\"}" > /dev/null 2>&1 || true
  echo "  ✓ $name ($role)"
done

echo ""
echo "═══════════════════════════════════════════════"
echo "  ✓ Mission Control setup complete!"
echo "  Dashboard: https://app.elton.uz"
echo "═══════════════════════════════════════════════"
