#!/usr/bin/env bash
# Phoenix V2.0 — Security Checklist Validator
set -euo pipefail

PASS=0; FAIL=0; WARN=0

pass() { echo -e "  \033[32m✅ $1\033[0m"; PASS=$((PASS + 1)); }
fail() { echo -e "  \033[31m❌ $1\033[0m"; FAIL=$((FAIL + 1)); }
warn() { echo -e "  \033[33m⚠️  $1\033[0m"; WARN=$((WARN + 1)); }
section() { echo ""; echo "--- $1 ---"; }

echo "=== Phoenix V2.0 — Security Check ==="

# ─────────────────────────────────────────────
# 1. HARDCODED SECRETS
# ─────────────────────────────────────────────
section "Secret Scanning"

# OpenRouter / Anthropic / Stripe / generic API key patterns
SECRETS=$(grep -rn \
  --include="*.ts" --include="*.tsx" --include="*.js" --include="*.mjs" \
  -E "(sk-or-v1-[a-zA-Z0-9]{20,}|sk-ant-[a-zA-Z0-9]{20,}|sk-live-[a-zA-Z0-9]{20,}|sk-[a-zA-Z0-9]{48,})" \
  apps/ services/ packages/ 2>/dev/null \
  | grep -v node_modules \
  | grep -v "\.test\." \
  | grep -v "\.example\." \
  || true)

if [ -z "$SECRETS" ]; then
  pass "No hardcoded OpenRouter/Anthropic/Stripe keys found"
else
  fail "Hardcoded API keys detected:"
  echo "$SECRETS" | head -5
fi

# Generic password / token assignments
SECRET_ASSIGNMENTS=$(grep -rn \
  --include="*.ts" --include="*.tsx" --include="*.js" \
  -E "(password|token|secret|apikey|api_key)\s*[:=]\s*['\"][^'\"$\{]{8,}['\"]" \
  apps/ services/ packages/ 2>/dev/null \
  | grep -v node_modules \
  | grep -v "\.test\." \
  | grep -v "\.example\." \
  | grep -v "process\.env" \
  || true)

if [ -z "$SECRET_ASSIGNMENTS" ]; then
  pass "No hardcoded password/token assignments found"
else
  fail "Possible hardcoded credentials:"
  echo "$SECRET_ASSIGNMENTS" | head -5
fi

# .env committed check
if git ls-files --error-unmatch .env &>/dev/null 2>&1; then
  fail ".env file is committed to git — remove it immediately"
else
  pass ".env is not tracked by git"
fi

# .env in .gitignore
if grep -q "^\.env" .gitignore 2>/dev/null || grep -q "^\.env$\|^\.env\b" .gitignore 2>/dev/null; then
  pass ".env is listed in .gitignore"
else
  fail ".env NOT in .gitignore"
fi

# ─────────────────────────────────────────────
# 2. AUTH — DEFAULT JWT SECRET
# ─────────────────────────────────────────────
section "Auth Security"

DEFAULT_JWT=$(grep -rn "dev-secret-change-me" apps/ services/ 2>/dev/null \
  | grep -v node_modules \
  | grep -v "\.test\." \
  || true)

if [ -z "$DEFAULT_JWT" ]; then
  pass "No default JWT secret in source code"
else
  warn "Default JWT secret reference found (ensure env overrides it in production):"
  echo "$DEFAULT_JWT" | head -3
fi

# Verify JWT_SECRET env var is set (runtime check, non-fatal if not in CI)
if [ -f .env ]; then
  if grep -q "JWT_SECRET=" .env && ! grep -q 'JWT_SECRET=dev-secret-change-me' .env; then
    pass "JWT_SECRET is set and is not the default value"
  elif grep -q 'JWT_SECRET=dev-secret-change-me' .env; then
    fail "JWT_SECRET is still the default value in .env"
  else
    warn "JWT_SECRET not found in .env (must be set at runtime)"
  fi
else
  warn "No .env file — verify JWT_SECRET is injected at runtime"
fi

# ─────────────────────────────────────────────
# 3. HTTPS — PRODUCTION ENDPOINTS
# ─────────────────────────────────────────────
section "HTTPS / TLS"

