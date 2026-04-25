import { Hono } from "hono";
import { classify } from "./classifier.js";

export const intelRouter = new Hono();

intelRouter.get("/health", (c) =>
  c.json({ status: "ok", service: "amt-intel" })
);

intelRouter.post("/classify", async (c) => {
  // FIX(review): wrap JSON parse in try/catch to return 400 on malformed body
  let body: { text: string; brandId: string };
  try {
    body = await c.req.json();
  } catch (e) {
    return c.json({ error: "Invalid JSON" }, 400);
  }
  if (!body.text || !body.brandId) {
    return c.json({ error: "text and brandId required" }, 400);
  }
  const result = classify(body.text, body.brandId);
  return c.json(result);
});
