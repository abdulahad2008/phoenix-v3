import { phoenixProxy, withQuery } from "@/lib/phoenix-proxy";
import { NextRequest } from "next/server";

export async function GET(req: NextRequest) {
  return phoenixProxy(req, withQuery("/api/queued-actions", req));
}

export async function POST(req: NextRequest) {
  return phoenixProxy(req, "/api/queued-actions", { minRole: "operator" });
}
