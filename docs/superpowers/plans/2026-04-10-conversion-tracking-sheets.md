# Conversion Tracking (Phoenix → Google Sheets) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sync qualified leads from Phoenix AI conversations to Google Sheets via event-driven BullMQ worker, with sales stage progression and phone number extraction.

**Architecture:** Pipeline steps emit qualification events to a BullMQ queue. A dedicated sheets-sync worker consumes events and writes to Google Sheets (one spreadsheet per brand) using UPSERT for leads and append for events. DB `lead_events` table serves as source of truth for retry.

**Tech Stack:** TypeScript, BullMQ, Google Sheets API v4 (`googleapis`), PostgreSQL, Vitest

**Spec:** `docs/superpowers/specs/2026-04-10-conversion-tracking-sheets-design.md`

---

### Task 1: Add Lead Event Types to Contracts

**Files:**
- Modify: `packages/contracts/src/events.ts:224-253`

- [ ] **Step 1: Write the failing test**

Create `packages/contracts/src/events.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import type {
  LeadQualifiedEvent,
  LeadStageChangedEvent,
  LeadTemperatureChangedEvent,
  SheetsSyncRequestedEvent,
  PhoenixEvent,
} from "./events.js";

describe("Lead event types", () => {
  it("LeadQualifiedEvent is assignable to PhoenixEvent", () => {
    const event: PhoenixEvent = {
      type: "lead.qualified.v1",
      brandId: "wolteruz" as any,
      conversationId: "conv-1",
      igUserId: "12345",
      leadKey: "wolteruz_12345",
      temperature: "cold",
      stage: "qualifying",
      purchaseIntent: 0.6,
      qualifiedAt: "2026-04-10T12:00:00Z",
    } satisfies LeadQualifiedEvent;
    expect(event.type).toBe("lead.qualified.v1");
  });

  it("LeadStageChangedEvent is assignable to PhoenixEvent", () => {
    const event: PhoenixEvent = {
      type: "lead.stage_changed.v1",
      brandId: "wolteruz" as any,
      conversationId: "conv-1",
      igUserId: "12345",
      leadKey: "wolteruz_12345",
      stageFrom: "qualifying",
      stageTo: "offering",
      trigger: "bot sent product info",
      changedAt: "2026-04-10T12:05:00Z",
    } satisfies LeadStageChangedEvent;
    expect(event.type).toBe("lead.stage_changed.v1");
  });

  it("LeadTemperatureChangedEvent is assignable to PhoenixEvent", () => {
    const event: PhoenixEvent = {
      type: "lead.temperature_changed.v1",
      brandId: "wolteruz" as any,
      conversationId: "conv-1",
      igUserId: "12345",
      leadKey: "wolteruz_12345",
      temperatureFrom: "cold",
      temperatureTo: "warm",
      trigger: "2+ messages exchanged",
      changedAt: "2026-04-10T12:10:00Z",
    } satisfies LeadTemperatureChangedEvent;
    expect(event.type).toBe("lead.temperature_changed.v1");
  });

  it("SheetsSyncRequestedEvent is assignable to PhoenixEvent", () => {
    const event: PhoenixEvent = {
      type: "sheets.sync.requested.v1",
      brandId: "wolteruz" as any,
      conversationId: "conv-1",
      igUserId: "12345",
      leadKey: "wolteruz_12345",
      syncType: "lead.upsert",
      data: {},
      requestedAt: "2026-04-10T12:00:00Z",
    } satisfies SheetsSyncRequestedEvent;
    expect(event.type).toBe("sheets.sync.requested.v1");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd packages/contracts && npx vitest run src/events.test.ts`
Expected: FAIL — types `LeadQualifiedEvent`, `LeadStageChangedEvent`, etc. do not exist

- [ ] **Step 3: Add event interfaces and union members**

Add to `packages/contracts/src/events.ts` before the `PhoenixEvent` union (line 224):

```typescript
// ─── Lead Events ─────────────────────────────────────────────────────────────

export const SALES_STAGES = [
  "qualifying", "offering", "objection_handling", "closing", "ready", "escalated",
] as const;

export type SalesStage = (typeof SALES_STAGES)[number];

export type LeadTemperature = "cold" | "warm" | "hot" | "ready";

export interface LeadQualifiedEvent {
  type: "lead.qualified.v1";
  brandId: BrandSlug;
  conversationId: string;
  igUserId: string;
  leadKey: string;
  temperature: LeadTemperature;
  stage: SalesStage;
  purchaseIntent: number;
  qualifiedAt: string;
}

export interface LeadStageChangedEvent {
  type: "lead.stage_changed.v1";
  brandId: BrandSlug;
  conversationId: string;
  igUserId: string;
  leadKey: string;
  stageFrom: SalesStage;
  stageTo: SalesStage;
  trigger: string;
  changedAt: string;
}

export interface LeadTemperatureChangedEvent {
  type: "lead.temperature_changed.v1";
  brandId: BrandSlug;
  conversationId: string;
  igUserId: string;
  leadKey: string;
  temperatureFrom: LeadTemperature;
  temperatureTo: LeadTemperature;
  trigger: string;
  changedAt: string;
}

export interface SheetsSyncRequestedEvent {
  type: "sheets.sync.requested.v1";
  brandId: BrandSlug;
  conversationId: string;
  igUserId: string;
  leadKey: string;
  syncType: "lead.upsert" | "event.append";
  data: Record<string, unknown>;
  requestedAt: string;
}
```

Then add to the `PhoenixEvent` union type:

```typescript
export type PhoenixEvent =
  // ... existing members ...
  // Lead
  | LeadQualifiedEvent
  | LeadStageChangedEvent
  | LeadTemperatureChangedEvent
  | SheetsSyncRequestedEvent;
```

Also remove the duplicate `SALES_STAGES` from `pipeline/src/pipelines/dm-sales.ts` (lines 58-62) since they now live in contracts. Update the import in dm-sales.ts:

```typescript
import type { BrandSlug, SalesStage } from "@phoenix/contracts";
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd packages/contracts && npx vitest run src/events.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/events.ts packages/contracts/src/events.test.ts pipeline/src/pipelines/dm-sales.ts
git commit -m "feat(contracts): add lead qualification event types"
```

---

### Task 2: Create Qualification Logic (`stepQualify`)

**Files:**
- Create: `pipeline/src/steps/qualify.ts`
- Create: `pipeline/tests/qualify.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `pipeline/tests/qualify.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import {
  checkQualification,
  determineTemperature,
  determineSalesStage,
  extractPhone,
  type QualifyInput,
  type QualifyResult,
} from "../src/steps/qualify.js";

describe("extractPhone", () => {
  it("extracts +998 format", () => {
    expect(extractPhone("Mening raqamim +998901234567")).toBe("+998901234567");
  });

  it("extracts 998 without plus", () => {
    expect(extractPhone("998901234567 shu raqamga yozing")).toBe("+998901234567");
  });

  it("extracts spaced format", () => {
    expect(extractPhone("90 123 45 67 raqam")).toBe("+998901234567");
  });

  it("extracts dashed format", () => {
    expect(extractPhone("90-123-45-67")).toBe("+998901234567");
  });

  it("returns null for no phone", () => {
    expect(extractPhone("Salom, narxi qancha?")).toBeNull();
  });
});

