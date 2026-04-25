import { describe, it, expect } from "vitest";
import { IdempotencyStore } from "../src/idempotency.js";

describe("IdempotencyStore", () => {
  it("returns false for first check", async () => {
    const store = new IdempotencyStore();
    const result = await store.isDuplicate("key-1");
    expect(result).toBe(false);
  });

  it("returns true for duplicate check", async () => {
    const store = new IdempotencyStore();
    await store.isDuplicate("key-2"); // first call registers
    const result = await store.isDuplicate("key-2"); // second is duplicate
    expect(result).toBe(true);
  });

  it("handles different keys independently", async () => {
    const store = new IdempotencyStore();
    await store.isDuplicate("key-a");
    const resultA = await store.isDuplicate("key-a");
    const resultB = await store.isDuplicate("key-b");

    expect(resultA).toBe(true);
    expect(resultB).toBe(false);
  });
});
