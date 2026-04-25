# Phoenix → Google Sheets Conversion Tracking

## Overview

Qualified leads from Phoenix AI conversations are synced to Google Sheets via event-driven async worker. Sheets serves as an integration bridge to amoCRM — no human accesses Sheets directly.

```
Phoenix Pipeline → Qualification Check → BullMQ queue → sheets-sync-worker → Google Sheets → amoCRM
```

## Architecture

### Data Flow

```
┌─────────────────────────────────────────────────────────┐
│  Phoenix Pipeline (dm-sales, dm-reply, comment-reply)   │
│                                                         │
│  stepClassify → purchase_intent, intent, sentiment      │
│       ↓                                                 │
│  stepQualify → qualification check + stage progression  │
│       ↓ (qualified bo'lsa)                              │
│  BullMQ: sheets-sync queue                              │
│       → { type: "lead.upsert", lead_key, data }        │
│       → { type: "event.append", lead_key, event }      │
└─────────────────────────────────────────────────────────┘
                         ↓
┌─────────────────────────────────────────────────────────┐
│  sheets-sync-worker (BullMQ consumer)                   │
│                                                         │
│  lead.upsert → Leads tab'da row key bo'yicha UPSERT    │
│  event.append → Events tab'ga yangi qator qo'shish     │
│                                                         │
│  Retry: 3 marta, exponential backoff (5s, 15s, 45s)    │
│  Dead letter: 3 ta faildan keyin → DLQ + Telegram alert│
└─────────────────────────────────────────────────────────┘
                         ↓
┌─────────────────────────────────────────────────────────┐
│  Google Sheets (brand boshiga bitta spreadsheet)        │
│                                                         │
│  Tab 1: Leads   — UPSERT by row key                    │
│  Tab 2: Events  — append-only audit log                 │
└─────────────────────────────────────────────────────────┘
```

### Key Decisions

- **Brand boshiga alohida spreadsheet** — izolyatsiya, access control, brand owner o'z sheetini ko'radi
- **Bitta worker, bitta queue** — volume past (1-10 brend), ajratish shart emas
- **Qualification logic pipeline ichida** — worker faqat yozadi, qaror qabul qilmaydi
- **DB — source of truth** — Sheets tushib qolsa, `lead_events` jadvalidan retry
- **Sheets — integration bridge** — human kirmaydi, faqat amoCRM o'qiydi

## Qualification Logic

### Qualified bo'lish shartlari (OR — birortasi yetarli)

```typescript
const QUALIFICATION_SIGNALS = {
  // Intent asosida
  intents: ["price_inquiry", "stock_check", "order_intent"],

  // Purchase intent score
  purchaseIntentThreshold: 0.5,

  // Explicit buy keywords (amt-intel allaqachon aniqlaydi)
  explicitBuy: true, // "olaman", "zakaz", "qanday to'layman"

  // Aktiv suhbat — mijoz 2+ xabar yozgan
  minCustomerMessages: 2,
}
```

### Disqualification (biri bo'lsa tushmaydi)

```typescript
const DISQUALIFICATION = {
  intents: ["spam", "toxic", "humor"],
  ghosted: true,        // oxirgi xabardan 24h o'tgan, javob yo'q
  brandEmployee: true,  // brend xodimi
}
```

### Lead Temperature

| Temperature | Shart |
|-------------|-------|
| `cold` | price_inquiry yoki stock_check, lekin hali javob bermagan |
| `warm` | 2+ xabar, savollar so'ragan, e'tiroz yo'q |
| `hot` | Offer berilgan, e'tiroz hal qilingan yoki narxga rozi |
| `ready` | Telefon raqami berdi |

## Sales Stage Progression

```
qualifying → offering → objection_handling → closing → ready → escalated
```

| Stage | Signal |
|-------|--------|
| **qualifying** | Suhbat boshlandi (default) |
| **offering** | Bot narx/mahsulot ma'lumoti berdi |
| **objection_handling** | Mijoz e'tiroz bildirdi |
| **closing** | `purchase_intent > 0.8` yoki explicit buy keyword |
| **ready** | Telefon raqami berdi |
| **escalated** | AI to'xtadi, human kerak |

**`won`/`lost` yo'q** — Phoenix faqat `ready` gacha olib boradi, keyin amoCRM'ning ishi.

### `ready_for_human` logic

- Telefon berdi → `TRUE`
- Explicit buy + closing stage → `TRUE`
- Escalated → `TRUE`
- Qolganlari → `FALSE`

### Phone Number Extraction

Regex patterns for Uzbekistan numbers:
- `+998\d{9}`
- `998\d{9}`
- `\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}`

Topilsa → temperature = `ready`, stage = `ready`, `ready_for_human = TRUE`

## Google Sheets Structure

### Leads Tab (UPSERT by row key)

