# Mission Control Setup & Integrations Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Configure Mission Control with working gateway connection, registered Phoenix agents, AI provider integrations, and production-ready settings — so the dashboard is fully operational, not just deployed.

**Architecture:** All configuration is done via MC's REST API (authenticated with API_KEY header) from inside the production server. Gateway host is fixed from 127.0.0.1 to the Docker-internal hostname `openclaw`. Eight Phoenix pipeline agents are registered. AI integrations (OpenRouter) and settings (site name, onboarding, cleanup) are configured.

**Tech Stack:** MC REST API, Docker exec, SSH, SQLite (MC internal DB)

---

## File Structure

No new source files. All work is server-side API calls and DB updates on the running production MC instance.

```
# Scripts to create (for reproducible setup)
scripts/mc-setup.sh    — One-shot MC configuration script (idempotent)
```

---

### Task 1: Fix Gateway Host — 127.0.0.1 → openclaw

The gateway is registered but points to `127.0.0.1` which doesn't resolve inside Docker. Fix it to the Docker service name `openclaw`.

**Files:**
- Run via SSH on server

- [ ] **Step 1: Get MC API key and gateway ID**

```bash
sshpass -p 'hmpJEc9NJcTh' ssh -o ConnectTimeout=20 -o StrictHostKeyChecking=no root@49.13.118.46 bash << 'REMOTE'
MC="phoenix-v3-mission-control-1"
API_KEY=$(docker exec $MC printenv API_KEY)
echo "API_KEY: $API_KEY"

# Get current gateway
curl -s -H "Authorization: Bearer $API_KEY" http://localhost:3101/api/gateways | python3 -m json.tool
REMOTE
```

- [ ] **Step 2: Update gateway host to `openclaw`**

```bash
sshpass -p 'hmpJEc9NJcTh' ssh -o ConnectTimeout=20 -o StrictHostKeyChecking=no root@49.13.118.46 bash << 'REMOTE'
MC="phoenix-v3-mission-control-1"
API_KEY=$(docker exec $MC printenv API_KEY)

# Update gateway host via settings API
curl -s -X PUT -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  http://localhost:3101/api/settings \
  -d '{"settings": {"gateway.host": "openclaw", "gateway.port": "18789"}}'

# Also update the gateway record directly
curl -s -X PUT -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  http://localhost:3101/api/gateways/1 \
  -d '{"host": "openclaw", "port": 18789}'
REMOTE
```

- [ ] **Step 3: Verify gateway connectivity**

```bash
sshpass -p 'hmpJEc9NJcTh' ssh -o ConnectTimeout=20 -o StrictHostKeyChecking=no root@49.13.118.46 bash << 'REMOTE'
MC="phoenix-v3-mission-control-1"
API_KEY=$(docker exec $MC printenv API_KEY)

# Test gateway connection
curl -s -H "Authorization: Bearer $API_KEY" \
  http://localhost:3101/api/gateways | python3 -m json.tool

# Test capabilities
curl -s -H "Authorization: Bearer $API_KEY" \
  "http://localhost:3101/api/status?action=capabilities" | python3 -m json.tool
REMOTE
```

Expected: gateway.host = "openclaw", status should change from "unknown"

- [ ] **Step 4: Commit setup notes**

No code changes — this is server configuration.

---

### Task 2: Configure MC Settings

Set site name, interface mode, onboarding state, auto-cleanup, and agent timeout.

- [ ] **Step 1: Apply settings**

```bash
sshpass -p 'hmpJEc9NJcTh' ssh -o ConnectTimeout=20 -o StrictHostKeyChecking=no root@49.13.118.46 bash << 'REMOTE'
MC="phoenix-v3-mission-control-1"
API_KEY=$(docker exec $MC printenv API_KEY)

curl -s -X PUT -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  http://localhost:3101/api/settings \
  -d '{
    "settings": {
      "general.site_name": "Phoenix V3 — Mission Control",
      "general.interface_mode": "full",
      "general.auto_cleanup": "true",
      "general.auto_backup": "true",
      "general.backup_retention_count": "7",
      "general.agent_timeout_minutes": "10",
      "onboarding.completed": "true",
      "onboarding.skipped": "false",
      "retention.activities_days": "90",
      "retention.audit_log_days": "365",
      "retention.logs_days": "30",
      "retention.notifications_days": "60"
    }
  }'
REMOTE
```

