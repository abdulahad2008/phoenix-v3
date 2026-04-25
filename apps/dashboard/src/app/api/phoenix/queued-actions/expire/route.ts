import { phoenixProxy } from "@/lib/phoenix-proxy";
import { NextRequest } from "next/server";

export async function POST(req: NextRequest) {
  return phoenixProxy(req, "/api/queued-actions/expire");
}
