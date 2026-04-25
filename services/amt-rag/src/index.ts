import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { ragRouter } from "./routes.js";

export function createApp() {
  const app = new Hono();
  app.route("/", ragRouter);
  return app;
}

if (process.argv[1]?.includes("index")) {
  const port = Number(process.env.PORT ?? 8087);
  serve(
    { fetch: createApp().fetch, port },
    () => console.log(`amt-rag listening on :${port}`)
  );
}