describe("checkQualification", () => {
  it("qualifies on price_inquiry intent", () => {
    const input: QualifyInput = {
      intent: "price_inquiry",
      purchaseIntent: 0.3,
      customerMessageCount: 1,
      text: "narxi qancha?",
      isGhosted: false,
    };
    expect(checkQualification(input).qualified).toBe(true);
  });

  it("qualifies on high purchase intent", () => {
    const input: QualifyInput = {
      intent: "general_question",
      purchaseIntent: 0.6,
      customerMessageCount: 1,
      text: "bu mahsulot haqida",
      isGhosted: false,
    };
    expect(checkQualification(input).qualified).toBe(true);
  });

  it("qualifies on explicit buy keyword", () => {
    const input: QualifyInput = {
      intent: "general_question",
      purchaseIntent: 0.2,
      customerMessageCount: 1,
      text: "buyurtma bermoqchiman",
      isGhosted: false,
    };
    expect(checkQualification(input).qualified).toBe(true);
  });

  it("disqualifies spam", () => {
    const input: QualifyInput = {
      intent: "spam",
      purchaseIntent: 0.8,
      customerMessageCount: 5,
      text: "buyurtma bermoqchiman",
      isGhosted: false,
    };
    expect(checkQualification(input).qualified).toBe(false);
  });

  it("disqualifies toxic", () => {
    const input: QualifyInput = {
      intent: "toxic",
      purchaseIntent: 0.3,
      customerMessageCount: 2,
      text: "narxi qancha?",
      isGhosted: false,
    };
    expect(checkQualification(input).qualified).toBe(false);
  });

  it("disqualifies ghosted", () => {
    const input: QualifyInput = {
      intent: "price_inquiry",
      purchaseIntent: 0.6,
      customerMessageCount: 3,
      text: "narxi qancha?",
      isGhosted: true,
    };
    expect(checkQualification(input).qualified).toBe(false);
  });
});

describe("determineTemperature", () => {
  it("returns ready when phone is present", () => {
    expect(determineTemperature({ hasPhone: true, purchaseIntent: 0.3, customerMessageCount: 1, hasObjection: false })).toBe("ready");
  });

  it("returns hot on high purchase intent", () => {
    expect(determineTemperature({ hasPhone: false, purchaseIntent: 0.85, customerMessageCount: 3, hasObjection: false })).toBe("hot");
  });

  it("returns warm on active conversation", () => {
    expect(determineTemperature({ hasPhone: false, purchaseIntent: 0.4, customerMessageCount: 3, hasObjection: false })).toBe("warm");
  });

  it("returns cold on initial inquiry", () => {
    expect(determineTemperature({ hasPhone: false, purchaseIntent: 0.3, customerMessageCount: 1, hasObjection: false })).toBe("cold");
  });
});

