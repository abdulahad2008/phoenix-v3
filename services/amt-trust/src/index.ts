import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { trustRouter } from "./routes.js";

export function createApp() {
  const app = new Hono();
  app.route("/", trustRouter);
  return app;
}

if (process.argv[1]?.includes("index")) {
  const port = Number(process.env.PORT ?? 8085);
  serve(
    { fetch: createApp().fetch, port },
    () => console.log(`amt-trust listening on :${port}`)
  );
}
