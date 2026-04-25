import { describe, it, expect, vi, beforeEach } from "vitest";
import { CircuitBreaker } from "../src/circuit-breaker.js";

describe("CircuitBreaker", () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it("passes through calls in CLOSED state", async () => {
    const cb = new CircuitBreaker({ failureThreshold: 3, cooldownMs: 100, timeout: 1000 });
    const result = await cb.call(() => Promise.resolve("hello"));
    expect(result).toBe("hello");
  });

  it("opens after failure threshold (3 failures → OPEN)", async () => {
    const cb = new CircuitBreaker({ failureThreshold: 3, cooldownMs: 100, timeout: 1000 });
    const failFn = () => Promise.reject(new Error("fail"));

    await expect(cb.call(failFn)).rejects.toThrow("fail");
    await expect(cb.call(failFn)).rejects.toThrow("fail");
    await expect(cb.call(failFn)).rejects.toThrow("fail");

    expect(cb.state).toBe("OPEN");
  });

  it("rejects immediately when OPEN", async () => {
    const cb = new CircuitBreaker({ failureThreshold: 3, cooldownMs: 100, timeout: 1000 });
    const failFn = () => Promise.reject(new Error("fail"));

    await expect(cb.call(failFn)).rejects.toThrow();
    await expect(cb.call(failFn)).rejects.toThrow();
    await expect(cb.call(failFn)).rejects.toThrow();

    // Now OPEN — should reject immediately without calling fn
    const fn = vi.fn().mockResolvedValue("ok");
    await expect(cb.call(fn)).rejects.toThrow("Circuit breaker is OPEN");
    expect(fn).not.toHaveBeenCalled();
  });

  it("transitions to HALF_OPEN after cooldown", async () => {
    const cb = new CircuitBreaker({ failureThreshold: 3, cooldownMs: 100, timeout: 1000 });
    const failFn = () => Promise.reject(new Error("fail"));

    await expect(cb.call(failFn)).rejects.toThrow();
    await expect(cb.call(failFn)).rejects.toThrow();
    await expect(cb.call(failFn)).rejects.toThrow();

    expect(cb.state).toBe("OPEN");

    // Wait for cooldown to expire
    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(cb.state).toBe("HALF_OPEN");
  });

  it("returns to OPEN if probe fails in HALF_OPEN", async () => {
    const cb = new CircuitBreaker({ failureThreshold: 3, cooldownMs: 100, timeout: 1000 });
    const failFn = () => Promise.reject(new Error("fail"));

    await expect(cb.call(failFn)).rejects.toThrow();
    await expect(cb.call(failFn)).rejects.toThrow();
    await expect(cb.call(failFn)).rejects.toThrow();

    // Wait for cooldown to enter HALF_OPEN
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(cb.state).toBe("HALF_OPEN");

    // Probe call fails → back to OPEN
    await expect(cb.call(failFn)).rejects.toThrow("fail");
    expect(cb.state).toBe("OPEN");
  });

  it("closes after successful probe in HALF_OPEN", async () => {
    const cb = new CircuitBreaker({ failureThreshold: 3, cooldownMs: 100, timeout: 1000 });
    const failFn = () => Promise.reject(new Error("fail"));

    await expect(cb.call(failFn)).rejects.toThrow();
    await expect(cb.call(failFn)).rejects.toThrow();
    await expect(cb.call(failFn)).rejects.toThrow();

    // Wait for cooldown
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(cb.state).toBe("HALF_OPEN");

    // Probe call succeeds → CLOSED
    const result = await cb.call(() => Promise.resolve("ok"));
    expect(result).toBe("ok");
    expect(cb.state).toBe("CLOSED");
  });
});
