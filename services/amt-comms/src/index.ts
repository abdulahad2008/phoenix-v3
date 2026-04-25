import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { commsRouter } from "./routes.js";
import { Queue } from "bullmq";
import { Redis } from "ioredis";

const redisUrl = process.env.REDIS_URL ?? "redis://redis:6379";
const redis = new Redis(redisUrl, { maxRetriesPerRequest: null });
export const commentQueue = new Queue("comment-reply", { connection: redis });
export const dmQueue = new Queue("dm-inbound", { connection: redis });

export function createApp() {
  const app = new Hono();
  app.route("/", commsRouter);
  return app;
}

if (process.argv[1]?.includes("index")) {
  const port = Number(process.env.PORT ?? 8088);
  serve(
    { fetch: createApp().fetch, port },
    () => console.log(`amt-comms listening on :${port}`)
  );
}
