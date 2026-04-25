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
