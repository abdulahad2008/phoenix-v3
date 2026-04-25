import { phoenixProxy, validateConversationId } from "@/lib/phoenix-proxy";
import { NextRequest } from "next/server";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const err = validateConversationId(id);
  if (err) return err;
  return phoenixProxy(req, `/api/queued-actions/${id}/approve`, { minRole: "operator" });
}
