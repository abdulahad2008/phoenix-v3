# Phoenix V3.0 — MC Deep Integration Design Spec

## Overview

Phoenix V3.0 — O'zbekiston Instagram brendlari uchun AI automation platformasining yangi versiyasi. Mission Control (MC) bilan chuqur integratsiya qilingan, clean monorepo, to'liq documentation, Dokploy-ready deployment.

**Asosiy o'zgarish:** V2 da MC va Phoenix alohida loyihalar edi (proxy bridge). V3 da hammasi bitta monorepo — MC = operator cockpit, Phoenix = backend engine.

## Architecture Decision Records

### ADR-1: Smart Bridge (B varianti)
- MC = Frontend + Orchestration (Next.js 16, SQLite, Zustand)
- Phoenix = Backend Engine (Hono, PostgreSQL, BullMQ)
- Bridge = MC eventBus + API proxy + agent registry
- **Biznes logika o'zgarmaydi** — Phoenix backend aynan V2 holda qoladi

### ADR-2: Agent Registry (A varianti — 8 agent)
- Har bir AMT service = alohida MC agent
- 3 guruh: Core (pipeline, conversations), Governance (guard, eval, trust), Delivery (intel, comms, rag)
- Har biri mustaqil heartbeat, status, restart
- MC Agents panelda guruhlar bilan ko'rsatiladi

### ADR-3: Dashboard Layout (B+C — integrated + role-based)
- Phoenix panellari MC guruhlariga tarqatiladi (bitta yaxlit tizim)
- Role-based filtering: Operator → Inbox/Queue/Monitor/KB. Manager → + Analitika/Brendlar. Admin → hammasi
- Sidebar: CORE | OBSERVE | MANAGE | ADMIN

### ADR-4: Real-time (C — Event Bridge)
- MC backend Phoenix SSE'ni tinglaydi
- Phoenix eventlari MC eventBus formatiga convert
- Operator bitta SSE stream ko'radi
- `useServerEvents()` o'zgarmasdan ishlaydi

### ADR-5: Inbox UX (DM/Comments/Story tablar)
- DM = Instagram-style chat (bubble messages, round avatars)
- Comments = Thread ko'rinish (original post + reply chain)
- Story = Story reply threads
- 3-pane: Ro'yxat + Chat/Thread + Kontekst panel
- Tab switching: DM | Comments | Story (unread count badges)

## Monorepo Structure

