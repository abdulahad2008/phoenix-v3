#!/usr/bin/env bash
# Phoenix V2.0 — Quick Rollback
# Usage: ./scripts/rollback.sh [previous-tag]
set -euo pipefail

PREV_TAG="${1:-}"

echo "=== Phoenix Rollback ==="

if [ -z "$PREV_TAG" ]; then
  echo "Recent tags:"
  git tag --sort=-version:refname | head -5
  echo ""
  read -p "Enter tag to rollback to: " PREV_TAG
fi

echo "Rolling back to: $PREV_TAG"
echo ""
echo "Steps:"
echo "1. Go to Dokploy Dashboard → Phoenix-V2"
echo "2. Set AMT_RELEASE=$PREV_TAG"
echo "3. Click Deploy"
echo "4. Verify health: curl -s http://localhost:8080/health"
echo ""
echo "For prompt rollback (no restart needed):"
echo "  git checkout $PREV_TAG -- prompts/"
echo "  # Runtime reloads registry automatically"
echo ""
echo "=== Rollback instructions generated ==="
