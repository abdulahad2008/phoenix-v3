import { describe, it, expect } from "vitest";
import {
  createConversation,
  transition,
  type Conversation,
} from "../src/state-machine.js";

describe("createConversation", () => {
  it("returns a conversation with status 'open'", () => {
    const conv = createConversation("brand-1", "user-42", "instagram");
    expect(conv.status).toBe("open");
    expect(conv.brandId).toBe("brand-1");
    expect(conv.externalUserId).toBe("user-42");
    expect(conv.channel).toBe("instagram");
    expect(conv.ownerType).toBe("ai");
    expect(conv.aiPaused).toBe(false);
    expect(conv.leadScore).toBe(0);
    expect(conv.id).toBeTruthy();
    expect(conv.createdAt).toBeTruthy();
    expect(conv.updatedAt).toBeTruthy();
  });
});

describe("transition — valid paths", () => {
  it("open → ai_active via assign_ai", () => {
    const conv = createConversation("b", "u", "web");
    const next = transition(conv, { type: "assign_ai" });
    expect(next.status).toBe("ai_active");
  });

  it("ai_active → awaiting_human via escalate (sets ownerType=human, aiPaused=true)", () => {
    const conv = createConversation("b", "u", "web");
    const active = transition(conv, { type: "assign_ai" });
    const escalated = transition(active, { type: "escalate", reason: "complex issue" });
    expect(escalated.status).toBe("awaiting_human");
    expect(escalated.ownerType).toBe("human");
    expect(escalated.aiPaused).toBe(true);
  });

  it("ai_active → open via complete", () => {
    const conv = createConversation("b", "u", "web");
    const active = transition(conv, { type: "assign_ai" });
    const back = transition(active, { type: "complete" });
    expect(back.status).toBe("open");
  });

  it("ai_active → closed via close", () => {
    const conv = createConversation("b", "u", "web");
    const active = transition(conv, { type: "assign_ai" });
    const closed = transition(active, { type: "close" });
    expect(closed.status).toBe("closed");
  });

  it("awaiting_human → human_active via assign_human", () => {
    const conv = createConversation("b", "u", "web");
    const active = transition(conv, { type: "assign_ai" });
    const escalated = transition(active, { type: "escalate", reason: "needs human" });
    const humanActive = transition(escalated, { type: "assign_human", operatorId: "op-1" });
    expect(humanActive.status).toBe("human_active");
    expect(humanActive.assignedTo).toBe("op-1");
    expect(humanActive.ownerType).toBe("human");
  });

  it("human_active → ai_active via resume_ai (sets ownerType=ai, aiPaused=false)", () => {
    const conv = createConversation("b", "u", "web");
    const active = transition(conv, { type: "assign_ai" });
    const escalated = transition(active, { type: "escalate", reason: "reason" });
    const humanActive = transition(escalated, { type: "assign_human", operatorId: "op-1" });
    const resumed = transition(humanActive, { type: "resume_ai" });
    expect(resumed.status).toBe("ai_active");
    expect(resumed.ownerType).toBe("ai");
    expect(resumed.aiPaused).toBe(false);
  });

  it("human_active → closed via close", () => {
    const conv = createConversation("b", "u", "web");
    const active = transition(conv, { type: "assign_ai" });
    const escalated = transition(active, { type: "escalate", reason: "reason" });
    const humanActive = transition(escalated, { type: "assign_human", operatorId: "op-1" });
    const closed = transition(humanActive, { type: "close" });
    expect(closed.status).toBe("closed");
  });

  it("human_active → paused via pause", () => {
    const conv = createConversation("b", "u", "web");
    const active = transition(conv, { type: "assign_ai" });
    const escalated = transition(active, { type: "escalate", reason: "reason" });
    const humanActive = transition(escalated, { type: "assign_human", operatorId: "op-1" });
    const paused = transition(humanActive, { type: "pause" });
    expect(paused.status).toBe("paused");
  });

  it("paused → human_active via unpause", () => {
    const conv = createConversation("b", "u", "web");
    const active = transition(conv, { type: "assign_ai" });
    const escalated = transition(active, { type: "escalate", reason: "reason" });
    const humanActive = transition(escalated, { type: "assign_human", operatorId: "op-1" });
    const paused = transition(humanActive, { type: "pause" });
    const unpaused = transition(paused, { type: "unpause" });
    expect(unpaused.status).toBe("human_active");
  });

  it("paused → ai_active via resume_ai", () => {
    const conv = createConversation("b", "u", "web");
    const active = transition(conv, { type: "assign_ai" });
    const escalated = transition(active, { type: "escalate", reason: "reason" });
    const humanActive = transition(escalated, { type: "assign_human", operatorId: "op-1" });
    const paused = transition(humanActive, { type: "pause" });
    const resumed = transition(paused, { type: "resume_ai" });
    expect(resumed.status).toBe("ai_active");
    expect(resumed.ownerType).toBe("ai");
    expect(resumed.aiPaused).toBe(false);
  });
});

describe("transition — invalid paths", () => {
  it("throws on invalid transition: open → close", () => {
    const conv = createConversation("b", "u", "web");
    expect(() => transition(conv, { type: "close" })).toThrow();
  });

  it("throws when transitioning from closed to any state", () => {
    const conv = createConversation("b", "u", "web");
    const active = transition(conv, { type: "assign_ai" });
    const closed = transition(active, { type: "close" });
    expect(() => transition(closed, { type: "assign_ai" })).toThrow();
    expect(() => transition(closed, { type: "resume_ai" })).toThrow();
  });

  it("escalate stores reason in escalation metadata", () => {
    const conv = createConversation("b", "u", "web");
    const active = transition(conv, { type: "assign_ai" });
    const escalated = transition(active, { type: "escalate", reason: "customer angry" });
    expect(escalated.ownerType).toBe("human");
    expect(escalated.aiPaused).toBe(true);
    expect(escalated.status).toBe("awaiting_human");
  });
});