| # | Column | Example | Source |
|---|--------|---------|--------|
| 1 | `lead_key` | `wolteruz_12345678` | `{brand_id}_{ig_user_id}` |
| 2 | `ig_username` | `@alisher_fashion` | webhook payload |
| 3 | `full_name` | `Alisher Karimov` | IG profile (agar mavjud) |
| 4 | `phone` | `+998901234567` | suhbatdan extract |
| 5 | `source_post_url` | `https://instagram.com/p/...` | comment trigger post |
| 6 | `interested_product` | `Ko'ylak, 42-razmer, qora` | AI suhbatdan extract |
| 7 | `quantity_signal` | `2 dona` | suhbatdan |
| 8 | `temperature` | `hot` | qualification logic |
| 9 | `lead_score` | `78` | purchase_intent × 100 |
| 10 | `current_stage` | `offering` | sales pipeline stage |
| 11 | `conversation_summary` | `Mijoz qora ko'ylak so'radi...` | AI generate |
| 12 | `last_objection` | `Yetkazish qimmatligi` | suhbatdan |
| 13 | `message_count` | `8` | jami xabarlar |
| 14 | `ai_stopped_at` | `Yetkazish narxini aytolmadi` | escalation sababi |
| 15 | `ready_for_human` | `TRUE` | bool |
| 16 | `escalation_reason` | `Narx shartnomasi kerak` | agar bor |
| 17 | `phoenix_inbox_url` | `https://app.elton.uz/inbox/conv/...` | bir klik bilan suhbat |
| 18 | `created_at` | `2026-04-10 14:30` | birinchi qualification |
| 19 | `last_updated_at` | `2026-04-10 15:45` | oxirgi upsert |
| 20 | `last_message_at` | `2026-04-10 15:42` | oxirgi xabar vaqti |

### Events Tab (append-only)

| # | Column | Example |
|---|--------|---------|
| 1 | `timestamp` | `2026-04-10 14:30:05` |
| 2 | `lead_key` | `wolteruz_12345678` |
| 3 | `event_type` | `qualified` / `stage_changed` / `escalated` / `temperature_changed` |
| 4 | `detail` | `qualifying → offering` |
| 5 | `trigger` | `price_inquiry intent detected` |

**Event types:** `qualified`, `stage_changed`, `temperature_changed`, `escalated`, `objection_raised`, `contact_shared`

## Technical Implementation

### New Files

| File | Purpose |
|------|---------|
| `pipeline/src/steps/qualify.ts` | Qualification check + stage progression logic |
| `pipeline/src/workers/sheets-sync.ts` | BullMQ worker — Sheets API bilan gaplashadi |
| `services/amt-comms/src/sheets/client.ts` | Google Sheets API wrapper (UPSERT + append) |
| `services/amt-comms/src/sheets/mapper.ts` | Lead data → Sheets row mapping |
| `brands/*/sheets.json` | Brand boshiga spreadsheet ID va config |

### Modified Files

| File | Change |
|------|--------|
| `pipeline/src/pipelines/dm-sales.ts` | `stepQualify` qo'shiladi compose'dan keyin |
| `pipeline/src/pipelines/dm-reply.ts` | `stepQualify` qo'shiladi |
| `pipeline/src/pipelines/comment-reply.ts` | `shouldTriggerDm` bo'lsa qualify check |
| `pipeline/src/index.ts` | `sheets-sync` queue va worker registratsiya |
| `packages/contracts/src/events.ts` | `sheets.sync.requested.v1`, `lead.qualified.v1`, `lead.stage_changed.v1` |

### New Event Types

```typescript
// packages/contracts/src/events.ts
"lead.qualified.v1"        // lead birinchi marta qualified bo'ldi
"lead.stage_changed.v1"    // stage o'tishi (from → to)
"lead.temperature_changed.v1" // temperature o'zgarishi
"sheets.sync.requested.v1" // Sheets'ga yozish so'rovi
"sheets.sync.completed.v1" // Sheets'ga yozish muvaffaqiyatli
"sheets.sync.failed.v1"    // Sheets'ga yozish muvaffaqiyatsiz
```

### Database Migration

```sql
-- New table: lead_events (source of truth, Sheets sync tracking)
CREATE TABLE lead_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id UUID NOT NULL REFERENCES brands(id),
  conversation_id UUID NOT NULL REFERENCES conversations(id),
  ig_user_id VARCHAR(200) NOT NULL,
  event_type VARCHAR(50) NOT NULL,
  stage_from VARCHAR(30),
  stage_to VARCHAR(30),
  temperature VARCHAR(10),
  detail JSONB,
  synced_to_sheets BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_lead_events_unsynced
  ON lead_events(synced_to_sheets) WHERE NOT synced_to_sheets;

CREATE INDEX idx_lead_events_brand_user
  ON lead_events(brand_id, ig_user_id);
```

### Google Sheets Auth

- Service account JSON key → `GOOGLE_SHEETS_SERVICE_ACCOUNT` env var
- Phoenix o'zi spreadsheet yaratadi (Google Sheets API `spreadsheets.create`)
- Yaratilgan spreadsheet ID `brands/*/sheets.json` da saqlanadi
- amoCRM sync uchun spreadsheet'ni kerakli email bilan share qilish — brand onboarding'da bir marta qo'lda

### Worker Configuration

```typescript
// sheets-sync worker
{
  queue: "sheets-sync",
  concurrency: 3,
  retry: {
    attempts: 3,
    backoff: { type: "exponential", delay: 5000 } // 5s, 15s, 45s
  },
  deadLetter: {
    queue: "sheets-sync-dlq",
    alert: "telegram" // DLQ'ga tushganda Telegram alert
  }
}
```

## Scaling Path

- **1-10 brend (MVP):** Event-driven, bitta worker, bitta queue
- **10+ brend:** Enterprise batch sync'ga o'tish mumkin — worker UPSERT logikasi o'zgarmaydi, faqat trigger (event → cron)
- **50+ brend:** Phoenix → amoCRM to'g'ridan-to'g'ri API, Sheets faqat export/backup

## Out of Scope

- amoCRM integration (Sheets → amoCRM sync boshqa tizim hal qiladi)
- `won`/`lost` stage (amoCRM'da hal bo'ladi)
- Human access to Sheets (faqat mashinalar o'qiydi)
- ROI dashboard
- Conversational intelligence aggregation (future feature)
- Portrait enrichment (future feature)
- Bot performance signals (future feature)
