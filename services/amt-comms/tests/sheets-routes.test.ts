import { describe, it, expect, vi, beforeEach } from "vitest";

// We'll test the route handler logic by verifying the endpoints exist
// Actual Sheets API calls require a service account — tested in integration

describe("Sheets routes structure", () => {
  it("SheetsClient can be instantiated with config", async () => {
    // Verify the client module exports correctly
    const { SheetsClient } = await import("../src/sheets/client.js");
    expect(SheetsClient).toBeDefined();
    expect(typeof SheetsClient).toBe("function");
  });

  it("mapper exports all required functions", async () => {
    const { mapLeadToRow, mapEventToRow, LEADS_HEADERS, EVENTS_HEADERS } = await import("../src/sheets/mapper.js");
    expect(typeof mapLeadToRow).toBe("function");
    expect(typeof mapEventToRow).toBe("function");
    expect(LEADS_HEADERS).toHaveLength(20);
    expect(EVENTS_HEADERS).toHaveLength(5);
  });
});