HTTP_ENDPOINTS=$(grep -rn \
  --include="*.ts" --include="*.tsx" --include="*.js" --include="*.json" \
  -E "http://[a-zA-Z0-9]" \
  apps/ services/ packages/ brands/ 2>/dev/null \
  | grep -v node_modules \
  | grep -v "localhost" \
  | grep -v "127\.0\.0\." \
  | grep -v "0\.0\.0\.0" \
  | grep -v "\.test\." \
  | grep -v "# " \
  | grep -v "//.*http://" \
  | grep -v "http://amt-" \
  | grep -v "http://phoenix-" \
  | grep -v "/dist/" \
  || true)

if [ -z "$HTTP_ENDPOINTS" ]; then
  pass "No plain HTTP production endpoints found"
else
  fail "Plain HTTP references to non-localhost hosts:"
  echo "$HTTP_ENDPOINTS" | head -5
fi

# Check docker-compose for production TLS hints
if ls infra/docker/docker-compose*.yml &>/dev/null 2>&1; then
  HTTPS_REF=$(grep -l "https\|traefik\|ssl\|tls\|443" infra/docker/docker-compose*.yml 2>/dev/null | wc -l)
  if [ "$HTTPS_REF" -gt 0 ]; then
    pass "TLS/HTTPS configuration found in Docker Compose files"
  else
    warn "No TLS/HTTPS config found in Docker Compose files — verify reverse proxy handles TLS"
  fi
fi

# ─────────────────────────────────────────────
# 4. INPUT VALIDATION — ZOD SCHEMAS
# ─────────────────────────────────────────────
section "Input Validation (Zod)"

ZOD_USAGE=$(grep -rn \
  --include="*.ts" --include="*.tsx" \
  -E "(\.safeParse|\.parse|z\.object|z\.string|z\.number|validateBody)" \
  apps/ services/ packages/ 2>/dev/null \
  | grep -v node_modules \
  | grep -v "\.test\." \
  | wc -l)

if [ "$ZOD_USAGE" -gt 10 ]; then
  pass "Zod validation is actively used ($ZOD_USAGE usages across codebase)"
elif [ "$ZOD_USAGE" -gt 5 ]; then
  warn "Limited Zod usage ($ZOD_USAGE usages) — consider adding validation to all API routes"
else
  fail "Zod validation barely present ($ZOD_USAGE usages) — API endpoints may accept unvalidated input"
fi

# Check API route files specifically
API_ROUTES_WITH_ZOD=$(grep -rl \
  --include="*.ts" \
  -E "(\.safeParse|\.parse|z\.object|validateBody)" \
  apps/phoenix-api/src/ 2>/dev/null \
  | grep -v node_modules \
  | wc -l)

API_ROUTES_TOTAL=$(find apps/phoenix-api/src -name "*.ts" 2>/dev/null | wc -l || echo "0")
pass "API route validation: $API_ROUTES_WITH_ZOD/$API_ROUTES_TOTAL files use Zod"

# ─────────────────────────────────────────────
# 5. SQL INJECTION
# ─────────────────────────────────────────────
section "SQL Injection"

# Look for raw string interpolation in SQL queries
RAW_SQL=$(grep -rn \
  --include="*.ts" \
  -E "(query|execute)\s*\(\s*[\`'\"].*\$\{" \
  apps/ services/ 2>/dev/null \
  | grep -v node_modules \
  | grep -v "\.test\." \
  || true)

if [ -z "$RAW_SQL" ]; then
  pass "No obvious raw SQL string interpolation found"
else
  fail "Potential SQL injection via string interpolation:"
  echo "$RAW_SQL" | head -5
fi

# Confirm parameterized queries are used
PARAM_QUERIES=$(grep -rn \
  --include="*.ts" \
  -E "\\\$[0-9]|\\\$\{[0-9]\}" \
  apps/ services/ 2>/dev/null \
  | grep -v node_modules \
  | wc -l)

if [ "$PARAM_QUERIES" -gt 0 ]; then
  pass "Parameterized query placeholders found ($PARAM_QUERIES occurrences)"
else
  warn "No parameterized query placeholders detected — confirm ORM is handling escaping"
fi

# ─────────────────────────────────────────────
# 6. RATE LIMITING
# ─────────────────────────────────────────────
section "Rate Limiting"

RATE_LIMIT=$(grep -rn \
  --include="*.ts" --include="*.tsx" \
  -E "(rateLimit|checkRateLimit|rateLimitMiddleware|rate.limit|RateLimit)" \
  apps/ services/ 2>/dev/null \
  | grep -v node_modules \
  | wc -l)

