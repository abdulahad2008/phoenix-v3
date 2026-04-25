# Phoenix V3.0

## What is this?
AI automation platform for Uzbekistan Instagram brands. Mission Control dashboard + Phoenix backend engine in a unified monorepo. Handles Instagram comments and DMs with full AI pipeline: classify → compose → guard → eval → trust → publish.

## Architecture

### Monorepo Layout
```
phoenix-v3/
├── apps/
│   ├── dashboard/     # MC operator dashboard (Next.js 16, SQLite, Zustand 5)
│   └── api/           # Phoenix REST API (Hono, PostgreSQL)
├── pipeline/          # BullMQ workers (comment-reply, dm-reply, dm-sales, proactive)
├── services/          # 7 AMT microservices
│   ├── amt-intel/     # Intent + sentiment + purchase intent classifier
│   ├── amt-guard/     # 9 safety checks (PII, price, toxicity, duplicate, leak)
│   ├── amt-eval/      # Quality scoring
│   ├── amt-trust/     # Trust gate engine
│   ├── amt-comms/     # Instagram/Telegram publisher
│   ├── amt-rag/       # RAG + pgvector semantic search
│   └── amt-conversations/ # Conversation state
├── packages/
│   ├── contracts/     # Shared TypeScript types + Zod schemas
│   ├── runtime/       # BullMQ queue helpers
│   └── observability/ # OTLP tracing
├── brands/            # Per-brand config (JSON profiles)
├── prompts/v1/        # Versioned prompts
├── infra/             # Docker, SQL migrations, Dokploy
├── scripts/           # Deploy, backup, monitoring scripts
└── docs/              # Architecture, API reference, compliance
```

## Commands
```bash
pnpm install              # Install all dependencies
pnpm build                # Build all packages
pnpm dev                  # Start Docker infra + all services
pnpm dev:dashboard        # Dashboard only (port 3000)
pnpm dev:api              # API only (port 8080)
pnpm test                 # Run all tests
pnpm typecheck            # Type-check all packages
```

## Services & Ports

| Service | Port | Description |
|---------|------|-------------|
| dashboard | 3000 | Operator dashboard (app.elton.uz) |
| phoenix-api | 8080 | REST API (api.elton.uz) |
| pipeline | 8081 | BullMQ workers |
| amt-intel | 8082 | Intent + sentiment classifier |
| amt-guard | 8083 | 9 safety checks |
| amt-eval | 8084 | Quality scoring |
| amt-trust | 8085 | Trust gate |
| amt-conversations | 8086 | Conversation state |
| amt-rag | 8087 | RAG + pgvector |
| amt-comms | 8088 | Publisher |
| postgresql | 5432 | Primary database |
| redis | 6379 | Queue + cache |

## Deployment
Deploy via Dokploy: `./scripts/deploy.sh all`
See: docs/deployment.md

## Key Docs
- Architecture: docs/architecture.md
- V3 Design Spec: docs/specs/v3-design.md
- Brand Profile Schema: docs/specs/brand-profile-schema.json
- Compliance: docs/compliance/
- Runbook: docs/runbook/