```
phoenix-v3/
├── README.md
├── package.json                    # pnpm workspace root
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── .env.example
├── .gitignore
├── .dockerignore
│
├── docs/                           # To'liq documentation
│   ├── architecture.md             # System architecture overview
│   ├── deployment.md               # Dokploy deployment guide
│   ├── api-reference.md            # All API endpoints
│   ├── operator-guide.md           # Operator UX guide (Uzbek)
│   ├── brand-onboarding.md         # Brand setup guide
│   ├── compliance/                 # AI disclosure, privacy
│   │   ├── ai-disclosure.md
│   │   └── privacy-policy.md
│   └── runbook/                    # Operational runbooks
│       ├── go-live-checklist.md
│       ├── incident-response.md
│       └── rollback.md
│
├── apps/
│   ├── dashboard/                  # MC + Phoenix unified dashboard
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── next.config.ts
│   │   ├── src/
│   │   │   ├── app/                # Next.js App Router
│   │   │   │   ├── [[...panel]]/   # Panel router (MC pattern)
│   │   │   │   ├── api/            # API routes (MC native + Phoenix proxy)
│   │   │   │   │   ├── agents/     # MC agent management
│   │   │   │   │   ├── auth/       # Authentication
│   │   │   │   │   ├── phoenix/    # Phoenix API proxy (bridge)
│   │   │   │   │   ├── settings/   # Configuration
│   │   │   │   │   └── events/     # SSE endpoint
│   │   │   │   ├── login/
│   │   │   │   └── setup/
│   │   │   ├── components/
│   │   │   │   ├── ui/             # MC component library (Button, Loader, Dialog)
│   │   │   │   ├── panels/         # All panels
│   │   │   │   │   ├── inbox/      # DM + Comments + Story (3-pane)
│   │   │   │   │   │   ├── dm-view.tsx
│   │   │   │   │   │   ├── comments-view.tsx
│   │   │   │   │   │   ├── story-view.tsx
│   │   │   │   │   │   ├── conversation-list.tsx
│   │   │   │   │   │   ├── context-panel.tsx
│   │   │   │   │   │   └── inbox-panel.tsx
│   │   │   │   │   ├── monitor/    # AI Monitor panel
│   │   │   │   │   ├── queue/      # Proactive Queue panel
│   │   │   │   │   ├── analytics/  # Analytics panel
│   │   │   │   │   ├── brands/     # Brand management panel
│   │   │   │   │   ├── knowledge/  # KB + semantic search panel
│   │   │   │   │   ├── agents/     # MC Agents panel (8 Phoenix agents)
│   │   │   │   │   └── settings/   # Settings panel (fixed)
│   │   │   │   ├── layout/         # NavRail, HeaderBar, LiveFeed
│   │   │   │   └── chat/           # MC native chat
│   │   │   ├── lib/
│   │   │   │   ├── auth.ts         # MC auth (5 methods)
│   │   │   │   ├── db.ts           # SQLite (MC state)
│   │   │   │   ├── event-bus.ts    # MC eventBus
│   │   │   │   ├── phoenix-proxy.ts # Phoenix API proxy
│   │   │   │   ├── phoenix-bridge.ts # Phoenix SSE → MC eventBus bridge
│   │   │   │   ├── agent-heartbeat.ts # Phoenix agent heartbeat monitor
│   │   │   │   └── plugins.ts      # MC plugin system
│   │   │   ├── store/
│   │   │   │   └── index.ts        # Zustand (MC + Phoenix slices)
│   │   │   └── i18n/               # Uzbek + Russian locales
│   │   └── public/
│   │
│   └── api/                        # Phoenix API (Hono)
│       ├── Dockerfile
│       ├── package.json
│       └── src/
│           ├── index.ts
│           ├── routes/             # All Phoenix API routes
│           │   ├── conversations.ts
│           │   ├── brands.ts
│           │   ├── analytics.ts
│           │   ├── intelligence.ts
│           │   ├── queued-actions.ts
│           │   ├── monitor.ts
│           │   ├── sse.ts
│           │   └── kb.ts
│           ├── middleware/
│           └── db.ts               # PostgreSQL connection
│
├── services/                       # Microservices (unchanged from V2)
│   ├── amt-intel/                  # Intent + sentiment + purchase intent
│   ├── amt-guard/                  # 9 safety checks
│   ├── amt-eval/                   # Quality scoring
│   ├── amt-trust/                  # Trust gate
│   ├── amt-comms/                  # Instagram/Telegram publisher
│   ├── amt-rag/                    # RAG + pgvector semantic search
│   └── amt-conversations/          # Conversation state
│
├── packages/
│   ├── contracts/                  # Shared TypeScript types
│   ├── runtime/                    # BullMQ queue helpers
│   └── observability/              # OTLP tracing
│
├── pipeline/                       # Phoenix pipeline (BullMQ workers)
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│       ├── pipelines/              # comment-reply, dm-reply, dm-sales
│       ├── steps/                  # classify, compose, guard, eval, trust, publish
│       └── workers/                # comment-worker, dm-worker, proactive-worker
│
├── brands/                         # Per-brand config
│   ├── _template/
│   └── wolteruz/
│
├── prompts/v1/                     # Versioned prompts
│
└── infra/
    ├── docker/
    │   ├── docker-compose.yml      # Development stack
    │   └── docker-compose.production.yml  # Production (Dokploy)
    ├── sql/migrations/             # PostgreSQL migrations (001-008)
    └── dokploy/
        ├── deploy.sh               # Dokploy deployment script
        └── traefik/                # Traefik configs for domains
```

## Dashboard Panel Registry