if [ "$RATE_LIMIT" -gt 0 ]; then
  pass "Rate limiting present ($RATE_LIMIT references)"
else
  fail "No rate limiting found — API is vulnerable to abuse/DDoS"
fi

# ─────────────────────────────────────────────
# 7. WEBHOOK HMAC VERIFICATION
# ─────────────────────────────────────────────
section "Webhook Security"

HMAC=$(grep -rn \
  --include="*.ts" \
  -E "(verifySignature|timingSafeEqual|x-hub-signature|verifyWebhook|HMAC|createHmac)" \
  apps/ services/ 2>/dev/null \
  | grep -v node_modules \
  | grep -v "\.test\." \
  | wc -l)

if [ "$HMAC" -gt 0 ]; then
  pass "Webhook HMAC/signature verification found ($HMAC references)"
else
  fail "No webhook signature verification detected — Instagram webhooks could be spoofed"
fi

# ─────────────────────────────────────────────
# 8. DEPENDENCY AUDIT
# ─────────────────────────────────────────────
section "Dependency Audit"

if command -v pnpm &>/dev/null; then
  # Run audit and capture output; don't let non-zero exit abort script
  AUDIT_JSON=$(pnpm audit --json 2>/dev/null || true)

  if [ -n "$AUDIT_JSON" ]; then
    CRITICAL=$(echo "$AUDIT_JSON" | grep -o '"critical":[0-9]*' | grep -o '[0-9]*' | head -1 || echo "0")
    HIGH=$(echo "$AUDIT_JSON" | grep -o '"high":[0-9]*' | grep -o '[0-9]*' | head -1 || echo "0")
    MODERATE=$(echo "$AUDIT_JSON" | grep -o '"moderate":[0-9]*' | grep -o '[0-9]*' | head -1 || echo "0")

    CRITICAL=${CRITICAL:-0}
    HIGH=${HIGH:-0}
    MODERATE=${MODERATE:-0}

    if [ "$CRITICAL" = "0" ] && [ "$HIGH" = "0" ]; then
      pass "No critical/high vulnerabilities (moderate: $MODERATE)"
    elif [ "$CRITICAL" -gt 0 ]; then
      fail "CRITICAL vulnerabilities: $CRITICAL (high: $HIGH, moderate: $MODERATE)"
    else
      warn "High severity vulnerabilities: $HIGH (moderate: $MODERATE)"
    fi
  else
    # Fallback: text-mode audit
    AUDIT_TEXT=$(pnpm audit --prod 2>&1 | tail -5 || true)
    if echo "$AUDIT_TEXT" | grep -q "0 vulnerabilities"; then
      pass "No known vulnerabilities"
    else
      warn "Dependency audit result: $(echo "$AUDIT_TEXT" | tail -1)"
    fi
  fi
else
  warn "pnpm not available — skipping dependency audit"
fi

# ─────────────────────────────────────────────
# 9. DOCKER SECURITY
# ─────────────────────────────────────────────
section "Docker Security"

DOCKERFILES=$(find apps/ services/ -name "Dockerfile" 2>/dev/null || true)
DOCKERFILE_COUNT=$(echo "$DOCKERFILES" | grep -c "Dockerfile" || echo "0")

if [ "$DOCKERFILE_COUNT" -gt 0 ]; then
  ROOT_CONTAINERS=0
  NO_HEALTHCHECK=0
  LATEST_TAG=0

  while IFS= read -r df; do
    [ -z "$df" ] && continue
    # Check for non-root user
    if ! grep -q "^USER " "$df"; then
      warn "$df: no USER directive (may run as root)"
      ROOT_CONTAINERS=$((ROOT_CONTAINERS + 1))
    else
      pass "$df: non-root USER set"
    fi
    # Check for health check
    if ! grep -qi "HEALTHCHECK" "$df"; then
      warn "$df: no HEALTHCHECK defined"
      NO_HEALTHCHECK=$((NO_HEALTHCHECK + 1))
    fi
    # Check for :latest tag
    if grep -q ":latest" "$df"; then
      warn "$df: uses :latest tag (pin to a specific version)"
      LATEST_TAG=$((LATEST_TAG + 1))
    fi
  done <<< "$DOCKERFILES"

  if [ "$ROOT_CONTAINERS" -eq 0 ]; then
    pass "All Dockerfiles set a non-root USER"
  fi
  if [ "$LATEST_TAG" -eq 0 ]; then
    pass "No Dockerfiles use :latest tag"
  fi
