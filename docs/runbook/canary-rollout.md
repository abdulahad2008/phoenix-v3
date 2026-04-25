# Canary Rollout Runbook

## Pre-Deploy
1. `pnpm test` — all tests pass
2. `pnpm -F @phoenix/golden-tests test` — golden tests pass
3. `tsx scripts/prompt-drift-check.ts` — no accuracy drops
4. `tsx scripts/embedding-health-check.ts` — RAG accuracy OK

## Deploy to Staging
1. Build: `docker build -t phoenix:$TAG .`
2. Push: `docker push ghcr.io/owner/phoenix:$TAG`
3. Deploy staging: update tag in Dokploy staging project

## Canary (1 brand)
1. Enable canary brand in config
2. Monitor 24h:
   - Cost/response < $0.03
   - Quality avg > 70
   - Guard block rate < 15%
   - p95 latency < 10s
3. Check Grafana dashboards

## Full Rollout
1. All canary metrics green
2. Update production tag
3. Deploy via Dokploy
4. Monitor 1h post-deploy

## Rollback Triggers
- Service restart-loop
- Guard rejection > 15% (1h)
- Quality < 70 (sharp drop)
- p95 latency > 10s
- Cost/response > $0.05

## Rollback Steps
1. `./scripts/rollback.sh <previous-tag>`
2. Follow instructions
3. Verify health endpoints
