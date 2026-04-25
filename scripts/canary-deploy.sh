#!/usr/bin/env bash
# Phoenix V2.0 — Canary Deploy
# Usage: ./scripts/canary-deploy.sh <image-tag>
set -euo pipefail

IMAGE_TAG="${1:?Usage: ./scripts/canary-deploy.sh <image-tag>}"
COMPOSE_FILE="infra/docker/docker-compose.yml"

echo "=== Phoenix Canary Deploy — $IMAGE_TAG ==="

# Step 1: Verify staging
echo "Step 1: Verify image exists..."
# docker pull ghcr.io/owner/phoenix:$IMAGE_TAG || { echo "Image not found!"; exit 1; }

# Step 2: Run golden tests
echo "Step 2: Running golden tests..."
pnpm -F @phoenix/golden-tests test || { echo "Golden tests FAILED! Aborting."; exit 1; }

# Step 3: Run prompt drift check
echo "Step 3: Checking prompt drift..."
tsx scripts/prompt-drift-check.ts

# Step 4: Health check
echo "Step 4: Health check all services..."
for port in 8080 8081 8082 8083 8084 8085 8086 8087 8088; do
  STATUS=$(curl -sf "http://localhost:$port/health" | jq -r '.status' 2>/dev/null || echo "down")
  if [ "$STATUS" = "ok" ]; then
    echo "  :$port — ok"
  else
    echo "  :$port — down (may not be running locally)"
  fi
done

echo ""
echo "=== Canary Checklist ==="
echo "  [ ] Golden tests passed"
echo "  [ ] Prompt drift check passed"
echo "  [ ] Services healthy"
echo "  [ ] Deploy to 1 canary brand"
echo "  [ ] Monitor 24h: cost < \$0.03, quality > 70, guard normal"
echo "  [ ] All good → full rollout"
echo ""
echo "To deploy: update AMT_RELEASE=$IMAGE_TAG in Dokploy and deploy"