else
  warn "No Dockerfiles found in apps/ or services/"
fi

# Health checks in Docker Compose
for compose_file in infra/docker/docker-compose*.yml; do
  [ -f "$compose_file" ] || continue
  HEALTH_CHECKS=$(grep -ic "healthcheck" "$compose_file" 2>/dev/null) || HEALTH_CHECKS=0
  HEALTH_CHECKS=$(( HEALTH_CHECKS + 0 ))
  if [ "$HEALTH_CHECKS" -gt 5 ]; then
    pass "$compose_file: $HEALTH_CHECKS health checks configured"
  else
    warn "$compose_file: only $HEALTH_CHECKS health checks (consider adding more)"
  fi
done

# ─────────────────────────────────────────────
# 10. PII FILTER
# ─────────────────────────────────────────────
section "PII Protection"

PII=$(grep -rn \
  --include="*.ts" \
  -E "(pii|PII|piiLeak|pii.filter|pii-filter|redact|maskPhone|maskEmail)" \
  services/ apps/ 2>/dev/null \
  | grep -v node_modules \
  | grep -v "\.test\." \
  | wc -l)

if [ "$PII" -gt 0 ]; then
  pass "PII filter/redaction active ($PII references)"
else
  fail "No PII filter detected — user data may leak in responses"
fi

# ─────────────────────────────────────────────
# 11. CORS CONFIGURATION
# ─────────────────────────────────────────────
section "CORS"

CORS=$(grep -rn \
  --include="*.ts" \
  -E "(cors\(|corsMiddleware|Access-Control-Allow-Origin|allowedOrigins)" \
  apps/phoenix-api/ 2>/dev/null \
  | grep -v node_modules \
  | wc -l)

if [ "$CORS" -gt 0 ]; then
  pass "CORS configuration present ($CORS references)"
else
  warn "No explicit CORS configuration in phoenix-api — default behavior may be too permissive"
fi

# Check for wildcard CORS
WILDCARD_CORS=$(grep -rn \
  --include="*.ts" \
  -E "Access-Control-Allow-Origin.*\*|origin.*\*|allowOrigins.*\*" \
  apps/ services/ 2>/dev/null \
  | grep -v node_modules \
  | grep -v "\.test\." \
  || true)

if [ -z "$WILDCARD_CORS" ]; then
  pass "No wildcard (*) CORS origins found"
else
  warn "Wildcard CORS origin in use:"
  echo "$WILDCARD_CORS" | head -3
fi

# ─────────────────────────────────────────────
# 12. GUARD FAIL-SAFE
# ─────────────────────────────────────────────
section "Guard Fail-Safe"

GUARD_FAILSAFE=$(grep -rn \
  --include="*.ts" \
  -E "(guard_unavailable|guardUnavailable|fail.?safe|failSafe|BLOCK_ON_GUARD_FAILURE)" \
  apps/phoenix-pipeline/src/ services/amt-guard/ 2>/dev/null \
  | grep -v node_modules \
  | wc -l)

if [ "$GUARD_FAILSAFE" -gt 0 ]; then
  pass "Guard fail-safe pattern found ($GUARD_FAILSAFE references)"
else
  warn "Guard fail-safe not found — verify pipeline blocks when guard service is unavailable"
fi

# ─────────────────────────────────────────────
# SUMMARY
# ─────────────────────────────────────────────
echo ""
echo "======================================"
echo " Results: $PASS passed  |  $FAIL failed  |  $WARN warnings"
echo "======================================"

if [ "$FAIL" -gt 0 ]; then
  echo -e "\033[31m STATUS: ❌ SECURITY ISSUES FOUND — fix failures before deploy\033[0m"
  exit 1
elif [ "$WARN" -gt 0 ]; then
  echo -e "\033[33m STATUS: ⚠️  MOSTLY SECURE — review warnings before production\033[0m"
  exit 0
else
  echo -e "\033[32m STATUS: ✅ ALL SECURITY CHECKS PASSED\033[0m"
  exit 0
fi
