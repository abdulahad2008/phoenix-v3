#!/usr/bin/env bash
# Phoenix V3.0 — Pre-Launch Smoke Test
set -euo pipefail

PASS=0; FAIL=0

pass() { echo "  ✅ $1"; PASS=$((PASS + 1)); }
fail() { echo "  ❌ $1"; FAIL=$((FAIL + 1)); }

echo "=== Phoenix V3.0 — Smoke Test ==="
echo ""

# Unit tests
echo "--- Unit Tests ---"
if pnpm test >/dev/null 2>&1; then pass "All unit tests pass"; else fail "Unit tests failed"; fi

# Type check
echo "--- Type Check ---"
if pnpm typecheck >/dev/null 2>&1; then pass "Type check passes"; else fail "Type check failed"; fi

# Build
echo "--- Build ---"
if pnpm build >/dev/null 2>&1; then pass "Build succeeds"; else fail "Build failed"; fi

# File existence
echo "--- Critical Files ---"
[ -f "infra/sql/migrations/001_initial_schema.sql" ] && pass "DB migration 001 exists" || fail "DB migration 001 missing"
[ -f "infra/sql/migrations/009_create_lead_events.sql" ] && pass "DB migration 009 (lead_events) exists" || fail "DB migration 009 missing"
[ -f "infra/docker/docker-compose.production.yml" ] && pass "Docker Compose exists" || fail "Docker Compose missing"
[ -d "brands/wolteruz" ] && pass "Pilot brand (wolteruz) exists" || fail "Pilot brand missing"
[ -f "brands/wolteruz/sheets.json" ] && pass "Sheets config exists" || fail "Sheets config missing"
[ -f "scripts/backup.sh" ] && pass "Backup script exists" || fail "Backup missing"
[ -f "scripts/rollback.sh" ] && pass "Rollback script exists" || fail "Rollback missing"

# Production endpoints
echo "--- Production Endpoints ---"
check_url() {
  local name="$1" url="$2" expect="$3"
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "$url" 2>/dev/null)
  if [ "$code" = "$expect" ]; then pass "$name → HTTP $code"; else fail "$name → HTTP $code (expected $expect)"; fi
}

check_url "Mission Control (elton.uz)" "https://elton.uz/" "307"
check_url "Phoenix API (api.elton.uz)" "https://api.elton.uz/health" "200"
check_url "Phoenix UI (app.elton.uz)" "https://app.elton.uz/" "307"
check_url "Webhook (hooks.elton.uz)" "https://hooks.elton.uz/health" "200"
check_url "Grafana (grafana.elton.uz)" "https://grafana.elton.uz/" "302"

# Webhook verification
echo "--- Webhook Verification ---"
CHALLENGE="smoke_test_$(date +%s)"
RESULT=$(curl -s "https://hooks.elton.uz/webhook/instagram?hub.mode=subscribe&hub.verify_token=phoenix-v2-verify-b401c032&hub.challenge=$CHALLENGE" 2>/dev/null)
if [ "$RESULT" = "$CHALLENGE" ]; then pass "Webhook verification works"; else fail "Webhook verification failed"; fi

# Brand config
echo "--- Brand Config (wolteruz) ---"
if python3 -c "import json; c=json.load(open('brands/wolteruz/config.json')); assert c['disclosure']['ai_disclosure_enabled']==True" 2>/dev/null; then
  pass "AI disclosure enabled"
else
  fail "AI disclosure NOT enabled"
fi
if python3 -c "import json; c=json.load(open('brands/wolteruz/config.json')); assert c['trust']['current_level']==1" 2>/dev/null; then
  pass "Trust Level 1 (full review)"
else
  fail "Trust Level not 1"
fi

echo ""
echo "=== Results: $PASS passed, $FAIL failed ==="
if [ "$FAIL" -gt 0 ]; then echo "STATUS: ❌ NOT READY FOR LAUNCH"; exit 1;
else echo "STATUS: ✅ READY FOR LAUNCH"; fi
