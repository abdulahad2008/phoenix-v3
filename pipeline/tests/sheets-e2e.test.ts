import { describe, it, expect } from "vitest";
import { checkQualification, extractPhone, determineTemperature, determineSalesStage } from "../src/steps/qualify.js";
import { buildLeadData, type SyncJobData } from "../src/workers/sheets-sync-worker.js";

describe("E2E: DM → Qualify → Sheets Sync data flow", () => {
  it("complete flow: customer asks price with phone number", () => {
    const classifyResult = {
      intent: "price_inquiry" as const,
      purchaseIntent: { score: 0.6, signals: ["interest_keyword:narx"] },
    };
    const text = "Bu sumka narxi qancha? 90 123 45 67 shu raqamga yozing";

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
