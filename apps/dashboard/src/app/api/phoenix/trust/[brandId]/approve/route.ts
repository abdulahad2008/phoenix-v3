import { NextRequest } from 'next/server'
import { phoenixProxy, validateBrandParam } from '@/lib/phoenix-proxy'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ brandId: string }> }
) {
  const { brandId } = await params
  const invalid = validateBrandParam(brandId)
  if (invalid) return invalid
  return phoenixProxy(request, `/api/trust/${brandId}/approve`, { minRole: 'operator' })
}
