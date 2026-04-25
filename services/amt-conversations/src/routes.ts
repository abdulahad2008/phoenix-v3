import { Hono } from "hono";
import { createConversation, transition } from "./state-machine.js";
import { checkOutboundAllowed } from "./outbox-gate.js";
import { transcriptStore } from "./transcript.js";
import { save, get, list } from "./store.js";

export const conversationsRouter = new Hono();

// Health check
conversationsRouter.get("/health", (c) =>
  c.json({ status: "ok", service: "amt-conversations" })
);

// Create conversation
conversationsRouter.post("/api/conversations", async (c) => {
  // FIX(review): wrap JSON parse in try/catch to return 400 on malformed body
  let body: { brandId: string; externalUserId: string; channel: string };
  try {
    body = await c.req.json();
  } catch (e) {
    return c.json({ error: "Invalid JSON" }, 400);
  }

  if (!body.brandId || !body.externalUserId || !body.channel) {
    return c.json({ error: "brandId, externalUserId, and channel are required" }, 400);
  }

  const conv = createConversation(body.brandId, body.externalUserId, body.channel);
  save(conv);

  return c.json(conv, 201);
});

// List conversations (filter by brandId, status)
conversationsRouter.get("/api/conversations", (c) => {
  const brandId = c.req.query("brandId");
  const status = c.req.query("status");
  const convs = list({ brandId, status });
  return c.json(convs);
});

// Get conversation by id
conversationsRouter.get("/api/conversations/:id", (c) => {
  const conv = get(c.req.param("id"));
  if (!conv) return c.json({ error: "Conversation not found" }, 404);
  return c.json(conv);
});

// Transition conversation state
conversationsRouter.post("/api/conversations/:id/transition", async (c) => {
  const conv = get(c.req.param("id"));
  if (!conv) return c.json({ error: "Conversation not found" }, 404);

  // FIX(review): wrap JSON parse in try/catch to return 400 on malformed body
  let body: Record<string, unknown>;
  try {
    body = await c.req.json();
  } catch (e) {
    return c.json({ error: "Invalid JSON" }, 400);
  }
  const { action: actionType, ...params } = body;

  if (!actionType || typeof actionType !== "string") {
    return c.json({ error: "action is required" }, 400);
  }

  try {
    // Build action object
    let action: Parameters<typeof transition>[1];

    switch (actionType) {
      case "assign_ai":
        action = { type: "assign_ai" };
        break;
      case "escalate":
        action = { type: "escalate", reason: (params.reason as string) ?? "" };
        break;
      case "assign_human":
        action = {
          type: "assign_human",
          operatorId: (params.operatorId as string) ?? "",
        };
        break;
      case "resume_ai":
        action = { type: "resume_ai" };
        break;
      case "pause":
        action = { type: "pause" };
        break;
      case "unpause":
        action = { type: "unpause" };
        break;
      case "close":
        action = { type: "close" };
        break;
      case "complete":
        action = { type: "complete" };
        break;
      default:
        return c.json({ error: `Unknown action: ${actionType}` }, 400);
    }

    const next = transition(conv, action);
    save(next);
    return c.json(next);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: message }, 422);
  }
});

// Add message to transcript
conversationsRouter.post("/api/conversations/:id/message", async (c) => {
  const conv = get(c.req.param("id"));
  if (!conv) return c.json({ error: "Conversation not found" }, 404);

  // FIX(review): wrap JSON parse in try/catch to return 400 on malformed body
  let body: { senderType: "ai" | "human" | "system"; content: string };
  try {
    body = await c.req.json();
  } catch (e) {
    return c.json({ error: "Invalid JSON" }, 400);
  }

  if (!body.senderType || !body.content) {
    return c.json({ error: "senderType and content are required" }, 400);
  }

  // Check outbox gate for ai/human senders
  if (body.senderType !== "system") {
    const gateResult = checkOutboundAllowed(conv, body.senderType);
    if (!gateResult.allowed) {
      return c.json({ error: "Message blocked", reason: gateResult.reason }, 403);
    }
  }

  const message = transcriptStore.addMessage(conv.id, body.senderType, body.content);
  return c.json(message, 201);
});

// Get transcript
conversationsRouter.get("/api/conversations/:id/messages", (c) => {
  const conv = get(c.req.param("id"));
  if (!conv) return c.json({ error: "Conversation not found" }, 404);

  const limit = c.req.query("limit");
  const messages = limit
    ? transcriptStore.getRecentMessages(conv.id, Number(limit))
    : transcriptStore.getMessages(conv.id);

  return c.json(messages);
});

// Outbox gate check
conversationsRouter.post("/api/conversations/:id/outbox-check", async (c) => {
  const conv = get(c.req.param("id"));
  if (!conv) return c.json({ error: "Conversation not found" }, 404);

  // FIX(review): wrap JSON parse in try/catch to return 400 on malformed body
  let body: { senderType: "ai" | "human" };
  try {
    body = await c.req.json();
  } catch (e) {
    return c.json({ error: "Invalid JSON" }, 400);
  }
  if (!body.senderType) {
    return c.json({ error: "senderType is required" }, 400);
  }

  const result = checkOutboundAllowed(conv, body.senderType);
  return c.json(result);
});