| Panel ID | Component | Sidebar Group | Min Role | Description |
|----------|-----------|---------------|----------|-------------|
| `overview` | DashboardPanel | CORE | viewer | System overview |
| `inbox` | InboxPanel | CORE | operator | DM + Comments + Story (3 tab) |
| `queue` | QueuePanel | CORE | operator | Proactive actions approve/reject |
| `agents` | AgentsPanel | CORE | admin | 8 Phoenix agents + MC agents |
| `tasks` | TasksPanel | CORE | operator | MC Kanban tasks |
| `monitor` | MonitorPanel | OBSERVE | operator | Real-time pipeline health |
| `analytics` | AnalyticsPanel | OBSERVE | manager | Sentiment, quality, cost |
| `logs` | LogsPanel | OBSERVE | operator | System + agent logs |
| `tokens` | TokensPanel | OBSERVE | manager | LLM token usage |
| `alerts` | AlertsPanel | OBSERVE | operator | Alert rules |
| `brands` | BrandsPanel | MANAGE | manager | Brand CRUD, trust ramp |
| `knowledge` | KnowledgePanel | MANAGE | manager | KB + semantic search |
| `gateway` | GatewayPanel | MANAGE | admin | Gateway management |
| `users` | UsersPanel | ADMIN | admin | User management |
| `audit` | AuditPanel | ADMIN | admin | Audit trail |
| `settings` | SettingsPanel | ADMIN | admin | Configuration |

## Inbox Panel — DM/Comments/Story

### DM View (Instagram-style)
- Chapda: conversation list (avatar, name, last message, sentiment badge, purchase intent, time)
- O'rtada: chat bubbles (customer = left/gray, AI = right/blue, system = center/yellow)
- O'ngda: kontekst panel (sentiment bar, purchase intent, trust level, attention score, 24h window, tags)
- AI xabar metadata: model, quality score, 👍/👎 feedback
- Takeover/Resume/Close buttons chat header'da

### Comments View (Thread-style)
- Chapda: comment cards (user, text, media type, sentiment, AI reply status)
- O'rtada: original comment + reply thread (nested, like Instagram)
- O'ngda: kontekst panel (same as DM)

### Story View
- Chapda: story reply list
- O'rtada: reply thread
- Minimal for now — future expansion

## Event Bridge

### Phoenix → MC Event Mapping

| Phoenix Event | MC Event | Action |
|--------------|----------|--------|
| `message_created` | `activity.created` | Activity feed + notification if awaiting_human |
| `conversation_updated` | `activity.created` | Status change in activity feed |
| `pipeline_completed` | `activity.created` | Pipeline result logged |
| `action_queued` | `notification.created` | Operator notification: "Yangi proaktiv harakat" |

### Bridge Implementation
- MC `lib/phoenix-bridge.ts` — background EventSource to Phoenix SSE
- On event: `eventBus.broadcast(mappedType, mappedData)`
- Reconnect with exponential backoff (max 30s)
- Health check: if no heartbeat in 60s, mark Phoenix agents as `error`

## Agent Heartbeat

MC periodically (every 30s) checks Phoenix agent health:

```
GET phoenix-api:8080/health           → phoenix-pipeline agent
GET amt-intel:8082/health             → amt-intel agent
GET amt-guard:8083/health             → amt-guard agent
GET amt-eval:8084/health              → amt-eval agent
GET amt-trust:8085/health             → amt-trust agent
GET amt-conversations:8086/health     → amt-conversations agent
GET amt-rag:8087/health               → amt-rag agent
GET amt-comms:8088/health             → amt-comms agent
```

Status: `online` (200 OK), `offline` (no response), `error` (non-200).

## Bug Fixes (V2 → V3)

| # | Bug | Fix | File |
|---|-----|-----|------|
| 1 | Settings save → UI stale | Re-fetch after PUT + toast | `settings-panel.tsx` |
| 2 | Phoenix state lost on tab switch | localStorage persistence with TTL | `store/index.ts` |
| 3 | Errors hidden `.catch(() => {})` | Error boundary + toast system | All panels |
| 4 | Brand ↔ conversation mismatch | Pre-fetch brands on boot, validate | `inbox-panel.tsx` |
| 5 | No polling backoff | `useSmartPoll({ pauseWhenConnected: true })` | All panels |
| 6 | DM/Comments mixed in one list | Separate tabs with channel filter | `inbox-panel.tsx` |

## Dokploy Deployment

### Services

