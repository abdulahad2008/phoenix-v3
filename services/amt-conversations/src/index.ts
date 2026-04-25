import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { conversationsRouter } from "./routes.js";

export function createApp() {
  const app = new Hono();
  app.route("/", conversationsRouter);
  return app;
}

if (process.argv[1]?.includes("index")) {
  const port = Number(process.env.PORT ?? 8086);
  serve(
    { fetch: createApp().fetch, port },
    () => console.log(`amt-conversations listening on :${port}`)
  );
}
