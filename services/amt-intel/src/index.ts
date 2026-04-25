import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { intelRouter } from "./routes.js";

export function createApp() {
  const app = new Hono();
  app.route("/", intelRouter);
  return app;
}

if (process.argv[1]?.includes("index")) {
  const port = Number(process.env.PORT ?? 8082);
  serve(
    { fetch: createApp().fetch, port },
    () => console.log(`amt-intel listening on :${port}`)
  );
}