| Service | Image | Port | Domain |
|---------|-------|------|--------|
| dashboard | `phoenix-dashboard:latest` | 3000 | app.elton.uz |
| phoenix-api | `phoenix-api:latest` | 8080 | api.elton.uz |
| phoenix-pipeline | `phoenix-pipeline:latest` | 8081 | (internal) |
| amt-intel | `amt-intel:latest` | 8082 | (internal) |
| amt-guard | `amt-guard:latest` | 8083 | (internal) |
| amt-eval | `amt-eval:latest` | 8084 | (internal) |
| amt-trust | `amt-trust:latest` | 8085 | (internal) |
| amt-conversations | `amt-conversations:latest` | 8086 | (internal) |
| amt-rag | `amt-rag:latest` | 8087 | (internal) |
| amt-comms | `amt-comms:latest` | 8088 | (internal) |
| postgresql | `pgvector/pgvector:pg16` | 5432 | (internal) |
| redis | `redis:7-alpine` | 6379 | (internal) |

### Docker Compose (production)
- All services in one `docker-compose.production.yml`
- Health checks on every service
- `dokploy-network` for external access
- Volumes: `pgdata`, `redisdata`, `mc-data` (SQLite)
- Environment from `.env` (OPENROUTER_API_KEY, SESSION_SECRET, JWT_SECRET, etc.)

### Deployment Flow
```
1. git push → GitHub
2. Dokploy webhook → auto-deploy
3. docker-compose build + up
4. Health checks pass → traffic routed
```

## GitHub Repository

Single monorepo: `github.com/nabievuz/phoenix-v3`

Branch strategy:
- `main` — production
- `develop` — staging
- `feature/*` — feature branches

## Migration from V2

1. Create new repo `phoenix-v3`
2. Copy Phoenix backend (services/, packages/, pipeline/) as-is
3. Copy MC source into `apps/dashboard/`
4. Rewire MC Phoenix panels with new proxy paths
5. Add phoenix-bridge.ts (event bridge)
6. Add agent-heartbeat.ts
7. Fix all 6 bugs
8. Rebuild Inbox with DM/Comments/Story tabs
9. Update docker-compose for unified deployment
10. Deploy to Dokploy
11. DNS: app.elton.uz → dashboard, api.elton.uz → phoenix-api

## ADR-6: Brand Profile System

### Strategiya
2 rejim — yangi brend uchun **Onboarding Wizard** (7 qadam, 10 daqiqa), keyin **Brand Profile sahifasi** (tab'larga bo'lingan, har vaqt tahrirlash).

### UX falsafa
1. **Progressive disclosure** — birinchi kirganda 7 ta majburiy maydon, qolgani keyin
2. **Smart defaults** — kategoriya tanlanganda (food/fashion/beauty) — voice, FAQ, guardrails preset bilan to'ladi
3. **Completeness score** — "Brend profilingiz 65% to'liq" (gamification)
4. **Autosave + draft** — har 3 sekundda autosave, publish alohida tugma
5. **Mobile-first** — operator telefondan ham to'ldira oladi
6. **Live preview** — o'ng panelda "AI sizning brendingiz nomidan shunday javob beradi" misol

### Brand Profile JSON Schema
To'liq schema `brands/_template/schema.json` da saqlanadi. Asosiy bo'limlar:

| Bo'lim | Required | Tavsif |
|--------|----------|--------|
| `meta` | Ha | brand_id, version, publish_status (draft/published), completeness_score, onboarding state |
| `identity` | Ha | name, category, one_liner, languages, logo, brand_colors |
| `contact` | Yo'q | phone, email, instagram, telegram, addresses (lat/lng) |
| `voice` | Ha | personality traits, formality (siz/sen), emoji_policy, loved/forbidden words, tone_examples |
| `hours` | Yo'q | haftalik schedule, holidays, ai_24_7, out_of_hours_message |
| `collections` | Yo'q | Mahsulot kategoriyalari |
| `products` | Ha | name, price (amount+currency+unit), stock, variants, upsell_to, aliases |
| `promotions` | Yo'q | percentage/fixed/bundle/free_delivery/gift, promo_code, date range, announce_in_dm |
| `payment` | Ha | methods (click/payme/uzum/cash), installment (alif/uzum_nasiya), prepayment |
| `delivery` | Ha | zones (region, price, time, method), free_delivery_threshold, pickup, express |
| `return_policy` | Yo'q | days, conditions, exceptions |
| `faq` | Yo'q | question + aliases, answer, intent, channel (comment/dm/both), redirect_to_dm |
| `objections` | Yo'q | trigger keywords, response, fallback (escalate/stop_pushing/offer_alternative) |
| `differentiators` | Yo'q | 5 tagacha unique selling points |
| `guardrails` | Yo'q | must_never_say, forbidden_topics, competitors_blocklist, ai_disclosure, max_discount_authority |
| `escalation` | Yo'q | handoff_keywords, handoff_on_intents, confidence_threshold, operators (name+telegram_id+role) |
| `media_library` | Yo'q | Markaziy rasm/video bank |

