import { describe, it, expect } from "vitest";
import { createConversation, transition } from "../src/state-machine.js";
import { checkOutboundAllowed } from "../src/outbox-gate.js";

function makeAiActiveConv() {
  const conv = createConversation("brand-1", "user-1", "instagram");
  return transition(conv, { type: "assign_ai" });
}

function makeHumanActiveConv() {
  const conv = makeAiActiveConv();
  const escalated = transition(conv, { type: "escalate", reason: "needs human" });
  return transition(escalated, { type: "assign_human", operatorId: "op-1" });
}

describe("checkOutboundAllowed — AI sender", () => {
  it("AI allowed when ownerType=ai and not paused and not closed", () => {
    const conv = makeAiActiveConv();
    const result = checkOutboundAllowed(conv, "ai");
    expect(result.allowed).toBe(true);
  });

  it("AI blocked when ownerType=human", () => {
    const conv = makeHumanActiveConv();
    const result = checkOutboundAllowed(conv, "ai");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("human_takeover_active");
  });

  it("AI blocked when aiPaused=true", () => {
    const conv = makeAiActiveConv();
    // Escalate sets aiPaused=true, ownerType=human — test aiPaused directly
    const escalated = transition(conv, { type: "escalate", reason: "reason" });
    // escalated has ownerType=human so human_takeover check fires first
    // let's test with a manually constructed paused conv
    const manualPaused = { ...makeAiActiveConv(), aiPaused: true, ownerType: "ai" as const };
    const result = checkOutboundAllowed(manualPaused, "ai");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("ai_paused");
  });

  it("AI blocked when status=closed", () => {
    const conv = makeAiActiveConv();
    const closed = transition(conv, { type: "close" });
    const result = checkOutboundAllowed(closed, "ai");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("conversation_closed");
  });

  it("returns reason 'human_takeover_active' when human owns conversation", () => {
    const conv = makeHumanActiveConv();
    const result = checkOutboundAllowed(conv, "ai");
    expect(result.reason).toBe("human_takeover_active");
  });
});

describe("checkOutboundAllowed — human sender", () => {
  it("human allowed when ownerType=human and not closed", () => {
    const conv = makeHumanActiveConv();
    const result = checkOutboundAllowed(conv, "human");
    expect(result.allowed).toBe(true);
  });

  it("human allowed even when ownerType=ai (human can always message)", () => {
    const conv = makeAiActiveConv();
    const result = checkOutboundAllowed(conv, "human");
    expect(result.allowed).toBe(true);
  });

  it("human blocked when status=closed", () => {
    const conv = makeAiActiveConv();
    const closed = transition(conv, { type: "close" });
    const result = checkOutboundAllowed(closed, "human");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("conversation_closed");
  });
});
