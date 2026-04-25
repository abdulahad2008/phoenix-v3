# Go-Live Checklist — Phoenix V3.0

## Pre-Launch

### Tests
- [ ] `pnpm test` — barcha testlar pass
- [ ] `pnpm typecheck` — type errorlar yo'q
- [ ] `pnpm build` — barcha packagelar build bo'ladi

### Infrastructure
- [ ] Server (49.13.118.46) healthy va accessible
- [ ] PostgreSQL running + barcha migrationlar applied (001-009)
- [ ] Redis running
- [ ] SSL certificates valid (elton.uz, app.elton.uz, api.elton.uz)

### Conversion Tracking (yangi)
- [ ] Google Cloud Console'da Service Account yaratilgan
- [ ] Google Sheets API enabled
- [ ] `GOOGLE_SHEETS_SERVICE_ACCOUNT` env var serverga qo'shilgan
- [ ] `009_create_lead_events.sql` migration applied

### Brand Setup
- [ ] `brands/wolteruz/config.json` — channels enabled
- [ ] `brands/wolteruz/sheets.json` — `enabled: true`
- [ ] KB populated (mahsulotlar, narxlar)
- [ ] Instagram token configured (`META_ACCESS_TOKEN`)
- [ ] Telegram bot token configured
- [ ] Trust Level 1 (to'liq review mode)
- [ ] AI disclosure enabled

## Deploy

```bash
# 1. Migration (bir marta)
ssh root@49.13.118.46 "docker exec compose-quantify-haptic-pixel-olisy3-postgresql-1 \
  psql -U phoenix -d phoenix -f /code/infra/sql/migrations/009_create_lead_events.sql"

# 2. Deploy all services
./scripts/deploy.sh all

# 3. Health check
./scripts/smoke-test.sh
```

## Post-Deploy Verification
- [ ] Health endpoints javob beradi (barcha portlar)
- [ ] Test comment yuborish → pipeline ishlaydi
- [ ] Test DM yuborish → qualification ishlaydi
- [ ] Sheets sync worker log'da "started" ko'rinadi
- [ ] Webhook enabled (Meta Dashboard)

## Post-Launch (24 soat)
- [ ] Guard block rate < 5%
- [ ] Pipeline latency < 10s p95
- [ ] DLQ backlog = 0
- [ ] Birinchi 10 ta AI javobni qo'lda tekshirish
- [ ] Brand owner feedback

## Rollback
```bash
# Tezkor rollback
ssh root@49.13.118.46 "cd /etc/dokploy/compose/compose-quantify-haptic-pixel-olisy3/code/infra/docker && \
  docker compose -f docker-compose.production.yml -p compose-quantify-haptic-pixel-olisy3 --env-file ../../.env \
  up -d --force-recreate"

# Webhook o'chirish: Meta Dashboard → Webhooks → remove subscription
```
