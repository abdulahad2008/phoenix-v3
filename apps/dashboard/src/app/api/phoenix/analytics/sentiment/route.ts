import { phoenixProxy } from "@/lib/phoenix-proxy";
import { NextRequest } from "next/server";

export async function GET(req: NextRequest) {
  return phoenixProxy(req, "/api/analytics/sentiment");
}
