<p align="center">
  <img src="https://img.shields.io/badge/Phoenix-V3.0-blue?style=for-the-badge" alt="Phoenix V3.0" />
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/Hono-4.x-E36002?style=for-the-badge" alt="Hono" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/License-Proprietary-red?style=for-the-badge" alt="License" />
</p>

# Phoenix V3.0

**AI-native automation platform for Uzbekistan Instagram brands.** Handles Instagram comments and DMs with a full AI pipeline: classify, compose, guard, evaluate, trust-gate, and publish — all orchestrated from a real-time operator dashboard.

---

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Monorepo Layout](#monorepo-layout)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Services & Ports](#services--ports)
- [Data Flow](#data-flow)
- [Dashboard (Mission Control)](#dashboard-mission-control)
- [API Reference](#api-reference)
- [Brand Profile System](#brand-profile-system)
- [Pipeline Workers](#pipeline-workers)
- [AMT Microservices](#amt-microservices)
- [Deployment](#deployment)
- [Environment Variables](#environment-variables)
- [Database Migrations](#database-migrations)
- [Monitoring & Observability](#monitoring--observability)
- [Security & Compliance](#security--compliance)
- [Contributing](#contributing)

---

## Overview

Phoenix V3 is a production-grade AI automation platform designed for Instagram-based commerce in Uzbekistan. It enables brands to automate customer interactions across Instagram comments, DMs, and story mentions while maintaining human oversight, safety guardrails, and compliance with local regulations.

### Key Capabilities

- **Multi-brand support** — onboard and manage multiple Instagram brands from a single dashboard
- **AI-powered responses** — context-aware replies using RAG + LLM (OpenRouter/Anthropic/OpenAI)
- **9-point safety guardrails** — PII detection, price validation, toxicity filtering, duplicate detection, content leak prevention, and more
- **Trust ramp system** — 4-level progressive autonomy (L1: Full Review → L4: Full Auto)
- **Real-time operator dashboard** — live conversation monitoring, manual takeover, analytics
- **Proactive DM campaigns** — AI-initiated outreach with quality gates
- **Cost governance** — per-brand daily budgets, per-response cost limits, model-level tracking
- **Full audit trail** — every AI decision logged and traceable

---

## Architecture

Phoenix V3 follows a **microservices + monorepo** architecture with clear separation between the operator-facing dashboard and the backend AI engine.

```
                    ┌──────────────────────────────────────────────┐
                    │            Mission Control (MC)               │
                    │     Next.js 16 · SQLite · Zustand 5          │
                    │        app.elton.uz:3000                      │
                    └────────────────┬─────────────────────────────┘
                                     │ REST + SSE
                    ┌────────────────▼─────────────────────────────┐
                    │           Phoenix API (Hono)                  │
                    │     api.elton.uz:8080 · PostgreSQL            │
                    └────┬───┬───┬───┬───┬───┬───┬────────────────┘
                         │   │   │   │   │   │   │
              ┌──────────▼┐ ┌▼──┐┌▼──┐┌▼──┐┌▼──┐┌▼──┐┌▼──────────┐
              │  Pipeline  │ │INT││GRD││EVL││TRS││RAG││  COMMS     │
              │  BullMQ    │ │   ││   ││   ││   ││   ││ Instagram  │
              │  Workers   │ │8082│8083│8084│8085│8087│  Telegram  │
              └────────────┘ └───┘└───┘└───┘└───┘└───┘└───────────┘
                    │                                        │
              ┌─────▼──────┐                          ┌──────▼──────┐
              │  Redis 6379 │                          │ PostgreSQL  │
              │  Queue+Cache│                          │  5432       │
              └─────────────┘                          └─────────────┘
```

### Design Principles

1. **Smart Bridge** — MC is the operator cockpit; Phoenix is the AI engine. They communicate via REST + SSE.
2. **Progressive Trust** — Brands start at L1 (full human review) and graduate to L4 (full auto) based on approval history.
3. **Fail-safe** — Every AI response passes through guardrails before publication. Human takeover is always one click away.
4. **Cost-aware** — Per-brand budgets and per-response cost caps prevent runaway spending.

---

## Monorepo Layout

```
phoenix-v3/
├── apps/
│   ├── dashboard/          # Mission Control operator dashboard
│   │   ├── src/
│   │   │   ├── app/        # Next.js 16 app router (pages + API routes)
│   │   │   ├── components/ # UI components (panels, modals, layout)
│   │   │   ├── store/      # Zustand 5 global state
│   │   │   ├── lib/        # Hooks, utilities, validation
│   │   │   └── types/      # TypeScript definitions
│   │   └── Dockerfile
│   └── api/                # Phoenix REST API
│       ├── src/
│       │   ├── routes/     # Hono route handlers
│       │   ├── db.ts       # PostgreSQL connection (pg)
│       │   └── index.ts    # App entry + middleware
│       └── Dockerfile
├── pipeline/               # BullMQ worker processes
│   ├── src/
│   │   ├── workers/        # Job processors
│   │   ├── pipelines/      # Pipeline definitions
│   │   └── steps/          # Individual pipeline steps
│   └── Dockerfile
├── services/               # AMT microservices
│   ├── amt-intel/          # Intent + sentiment + purchase intent classifier
│   ├── amt-guard/          # 9 safety checks (PII, price, toxicity, etc.)
│   ├── amt-eval/           # Quality scoring
│   ├── amt-trust/          # Trust gate engine
│   ├── amt-comms/          # Instagram/Telegram publisher + Sheets sync
│   ├── amt-rag/            # RAG + pgvector semantic search
│   └── amt-conversations/  # Conversation state machine
├── packages/
│   ├── contracts/          # Shared TypeScript types + Zod schemas
│   ├── runtime/            # BullMQ queue helpers + Redis client
│   └── observability/      # OpenTelemetry tracing + Pino logging
├── brands/                 # Per-brand configuration (JSON profiles)
│   ├── _template/          # Brand templates (AGENTS.md, SOUL.md, TOOLS.md)
│   ├── rent-market/        # Example brand config
│   └── wolteruz/           # Example brand config
├── prompts/v1/             # Versioned AI prompts
├── infra/
│   ├── docker/             # Docker Compose files (dev + production)
│   ├── sql/migrations/     # PostgreSQL migrations (001-011)
│   └── otel/               # OpenTelemetry + Grafana + Prometheus configs
├── scripts/                # Operational scripts
│   ├── deploy.sh           # Production deployment
│   ├── smoke-test.sh       # Post-deploy verification
│   ├── backup.sh           # Database backup
│   ├── security-check.sh   # Security audit
│   └── onboard-brand.ts    # Brand onboarding CLI
└── docs/                   # Documentation
    ├── architecture.md
    ├── specs/              # Design specifications
    ├── compliance/         # Regulatory compliance docs
    └── runbook/            # Operational runbook
```

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **Dashboard** | Next.js 16, React 19, Tailwind CSS | Operator UI |
| **State** | Zustand 5, SQLite (better-sqlite3) | Client state + local persistence |
| **API** | Hono 4.x | REST API framework |
| **Database** | PostgreSQL 16 + pgvector | Primary data + vector embeddings |
| **Queue** | BullMQ + Redis | Job processing pipeline |
| **AI/LLM** | OpenRouter, Anthropic, OpenAI | Response generation |
| **Observability** | OpenTelemetry, Pino, Grafana | Tracing + logging + dashboards |
| **Validation** | Zod | Runtime schema validation |
| **Deployment** | Docker, Dokploy, Traefik | Container orchestration + reverse proxy |
| **Language** | TypeScript 5.x (strict) | End-to-end type safety |
| **Package Manager** | pnpm 9.x | Monorepo workspace management |
| **Runtime** | Node.js 22.x | Server runtime |

---

## Getting Started

### Prerequisites

- Node.js 22.x+
- pnpm 9.x+
- Docker & Docker Compose (for infrastructure services)
- PostgreSQL 16 (or use Docker)
- Redis 7 (or use Docker)

### Installation

```bash
# Clone the repository
git clone https://github.com/nabievuz/phoenix-v3.git
cd phoenix-v3

# Install dependencies
pnpm install

# Copy environment template
cp .env.example .env
# Edit .env with your API keys and database credentials

# Start infrastructure (PostgreSQL, Redis)
docker compose -f infra/docker/docker-compose.dev.yml up -d

# Run database migrations
for f in infra/sql/migrations/*.sql; do
  psql -U phoenix -d phoenix -f "$f"
done

# Start all services in development
pnpm dev
```

### Development Commands

```bash
pnpm install              # Install all dependencies
pnpm build                # Build all packages
pnpm dev                  # Start Docker infra + all services
pnpm dev:dashboard        # Dashboard only (port 3000)
pnpm dev:api              # API only (port 8080)
pnpm test                 # Run all tests
pnpm typecheck            # Type-check all packages
```

---

## Services & Ports

| Service | Port | Domain | Description |
|---------|------|--------|-------------|
| `dashboard` | 3000 | `app.elton.uz` | Mission Control operator dashboard |
| `phoenix-api` | 8080 | `api.elton.uz` | REST API gateway |
| `pipeline` | 8081 | internal | BullMQ pipeline workers |
| `amt-intel` | 8082 | internal | Intent + sentiment + purchase intent classifier |
| `amt-guard` | 8083 | internal | 9 safety guardrails |
| `amt-eval` | 8084 | internal | Response quality scoring |
| `amt-trust` | 8085 | internal | Trust gate engine |
| `amt-conversations` | 8086 | internal | Conversation state machine |
| `amt-rag` | 8087 | internal | RAG + pgvector semantic search |
| `amt-comms` | 8088 | internal | Instagram/Telegram/Sheets publisher |
| `postgresql` | 5432 | internal | Primary database (pgvector enabled) |
| `redis` | 6379 | internal | BullMQ queue + session cache |

---

## Data Flow

```
Instagram Webhook (comment/DM/story mention)
    │
    ▼
Phoenix API ──────► Validate + resolve brand ──► Dead Letter Queue (if unroutable)
    │
    ▼
BullMQ Queue ─────► Pipeline Worker
    │
    ├─► amt-intel ────► Classify intent, sentiment, purchase intent
    │
    ├─► amt-rag ──────► Retrieve product/FAQ context (semantic search)
    │
    ├─► LLM Compose ──► Generate response (OpenRouter/Anthropic/OpenAI)
    │
    ├─► amt-guard ────► 9 safety checks (PII, price, toxicity, duplicate, leak...)
    │
    ├─► amt-eval ─────► Quality score (0-100)
    │
    ├─► amt-trust ────► Trust gate decision (publish / queue / reject)
    │
    └─► amt-comms ────► Publish to Instagram (or queue for human review)
                │
                ▼
        SSE Event ──────► Dashboard (real-time update)
```

---

## Dashboard (Mission Control)

The operator dashboard provides real-time visibility and control over all AI operations.

### Panels

| Panel | Route | Description |
|-------|-------|-------------|
| **Inbox** | `phoenix-inbox` | 3-tab conversation view (DM / Comments / Story) with real-time polling |
| **Brands** | `phoenix-brands` | Brand management + 11-tab profile editor + onboarding wizard |
| **Monitor** | `phoenix-monitor` | Real-time pipeline health, error rates, sentiment analysis |
| **Queue** | `phoenix-queue` | Proactive action queue — approve/reject pending AI actions |
| **Analytics** | `phoenix-analytics` | Interactive charts (recharts), cost breakdown, daily trends |
| **Metrics** | `phoenix-metrics` | Conversation counts, message volumes, DLQ status |

### Brand Profile Editor

The 11-tab profile editor covers the complete brand configuration:

1. **Identity** — name, category, logo, colors, one-liner
2. **Contact** — phone, email, social handles, addresses
3. **Voice** — personality traits, formality, emoji policy, tone examples
4. **Hours** — weekly schedule, timezone, AI 24/7 mode
5. **Products** — product catalog with pricing, variants, stock
6. **Promotions** — discounts, promo codes, campaign management
7. **Payment** — Click/Payme/Uzum/Humo + installment providers
8. **Delivery** — zones, pricing, pickup points, return policy
9. **FAQ** — question/answer pairs with intent tagging + objection handlers
10. **Guardrails** — forbidden topics, competitor blocklist, AI disclosure
11. **Escalation** — handoff rules, confidence thresholds, operator management

---

## API Reference

### Brand Management

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/brands` | List all brands (filterable by status) |
| `GET` | `/api/brands/:id` | Get brand by UUID |
| `POST` | `/api/brands` | Create new brand |
| `PATCH` | `/api/brands/:slug` | Update brand fields |
| `POST` | `/api/brands/:slug/initialize` | Initialize brand config + channels |
| `GET` | `/api/brands/:slug/status` | Check brand readiness |
| `GET` | `/api/brands/:slug/profile` | Get full brand profile |
| `PUT` | `/api/brands/:slug/profile` | Replace entire profile |
| `PATCH` | `/api/brands/:slug/profile/:section` | Update profile section |

### Conversations

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/conversations` | List conversations (filter by brand/status) |
| `GET` | `/api/conversations/:id` | Get single conversation |
| `GET` | `/api/conversations/:id/messages` | Get conversation messages |
| `POST` | `/api/conversations/:id/reply` | Send human reply |
| `POST` | `/api/conversations/:id/takeover` | Human takeover (pause AI) |
| `POST` | `/api/conversations/:id/resume` | Resume AI control |
| `POST` | `/api/conversations/:id/close` | Close conversation |
| `GET` | `/api/conversations/:id/export` | Export transcript |

### Analytics & Monitoring

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/metrics` | Aggregated dashboard metrics |
| `GET` | `/api/analytics/overview` | Conversation status counts |
| `GET` | `/api/analytics/quality` | Quality scores + guard stats |
| `GET` | `/api/analytics/cost` | Cost breakdown by day/model |
| `GET` | `/api/analytics/sentiment` | Sentiment distribution |
| `GET` | `/api/monitor` | Pipeline health snapshot |
| `GET` | `/api/trust/:brandId` | Trust level + approval count |
| `GET` | `/api/events` | SSE stream for real-time updates |

### Agents

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/agents` | List agents (filter by brand/status) |
| `POST` | `/api/agents` | Register new agent |
| `PATCH` | `/api/agents/:id` | Update agent |
| `DELETE` | `/api/agents/:id` | Deactivate agent |
| `GET` | `/api/agents/:brandId/health` | Agent health check |

---

## Brand Profile System

Brand profiles are stored as JSONB in the `brands.profile` column, following the schema defined in [`docs/specs/brand-profile-schema.json`](docs/specs/brand-profile-schema.json) (v1.0.0).

### Profile Sections

| Section | Required | Description |
|---------|----------|-------------|
| `identity` | Yes | Brand name, category, colors, language |
| `contact` | No | Phone, email, social handles, addresses |
| `voice` | Yes | AI personality, formality, tone examples |
| `hours` | No | Business hours, timezone, AI 24/7 mode |
| `products` | Yes | Product catalog with pricing |
| `promotions` | No | Active promotions and promo codes |
| `payment` | Yes | Accepted payment methods + installment |
| `delivery` | Yes | Delivery zones, pricing, return policy |
| `faq` | No | Frequently asked questions with intents |
| `objections` | No | Customer objection handlers |
| `guardrails` | No | Safety rules and restrictions |
| `escalation` | No | Handoff rules and operator contacts |

---

## Pipeline Workers

The pipeline processes Instagram interactions through a multi-step AI pipeline:

| Worker | Queue | Description |
|--------|-------|-------------|
| `comment-reply` | `phoenix:comment-reply` | Process Instagram comment mentions |
| `dm-reply` | `phoenix:dm-reply` | Process Instagram DM messages |
| `dm-sales` | `phoenix:dm-sales` | Proactive DM outreach campaigns |
| `proactive` | `phoenix:proactive` | Scheduled proactive engagement |
| `sheets-sync` | `phoenix:sheets-sync` | Google Sheets lead sync |

### Pipeline Steps

1. **Qualify** — Check if interaction needs AI response
2. **Classify** — Intent detection via amt-intel
3. **Retrieve** — Fetch relevant context via amt-rag
4. **Compose** — Generate AI response via LLM
5. **Guard** — Run 9 safety checks via amt-guard
6. **Evaluate** — Score response quality via amt-eval
7. **Trust Gate** — Decide publish/queue/reject via amt-trust
8. **Publish** — Send response via amt-comms

---

## AMT Microservices

Each AMT (Automated Moderation & Trust) service runs independently with its own Hono server:

| Service | Responsibilities |
|---------|-----------------|
| **amt-intel** | Intent classification, sentiment analysis, purchase intent detection |
| **amt-guard** | PII filtering, price validation, toxicity detection, duplicate checking, content leak prevention, competitor mention blocking, off-topic detection, length limits, compliance checks |
| **amt-eval** | Response quality scoring (0-100) across relevance, helpfulness, tone, safety |
| **amt-trust** | Trust level enforcement, approval counting, auto-level-up logic |
| **amt-comms** | Instagram API publishing, Telegram alerts, Google Sheets sync, email notifications |
| **amt-rag** | Product/FAQ embedding generation, semantic search via pgvector, context retrieval |
| **amt-conversations** | Conversation state machine, message windowing, transcript management, outbox gating |

---

## Deployment

### Production (Dokploy)

```bash
# Deploy all services
./scripts/deploy.sh all

# Deploy specific services
./scripts/deploy.sh phoenix-api phoenix-pipeline

# Deploy Mission Control only
./scripts/deploy.sh mc

# Run smoke test after deploy
./scripts/smoke-test.sh
```

### Infrastructure

- **Reverse Proxy**: Traefik (automatic SSL via Let's Encrypt)
- **Container Runtime**: Docker Compose via Dokploy
- **Domains**: `app.elton.uz` (dashboard), `api.elton.uz` (API)
- **Database Backups**: Automated via `scripts/backup.sh`

See [`docs/deployment.md`](docs/deployment.md) for the full deployment guide.

---

## Environment Variables

Copy `.env.example` to `.env` and configure:

```bash
# Database
POSTGRES_URL=postgresql://phoenix:password@localhost:5432/phoenix
POSTGRES_PASSWORD=your-secure-password
REDIS_URL=redis://localhost:6379

# LLM Providers
OPENROUTER_API_KEY=sk-or-...
OPENAI_API_KEY_DIRECT=sk-...
ANTHROPIC_API_KEY_DIRECT=sk-ant-...

# Meta / Instagram
META_APP_SECRET=your-app-secret
META_ACCESS_TOKEN=your-access-token
META_VERIFY_TOKEN=your-verify-token
INSTAGRAM_BUSINESS_ACCOUNT_ID=your-account-id

# Telegram Alerts
TELEGRAM_ALERT_BOT_TOKEN=your-bot-token
TELEGRAM_ALERT_CHAT_ID=your-chat-id

# Auth & Security
SESSION_SECRET=generate-with-openssl-rand-hex-32
JWT_SECRET=generate-with-openssl-rand-hex-32
MC_API_KEY=generate-with-openssl-rand-hex-32
GATEWAY_TOKEN=generate-with-openssl-rand-hex-16

# Internal
PHOENIX_API_URL=http://phoenix-api:8080
CORS_ORIGINS=https://app.elton.uz,https://api.elton.uz
```

---

## Database Migrations

Migrations are in `infra/sql/migrations/` and run sequentially:

| # | Migration | Description |
|---|-----------|-------------|
| 001 | `initial_schema.sql` | Core tables (brands, conversations, messages, channels, users) |
| 002 | `seed_wolteruz_channels.sql` | Seed data for initial brand |
| 003 | `add_conversation_tags.sql` | Tag support for conversations |
| 004 | `add_pause_fields.sql` | AI pause/resume fields |
| 005 | `create_products_table.sql` | Product catalog table |
| 006 | `add_intelligence_columns.sql` | Sentiment + intent columns |
| 007 | `create_queued_actions.sql` | Proactive queue table |
| 008 | `add_product_embeddings.sql` | pgvector embedding column |
| 009 | `create_lead_events.sql` | Lead stage tracking |
| 010 | `add_brand_profile.sql` | JSONB profile column + GIN index |
| 011 | `create_agents_table.sql` | Agent registry table |

---

## Monitoring & Observability

| Tool | Purpose | Access |
|------|---------|--------|
| **OpenTelemetry** | Distributed tracing across all services | Configured in `packages/observability` |
| **Grafana** | Dashboards and alerting | `grafana.internal` |
| **Prometheus** | Metrics collection | `prometheus.internal` |
| **Tempo** | Trace storage and querying | `tempo.internal` |
| **Pino** | Structured JSON logging | stdout per service |

### Key Metrics

- `phoenix.conversations.total` — Total conversation count
- `phoenix.messages.processed` — Messages processed per minute
- `phoenix.guard.blocked` — Responses blocked by guardrails
- `phoenix.trust.auto_published` — Responses auto-published (L3+)
- `phoenix.cost.daily` — Daily LLM cost per brand
- `phoenix.pipeline.latency` — End-to-end pipeline latency

---

## Security & Compliance

### Security Measures

- **Authentication** — Cookie-based sessions with bcrypt password hashing
- **Authorization** — Role-based access control (viewer, operator, admin)
- **API Security** — Rate limiting, CORS, SSRF protection on proxy routes
- **Secrets** — Environment-based, never committed to VCS
- **Input Validation** — Zod schemas on all API boundaries
- **Content Safety** — 9-point guardrail system on every AI response

### Compliance

- **AI Disclosure** — Configurable per-brand disclosure messages
- **Opt-out** — Users can send STOP to disable AI responses
- **PII Protection** — Automatic PII detection and redaction
- **Data Retention** — Configurable cleanup (default: 90 days)
- **Audit Trail** — Full trace logging for every AI decision

See [`docs/compliance/`](docs/compliance/) for detailed compliance documentation.

---

## Contributing

### Branch Naming

```
feat/description       # New features
fix/description        # Bug fixes
docs/description       # Documentation
chore/description      # Maintenance
```

### Development Workflow

1. Create a feature branch from `main`
2. Implement with tests
3. Run `pnpm typecheck` and `pnpm test`
4. Create a PR with a clear description
5. Merge after review

### Code Style

- TypeScript strict mode across all packages
- Tailwind CSS for all styling (no CSS modules)
- Zod for runtime validation
- Hono for API routes (not Express)
- Zustand for client state (not Redux)
- pnpm workspaces for monorepo management

---

<p align="center">
  Built with precision for Uzbekistan's Instagram commerce ecosystem.
</p>