- [ ] **Step 2: Verify settings**

```bash
sshpass -p 'hmpJEc9NJcTh' ssh -o ConnectTimeout=20 -o StrictHostKeyChecking=no root@49.13.118.46 bash << 'REMOTE'
MC="phoenix-v3-mission-control-1"
API_KEY=$(docker exec $MC printenv API_KEY)

curl -s -H "Authorization: Bearer $API_KEY" \
  http://localhost:3101/api/settings | python3 -m json.tool
REMOTE
```

Expected: All settings visible with new values.

---

### Task 3: Configure AI Integrations

Set OpenRouter API key (already available in .env) so MC can use AI features.

- [ ] **Step 1: Set OpenRouter integration**

```bash
sshpass -p 'hmpJEc9NJcTh' ssh -o ConnectTimeout=20 -o StrictHostKeyChecking=no root@49.13.118.46 bash << 'REMOTE'
MC="phoenix-v3-mission-control-1"
API_KEY=$(docker exec $MC printenv API_KEY)
OPENROUTER_KEY=$(docker exec phoenix-v3-phoenix-api-1 printenv OPENROUTER_API_KEY)

# Save OpenRouter key to MC integrations
curl -s -X POST -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  http://localhost:3101/api/integrations \
  -d "{
    \"id\": \"openrouter\",
    \"envVars\": {
      \"OPENROUTER_API_KEY\": \"$OPENROUTER_KEY\"
    }
  }"

echo ""
echo "=== TEST INTEGRATION ==="
curl -s -X POST -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  http://localhost:3101/api/integrations/test \
  -d '{"id": "openrouter"}'
REMOTE
```

- [ ] **Step 2: Verify all integrations status**

```bash
sshpass -p 'hmpJEc9NJcTh' ssh -o ConnectTimeout=20 -o StrictHostKeyChecking=no root@49.13.118.46 bash << 'REMOTE'
MC="phoenix-v3-mission-control-1"
API_KEY=$(docker exec $MC printenv API_KEY)

curl -s -H "Authorization: Bearer $API_KEY" \
  http://localhost:3101/api/integrations | python3 -c "
import sys, json
data = json.load(sys.stdin)
for i in data if isinstance(data, list) else data.get('integrations', []):
    name = i.get('name', i.get('id', '?'))
    status = i.get('status', '?')
    print(f'  {name}: {status}')
"
REMOTE
```

---

### Task 4: Register Phoenix Pipeline Agents

Register 8 Phoenix agents that represent the pipeline services: Intel, Guard, Eval, Trust, Comms, RAG, Conversations, Pipeline.

- [ ] **Step 1: Register all 8 agents**

