import { Worker, Queue } from "bullmq";
import type { Redis } from "ioredis";
import { createLogger } from "@phoenix/observability";
import type { LeadTemperature, SalesStage } from "@phoenix/contracts";
import * as fs from "node:fs";
import * as path from "node:path";

const logger = createLogger("sheets-sync-worker");

export const SHEETS_SYNC_QUEUE = "sheets-sync";

// Local type definitions matching amt-comms/sheets/mapper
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

export interface SyncJobData {
  syncType: "lead.upsert" | "event.append";
  brandId: string;
  leadKey: string;
  conversationId: string;
  igUserId: string;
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
  eventType?: string;
  eventDetail?: string;
  eventTrigger?: string;
  eventTimestamp?: string;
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
  const internalHeaders = {
    "Content-Type": "application/json",
    "X-Internal-Key": process.env.SESSION_SECRET ?? "internal",
  };

  const serviceAccountJson = process.env.GOOGLE_SHEETS_SERVICE_ACCOUNT;
  if (!serviceAccountJson) {
    logger.warn("GOOGLE_SHEETS_SERVICE_ACCOUNT not set — sheets sync worker disabled");
    const queue = new Queue(SHEETS_SYNC_QUEUE, { connection });
    const worker = new Worker(SHEETS_SYNC_QUEUE, async () => {}, { connection, concurrency: 1 });
    return { queue, worker };
  }

  // Delegate actual Sheets API operations to amt-comms HTTP endpoints
  const commsUrl = process.env.COMMS_URL ?? "http://amt-comms:8088";
  const queue = new Queue(SHEETS_SYNC_QUEUE, {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
      removeOnComplete: 100,
      removeOnFail: 500,
    },
  });

  const worker = new Worker<SyncJobData>(
    SHEETS_SYNC_QUEUE,
    async (job) => {
      const { data } = job;
      logger.info({ jobId: job.id, syncType: data.syncType, leadKey: data.leadKey }, "Processing sheets sync job");

      const config = loadBrandSheetsConfig(data.brandId);
      if (!config?.enabled) {
        logger.info({ brandId: data.brandId }, "Sheets sync disabled for brand, skipping");
        return { status: "skipped", reason: "disabled" };
      }

      // Auto-create spreadsheet if no ID configured
      if (!config.spreadsheet_id) {
        const createRes = await fetch(`${commsUrl}/sheets/create`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ brandName: data.brandId }),
          signal: AbortSignal.timeout(10000),
        });
        if (!createRes.ok) {
          throw new Error(`Failed to create spreadsheet: ${createRes.status}`);
        }
        const createData = (await createRes.json()) as { spreadsheetId: string };
        config.spreadsheet_id = createData.spreadsheetId;
        saveBrandSheetsConfig(data.brandId, config);
        logger.info({ brandId: data.brandId, spreadsheetId: config.spreadsheet_id }, "Auto-created spreadsheet");
      }

      const endpoint = data.syncType === "lead.upsert" ? "/sheets/upsert-lead" : "/sheets/append-event";
      const payload =
        data.syncType === "lead.upsert"
          ? { spreadsheetId: config.spreadsheet_id, lead: buildLeadData(data) }
          : { spreadsheetId: config.spreadsheet_id, event: buildEventData(data) };

      const res = await fetch(`${commsUrl}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });

      if (!res.ok) {
        throw new Error(`Sheets sync failed: ${res.status} ${await res.text()}`);
      }

      // Fire-and-forget: mark lead_event as synced in DB
      if (data.leadEventId) {
        fetch(`${apiUrl}/api/lead-events/${data.leadEventId}/synced`, {
          method: "POST",
          headers: internalHeaders,
          signal: AbortSignal.timeout(3000),
        }).catch(() => {});
      }

      logger.info({ jobId: job.id, syncType: data.syncType, leadKey: data.leadKey }, "Sheets sync completed");
      return { status: "synced" };
    },
    {
      connection,
      concurrency: 3,
    },
  );

  worker.on("failed", (job, error) => {
    logger.error({ jobId: job?.id, leadKey: job?.data?.leadKey, error: error.message }, "Sheets sync job failed");
    if (job && job.attemptsMade >= 3) {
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
