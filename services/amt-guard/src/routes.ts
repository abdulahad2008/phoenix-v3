import { Hono } from "hono";
import { checkGuard, type GuardInput } from "./policy.js";

export const guardRouter = new Hono();

guardRouter.get("/health", (c) =>
  c.json({ status: "ok", service: "amt-guard" })
);

guardRouter.post("/check", async (c) => {
  // FIX(review): wrap JSON parse in try/catch to return 400 on malformed body
  let body: GuardInput;
  try {
    body = await c.req.json();
  } catch (e) {
    return c.json({ error: "Invalid JSON" }, 400);
  }
  if (!body.replyText || !body.brandId) {
    return c.json({ error: "replyText and brandId required" }, 400);
  }
  const result = checkGuard(body);
  return c.json(result);
});