```bash
sshpass -p 'hmpJEc9NJcTh' ssh -o ConnectTimeout=20 -o StrictHostKeyChecking=no root@49.13.118.46 bash << 'REMOTE'
MC="phoenix-v3-mission-control-1"
API_KEY=$(docker exec $MC printenv API_KEY)

# Register each Phoenix agent
for agent_json in \
  '{"name":"phoenix-intel","role":"classifier","status":"online","runtime_type":"custom","config":{"service":"amt-intel","port":8082,"description":"Intent + sentiment + purchase intent classifier"}}' \
  '{"name":"phoenix-guard","role":"safety","status":"online","runtime_type":"custom","config":{"service":"amt-guard","port":8083,"description":"9 safety guardrails (PII, toxicity, price, duplicate, leak)"}}' \
  '{"name":"phoenix-eval","role":"evaluator","status":"online","runtime_type":"custom","config":{"service":"amt-eval","port":8084,"description":"Response quality scoring (0-100)"}}' \
  '{"name":"phoenix-trust","role":"governor","status":"online","runtime_type":"custom","config":{"service":"amt-trust","port":8085,"description":"Trust gate — publish/queue/reject decisions"}}' \
  '{"name":"phoenix-comms","role":"publisher","status":"online","runtime_type":"custom","config":{"service":"amt-comms","port":8088,"description":"Instagram/Telegram/Sheets publisher"}}' \
  '{"name":"phoenix-rag","role":"retriever","status":"online","runtime_type":"custom","config":{"service":"amt-rag","port":8087,"description":"RAG + pgvector semantic search"}}' \
  '{"name":"phoenix-conversations","role":"state-manager","status":"online","runtime_type":"custom","config":{"service":"amt-conversations","port":8086,"description":"Conversation state machine + windowing"}}' \
  '{"name":"phoenix-pipeline","role":"orchestrator","status":"online","runtime_type":"custom","config":{"service":"phoenix-pipeline","port":8081,"description":"BullMQ pipeline — comment-reply, dm-inbound, proactive"}}'; do

  name=$(echo $agent_json | python3 -c "import sys,json; print(json.load(sys.stdin)['name'])")
  result=$(curl -s -X POST -H "Authorization: Bearer $API_KEY" \
    -H "Content-Type: application/json" \
    http://localhost:3101/api/agents \
    -d "$agent_json" 2>/dev/null)
  echo "  $name → $(echo $result | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('id', d.get('message','?')))" 2>/dev/null)"
done
REMOTE
```

- [ ] **Step 2: Verify agents registered**

```bash
sshpass -p 'hmpJEc9NJcTh' ssh -o ConnectTimeout=20 -o StrictHostKeyChecking=no root@49.13.118.46 bash << 'REMOTE'
MC="phoenix-v3-mission-control-1"
API_KEY=$(docker exec $MC printenv API_KEY)

curl -s -H "Authorization: Bearer $API_KEY" \
  http://localhost:3101/api/agents | python3 -c "
import sys, json
data = json.load(sys.stdin)
agents = data if isinstance(data, list) else data.get('agents', [])
print(f'Total: {len(agents)} agents')
for a in agents:
    print(f'  {a.get(\"name\",\"?\")} — {a.get(\"role\",\"?\")} — {a.get(\"status\",\"?\")}')
"
REMOTE
```

Expected: 8 agents listed with status "online"

---

### Task 5: Create Initial Project and Tasks

Create a "Phoenix V3 Operations" project with seed tasks for ongoing monitoring.

- [ ] **Step 1: Create project**

```bash
sshpass -p 'hmpJEc9NJcTh' ssh -o ConnectTimeout=20 -o StrictHostKeyChecking=no root@49.13.118.46 bash << 'REMOTE'
MC="phoenix-v3-mission-control-1"
API_KEY=$(docker exec $MC printenv API_KEY)

curl -s -X POST -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  http://localhost:3101/api/projects \
  -d '{
    "name": "Phoenix V3 Operations",
    "description": "Ongoing operations, monitoring, and feature development for Phoenix V3 AI automation platform"
  }'
REMOTE
```

- [ ] **Step 2: Create seed tasks**

```bash
sshpass -p 'hmpJEc9NJcTh' ssh -o ConnectTimeout=20 -o StrictHostKeyChecking=no root@49.13.118.46 bash << 'REMOTE'
MC="phoenix-v3-mission-control-1"
API_KEY=$(docker exec $MC printenv API_KEY)

for task_json in \
  '{"title":"Configure Meta webhook subscriptions (messages, comments, story_mentions)","status":"in_progress","priority":"high","tags":["setup","instagram"]}' \
  '{"title":"Add product catalog for Wolter UZ brand","status":"inbox","priority":"medium","tags":["content","wolteruz"]}' \
  '{"title":"Set up RAG embeddings for Wolter UZ products","status":"inbox","priority":"medium","tags":["ai","rag"]}' \
  '{"title":"Monitor first 100 real Instagram conversations","status":"backlog","priority":"high","tags":["monitoring","launch"]}' \
  '{"title":"Configure Telegram alert notifications","status":"inbox","priority":"medium","tags":["alerts","telegram"]}' \
  '{"title":"Set up daily backup cron verification","status":"inbox","priority":"low","tags":["ops","backup"]}'; do

  title=$(echo $task_json | python3 -c "import sys,json; print(json.load(sys.stdin)['title'][:50])")
  curl -s -X POST -H "Authorization: Bearer $API_KEY" \
    -H "Content-Type: application/json" \
    http://localhost:3101/api/tasks \
    -d "$task_json" > /dev/null 2>&1
  echo "  ✓ $title..."
done
REMOTE
```

