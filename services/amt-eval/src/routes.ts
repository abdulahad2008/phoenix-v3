import { Hono } from "hono";
import { scoreReply } from "./scorer.js";

export const evalRouter = new Hono();

evalRouter.get("/health", (c) =>
  c.json({ status: "ok", service: "amt-eval" })
);

evalRouter.post("/score", async (c) => {
  // FIX(review): wrap JSON parse in try/catch to return 400 on malformed body
  let body: {
    replyText: string;
    commentText: string;
    intent: string;
    brandId: string;
  };
  try {
    body = await c.req.json();
  } catch (e) {
    return c.json({ error: "Invalid JSON" }, 400);
  }

  if (body.replyText === undefined || !body.commentText || !body.intent || !body.brandId) {
    return c.json({ error: "replyText, commentText, intent, and brandId required" }, 400);
  }

  const result = scoreReply({
    replyText: body.replyText,
    commentText: body.commentText,
    intent: body.intent,
    brandId: body.brandId,
  });

  return c.json(result);
});
