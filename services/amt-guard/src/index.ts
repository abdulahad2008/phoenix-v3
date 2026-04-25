import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { guardRouter } from "./routes.js";

export function createApp() {
  const app = new Hono();
  app.route("/", guardRouter);
  return app;
}

if (process.argv[1]?.includes("index")) {
  const port = Number(process.env.PORT ?? 8083);
  serve(
    { fetch: createApp().fetch, port },
    () => console.log(`amt-guard listening on :${port}`)
  );
}
