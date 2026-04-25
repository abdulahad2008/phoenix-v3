import { Hono } from "hono";
export const healthRouter = new Hono();
healthRouter.get("/health", (c) => {
  return c.json({
    status: "ok",
    service: "phoenix-api",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});
