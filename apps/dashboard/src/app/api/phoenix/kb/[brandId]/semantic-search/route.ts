import { phoenixProxy, withQuery, validateBrandParam } from "@/lib/phoenix-proxy";
import { NextRequest } from "next/server";

export async function GET(req: NextRequest, { params }: { params: Promise<{ brandId: string }> }) {
  const { brandId } = await params;
  const err = validateBrandParam(brandId);
  if (err) return err;
  return phoenixProxy(req, withQuery(`/api/kb/${brandId}/semantic-search`, req));
}