describe("determineSalesStage", () => {
  it("returns ready when phone is present", () => {
    expect(determineSalesStage({ hasPhone: true, purchaseIntent: 0.3, botSentProductInfo: false, hasObjection: false, isEscalated: false })).toBe("ready");
  });

  it("returns closing on high purchase intent", () => {
    expect(determineSalesStage({ hasPhone: false, purchaseIntent: 0.85, botSentProductInfo: true, hasObjection: false, isEscalated: false })).toBe("closing");
  });

  it("returns objection_handling when objection present", () => {
    expect(determineSalesStage({ hasPhone: false, purchaseIntent: 0.4, botSentProductInfo: true, hasObjection: true, isEscalated: false })).toBe("objection_handling");
  });

  it("returns offering when bot sent product info", () => {
    expect(determineSalesStage({ hasPhone: false, purchaseIntent: 0.4, botSentProductInfo: true, hasObjection: false, isEscalated: false })).toBe("offering");
  });

  it("returns qualifying by default", () => {
    expect(determineSalesStage({ hasPhone: false, purchaseIntent: 0.3, botSentProductInfo: false, hasObjection: false, isEscalated: false })).toBe("qualifying");
  });

  it("returns escalated when escalated", () => {
    expect(determineSalesStage({ hasPhone: false, purchaseIntent: 0.3, botSentProductInfo: false, hasObjection: false, isEscalated: true })).toBe("escalated");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd pipeline && npx vitest run tests/qualify.test.ts`
Expected: FAIL — module `../src/steps/qualify.js` not found

- [ ] **Step 3: Implement `stepQualify`**

Create `pipeline/src/steps/qualify.ts`:

```typescript
import type { SalesStage, LeadTemperature } from "@phoenix/contracts";

// ─── Phone Extraction ────────────────────────────────────────────────────────

const PHONE_PATTERNS = [
  /\+?(998\d{9})/,                           // +998901234567 or 998901234567
  /(\d{2})[\s-]?(\d{3})[\s-]?(\d{2})[\s-]?(\d{2})/,  // 90 123 45 67 or 90-123-45-67
];

export function extractPhone(text: string): string | null {
  // Try full format first
  const fullMatch = text.match(PHONE_PATTERNS[0]);
  if (fullMatch) {
    return `+${fullMatch[1]}`;
  }

  // Try spaced/dashed format (2+3+2+2 = 9 digits, prefix with +998)
  const spacedMatch = text.match(PHONE_PATTERNS[1]);
  if (spacedMatch) {
    const digits = spacedMatch[1] + spacedMatch[2] + spacedMatch[3] + spacedMatch[4];
    if (digits.length === 9) {
      return `+998${digits}`;
    }
  }

  return null;
}

// ─── Qualification ───────────────────────────────────────────────────────────

const QUALIFYING_INTENTS = new Set(["price_inquiry", "stock_check", "order_intent"]);
const DISQUALIFYING_INTENTS = new Set(["spam", "toxic", "humor"]);
const PURCHASE_INTENT_THRESHOLD = 0.5;

const EXPLICIT_BUY_KEYWORDS = [
  "buyurtma", "zakaz", "olmoqchiman", "sotib olaman",
  "xarid", "to'lov", "заказать", "купить", "хочу купить",
  "olib beraman", "olib bering",
];

export interface QualifyInput {
  intent: string;
  purchaseIntent: number;
  customerMessageCount: number;
  text: string;
  isGhosted: boolean;
}

export interface QualifyResult {
  qualified: boolean;
  reason: string;
}

export function checkQualification(input: QualifyInput): QualifyResult {
  // Disqualification checks (any one disqualifies)
  if (DISQUALIFYING_INTENTS.has(input.intent)) {
    return { qualified: false, reason: `disqualified_intent:${input.intent}` };
  }
  if (input.isGhosted) {
    return { qualified: false, reason: "ghosted" };
  }

  // Qualification checks (any one qualifies)
  if (QUALIFYING_INTENTS.has(input.intent)) {
    return { qualified: true, reason: `qualifying_intent:${input.intent}` };
  }
  if (input.purchaseIntent >= PURCHASE_INTENT_THRESHOLD) {
    return { qualified: true, reason: `high_purchase_intent:${input.purchaseIntent}` };
  }

  const lowerText = input.text.toLowerCase();
  for (const kw of EXPLICIT_BUY_KEYWORDS) {
    if (lowerText.includes(kw)) {
      return { qualified: true, reason: `explicit_buy_keyword:${kw}` };
    }
  }

  return { qualified: false, reason: "no_qualifying_signal" };
}

// ─── Temperature ─────────────────────────────────────────────────────────────

export interface TemperatureInput {
  hasPhone: boolean;
  purchaseIntent: number;
  customerMessageCount: number;
  hasObjection: boolean;
}

export function determineTemperature(input: TemperatureInput): LeadTemperature {
  if (input.hasPhone) return "ready";
  if (input.purchaseIntent > 0.8) return "hot";
  if (input.customerMessageCount >= 2 && input.purchaseIntent >= 0.3) return "warm";
  return "cold";
}

// ─── Sales Stage ─────────────────────────────────────────────────────────────

export interface StageInput {
  hasPhone: boolean;
  purchaseIntent: number;
  botSentProductInfo: boolean;
  hasObjection: boolean;
  isEscalated: boolean;
}

export function determineSalesStage(input: StageInput): SalesStage {
  if (input.isEscalated) return "escalated";
  if (input.hasPhone) return "ready";
  if (input.purchaseIntent > 0.8) return "closing";
  if (input.hasObjection && input.botSentProductInfo) return "objection_handling";
  if (input.botSentProductInfo) return "offering";
  return "qualifying";
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd pipeline && npx vitest run tests/qualify.test.ts`
Expected: All 17 tests PASS

- [ ] **Step 5: Commit**

```bash
git add pipeline/src/steps/qualify.ts pipeline/tests/qualify.test.ts
git commit -m "feat(pipeline): add lead qualification logic with phone extraction"
```

---

### Task 3: Create Google Sheets Client

**Files:**
- Create: `services/amt-comms/src/sheets/client.ts`
- Create: `services/amt-comms/src/sheets/mapper.ts`
- Create: `services/amt-comms/tests/sheets-client.test.ts`
- Modify: `services/amt-comms/package.json` (add `googleapis` dependency)

- [ ] **Step 1: Add googleapis dependency**

Run: `cd services/amt-comms && pnpm add googleapis`

- [ ] **Step 2: Write failing tests**

Create `services/amt-comms/tests/sheets-client.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mapLeadToRow, mapEventToRow, type LeadData, type LeadEventData } from "../src/sheets/mapper.js";

describe("mapLeadToRow", () => {
  it("maps lead data to row array in correct column order", () => {
    const lead: LeadData = {
      leadKey: "wolteruz_12345",
      igUsername: "@alisher",
      fullName: "Alisher Karimov",
      phone: "+998901234567",
      sourcePostUrl: "https://instagram.com/p/abc",
      interestedProduct: "Ko'ylak, 42-razmer",
      quantitySignal: "2 dona",
      temperature: "hot",
      leadScore: 78,
      currentStage: "offering",
      conversationSummary: "Mijoz ko'ylak so'radi",
      lastObjection: "Yetkazish qimmatligi",
      messageCount: 8,
      aiStoppedAt: "",
      readyForHuman: false,
      escalationReason: "",
      phoenixInboxUrl: "https://app.elton.uz/inbox/conv/123",
      createdAt: "2026-04-10 14:30",
      lastUpdatedAt: "2026-04-10 15:45",
      lastMessageAt: "2026-04-10 15:42",
    };

    const row = mapLeadToRow(lead);
    expect(row).toHaveLength(20);
    expect(row[0]).toBe("wolteruz_12345");
    expect(row[1]).toBe("@alisher");
    expect(row[3]).toBe("+998901234567");
    expect(row[7]).toBe("hot");
    expect(row[8]).toBe(78);
    expect(row[14]).toBe(false);
  });
});

describe("mapEventToRow", () => {
  it("maps event data to row array", () => {
    const event: LeadEventData = {
      timestamp: "2026-04-10 14:30:05",
      leadKey: "wolteruz_12345",
      eventType: "qualified",
      detail: "purchase_intent > 0.5",
      trigger: "price_inquiry intent detected",
    };

    const row = mapEventToRow(event);
    expect(row).toHaveLength(5);
    expect(row[0]).toBe("2026-04-10 14:30:05");
    expect(row[2]).toBe("qualified");
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `cd services/amt-comms && npx vitest run tests/sheets-client.test.ts`
Expected: FAIL — modules not found

- [ ] **Step 4: Implement mapper**

Create `services/amt-comms/src/sheets/mapper.ts`:

```typescript
import type { LeadTemperature, SalesStage } from "@phoenix/contracts";

export interface LeadData {
  leadKey: string;
  igUsername: string;
  fullName: string;
  phone: string;
  sourcePostUrl: string;
  interestedProduct: string;
  quantitySignal: string;
  temperature: LeadTemperature;
  leadScore: number;
  currentStage: SalesStage;
  conversationSummary: string;
  lastObjection: string;
  messageCount: number;
  aiStoppedAt: string;
  readyForHuman: boolean;
  escalationReason: string;
  phoenixInboxUrl: string;
  createdAt: string;
  lastUpdatedAt: string;
  lastMessageAt: string;
}

export interface LeadEventData {
  timestamp: string;
  leadKey: string;
  eventType: string;
  detail: string;
  trigger: string;
}

export const LEADS_HEADERS = [
  "lead_key", "ig_username", "full_name", "phone",
  "source_post_url", "interested_product", "quantity_signal",
  "temperature", "lead_score", "current_stage",
  "conversation_summary", "last_objection", "message_count",
  "ai_stopped_at", "ready_for_human", "escalation_reason",
  "phoenix_inbox_url", "created_at", "last_updated_at", "last_message_at",
];

export const EVENTS_HEADERS = [
  "timestamp", "lead_key", "event_type", "detail", "trigger",
];

export function mapLeadToRow(lead: LeadData): (string | number | boolean)[] {
  return [
    lead.leadKey,
    lead.igUsername,
    lead.fullName,
    lead.phone,
    lead.sourcePostUrl,
    lead.interestedProduct,
    lead.quantitySignal,
    lead.temperature,
    lead.leadScore,
    lead.currentStage,
    lead.conversationSummary,
    lead.lastObjection,
    lead.messageCount,
    lead.aiStoppedAt,
    lead.readyForHuman,
    lead.escalationReason,
    lead.phoenixInboxUrl,
    lead.createdAt,
    lead.lastUpdatedAt,
    lead.lastMessageAt,
  ];
}

export function mapEventToRow(event: LeadEventData): string[] {
  return [
    event.timestamp,
    event.leadKey,
    event.eventType,
    event.detail,
    event.trigger,
  ];
}
```

- [ ] **Step 5: Implement Sheets client**

Create `services/amt-comms/src/sheets/client.ts`:

```typescript
import { google, type sheets_v4 } from "googleapis";
import { createLogger } from "@phoenix/observability";
import { mapLeadToRow, mapEventToRow, LEADS_HEADERS, EVENTS_HEADERS, type LeadData, type LeadEventData } from "./mapper.js";

const logger = createLogger("sheets-client");

export interface SheetsClientConfig {
  serviceAccountJson: string; // JSON string of service account credentials
}

export class SheetsClient {
  private sheets: sheets_v4.Sheets;

  constructor(config: SheetsClientConfig) {
    const credentials = JSON.parse(config.serviceAccountJson);
    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
    this.sheets = google.sheets({ version: "v4", auth });
  }

  /**
   * Create a new spreadsheet for a brand with Leads and Events tabs.
   * Returns the spreadsheet ID.
   */
  async createSpreadsheet(brandName: string): Promise<string> {
    const res = await this.sheets.spreadsheets.create({
      requestBody: {
        properties: { title: `Phoenix Leads — ${brandName}` },
        sheets: [
          {
            properties: { title: "Leads", index: 0 },
            data: [{ rowData: [{ values: LEADS_HEADERS.map(h => ({ userEnteredValue: { stringValue: h } })) }] }],
          },
          {
            properties: { title: "Events", index: 1 },
            data: [{ rowData: [{ values: EVENTS_HEADERS.map(h => ({ userEnteredValue: { stringValue: h } })) }] }],
          },
        ],
      },
    });

    const spreadsheetId = res.data.spreadsheetId!;
    logger.info({ spreadsheetId, brandName }, "Created spreadsheet");
    return spreadsheetId;
  }

  /**
   * UPSERT a lead row. Finds existing row by lead_key (column A), updates if found, appends if not.
   */
  async upsertLead(spreadsheetId: string, lead: LeadData): Promise<void> {
    // Read column A to find existing row
    const readRes = await this.sheets.spreadsheets.values.get({
      spreadsheetId,
      range: "Leads!A:A",
    });

    const values = readRes.data.values ?? [];
    const rowIndex = values.findIndex(row => row[0] === lead.leadKey);
    const rowData = mapLeadToRow(lead);

    if (rowIndex >= 0) {
      // Update existing row (1-indexed, +1 for header)
      const rowNumber = rowIndex + 1;
      await this.sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `Leads!A${rowNumber}:T${rowNumber}`,
        valueInputOption: "USER_ENTERED",
        requestBody: { values: [rowData] },
      });
      logger.info({ leadKey: lead.leadKey, row: rowNumber }, "Updated lead row");
    } else {
      // Append new row
      await this.sheets.spreadsheets.values.append({
        spreadsheetId,
        range: "Leads!A:T",
        valueInputOption: "USER_ENTERED",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values: [rowData] },
      });
      logger.info({ leadKey: lead.leadKey }, "Appended new lead row");
    }
  }

  /**
   * Append an event row to the Events tab.
   */
  async appendEvent(spreadsheetId: string, event: LeadEventData): Promise<void> {
    await this.sheets.spreadsheets.values.append({
      spreadsheetId,
      range: "Events!A:E",
      valueInputOption: "USER_ENTERED",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [mapEventToRow(event)] },
    });
    logger.debug({ leadKey: event.leadKey, eventType: event.eventType }, "Appended event row");
  }
}
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `cd services/amt-comms && npx vitest run tests/sheets-client.test.ts`
Expected: PASS (mapper tests only — SheetsClient needs live API)

- [ ] **Step 7: Commit**

```bash
git add services/amt-comms/src/sheets/ services/amt-comms/tests/sheets-client.test.ts services/amt-comms/package.json
git commit -m "feat(comms): add Google Sheets client with lead/event mapper"
```

---

### Task 4: Create Database Migration for `lead_events`

**Files:**
- Create: `infra/sql/migrations/009_create_lead_events.sql`

- [ ] **Step 1: Write the migration**

Create `infra/sql/migrations/009_create_lead_events.sql`:

```sql
-- Lead events table: source of truth for qualification events and Sheets sync tracking
-- Each row records a lead lifecycle event (qualified, stage change, temperature change, etc.)
-- synced_to_sheets flag enables retry if Sheets API is unavailable

CREATE TABLE lead_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    ig_user_id VARCHAR(200) NOT NULL,
    lead_key VARCHAR(300) NOT NULL,
    event_type VARCHAR(50) NOT NULL CHECK (
        event_type IN ('qualified', 'stage_changed', 'temperature_changed', 'escalated', 'objection_raised', 'contact_shared')
    ),
    stage_from VARCHAR(30),
    stage_to VARCHAR(30),
    temperature VARCHAR(10),
    detail JSONB,
    synced_to_sheets BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Fast lookup for unsynced events (worker retry)
CREATE INDEX idx_lead_events_unsynced
    ON lead_events(synced_to_sheets) WHERE NOT synced_to_sheets;

-- Lead history lookup
CREATE INDEX idx_lead_events_lead_key
    ON lead_events(lead_key, created_at DESC);

-- Brand-level analytics
CREATE INDEX idx_lead_events_brand
    ON lead_events(brand_id, created_at DESC);
```

- [ ] **Step 2: Verify the migration file exists and SQL is valid**

Run: `cat infra/sql/migrations/009_create_lead_events.sql | head -5`
Expected: Shows the CREATE TABLE statement header

- [ ] **Step 3: Commit**

```bash
git add infra/sql/migrations/009_create_lead_events.sql
git commit -m "feat(db): add lead_events table for conversion tracking"
```

---

### Task 5: Add Brand Sheets Config

**Files:**
- Create: `brands/wolteruz/sheets.json`
- Create: `brands/_template/sheets.json.template`

- [ ] **Step 1: Create template**

Create `brands/_template/sheets.json.template`:

```json
{
  "enabled": false,
  "spreadsheet_id": "",
  "share_with": []
}
```

- [ ] **Step 2: Create wolteruz config**

Create `brands/wolteruz/sheets.json`:

```json
{
  "enabled": true,
  "spreadsheet_id": "",
  "share_with": []
}
```

Note: `spreadsheet_id` will be populated when the worker creates the spreadsheet on first sync, or manually after creating a spreadsheet and sharing it with the service account.

- [ ] **Step 3: Commit**

```bash
git add brands/wolteruz/sheets.json brands/_template/sheets.json.template
git commit -m "feat(brands): add sheets config template and wolteruz config"
```

---

### Task 6: Create Sheets Sync Worker

**Files:**
- Create: `pipeline/src/workers/sheets-sync-worker.ts`
- Create: `pipeline/tests/sheets-sync-worker.test.ts`

- [ ] **Step 1: Write failing tests**

Create `pipeline/tests/sheets-sync-worker.test.ts`:

```typescript
import { describe, it, expect, vi } from "vitest";
import { buildLeadData, type SyncJobData } from "../src/workers/sheets-sync-worker.js";

describe("buildLeadData", () => {
  it("builds LeadData from sync job data", () => {
    const job: SyncJobData = {
      syncType: "lead.upsert",
      brandId: "wolteruz",
      leadKey: "wolteruz_12345",
      conversationId: "conv-1",
      igUserId: "12345",
      igUsername: "@alisher",
      fullName: "Alisher",
      phone: "+998901234567",
      sourcePostUrl: "https://instagram.com/p/abc",
      interestedProduct: "Ko'ylak",
      quantitySignal: "2 dona",
      temperature: "hot",
      leadScore: 78,
      currentStage: "offering",
      conversationSummary: "Mijoz ko'ylak so'radi",
      lastObjection: "",
      messageCount: 8,
      aiStoppedAt: "",
      readyForHuman: false,
      escalationReason: "",
      phoenixInboxUrl: "https://app.elton.uz/inbox/conv/conv-1",
      createdAt: "2026-04-10 14:30",
      lastUpdatedAt: "2026-04-10 15:45",
      lastMessageAt: "2026-04-10 15:42",
    };

    const lead = buildLeadData(job);
    expect(lead.leadKey).toBe("wolteruz_12345");
    expect(lead.temperature).toBe("hot");
    expect(lead.leadScore).toBe(78);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd pipeline && npx vitest run tests/sheets-sync-worker.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Implement the worker**

Create `pipeline/src/workers/sheets-sync-worker.ts`:

```typescript
import { Worker, Queue } from "bullmq";
import type { Redis } from "ioredis";
import { createLogger } from "@phoenix/observability";
import { SheetsClient } from "@phoenix/comms/sheets/client";
import type { LeadData, LeadEventData } from "@phoenix/comms/sheets/mapper";
import type { LeadTemperature, SalesStage } from "@phoenix/contracts";
import * as fs from "node:fs";
import * as path from "node:path";

const logger = createLogger("sheets-sync-worker");

export const SHEETS_SYNC_QUEUE = "sheets-sync";

export interface SyncJobData {
  syncType: "lead.upsert" | "event.append";
  brandId: string;
  leadKey: string;
  conversationId: string;
  igUserId: string;
  // Lead fields (for lead.upsert)
  igUsername?: string;
  fullName?: string;
  phone?: string;
  sourcePostUrl?: string;
  interestedProduct?: string;
  quantitySignal?: string;
  temperature?: LeadTemperature;
  leadScore?: number;
  currentStage?: SalesStage;
  conversationSummary?: string;
  lastObjection?: string;
  messageCount?: number;
  aiStoppedAt?: string;
  readyForHuman?: boolean;
  escalationReason?: string;
  phoenixInboxUrl?: string;
  createdAt?: string;
  lastUpdatedAt?: string;
  lastMessageAt?: string;
  // Event fields (for event.append)
  eventType?: string;
  eventDetail?: string;
  eventTrigger?: string;
  eventTimestamp?: string;
  // DB tracking
  leadEventId?: string;
}

export function buildLeadData(job: SyncJobData): LeadData {
  return {
    leadKey: job.leadKey,
    igUsername: job.igUsername ?? "",
    fullName: job.fullName ?? "",
    phone: job.phone ?? "",
    sourcePostUrl: job.sourcePostUrl ?? "",
    interestedProduct: job.interestedProduct ?? "",
    quantitySignal: job.quantitySignal ?? "",
    temperature: job.temperature ?? "cold",
    leadScore: job.leadScore ?? 0,
    currentStage: job.currentStage ?? "qualifying",
    conversationSummary: job.conversationSummary ?? "",
    lastObjection: job.lastObjection ?? "",
    messageCount: job.messageCount ?? 0,
    aiStoppedAt: job.aiStoppedAt ?? "",
    readyForHuman: job.readyForHuman ?? false,
    escalationReason: job.escalationReason ?? "",
    phoenixInboxUrl: job.phoenixInboxUrl ?? "",
    createdAt: job.createdAt ?? new Date().toISOString(),
    lastUpdatedAt: job.lastUpdatedAt ?? new Date().toISOString(),
    lastMessageAt: job.lastMessageAt ?? new Date().toISOString(),
  };
}

function buildEventData(job: SyncJobData): LeadEventData {
  return {
    timestamp: job.eventTimestamp ?? new Date().toISOString(),
    leadKey: job.leadKey,
    eventType: job.eventType ?? "unknown",
    detail: job.eventDetail ?? "",
    trigger: job.eventTrigger ?? "",
  };
}

interface BrandSheetsConfig {
  enabled: boolean;
  spreadsheet_id: string;
  share_with: string[];
}

function loadBrandSheetsConfig(brandId: string): BrandSheetsConfig | null {
  const configPath = path.resolve(process.cwd(), `../brands/${brandId}/sheets.json`);
  try {
    const raw = fs.readFileSync(configPath, "utf-8");
    return JSON.parse(raw) as BrandSheetsConfig;
  } catch {
    return null;
  }
}

function saveBrandSheetsConfig(brandId: string, config: BrandSheetsConfig): void {
  const configPath = path.resolve(process.cwd(), `../brands/${brandId}/sheets.json`);
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n", "utf-8");
}

export interface StartSheetsSyncWorkerOpts {
  connection: Redis;
  apiUrl?: string;
}

export function startSheetsSyncWorker(opts: StartSheetsSyncWorkerOpts) {
  const { connection, apiUrl = process.env.API_URL ?? "http://phoenix-api:8080" } = opts;
  const internalHeaders = { "Content-Type": "application/json", "X-Internal-Key": process.env.SESSION_SECRET ?? "internal" };

  const serviceAccountJson = process.env.GOOGLE_SHEETS_SERVICE_ACCOUNT;
  if (!serviceAccountJson) {
    logger.warn("GOOGLE_SHEETS_SERVICE_ACCOUNT not set — sheets sync worker disabled");
    const queue = new Queue(SHEETS_SYNC_QUEUE, { connection });
    const worker = new Worker(SHEETS_SYNC_QUEUE, async () => {}, { connection, concurrency: 1 });
    return { queue, worker };
  }

  const sheetsClient = new SheetsClient({ serviceAccountJson });
  const queue = new Queue(SHEETS_SYNC_QUEUE, { connection });

  const worker = new Worker<SyncJobData>(
    SHEETS_SYNC_QUEUE,
    async (job) => {
      const { data } = job;
      logger.info({ jobId: job.id, syncType: data.syncType, leadKey: data.leadKey }, "Processing sheets sync job");

      // Load brand sheets config
      const config = loadBrandSheetsConfig(data.brandId);
      if (!config?.enabled) {
        logger.info({ brandId: data.brandId }, "Sheets sync disabled for brand, skipping");
        return { status: "skipped", reason: "disabled" };
      }

      // Auto-create spreadsheet if no ID
      let spreadsheetId = config.spreadsheet_id;
      if (!spreadsheetId) {
        spreadsheetId = await sheetsClient.createSpreadsheet(data.brandId);
        config.spreadsheet_id = spreadsheetId;
        saveBrandSheetsConfig(data.brandId, config);
        logger.info({ brandId: data.brandId, spreadsheetId }, "Auto-created spreadsheet");
      }

      // Execute sync
      if (data.syncType === "lead.upsert") {
        const leadData = buildLeadData(data);
        await sheetsClient.upsertLead(spreadsheetId, leadData);
      } else if (data.syncType === "event.append") {
        const eventData = buildEventData(data);
        await sheetsClient.appendEvent(spreadsheetId, eventData);
      }

      // Mark lead_event as synced in DB
      if (data.leadEventId) {
        try {
          await fetch(`${apiUrl}/api/lead-events/${data.leadEventId}/synced`, {
            method: "POST",
            headers: internalHeaders,
          });
        } catch {
          // Non-fatal — event is synced to Sheets even if DB update fails
        }
      }

      logger.info({ jobId: job.id, syncType: data.syncType, leadKey: data.leadKey }, "Sheets sync completed");
      return { status: "synced" };
    },
    {
      connection,
      concurrency: 3,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 500,
      },
    },
  );

  worker.on("failed", (job, error) => {
    logger.error({ jobId: job?.id, leadKey: job?.data?.leadKey, error: error.message }, "Sheets sync job failed");
    // Send Telegram alert on DLQ (3rd failure)
    if (job && job.attemptsMade >= 3) {
      const commsUrl = process.env.COMMS_URL ?? "http://amt-comms:8088";
      fetch(`${commsUrl}/telegram/alert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: `Sheets sync failed after 3 attempts\nLead: ${job.data.leadKey}\nError: ${error.message}`,
          severity: "error",
          brandId: job.data.brandId,
        }),
      }).catch(() => {});
    }
  });

  worker.on("completed", (job) => {
    logger.info({ jobId: job.id }, "Sheets sync job completed");
  });

  logger.info("Sheets sync worker started (concurrency: 3)");
  return { queue, worker };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd pipeline && npx vitest run tests/sheets-sync-worker.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add pipeline/src/workers/sheets-sync-worker.ts pipeline/tests/sheets-sync-worker.test.ts
git commit -m "feat(pipeline): add sheets-sync BullMQ worker"
```

---

### Task 7: Integrate stepQualify into Pipelines

**Files:**
- Modify: `pipeline/src/pipelines/dm-sales.ts:129-204`
- Modify: `pipeline/src/pipelines/dm-reply.ts:50-63`
- Modify: `pipeline/src/index.ts:71-370`

- [ ] **Step 1: Write failing integration test**

Create `pipeline/tests/qualify-integration.test.ts`:

```typescript
import { describe, it, expect, vi, afterEach } from "vitest";
import { checkQualification, extractPhone, determineTemperature, determineSalesStage } from "../src/steps/qualify.js";

describe("qualify integration: DM sales scenario", () => {
  it("qualifies price inquiry and determines correct stage/temperature", () => {
    const text = "Bu sumka narxi qancha? +998901234567 ga yozing";
    const phone = extractPhone(text);

    const qualification = checkQualification({
      intent: "price_inquiry",
      purchaseIntent: 0.5,
      customerMessageCount: 3,
      text,
      isGhosted: false,
    });

    expect(qualification.qualified).toBe(true);
    expect(phone).toBe("+998901234567");

    const temperature = determineTemperature({
      hasPhone: true,
      purchaseIntent: 0.5,
      customerMessageCount: 3,
      hasObjection: false,
    });
    expect(temperature).toBe("ready");

    const stage = determineSalesStage({
      hasPhone: true,
      purchaseIntent: 0.5,
      botSentProductInfo: true,
      hasObjection: false,
      isEscalated: false,
    });
    expect(stage).toBe("ready");
  });

  it("full pipeline flow: classify → qualify → enqueue", () => {
    // Simulates the data flow without actual BullMQ
    const classifyResult = {
      intent: "price_inquiry" as const,
      purchaseIntent: { score: 0.6, signals: ["interest_keyword:narx"] },
      sentiment: { score: 0.5, label: "neutral", confidence: 0.8 },
    };

    const qualification = checkQualification({
      intent: classifyResult.intent,
      purchaseIntent: classifyResult.purchaseIntent.score,
      customerMessageCount: 1,
      text: "narxi qancha?",
      isGhosted: false,
    });

    expect(qualification.qualified).toBe(true);
    expect(qualification.reason).toBe("qualifying_intent:price_inquiry");

    // This is what would be enqueued to sheets-sync
    const syncJob = {
      syncType: "lead.upsert" as const,
      brandId: "wolteruz",
      leadKey: "wolteruz_12345",
      temperature: determineTemperature({
        hasPhone: false,
        purchaseIntent: 0.6,
        customerMessageCount: 1,
        hasObjection: false,
      }),
      currentStage: determineSalesStage({
        hasPhone: false,
        purchaseIntent: 0.6,
        botSentProductInfo: false,
        hasObjection: false,
        isEscalated: false,
      }),
    };

    expect(syncJob.temperature).toBe("cold");
    expect(syncJob.currentStage).toBe("qualifying");
  });
});
```

- [ ] **Step 2: Run test to verify it passes (uses existing qualify module)**

Run: `cd pipeline && npx vitest run tests/qualify-integration.test.ts`
Expected: PASS

- [ ] **Step 3: Add qualification step to dm-sales pipeline**

In `pipeline/src/pipelines/dm-sales.ts`, add import at top:

```typescript
import { checkQualification, extractPhone, determineTemperature, determineSalesStage } from "../steps/qualify.js";
import type { SalesStage } from "@phoenix/contracts";
```

Remove the local `SALES_STAGES` and `SalesStage` definitions (lines 58-62).

After Step 8 (save messages to DB, line 201), before the final return (line 204), add qualification check:

```typescript
    // Step 9: Qualification check → enqueue to sheets-sync if qualified
    const phone = extractPhone(input.intent);
    const qualification = checkQualification({
      intent: input.intent,
      purchaseIntent: 0, // dm-sales receives pre-classified intent, not raw score
      customerMessageCount: messagesCount,
      text: input.intent,
      isGhosted: false,
    });

    let currentStage: SalesStage = "qualifying";
    if (qualification.qualified) {
      currentStage = determineSalesStage({
        hasPhone: !!phone,
        purchaseIntent: 0,
        botSentProductInfo: true, // dm-sales always sends product info
        hasObjection: false,
        isEscalated: false,
      });
    }
```

Update the final return to use `currentStage` instead of hardcoded `"qualifying"`:

```typescript
    return { status: "conversation_created", conversationId, salesStage: currentStage, messagesCount };
```

- [ ] **Step 4: Add qualification step to dm-reply pipeline**

In `pipeline/src/pipelines/dm-reply.ts`, add import at top:

```typescript
import { checkQualification, extractPhone, determineTemperature, determineSalesStage } from "../steps/qualify.js";
```

After the intelligence data fire-and-forget block (line 63), add:

```typescript
  // Qualification check (non-blocking — enqueues to sheets-sync if qualified)
  const phone = extractPhone(input.text);
  const qualification = checkQualification({
    intent: classified.intent,
    purchaseIntent: classified.purchaseIntent.score,
    customerMessageCount: 1, // single message context
    text: input.text,
    isGhosted: false,
  });
  steps.qualify = { qualified: qualification.qualified, reason: qualification.reason, phone };
```

- [ ] **Step 5: Register sheets-sync worker in index.ts**

In `pipeline/src/index.ts`, add import at top:

```typescript
import { startSheetsSyncWorker } from "./workers/sheets-sync-worker.js";
```

After the proactive worker start (line 338), add:

```typescript
  // ─── Sheets Sync Worker ────────────────────────────────────────────────
  const { worker: sheetsSyncWorker } = startSheetsSyncWorker({
    connection: redis,
    apiUrl,
  });

  logger.info("Sheets sync worker started");
```

Update the SIGTERM handler (line 362-369) to close the new worker:

```typescript
  process.on('SIGTERM', async () => {
    logger.info('SIGTERM received — closing workers');
    clearInterval(autoResumeTimer);
    await worker.close();
    await dmWorker.close();
    await proactiveWorker.close();
    await sheetsSyncWorker.close();
    process.exit(0);
  });
```

- [ ] **Step 6: Run all existing tests to verify no regressions**

Run: `cd pipeline && npx vitest run`
Expected: All existing tests PASS

- [ ] **Step 7: Commit**

```bash
git add pipeline/src/pipelines/dm-sales.ts pipeline/src/pipelines/dm-reply.ts pipeline/src/index.ts pipeline/tests/qualify-integration.test.ts
git commit -m "feat(pipeline): integrate qualification step into dm-sales and dm-reply pipelines"
```

---

### Task 8: Add Lead Events API Endpoint

**Files:**
- Create: `apps/api/src/routes/lead-events.ts`
- Modify: `apps/api/src/index.ts` (register route)

- [ ] **Step 1: Check existing route registration pattern**

Read `apps/api/src/index.ts` to see how routes are registered.

- [ ] **Step 2: Create lead-events route**

Create `apps/api/src/routes/lead-events.ts`:

```typescript
import { Hono } from "hono";
import { pool } from "../db.js";

const app = new Hono();

// POST /api/lead-events — record a lead event
app.post("/", async (c) => {
  const body = await c.req.json();
  const { brandId, conversationId, igUserId, leadKey, eventType, stageFrom, stageTo, temperature, detail } = body;

  if (!brandId || !conversationId || !igUserId || !leadKey || !eventType) {
    return c.json({ error: "Missing required fields: brandId, conversationId, igUserId, leadKey, eventType" }, 400);
  }

  const result = await pool.query(
    `INSERT INTO lead_events (brand_id, conversation_id, ig_user_id, lead_key, event_type, stage_from, stage_to, temperature, detail)
     VALUES ((SELECT id FROM brands WHERE slug = $1), $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id, created_at`,
    [brandId, conversationId, igUserId, leadKey, eventType, stageFrom ?? null, stageTo ?? null, temperature ?? null, detail ? JSON.stringify(detail) : null],
  );

  return c.json({ id: result.rows[0].id, created_at: result.rows[0].created_at }, 201);
});

// POST /api/lead-events/:id/synced — mark event as synced to Sheets
app.post("/:id/synced", async (c) => {
  const id = c.req.param("id");
  await pool.query("UPDATE lead_events SET synced_to_sheets = TRUE WHERE id = $1", [id]);
  return c.json({ ok: true });
});

// GET /api/lead-events/unsynced — get events not yet synced to Sheets
app.get("/unsynced", async (c) => {
  const limit = Math.min(parseInt(c.req.query("limit") ?? "50"), 200);
  const result = await pool.query(
    "SELECT * FROM lead_events WHERE NOT synced_to_sheets ORDER BY created_at ASC LIMIT $1",
    [limit],
  );
  return c.json({ events: result.rows, total: result.rows.length });
});

// GET /api/lead-events — list lead events with optional filters
app.get("/", async (c) => {
  const brandId = c.req.query("brandId");
  const leadKey = c.req.query("leadKey");
  const limit = Math.min(parseInt(c.req.query("limit") ?? "50"), 200);

  let query = "SELECT le.* FROM lead_events le";
  const params: any[] = [];
  const conditions: string[] = [];

  if (brandId) {
    params.push(brandId);
    conditions.push(`le.brand_id = (SELECT id FROM brands WHERE slug = $${params.length})`);
  }
  if (leadKey) {
    params.push(leadKey);
    conditions.push(`le.lead_key = $${params.length}`);
  }

  if (conditions.length > 0) {
    query += " WHERE " + conditions.join(" AND ");
  }

  params.push(limit);
  query += ` ORDER BY le.created_at DESC LIMIT $${params.length}`;

  const result = await pool.query(query, params);
  return c.json({ events: result.rows, total: result.rows.length });
});

export default app;
```

- [ ] **Step 3: Register route in API index**

In `apps/api/src/index.ts`, add import and route registration following the existing pattern:

```typescript
import leadEventsRoutes from "./routes/lead-events.js";
// ... in the route registration section:
app.route("/api/lead-events", leadEventsRoutes);
```

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/routes/lead-events.ts apps/api/src/index.ts
git commit -m "feat(api): add lead-events CRUD endpoints"
```

---

### Task 9: Enqueue Sync Jobs from Pipelines

**Files:**
- Modify: `pipeline/src/pipelines/dm-sales.ts`
- Modify: `pipeline/src/pipelines/dm-reply.ts`
- Modify: `pipeline/src/index.ts`

This task wires up the qualification results from Task 7 to actually enqueue BullMQ jobs for the sheets-sync worker.

- [ ] **Step 1: Add queue reference to dm-sales pipeline**

In `pipeline/src/pipelines/dm-sales.ts`, update the `PipelineConfig` type to include the sheets sync queue:

```typescript
import { Queue } from "bullmq";

export type PipelineConfig = {
  intelUrl?: string;
  composeUrl?: string;
  guardUrl?: string;
  evalUrl?: string;
  trustUrl?: string;
  publishUrl?: string;
  conversationsUrl?: string;
  takeoverUrl?: string;
  sheetsSyncQueue?: Queue;
};
```

After the qualification check added in Task 7, enqueue the sync job:

```typescript
    if (qualification.qualified && config?.sheetsSyncQueue) {
      const temperature = determineTemperature({
        hasPhone: !!phone,
        purchaseIntent: 0,
        customerMessageCount: messagesCount,
        hasObjection: false,
      });
      const readyForHuman = currentStage === "ready" || currentStage === "escalated";

      // Record lead event in DB (fire-and-forget)
      fetch(`${apiUrl}/api/lead-events`, {
        method: "POST",
        headers: internalHeaders,
        body: JSON.stringify({
          brandId: input.brandId,
          conversationId,
          igUserId: input.userId,
          leadKey: `${input.brandId}_${input.userId}`,
          eventType: "qualified",
          stageTo: currentStage,
          temperature,
          detail: { reason: qualification.reason },
        }),
        signal: AbortSignal.timeout(3000),
      }).catch(() => {});

      // Enqueue sheets sync
      await config.sheetsSyncQueue.add("lead-upsert", {
        syncType: "lead.upsert",
        brandId: String(input.brandId),
        leadKey: `${input.brandId}_${input.userId}`,
        conversationId,
        igUserId: input.userId,
        temperature,
        leadScore: Math.round(0 * 100), // purchaseIntent not available in dm-sales
        currentStage,
        readyForHuman,
        messageCount: messagesCount,
        createdAt: new Date().toISOString(),
        lastUpdatedAt: new Date().toISOString(),
        lastMessageAt: new Date().toISOString(),
      }, { jobId: `lead-${input.brandId}-${input.userId}-${Date.now()}` });

      // Enqueue event
      await config.sheetsSyncQueue.add("event-append", {
        syncType: "event.append",
        brandId: String(input.brandId),
        leadKey: `${input.brandId}_${input.userId}`,
        conversationId,
        igUserId: input.userId,
        eventType: "qualified",
        eventDetail: `${currentStage} (${temperature})`,
        eventTrigger: qualification.reason,
        eventTimestamp: new Date().toISOString(),
      });

      logger.info({ leadKey: `${input.brandId}_${input.userId}`, stage: currentStage, temperature }, "Lead qualified and enqueued for sheets sync");
    }
```

- [ ] **Step 2: Add queue reference to dm-reply pipeline**

In `pipeline/src/pipelines/dm-reply.ts`, add `sheetsSyncQueue` to `DmReplyConfig`:

```typescript
import { Queue } from "bullmq";

export interface DmReplyConfig {
  intelUrl?: string;
  composeUrl?: string;
  guardUrl?: string;
  evalUrl?: string;
  trustUrl?: string;
  publishUrl?: string;
  sheetsSyncQueue?: Queue;
}
```

After the qualification check added in Task 7, add the enqueue logic:

```typescript
  if (qualification.qualified && config?.sheetsSyncQueue) {
    const temperature = determineTemperature({
      hasPhone: !!phone,
      purchaseIntent: classified.purchaseIntent.score,
      customerMessageCount: 1,
      hasObjection: false,
    });
    const stage = determineSalesStage({
      hasPhone: !!phone,
      purchaseIntent: classified.purchaseIntent.score,
      botSentProductInfo: false,
      hasObjection: false,
      isEscalated: false,
    });
    const readyForHuman = !!phone || stage === "escalated";

    await config.sheetsSyncQueue.add("lead-upsert", {
      syncType: "lead.upsert",
      brandId: String(input.brandId),
      leadKey: `${input.brandId}_${input.userId}`,
      conversationId: conversationId ?? "",
      igUserId: input.userId,
      temperature,
      leadScore: Math.round(classified.purchaseIntent.score * 100),
      currentStage: stage,
      readyForHuman,
      messageCount: 1,
      createdAt: new Date().toISOString(),
      lastUpdatedAt: new Date().toISOString(),
      lastMessageAt: new Date().toISOString(),
    }, { jobId: `lead-${input.brandId}-${input.userId}-${Date.now()}` });
  }
```

- [ ] **Step 3: Pass sheetsSyncQueue from index.ts to pipelines**

In `pipeline/src/index.ts`, after the sheets-sync worker is created (Task 7, Step 5), get a reference to the queue:

```typescript
import { SHEETS_SYNC_QUEUE } from "./workers/sheets-sync-worker.js";
```

Create a queue instance:

```typescript
  const sheetsSyncQueue = new Queue(SHEETS_SYNC_QUEUE, { connection: redis });
```

Pass it to the DM workers. Update the dm-inbound worker's `dmSalesPipeline` call (around line 241):

```typescript
          { composeUrl, guardUrl: process.env.GUARD_URL, evalUrl: process.env.EVAL_URL, publishUrl: process.env.COMMS_URL, conversationsUrl: apiUrl, sheetsSyncQueue },
```

And the `dmReplyPipeline` call (around line 266):

```typescript
          { composeUrl, intelUrl: process.env.INTEL_URL, guardUrl: process.env.GUARD_URL, evalUrl: process.env.EVAL_URL, trustUrl: process.env.TRUST_URL, publishUrl: process.env.COMMS_URL, sheetsSyncQueue },
```

- [ ] **Step 4: Run all tests**

Run: `cd pipeline && npx vitest run`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add pipeline/src/pipelines/dm-sales.ts pipeline/src/pipelines/dm-reply.ts pipeline/src/index.ts
git commit -m "feat(pipeline): wire qualification results to sheets-sync queue"
```

---

### Task 10: Update conversations.sales_stage in DB

**Files:**
- Modify: `pipeline/src/pipelines/dm-sales.ts`

Currently `conversations.sales_stage` column exists but is never populated. This task updates it when qualification determines a stage.

- [ ] **Step 1: Add sales_stage update after qualification**

In `pipeline/src/pipelines/dm-sales.ts`, after the qualification block (added in Task 9), add a DB update:

```typescript
    // Update conversation sales_stage in DB
    if (currentStage !== "qualifying") {
      fetch(`${apiUrl}/api/conversations/${conversationId}`, {
        method: "PATCH",
        headers: internalHeaders,
        body: JSON.stringify({ salesStage: currentStage }),
        signal: AbortSignal.timeout(3000),
      }).catch(() => {}); // Non-fatal
    }
```

Note: This requires a PATCH endpoint on conversations. Check if it exists. If not, add it in `apps/api/src/routes/conversations.ts`:

```typescript
// PATCH /api/conversations/:id — update conversation fields
app.patch("/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();
  const updates: string[] = [];
  const values: any[] = [];
  let idx = 1;

  if (body.salesStage !== undefined) {
    updates.push(`sales_stage = $${idx++}`);
    values.push(body.salesStage);
  }
  if (body.leadScore !== undefined) {
    updates.push(`lead_score = $${idx++}`);
    values.push(body.leadScore);
  }

  if (updates.length === 0) {
    return c.json({ error: "No fields to update" }, 400);
  }

  updates.push(`updated_at = NOW()`);
  values.push(id);

  await pool.query(
    `UPDATE conversations SET ${updates.join(", ")} WHERE id = $${idx}`,
    values,
  );

  return c.json({ ok: true });
});
```

- [ ] **Step 2: Run tests**

Run: `cd pipeline && npx vitest run`
Expected: All tests PASS

- [ ] **Step 3: Commit**

```bash
git add pipeline/src/pipelines/dm-sales.ts apps/api/src/routes/conversations.ts
git commit -m "feat: update conversation sales_stage in DB on qualification"
```

---

### Task 11: End-to-End Verification

**Files:**
- Create: `pipeline/tests/sheets-e2e.test.ts`

- [ ] **Step 1: Write E2E-style test (mocked Sheets API)**

Create `pipeline/tests/sheets-e2e.test.ts`:

```typescript
import { describe, it, expect, vi, afterEach } from "vitest";
import { checkQualification, extractPhone, determineTemperature, determineSalesStage } from "../src/steps/qualify.js";
import { buildLeadData, type SyncJobData } from "../src/workers/sheets-sync-worker.js";

describe("E2E: DM → Qualify → Sheets Sync data flow", () => {
  it("complete flow: customer asks price with phone number", () => {
    // 1. Simulate classify result
    const classifyResult = {
      intent: "price_inquiry" as const,
      purchaseIntent: { score: 0.6, signals: ["interest_keyword:narx"] },
    };
    const text = "Bu sumka narxi qancha? 90 123 45 67 shu raqamga yozing";

    // 2. Qualify
    const phone = extractPhone(text);
    expect(phone).toBe("+998901234567");

    const qualification = checkQualification({
      intent: classifyResult.intent,
      purchaseIntent: classifyResult.purchaseIntent.score,
      customerMessageCount: 3,
      text,
      isGhosted: false,
    });
    expect(qualification.qualified).toBe(true);

    // 3. Determine temperature and stage
    const temperature = determineTemperature({
      hasPhone: true,
      purchaseIntent: 0.6,
      customerMessageCount: 3,
      hasObjection: false,
    });
    expect(temperature).toBe("ready");

    const stage = determineSalesStage({
      hasPhone: true,
      purchaseIntent: 0.6,
      botSentProductInfo: true,
      hasObjection: false,
      isEscalated: false,
    });
    expect(stage).toBe("ready");

    // 4. Build sync job data
    const syncJob: SyncJobData = {
      syncType: "lead.upsert",
      brandId: "wolteruz",
      leadKey: "wolteruz_12345",
      conversationId: "conv-1",
      igUserId: "12345",
      phone: phone!,
      temperature,
      leadScore: 60,
      currentStage: stage,
      readyForHuman: true,
      messageCount: 3,
      createdAt: "2026-04-10T14:30:00Z",
      lastUpdatedAt: "2026-04-10T15:45:00Z",
      lastMessageAt: "2026-04-10T15:42:00Z",
    };

    // 5. Build lead data for Sheets
    const leadData = buildLeadData(syncJob);
    expect(leadData.leadKey).toBe("wolteruz_12345");
    expect(leadData.phone).toBe("+998901234567");
    expect(leadData.temperature).toBe("ready");
    expect(leadData.currentStage).toBe("ready");
    expect(leadData.readyForHuman).toBe(true);
    expect(leadData.leadScore).toBe(60);
  });

  it("non-qualified lead is not synced", () => {
    const qualification = checkQualification({
      intent: "humor",
      purchaseIntent: 0.1,
      customerMessageCount: 1,
      text: "haha juda kulgili",
      isGhosted: false,
    });
    expect(qualification.qualified).toBe(false);
    // No sync job would be created
  });

  it("ghosted lead is not synced even with high purchase intent", () => {
    const qualification = checkQualification({
      intent: "price_inquiry",
      purchaseIntent: 0.9,
      customerMessageCount: 5,
      text: "narxi qancha?",
      isGhosted: true,
    });
    expect(qualification.qualified).toBe(false);
  });
});
```

- [ ] **Step 2: Run the E2E test**

Run: `cd pipeline && npx vitest run tests/sheets-e2e.test.ts`
Expected: All 3 tests PASS

- [ ] **Step 3: Run full test suite**

Run: `cd pipeline && npx vitest run`
Expected: All tests PASS

- [ ] **Step 4: Type check**

Run: `pnpm typecheck`
Expected: No type errors

- [ ] **Step 5: Commit**

```bash
git add pipeline/tests/sheets-e2e.test.ts
git commit -m "test: add E2E verification for qualification → sheets sync flow"
```

---

### Task 12: Final Build Verification

- [ ] **Step 1: Build all packages**

Run: `pnpm build`
Expected: All packages build successfully

- [ ] **Step 2: Run all tests across monorepo**

Run: `pnpm test`
Expected: All tests pass

- [ ] **Step 3: Verify environment variable documentation**

Confirm `GOOGLE_SHEETS_SERVICE_ACCOUNT` is documented. Add to `CLAUDE.md` services table:

```markdown
| GOOGLE_SHEETS_SERVICE_ACCOUNT | — | Google Sheets service account JSON |
```

- [ ] **Step 4: Final commit**

```bash
git add CLAUDE.md
git commit -m "docs: add GOOGLE_SHEETS_SERVICE_ACCOUNT to env reference"
```
