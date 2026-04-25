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