### Onboarding Wizard (7 qadam)

| # | Qadam | Maydonlar | Vaqt |
|---|-------|-----------|------|
| 1 | Brend turi | category kartochka tanlash → preset yuklanadi | 30s |
| 2 | Asosiy ma'lumot | name, one_liner, logo, instagram_handle | 1 daq |
| 3 | Ovoz va til | formality (siz/sen), language, emoji_policy | 45s |
| 4 | Ish vaqti | haftalik grid, ai_24_7 toggle | 1 daq |
| 5 | Birinchi 3 mahsulot | name, price, short_desc jadval | 3 daq |
| 6 | To'lov + yetkazish | methods checkbox, 1 zone | 2 daq |
| 7 | Top 3 FAQ | preset'dan tahrirlash | 1 daq |

Kategoriya preset'lari: food → samimiy voice + food FAQ + click/payme/cash. fashion → professional voice + sizing FAQ + installment. beauty → g'amxo'r voice + ingredients FAQ.

### Brand Profile sahifasi (post-onboarding)

11 ta tab — chapda tab list, o'rtada form, o'ngda live preview:

| Tab | UI pattern | Maxsus xususiyat |
|-----|-----------|------------------|
| Umumiy | Form (name, story, logo) | Logo crop, color picker |
| Ovoz | Radio + chips + slider | "Test it" — AI 3 misol javob |
| Vaqt | 7 kun grid | Preset tugmalari |
| Mahsulotlar | Jadval + drawer CRUD | Bulk CSV import, drag-drop |
| Aksiyalar | Card grid + modal | Calendar view, aktiv filter |
| To'lov | Checkbox grid | Logo'lar bilan |
| Yetkazish | Zone jadval | Xarita (kelajak) |
| FAQ | Sortable list | Intent dropdown |
| E'tirozlar | Sortable list | Trigger + response |
| Xavfsizlik | Tag input | Auto-suggest |
| Eskalatsiya | Operator list + rules | Telegram ulash |

### Backend qoidalar
1. **Versioning**: har `publish` da `meta.version++`, eski versiya `brand_versions` jadvalida
2. **RAG re-index**: faqat `publish` da embedding qayta hisob (autosave'da emas)
3. **Validation tiers**: Soft (autosave) = type check. Hard (publish) = schema + business rules
4. **Diff tracking**: kim qachon nimani o'zgartirgan — audit log
5. **Field-level permissions**: `guardrails`, `escalation` — faqat brand owner

### DB Changes
- `brand_profiles` table — to'liq JSON profile saqlanadi (PostgreSQL JSONB)
- `brand_versions` table — har bir publish versiyasi (rollback uchun)
- `brand_media` table — media library (S3/local storage)

## Success Criteria

1. Operator app.elton.uz ga kirib, bitta dashboard ko'radi (MC + Phoenix birlashgan)
2. DM va Comments alohida tabda, DM Instagram UX bilan
3. 8 ta Phoenix agent MC Agents panelda ko'rinadi (online/offline status)
4. Real-time: xabar kelganda Inbox darhol yangilanadi (SSE bridge)
5. Settings ishlaydi — save qilsa, darhol ko'rinadi
6. Role-based: operator faqat o'ziga kerak panellarni ko'radi
7. Barcha 68+ test o'tadi
8. Dokploy'da deploy `docker-compose up -d` bilan ishlaydi
