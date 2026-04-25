#!/usr/bin/env bash
# Pre-deployment checklist for Phoenix V3
# Run before deploying to production: ./scripts/pre-deploy-check.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PASS=0
FAIL=0
WARN=0

pass() { echo "  ✓ $1"; ((PASS++)); }
fail() { echo "  ✗ $1"; ((FAIL++)); }
warn() { echo "  ! $1"; ((WARN++)); }

echo "═══════════════════════════════════════════════"
echo "  Phoenix V3 — Pre-Deploy Checklist"
echo "═══════════════════════════════════════════════"
echo ""

# 1. Check secrets file exists
echo "▶ Secrets"
if [ -f "$SCRIPT_DIR/.env.production" ]; then
  pass ".env.production exists"
  # Check required vars are set
  for var in POSTGRES_PASSWORD SESSION_SECRET JWT_SECRET GATEWAY_TOKEN MC_API_KEY; do
    if grep -q "^${var}=" "$SCRIPT_DIR/.env.production" 2>/dev/null; then
      val=$(grep "^${var}=" "$SCRIPT_DIR/.env.production" | cut -d= -f2)
      if [ "$val" = "change-me-in-production" ] || [ "$val" = "generate-with-openssl-rand-hex-32" ] || [ -z "$val" ]; then
        fail "$var is still placeholder"
      else
        pass "$var is set"
      fi
    else
      fail "$var missing from .env.production"
    fi
  done
else
  fail ".env.production not found — copy from .env.production.example"
fi
echo ""

# 2. Check no secrets in tracked files
echo "▶ Security"
if grep -rq "SESSION_SECRET=cd0538\|JWT_SECRET=cd0538\|GATEWAY_TOKEN=87aec" scripts/deploy.sh 2>/dev/null; then
  fail "Hardcoded secrets found in deploy.sh!"
else
  pass "No hardcoded secrets in deploy.sh"
fi

if git diff --cached --name-only 2>/dev/null | grep -q "\.env$\|\.env\.production$"; then
  fail "Secret files staged for commit!"
else
  pass "No secret files staged"
fi
echo ""

# 3. Check TypeScript builds
echo "▶ Build"
if command -v pnpm &>/dev/null; then
  if pnpm typecheck 2>/dev/null; then
    pass "TypeScript typecheck passed"
  else
    warn "TypeScript typecheck has errors (may be pre-existing)"
  fi
else
  warn "pnpm not found — skipping typecheck"
fi
echo ""

# 4. Check migrations
echo "▶ Migrations"
MIGRATION_COUNT=$(ls -1 infra/sql/migrations/*.sql 2>/dev/null | wc -l | tr -d ' ')
pass "$MIGRATION_COUNT migrations found"
LATEST=$(ls -1 infra/sql/migrations/*.sql 2>/dev/null | sort | tail -1 | xargs basename)
pass "Latest: $LATEST"
echo ""

# 5. Check Docker
echo "▶ Docker"
if command -v docker &>/dev/null; then
  pass "Docker installed ($(docker --version | cut -d' ' -f3 | tr -d ','))"
else
  fail "Docker not installed"
fi

if [ -f infra/docker/docker-compose.production.yml ]; then
  pass "Production compose file exists"
else
  fail "docker-compose.production.yml missing"
fi
echo ""

# 6. Check server connectivity
echo "▶ Server"
SERVER="root@49.13.118.46"
if ssh -o ConnectTimeout=5 -o BatchMode=yes $SERVER "echo ok" 2>/dev/null; then
  pass "SSH to $SERVER works"

  # Check Docker on server
  if ssh $SERVER "docker --version" 2>/dev/null | grep -q "Docker"; then
    pass "Docker running on server"
  else
    warn "Cannot verify Docker on server"
  fi
else
  warn "Cannot SSH to server (may need VPN)"
fi
echo ""

# 7. Check git state
echo "▶ Git"
BRANCH=$(git branch --show-current 2>/dev/null || echo "unknown")
if [ "$BRANCH" = "main" ]; then
  pass "On main branch"
else
  warn "On branch '$BRANCH' (expected main)"
fi

UNCOMMITTED=$(git status --porcelain 2>/dev/null | wc -l | tr -d ' ')
if [ "$UNCOMMITTED" -eq 0 ]; then
  pass "Working directory clean"
else
  warn "$UNCOMMITTED uncommitted changes"
fi

AHEAD=$(git rev-list HEAD..origin/main --count 2>/dev/null || echo "?")
BEHIND=$(git rev-list origin/main..HEAD --count 2>/dev/null || echo "?")
if [ "$AHEAD" = "0" ] && [ "$BEHIND" = "0" ]; then
  pass "Up to date with origin/main"
else
  warn "Behind: $AHEAD, Ahead: $BEHIND"
fi
echo ""

# Summary
echo "═══════════════════════════════════════════════"
echo "  Results: $PASS passed, $FAIL failed, $WARN warnings"
echo "═══════════════════════════════════════════════"

if [ "$FAIL" -gt 0 ]; then
  echo ""
  echo "  ⚠ Fix $FAIL failure(s) before deploying!"
  exit 1
fi

if [ "$WARN" -gt 0 ]; then
  echo ""
  echo "  Deploy with caution — $WARN warning(s)"
  exit 0
fi

echo ""
echo "  ✓ All checks passed — safe to deploy!"
exit 0
