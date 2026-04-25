# Phoenix V3.0 — Architecture

See: [V3 Design Spec](specs/v3-design.md)

## Quick Overview

- **apps/dashboard/** — MC-based operator dashboard (Next.js 16, SQLite, Zustand 5)
- **apps/api/** — Phoenix REST API (Hono, PostgreSQL)
- **pipeline/** — BullMQ workers (comment-reply, dm-reply, dm-sales, proactive)
- **services/** — 7 AMT microservices (intel, guard, eval, trust, comms, rag, conversations)
- **packages/** — Shared libs (contracts, runtime, observability)

## Services & Ports

| Service | Port | Domain | Description |
|---------|------|--------|-------------|
| dashboard | 3000 | app.elton.uz | Operator dashboard |
| phoenix-api | 8080 | api.elton.uz | REST API |
| pipeline | 8081 | (internal) | BullMQ workers |
| amt-intel | 8082 | (internal) | Intent + sentiment + purchase intent |
| amt-guard | 8083 | (internal) | 9 safety checks |
| amt-eval | 8084 | (internal) | Quality scoring |
| amt-trust | 8085 | (internal) | Trust gate |
| amt-conversations | 8086 | (internal) | Conversation state |
| amt-rag | 8087 | (internal) | RAG + pgvector |
| amt-comms | 8088 | (internal) | Instagram/Telegram publisher |
| postgresql | 5432 | (internal) | Primary database (pgvector) |
| redis | 6379 | (internal) | Queue + cache |

## Data Flow

```
Instagram Webhook
    → phoenix-api (receive + validate)
    → BullMQ queue
    → pipeline worker
        → amt-intel (classify + sentiment + purchase intent)
        → compose (OpenRouter AI + RAG context)
        → amt-guard (9 safety checks)
        → amt-eval (quality score)
        → amt-trust (trust gate)
        → amt-comms (publish reply)
    → SSE event → dashboard (real-time update)
```

## Key Decisions

1. **Smart Bridge** — MC = operator cockpit, Phoenix = backend engine
2. **8 Phoenix agents** registered in MC (3 groups: Core, Governance, Delivery)
3. **Event Bridge** — Phoenix SSE → MC eventBus (single stream for operators)
4. **Role-based panels** — Operator/Manager/Admin see different panels
5. **DM/Comments/Story** — separate tabs with different UX patterns
6. **Brand Profile** — JSON schema with Onboarding Wizard + 11-tab editor
