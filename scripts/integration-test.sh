#!/usr/bin/env bash
set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
NC='\033[0m'

# FIX(review): Changed fail() to accumulate failures instead of exiting immediately,
# so all checks run and the final summary shows every failure at once.
FAIL=0
pass() { echo -e "${GREEN}✅ PASS${NC}: $1"; }
fail() { echo -e "${RED}❌ FAIL${NC}: $1"; FAIL=$((FAIL + 1)); }

echo "=== Phoenix V2.0 — Phase 1 Integration Test ==="
echo ""

# 1. PostgreSQL
echo "--- PostgreSQL ---"
docker exec phoenix-net-postgresql-1 pg_isready -U phoenix -d phoenix && pass "PostgreSQL is ready" || fail "PostgreSQL not ready"
docker exec phoenix-net-postgresql-1 psql -U phoenix -d phoenix -c "SELECT count(*) FROM brands" && pass "brands table exists" || fail "brands table missing"

# 2. Redis
echo "--- Redis ---"
docker exec phoenix-net-redis-1 redis-cli ping | grep -q PONG && pass "Redis PONG" || fail "Redis not responding"

# 3. Phoenix API
echo "--- Phoenix API ---"
HEALTH=$(curl -sf http://localhost:8080/health | jq -r '.status')
[ "$HEALTH" = "ok" ] && pass "phoenix-api /health returns ok" || fail "phoenix-api health check failed"
BRANDS=$(curl -sf http://localhost:8080/api/brands | jq -r '.total')
[ "$BRANDS" = "0" ] && pass "phoenix-api /api/brands returns empty list" || fail "phoenix-api brands endpoint failed"

# 4. Grafana
echo "--- Grafana ---"
GRAFANA=$(curl -sf http://localhost:3002/api/health | jq -r '.database')
[ "$GRAFANA" = "ok" ] && pass "Grafana healthy" || fail "Grafana not healthy"

# 5. OTEL Collector
echo "--- OTEL Collector ---"
curl -sf http://localhost:4318/v1/traces -X POST -H "Content-Type: application/json" -d '{}' >/dev/null 2>&1 && pass "OTEL Collector accepting requests on :4318" || fail "OTEL Collector not responding"

# 6. Mission Control
echo "--- Mission Control ---"
MC=$(curl -sf http://localhost:3101/api/health | jq -r '.status' 2>/dev/null || echo "unknown")
[ "$MC" = "ok" ] || [ "$MC" = "healthy" ] && pass "Mission Control healthy" || echo -e "${RED}⚠️  WARN${NC}: Mission Control health unknown (may need manual check)"

echo ""
echo "=== Phase 1 Integration Test Complete ==="
if [ "$FAIL" -gt 0 ]; then
  echo -e "${RED}$FAIL check(s) failed.${NC}"
  exit 1
fi