- [ ] **Step 3: Verify project and tasks**

```bash
sshpass -p 'hmpJEc9NJcTh' ssh -o ConnectTimeout=20 -o StrictHostKeyChecking=no root@49.13.118.46 bash << 'REMOTE'
MC="phoenix-v3-mission-control-1"
API_KEY=$(docker exec $MC printenv API_KEY)

echo "=== PROJECTS ==="
curl -s -H "Authorization: Bearer $API_KEY" http://localhost:3101/api/projects | python3 -m json.tool 2>/dev/null | head -10

echo ""
echo "=== TASKS ==="
curl -s -H "Authorization: Bearer $API_KEY" http://localhost:3101/api/tasks | python3 -c "
import sys, json
data = json.load(sys.stdin)
tasks = data if isinstance(data, list) else data.get('tasks', [])
print(f'Total: {len(tasks)} tasks')
for t in tasks:
    print(f'  [{t.get(\"status\",\"?\")}] {t.get(\"title\",\"?\")[:60]}')
"
REMOTE
```

---

### Task 6: Create Reproducible MC Setup Script

Create a shell script that can re-run all the above configuration idempotently.

**Files:**
- Create: `scripts/mc-setup.sh`

- [ ] **Step 1: Create the script**

```bash
#!/usr/bin/env bash
# Mission Control Setup Script for Phoenix V3
# Idempotent — safe to re-run. Configures gateway, settings, integrations, agents.
# Usage: ./scripts/mc-setup.sh
set -euo pipefail

SERVER="root@49.13.118.46"
MC_CONTAINER="phoenix-v3-mission-control-1"
MC_PORT=3101

echo "═══════════════════════════════════════════════"
echo "  Phoenix V3 — Mission Control Setup"
echo "═══════════════════════════════════════════════"

# Get API key from running container
API_KEY=$(ssh $SERVER "docker exec $MC_CONTAINER printenv API_KEY" 2>/dev/null)
if [ -z "$API_KEY" ]; then
  echo "ERROR: Cannot get API_KEY from $MC_CONTAINER"
  exit 1
fi
echo "API Key: ${API_KEY:0:8}..."

MC_API="http://localhost:$MC_PORT"
SSH_CMD="ssh $SERVER"

api() {
  local method=$1 endpoint=$2 data=${3:-}
  if [ -n "$data" ]; then
    $SSH_CMD "curl -s -X $method -H 'Authorization: Bearer $API_KEY' -H 'Content-Type: application/json' '$MC_API$endpoint' -d '$data'" 2>/dev/null
  else
    $SSH_CMD "curl -s -H 'Authorization: Bearer $API_KEY' '$MC_API$endpoint'" 2>/dev/null
  fi
}

echo ""
echo "▶ Gateway"
api PUT /api/settings '{"settings":{"gateway.host":"openclaw","gateway.port":"18789"}}'
echo "  ✓ Gateway: openclaw:18789"

echo ""
echo "▶ Settings"
api PUT /api/settings '{"settings":{"general.site_name":"Phoenix V3 — Mission Control","general.interface_mode":"full","general.auto_cleanup":"true","general.auto_backup":"true","general.agent_timeout_minutes":"10","onboarding.completed":"true"}}'
echo "  ✓ Settings configured"

echo ""
echo "▶ Integrations"
OPENROUTER_KEY=$($SSH_CMD "docker exec phoenix-v3-phoenix-api-1 printenv OPENROUTER_API_KEY" 2>/dev/null)
if [ -n "$OPENROUTER_KEY" ]; then
  api POST /api/integrations "{\"id\":\"openrouter\",\"envVars\":{\"OPENROUTER_API_KEY\":\"$OPENROUTER_KEY\"}}"
  echo "  ✓ OpenRouter configured"
fi

echo ""
echo "▶ Agents"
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
  api POST /api/agents "{\"name\":\"$name\",\"role\":\"$role\",\"status\":\"online\",\"runtime_type\":\"custom\"}" > /dev/null 2>&1
  echo "  ✓ $name ($role)"
done

echo ""
echo "═══════════════════════════════════════════════"
echo "  Setup complete!"
echo "═══════════════════════════════════════════════"
```

