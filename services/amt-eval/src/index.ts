import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { evalRouter } from "./routes.js";

export function createApp() {
  const app = new Hono();
  app.route("/", evalRouter);
  return app;
}

if (process.argv[1]?.includes("index")) {
  const port = Number(process.env.PORT ?? 8084);
  serve(
    { fetch: createApp().fetch, port },
    () => console.log(`amt-eval listening on :${port}`)
  );
}
