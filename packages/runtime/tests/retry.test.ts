import { describe, it, expect, vi, beforeEach } from "vitest";
import { withRetry } from "../src/retry.js";

describe("withRetry", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("returns result on first success (fn called once)", async () => {
    const fn = vi.fn().mockResolvedValue("ok");
    const result = await withRetry(fn, { maxRetries: 3, baseDelayMs: 100 });
    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries on failure and succeeds (fn fails 2x, then succeeds)", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error("fail 1"))
      .mockRejectedValueOnce(new Error("fail 2"))
      .mockResolvedValue("success");

    const promise = withRetry(fn, { maxRetries: 3, baseDelayMs: 10 });
    // Advance timers for delays between retries
    await vi.runAllTimersAsync();
    const result = await promise;

    expect(result).toBe("success");
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("throws after max retries exhausted", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("always fails"));

    const resultPromise = withRetry(fn, { maxRetries: 2, baseDelayMs: 10 });
    // Attach rejection handler before advancing timers to avoid unhandled rejection
    const assertion = expect(resultPromise).rejects.toThrow("always fails");
    await vi.runAllTimersAsync();
    await assertion;
    expect(fn).toHaveBeenCalledTimes(3); // initial + 2 retries
  });

  it("uses exponential backoff (delays increase)", async () => {
    const delays: number[] = [];
    const originalSetTimeout = globalThis.setTimeout;

    // Track setTimeout calls to capture delay values
    vi.spyOn(globalThis, "setTimeout").mockImplementation((fn: TimerHandler, delay?: number, ...args: unknown[]) => {
      if (typeof delay === "number") delays.push(delay);
      return originalSetTimeout(fn as (...args: unknown[]) => void, 0, ...args);
    });

    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error("fail 1"))
      .mockRejectedValueOnce(new Error("fail 2"))
      .mockRejectedValueOnce(new Error("fail 3"))
      .mockResolvedValue("ok");

    const promise = withRetry(fn, { maxRetries: 3, baseDelayMs: 100 });
    await vi.runAllTimersAsync();
    await promise;

    // Delays should be: 100, 200, 400 (exponential)
    expect(delays[0]).toBe(100);
    expect(delays[1]).toBe(200);
    expect(delays[2]).toBe(400);
  });
});