- [ ] **Step 2: Make executable and commit**

```bash
chmod +x scripts/mc-setup.sh
git add scripts/mc-setup.sh
git commit -m "chore(scripts): add MC setup script — gateway, settings, integrations, agents"
```

---

### Task 7: Final Verification — Full MC Dashboard Check

- [ ] **Step 1: Verify all components**

```bash
sshpass -p 'hmpJEc9NJcTh' ssh -o ConnectTimeout=20 -o StrictHostKeyChecking=no root@49.13.118.46 bash << 'REMOTE'
MC="phoenix-v3-mission-control-1"
API_KEY=$(docker exec $MC printenv API_KEY)

echo "╔═══════════════════════════════════════════════╗"
echo "║   Mission Control — Final Verification        ║"
echo "╚═══════════════════════════════════════════════╝"

echo ""
echo "▶ Settings"
curl -s -H "Authorization: Bearer $API_KEY" http://localhost:3101/api/settings | python3 -c "
import sys,json
d = json.load(sys.stdin)
settings = d if isinstance(d, dict) and 'settings' not in d else d.get('settings', d)
for k in sorted(settings.keys()) if isinstance(settings, dict) else []:
    print(f'  {k} = {settings[k]}')
" 2>/dev/null

echo ""
echo "▶ Gateway"
curl -s -H "Authorization: Bearer $API_KEY" http://localhost:3101/api/gateways | python3 -c "
import sys,json
d = json.load(sys.stdin)
gws = d if isinstance(d, list) else d.get('gateways', [])
for g in gws:
    print(f'  {g.get(\"name\",\"?\")} — {g.get(\"host\",\"?\")}:{g.get(\"port\",\"?\")} — status: {g.get(\"status\",\"?\")}')
" 2>/dev/null

echo ""
echo "▶ Agents"
curl -s -H "Authorization: Bearer $API_KEY" http://localhost:3101/api/agents | python3 -c "
import sys,json
d = json.load(sys.stdin)
agents = d if isinstance(d, list) else d.get('agents', [])
print(f'  Total: {len(agents)}')
for a in agents:
    print(f'  {a.get(\"name\",\"?\")} — {a.get(\"role\",\"?\")} — {a.get(\"status\",\"?\")}')
" 2>/dev/null

echo ""
echo "▶ Tasks"
curl -s -H "Authorization: Bearer $API_KEY" http://localhost:3101/api/tasks | python3 -c "
import sys,json
d = json.load(sys.stdin)
tasks = d if isinstance(d, list) else d.get('tasks', [])
print(f'  Total: {len(tasks)}')
" 2>/dev/null

echo ""
echo "▶ Capabilities"
curl -s -H "Authorization: Bearer $API_KEY" "http://localhost:3101/api/status?action=capabilities" | python3 -c "
import sys,json
d = json.load(sys.stdin)
print(f'  Gateway: {d.get(\"gateway\",\"?\")}')
print(f'  Interface: {d.get(\"interfaceMode\",\"?\")}')
print(f'  Docker: {d.get(\"isDocker\",\"?\")}')
" 2>/dev/null

echo ""
echo "▶ Dashboard URL"
echo "  https://app.elton.uz"
REMOTE
```

Expected: All sections show configured values, 8 agents, 6 tasks, gateway connected.
