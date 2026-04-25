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
