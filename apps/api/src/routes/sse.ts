import { Hono } from "hono";
import { streamSSE } from "hono/streaming";

export const sseRouter = new Hono();

// In-memory event bus — services push events, SSE streams them to clients
type EventHandler = (event: SSEEvent) => void;
const listeners = new Set<EventHandler>();

export interface SSEEvent {
  type: "conversation_updated" | "message_created" | "pipeline_completed" | "action_queued";
  data: Record<string, unknown>;
}

export function emitSSE(event: SSEEvent) {
  for (const listener of listeners) {
    try { listener(event); } catch {}
  }
}

// GET /api/events — SSE stream for real-time updates
sseRouter.get("/api/events", (c) => {
  return streamSSE(c, async (stream) => {
    const handler: EventHandler = (event) => {
      stream.writeSSE({
        event: event.type,
        data: JSON.stringify(event.data),
      });
    };

    listeners.add(handler);

    // Send heartbeat every 30s to keep connection alive
    const heartbeat = setInterval(() => {
      stream.writeSSE({ event: "heartbeat", data: JSON.stringify({ time: Date.now() }) });
    }, 30_000);

    // Send initial connected event
    stream.writeSSE({ event: "connected", data: JSON.stringify({ time: Date.now() }) });

    // Keep stream open until client disconnects
    stream.onAbort(() => {
      listeners.delete(handler);
      clearInterval(heartbeat);
    });

    // Keep the stream alive indefinitely
    await new Promise(() => {}); // Never resolves — stream stays open
  });
});
